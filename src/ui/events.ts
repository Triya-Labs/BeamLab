import { applyMethodCombos, splitSegment } from '../engine/edit';
import { ignoredCases } from '../engine/checks/warnings';
import { toUnit } from '../engine/format';
import { MATERIALS } from '../engine/materials';
import { calc, parse } from '../engine/parse';
import { SYSTEMS, setSys } from '../engine/units';
import { clamp, clone, newId } from '../engine/util';
import { showExamples } from './dialogs';
import { $ } from './dom';
import { resolvePath, setPath } from './fields';
import { fileActions, openFile } from './files';
import { commit, editModel, persist, undo } from './history';
import { html } from './html';
import { drawRail, drawSheet } from './rail';
import { drawAll, refresh } from './refresh';
import { drawStage, drawViewbar } from './stage';
import { applyTypeDefaults, armTool, closeDim, selectItem } from './stage-editing';
import { TABS, app, findItem } from './state';
import { openStudio } from './studio/dialog';
import { drawPanel, goToTab, toTabs } from './tabs';
import { toast } from './toast';

/* ---------- events ---------- */
export function bindEvents() {
  for (const u of [$('units'), $('units-2')]) {
    u.innerHTML = Object.entries(SYSTEMS)
      .map(([k, s]) => html`<option value="${k}">${s.label}</option>`)
      .join('');
    u.onchange = () => {
      setSys(u.value);
      persist();
      drawAll();
    };
  }
  $('b-undo').onclick = () => undo(-1);
  $('b-redo').onclick = () => undo(1);
  $('b-ex').onclick = showExamples;
  $('b-report').onclick = () => {
    goToTab('report');
    toTabs();
  };
  $('title').onchange = (e: any) => {
    app.m.name = e.target.value.trim() || 'Untitled beam';
    commit();
  };
  const menu = (o) => {
    $('m-file').hidden = !o;
    $('b-file').setAttribute('aria-expanded', o);
  };
  $('b-file').onclick = (e: any) => {
    e.stopPropagation();
    menu($('m-file').hidden);
  };
  $('m-file').onclick = (e: any) => {
    const b = e.target.closest('[data-act]');
    if (b) {
      menu(false);
      fileActions[b.dataset.act]();
    }
  };
  document.addEventListener('click', (e: any) => {
    if (!e.target.closest('.menu')) {
      menu(false);
    }
  });
  $('file').onchange = (e: any) => {
    const f = e.target.files[0];
    if (f) {
      openFile(f);
    }
    e.target.value = '';
  };
  addEventListener('dragover', (e: any) => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) {
      e.preventDefault();
    }
  });
  addEventListener('drop', (e: any) => {
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (f) {
      e.preventDefault();
      openFile(f);
    }
  });
  const railOpen = (o) => {
    $('rail').classList.toggle('open', o);
    $('scrim').hidden = !o;
    $('b-rail').setAttribute('aria-expanded', o);
  };
  $('b-rail').onclick = () => {
    app.sel = app.sel && findItem(app.sel) ? null : app.sel;
    drawSheet();
    drawRail();
    railOpen(!$('rail').classList.contains('open'));
  };
  $('scrim').onclick = () => railOpen(false);
  document.addEventListener('click', (e: any) => {
    if (e.target.closest('[data-close]')) {
      e.target.closest('dialog').close();
    }
  });
  for (const d of ['dlg', 'studio']) {
    $(d).addEventListener('click', (e: any) => {
      if (e.target === e.currentTarget) {
        e.currentTarget.close();
      }
    });
  }
  // fields anywhere
  const field = (e, done) => {
    const t = e.target;
    if (!t.dataset || t.closest('#studio')) {
      return;
    }
    const p = t.dataset.b;
    const rejected = () => {
      toast('That value is not usable, so the last one was kept.');
      commit(); // records what was typed before it went wrong, and redraws the field
    };
    if (t.dataset.mabs) {
      const v = parse(t.value, 'moment');
      const s = findItem(t.dataset.mabs);
      t.classList.toggle('bad', v == null);
      if (v != null && s) {
        s.M = (s.M < 0 ? -1 : 1) * Math.abs(v);
        if (done) {
          commit();
        } else {
          refresh('live');
        }
      } else if (done) {
        rejected();
      }
      return;
    }
    if (t.dataset.toggle) {
      if (done) {
        const s = findItem(t.dataset.toggle);
        s.off = !t.checked;
        commit();
      }
      return;
    }
    if (t.dataset.cf) {
      const [c, k] = t.dataset.cf.split('|');
      const v = calc(t.value.trim());
      t.classList.toggle('bad', v == null);
      if (v != null) {
        app.m.combos.find((q) => q.id === c).f[k] = v;
        if (done) {
          commit();
        } else {
          refresh('live');
        }
      } else if (done) {
        rejected();
      }
      return;
    }
    if (!p) {
      return;
    }
    const V = p.startsWith('v.');
    if (t.type === 'checkbox') {
      if (done) {
        setPath(p, t.checked);
        if (V) {
          persist();
          drawStage();
          drawViewbar();
          drawPanel();
        } else {
          commit();
        }
      }
      return;
    }
    if (t.tagName === 'SELECT') {
      if (done) {
        setPath(p, t.value);
        const [o, k] = resolvePath(p);
        if (k === 'type') {
          applyTypeDefaults(o);
        }
        if (k === 'method') {
          const note = applyMethodCombos(app.m);
          if (note) {
            toast(note);
          }
        }
        commit();
      }
      return;
    }
    if (t.dataset.k === 'text') {
      if (done) {
        setPath(p, t.value);
        commit();
      }
      return;
    }
    const v = parse(t.value, t.dataset.k);
    const bad =
      v == null || (t.dataset.min != null && v < +t.dataset.min) || ('above0' in t.dataset && !(v > 0));
    t.classList.toggle('bad', bad);
    if (bad) {
      if (done) {
        rejected();
      }
      return;
    }
    if (p === 'm.L' && !done) {
      return;
    }
    if (done) {
      let note = '';
      const [o] = resolvePath(p);
      editModel(() => (note = setPath(p, v)), o?.id);
      if (note) {
        toast(note);
      }
    } else {
      setPath(p, v);
      refresh('live');
    }
  };
  document.addEventListener('input', (e: any) => field(e, false));
  document.addEventListener('change', (e: any) => {
    const t = e.target;
    if (t.id === 'f-snap') {
      app.v.snap = +t.value;
      persist();
      return;
    }
    if (t.id === 'f-cmb' || t.dataset.combo) {
      app.combo = t.dataset.combo || t.value;
      persist();
      refresh();
      return;
    }
    if (t.dataset.cname) {
      app.m.combos.find((c) => c.id === t.dataset.cname).name = t.value || 'Combination';
      commit();
      return;
    }
    if (t.dataset.ckind) {
      app.m.combos.find((c) => c.id === t.dataset.ckind).kind = t.value;
      commit();
      return;
    }
    if (t.dataset.mat) {
      const s = app.m.segs.find((q) => q.id === t.dataset.mat);
      const i = +t.value;
      if (i >= 0) {
        editModel((m) => {
          const had = m.mats.find((q) => q.name === MATERIALS[i].name);
          if (had) {
            s.mat = had.id;
          } else {
            const n = {
              ...MATERIALS[i],
              id: newId('m'),
            };
            m.mats.push(n);
            s.mat = n.id;
          }
        });
      }
      return;
    }
    field(e, true);
  });
  document.addEventListener('keydown', (e: any) => {
    const inF = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox';
    const c = e.ctrlKey || e.metaKey;
    const open = document.querySelector('dialog[open]');
    if (inF && e.key === 'Enter' && e.target.dataset.b) {
      e.target.blur();
      return;
    }
    if (open) {
      return;
    }
    if (c && e.key.toLowerCase() === 's') {
      e.preventDefault();
      fileActions.save();
      return;
    }
    if (c && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      fileActions.open();
      return;
    }
    if (inF) {
      return;
    }
    if (c && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo(e.shiftKey ? 1 : -1);
    } else if (c && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      undo(1);
    } else if (e.key === 'Escape') {
      armTool(null);
      if (app.sel) {
        app.sel = null;
        drawRail();
        drawStage();
        drawSheet();
      }
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && app.sel && findItem(app.sel)) {
      e.preventDefault();
      deleteItem(app.sel);
    } else if (/^Arrow(Left|Right)$/.test(e.key) && !e.target.closest('[role=tablist]')) {
      const s = app.sel && findItem(app.sel);
      const st = (e.key === 'ArrowRight' ? 1 : -1) * (app.v.snap || app.m.L / 100) * (e.shiftKey ? 10 : 1);
      if (s) {
        e.preventDefault();
        editModel((m) => {
          const q = clamp(st, -s.x, m.L - (s.x2 ?? s.x));
          s.x += q;
          if (s.x2 != null) {
            s.x2 += q;
          }
        });
      }
    }
  });
  $('dimform').onsubmit = (e: any) => {
    e.preventDefault();
    closeDim(true);
  };
  $('dim-in').onblur = () => closeDim(true);
  $('dim-in').onkeydown = (e: any) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeDim(false);
    }
  };
  document.addEventListener('click', (e: any) => {
    const b = e.target.closest('button');
    if (!b) {
      return;
    }
    const d = b.dataset;
    const m = app.m;
    if (d.sel) {
      app.sel = app.sel === d.sel ? null : d.sel;
      drawRail();
      drawStage();
      drawSheet();
    } else if (d.del) {
      deleteItem(d.del);
    } else if (d.dup) {
      const s = findItem(d.dup);
      const n = {
        ...clone(s),
        id: newId('d'),
      };
      const w = (n.x2 ?? n.x) - n.x;
      n.x = Math.min(m.L - w, n.x + m.L * 0.1);
      if (n.x2 != null) {
        n.x2 = n.x + w;
      }
      editModel((q) => (q.sups.includes(s) ? q.sups : q.loads).push(n));
      selectItem(n.id);
    } else if (d.dir) {
      editModel(() => {
        const s = findItem(app.sel);
        s.M = +d.dir * Math.abs(s.M);
      });
    } else if (d.pick) {
      openStudio(d.pick, 'sec');
    } else if (d.pick2) {
      openStudio(d.pick2, 'sec2');
    } else if (d.untaper) {
      editModel(() => {
        m.segs.find((s) => s.id === d.untaper).sec2 = null;
      });
    } else if (d.split) {
      editModel(() => {
        splitSegment(m, d.split, app.cut);
        app.sel = d.split;
      });
    } else if (d.delseg) {
      editModel(() => {
        const i = m.segs.findIndex((s) => s.id === d.delseg);
        m.segs.splice(i, 1);
        app.sel = null;
      });
    } else if ('addc' in d) {
      editModel(() =>
        m.combos.push(
          m.combos.length === 1 && m.combos[0].kind === 'both'
            ? {
                id: newId('c'),
                name: '1.5 (Dead + Live)',
                kind: 'strength',
                f: {
                  D: 1.5,
                  L: 1.5,
                  W: 0,
                  E: 0,
                  O: 1.5,
                },
              }
            : {
                id: newId('c'),
                name: 'Combination ' + (m.combos.length + 1),
                kind: 'both',
                f: {
                  D: 1,
                  L: 1,
                  W: 1,
                  E: 0,
                  O: 1,
                },
              },
        ),
      );
    } else if (d.cdel) {
      editModel(() => {
        m.combos = m.combos.filter((c) => c.id !== d.cdel);
      });
    } else if (d.field) {
      app.v.field = d.field;
      persist();
      drawStage();
      drawViewbar();
    } else if (d.tab) {
      goToTab(d.tab);
    } else if (d.go) {
      goToTab(d.go);
      toTabs();
    } else if (d.cutat) {
      app.cut = +d.cutat;
      drawStage();
      drawPanel(true);
    } else if (d.fix === 'include') {
      editModel(() => {
        for (const c of ignoredCases(m)) {
          for (const q of m.combos) {
            q.f[c] = q.f.D || 1;
          }
        }
      });
    } else if (d.fix === 'shear') {
      editModel(() => {
        m.opts.shear = true;
      });
    } else if (d.fix) {
      goToTab('checks');
      const q = $('finder');
      if (q) {
        $('work').scrollTop += q.getBoundingClientRect().top - $('work').getBoundingClientRect().top - 56;
      }
    }
  });
  $('tabs').addEventListener('keydown', (e: any) => {
    if (!/^Arrow(Left|Right)$/.test(e.key)) {
      return;
    }
    const i = TABS.findIndex((t) => t[0] === app.tab);
    const n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length][0];
    goToTab(n);
    $('t-' + n).focus();
  });
  // drag a label sideways to change its value
  document.addEventListener('pointerdown', (e: any) => {
    const s = e.target.closest('[data-scrub]');
    if (!s || s.classList.contains('no')) {
      return;
    }
    const inp = $(s.dataset.scrub);
    if (!inp || (!inp.dataset.k && !inp.dataset.mabs)) {
      return;
    }
    const k = inp.dataset.k || 'moment';
    const v0 = toUnit(parse(inp.value, k) ?? 0, k);
    const x0 = e.clientX;
    const st = 10 ** Math.floor(Math.log10(Math.max(Math.abs(v0), k === 'len' ? 1 : 10)) - 1.3);
    const dec = Math.max(0, -Math.floor(Math.log10(st) + 1e-9));
    let mv = false;
    const f = (q) => {
      const d = q.clientX - x0;
      if (!mv && Math.abs(d) < 5) {
        return;
      }
      mv = true;
      q.preventDefault();
      inp.value = (Math.round((v0 + Math.round(d / 4) * st) / st) * st).toFixed(dec);
      inp.dispatchEvent(
        new Event('input', {
          bubbles: true,
        }),
      );
    };
    const u = () => {
      removeEventListener('pointermove', f);
      removeEventListener('pointerup', u);
      if (mv) {
        inp.dispatchEvent(
          new Event('change', {
            bubbles: true,
          }),
        );
        addEventListener(
          'click',
          (c: any) => {
            c.preventDefault();
            c.stopPropagation();
          },
          {
            capture: true,
            once: true,
          },
        );
      }
    };
    addEventListener('pointermove', f);
    addEventListener('pointerup', u);
  });
  let rz = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => {
      drawStage();
      drawPanel(true);
      drawSheet();
    });
  }).observe($('stage'));
  addEventListener('hashchange', () => goToTab(location.hash.slice(1), false));
}

function deleteItem(id) {
  editModel((m) => {
    m.sups = m.sups.filter((s) => s.id !== id);
    m.loads = m.loads.filter((l) => l.id !== id);
    app.sel = null;
  });
}
