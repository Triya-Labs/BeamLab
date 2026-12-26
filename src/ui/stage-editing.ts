import { setSpan, tidyModel } from '../engine/edit';
import { fmt, num, toInput } from '../engine/format';
import { isPoint } from '../engine/model';
import { parse } from '../engine/parse';
import type { SupportType } from '../engine/types';
import { sys, unit, unitFactor } from '../engine/units';
import { clamp, newId } from '../engine/util';
import { $ } from './dom';
import { commit, editModel } from './history';
import { drawRail, drawSheet } from './rail';
import { refresh } from './refresh';
import { drawStage, geometry } from './stage';
import { app, findItem } from './state';
import { drawPanel } from './tabs';

/* ---------- pointer editing ---------- */
function snapX(x: number, self?: string) {
  const m = app.m;
  const px = (geometry.W - 2 * geometry.ml) / m.L;
  const keys = [
    0,
    m.L,
    m.L / 2,
    ...m.sups.filter((s) => s.id !== self).flatMap((s) => (s.x2 != null ? [s.x, s.x2] : [s.x])),
    ...m.loads.filter((l) => l.id !== self).flatMap((l) => (l.x2 != null ? [l.x, l.x2] : [l.x])),
    ...m.segs.filter((s) => s.id !== self).map((s) => s.to),
  ];
  let b = null;
  for (const k of keys) {
    if (Math.abs(k - x) * px < 7 && (b == null || Math.abs(k - x) < Math.abs(b - x))) {
      b = k;
    }
  }
  if (b != null) {
    return b;
  }
  let st = app.v.snap;
  if (!st) {
    const u = unitFactor('len');
    const q = m.L / u / 100;
    const e = 10 ** Math.floor(Math.log10(q));
    const f = q / e;
    st = (f <= 1.01 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e * u;
  }
  return clamp(Math.round(x / st) * st, 0, m.L);
}

const niceF = (v, k) => {
  const u = unitFactor(k);
  const a = v / u;
  const e = 10 ** (Math.floor(Math.log10(Math.abs(a) || 1)) - 1);
  return Math.round(a / e) * e * u;
};

function placeItem(tool: string, x: number, x2?: number) {
  const [c, k] = tool.split(':');
  const m = app.m;
  const F0 = sys === 'kip' || sys === 'lbf' ? 2 * 4448.22 : sys === 'kgf' ? 1000 * 9.80665 : 10000;
  const near = (l) => {
    const e = l.find((z) => z.type === 'point');
    return e ? e.F : F0;
  };
  let o;
  if (c === 'S') {
    if (k === 'found') {
      o = {
        id: newId('S'),
        type: k,
        x: x2 != null ? Math.min(x, x2) : 0,
        x2: x2 != null ? Math.max(x, x2) : m.L,
        kf: 10,
      };
    } else {
      const hit = m.sups.find((s) => isPoint(s) && k !== 'hinge' && Math.abs(s.x - x) < 1e-6 * m.L);
      if (hit) {
        editModel(() => {
          hit.type = k as SupportType;
          applyTypeDefaults(hit);
        });
        selectItem(hit.id);
        return;
      }
      o = {
        id: newId('S'),
        type: k,
        x,
      };
      applyTypeDefaults(o);
    }
    editModel((m) => m.sups.push(o), o.id);
  } else {
    const w0 = F0 / 1000 / (unit('len') === 'ft' ? 0.6096 : 1);
    const sp = spanAt(x);
    const a = x2 != null ? Math.min(x, x2) : sp[0];
    const b = x2 != null ? Math.max(x, x2) : sp[1];
    o = {
      id: newId('L'),
      case: 'D',
      ...{
        point: {
          type: 'point',
          x,
          F: near(m.loads),
          ang: 90,
        },
        incl: {
          type: 'point',
          x,
          F: near(m.loads),
          ang: 45,
        },
        dist: {
          type: 'dist',
          x: a,
          x2: b,
          w1: w0,
          w2: w0,
        },
        tri: {
          type: 'dist',
          x: a,
          x2: b,
          w1: 0,
          w2: w0,
        },
        moment: {
          type: 'moment',
          x,
          M: F0 * (unit('len') === 'ft' ? 1219.2 : 1000),
        },
        temp: {
          type: 'temp',
          x: a,
          x2: b,
          dT: 0,
          dG: 20,
        },
      }[k],
    };
    editModel((m) => m.loads.push(o));
  }
  selectItem(o.id);
}

export const applyTypeDefaults = (s) => {
  if (['spring', 'guide', 'hinge', 'found'].includes(s.type)) {
    delete s.dy;
    delete s.dr;
  }
  if (!['pin', 'roller', 'spring'].includes(s.type)) {
    delete s.oneWay;
  }
  if (s.type === 'spring') {
    s.ky = s.ky || 1000;
    s.kr = s.kr || 0;
  }
  if (s.type === 'semi') {
    s.kr = s.kr || 5e9;
  }
  if (s.type === 'found') {
    s.x2 = s.x2 ?? app.m.L;
    s.x = s.x2 > s.x ? s.x : 0;
    s.kf = s.kf || 10;
  } else {
    delete s.x2;
  }
};

function spanAt(x) {
  const p = [...new Set([0, ...app.m.sups.filter(isPoint).map((s) => s.x), app.m.L])].sort((a, b) => a - b);
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i] && p[i] - p[i - 1] > 1e-6 * app.m.L) {
      return [p[i - 1], p[i]];
    }
  }
  return [0, app.m.L];
}

export function armTool(t) {
  app.tool = app.tool === t ? null : t;
  document.querySelectorAll<HTMLElement>('.tl').forEach((b) => {
    b.classList.toggle('on', b.dataset.tool === app.tool);
    b.setAttribute('aria-pressed', String(b.dataset.tool === app.tool));
  });
  $('beam').classList.toggle('arm', !!app.tool);
  if (!app.tool) {
    $('tip').hidden = true;
  }
}

export function selectItem(id: string, force = false) {
  app.sel = app.sel === id && !force ? app.sel : id;
  if (app.sel && innerWidth > 1120) {
    drawRail();
    const r = document.querySelector('.row.on');
    const l = $('rail');
    if (r) {
      const a = r.getBoundingClientRect();
      const b = l.getBoundingClientRect();
      if (a.top < b.top) {
        l.scrollTop += a.top - b.top - 8;
      } else if (a.bottom > b.bottom) {
        l.scrollTop += Math.min(a.bottom - b.bottom + 8, a.top - b.top - 8);
      }
    }
  } else {
    drawRail();
  }
  drawStage();
  drawSheet();
}

const showTip = (x, y, t) => {
  const e = $('tip');
  e.hidden = false;
  e.textContent = t;
  const w = e.offsetWidth / 2;
  e.style.left = clamp(x, w + 4, geometry.W - w - 4) + 'px';
  e.style.top = y + 'px';
};

export function bindStage() {
  const sv = $('beam');
  let d = null;
  const P = (e) => {
    const r = sv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  sv.addEventListener('pointerdown', (e: any) => {
    if (e.button) {
      return;
    }
    const [px, py] = P(e);
    const t = e.target.closest('[data-id]');
    const cut = e.target.closest('[data-part=cut]');
    const dim = e.target.closest('.dim');
    if (app.tool) {
      const x = snapX(geometry.inv(px));
      d = {
        mode: 'place',
        x,
        px,
      };
      sv.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (dim) {
      openDim(dim);
      return;
    }
    if (t) {
      const sg = t.dataset.part === 'seg' && app.m.segs.find((q) => q.id === t.dataset.id);
      if (sg) {
        const i = app.m.segs.indexOf(sg);
        d = {
          mode: 'seg',
          s: sg,
          a: i ? app.m.segs[i - 1].to : 0,
          b: app.m.segs[i + 1].to,
        };
        sv.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
      const s = findItem(t.dataset.id);
      if (!s) {
        return;
      }
      d = {
        mode: 'item',
        s,
        part: t.dataset.part,
        px,
        py,
        o: {
          ...s,
        },
        ax: null,
        moved: false,
      };
      if (app.sel !== s.id) {
        app.sel = s.id;
        d.fresh = true;
      }
    } else if (cut || (py > geometry.yt0 - 26 && py < geometry.yb0 + 24)) {
      d = {
        mode: 'cut',
      };
    } else {
      if (app.sel) {
        app.sel = null;
        drawRail();
        drawStage();
        drawSheet();
      }
      return;
    }
    sv.setPointerCapture(e.pointerId);
    if (d.mode === 'cut') {
      moveCut(px);
    }
    e.preventDefault();
  });
  sv.addEventListener('pointermove', (e: any) => {
    const [px, py] = P(e);
    const x = geometry.inv(px);
    if (!d) {
      if (app.tool) {
        showTip(geometry.X(snapX(x)), geometry.yt0 - 22, 'x = ' + fmt(snapX(x), 'len'));
      }
      return;
    }
    if (d.mode === 'place') {
      const x2 = snapX(x);
      showTip(
        geometry.X(x2),
        geometry.yt0 - 22,
        Math.abs(px - d.px) > 8 && isSpreadTool(app.tool)
          ? `${num(Math.min(d.x, x2), 'len')} to ${fmt(Math.max(d.x, x2), 'len')}`
          : 'x = ' + fmt(x2, 'len'),
      );
      return;
    }
    if (d.mode === 'cut') {
      moveCut(px);
      return;
    }
    if (d.mode === 'seg') {
      const z = app.m.L * 0.01;
      d.s.to = clamp(snapX(x, d.s.id), d.a + z, d.b - z);
      d.moved = true;
      showTip(geometry.X(d.s.to), geometry.yt0 - 22, 'section changes at ' + fmt(d.s.to, 'len'));
      refresh('live');
      return;
    }
    const dx = px - d.px;
    const dy = py - d.py;
    const s = d.s;
    const o = d.o;
    if (!d.moved && Math.hypot(dx, dy) < 4) {
      return;
    }
    d.moved = true;
    if (!d.ax) {
      d.ax =
        Math.abs(dy) > Math.abs(dx) * 1.2 &&
        (d.part === 'tail' || ((d.part === 'x' || d.part === 'x2') && s.type === 'dist'))
          ? 'y'
          : 'x';
    }
    if (d.ax === 'y') {
      if (d.part === 'tail') {
        s.F = niceF(o.F * Math.max(0.02, 1 - dy / 60) || unitFactor('force'), 'force');
        showTip(px, py - 18, fmt(s.F, 'force'));
      } else {
        const k = d.part === 'x' ? 'w1' : 'w2';
        const ref = Math.max(Math.abs(o.w1), Math.abs(o.w2), unitFactor('dist'));
        s[k] = niceF(o[k] - (dy / 40) * ref, 'dist');
        if (Math.abs(s[k]) < ref * 0.02) {
          s[k] = 0;
        }
        showTip(px, py - 18, fmt(s[k], 'dist'));
      }
    } else if (d.part === 'x2') {
      s.x2 = Math.max(s.x + app.m.L * 0.005, snapX(x, s.id));
    } else if (d.part === 'x' && s.x2 != null) {
      s.x = Math.min(s.x2 - app.m.L * 0.005, snapX(x, s.id));
    } else {
      const L = app.m.L;
      const raw = o.x + (dx / (geometry.W - 2 * geometry.ml)) * L;
      if (s.x2 != null) {
        const w = o.x2 - o.x;
        s.x = clamp(snapX(raw, s.id), 0, L - w);
        s.x2 = s.x + w;
      } else {
        s.x = snapX(raw, s.id);
      }
    }
    if (d.ax === 'x') {
      showTip(
        geometry.X(d.part === 'x2' ? s.x2 : s.x),
        geometry.yt0 - 22,
        s.x2 != null && d.part === 'body'
          ? `${num(s.x, 'len')} to ${fmt(s.x2, 'len')}`
          : 'x = ' + fmt(d.part === 'x2' ? s.x2 : s.x, 'len'),
      );
    }
    refresh('live');
  });
  const up = (e) => {
    if (!d) {
      return;
    }
    const q = d;
    d = null;
    $('tip').hidden = true;
    if (q.mode === 'place') {
      if (e.type === 'pointercancel') {
        return;
      }
      const [px] = P(e);
      const x2 = snapX(geometry.inv(px));
      const t = app.tool;
      const keep = e.shiftKey;
      armTool(null);
      placeItem(
        t,
        isSpreadTool(t) ? q.x : x2,
        isSpreadTool(t) && Math.abs(px - q.px) > 8 && x2 !== q.x ? x2 : null,
      );
      if (keep) {
        armTool(t);
      }
      return;
    }
    if (q.mode === 'item') {
      if (q.moved) {
        tidyModel(app.m, q.s.id);
        commit();
      } else if (q.fresh) {
        selectItem(app.sel, true);
      }
      if (q.fresh && q.moved) {
        selectItem(app.sel, true);
      }
    }
    if (q.mode === 'seg') {
      if (q.moved) {
        commit();
      } else {
        app.sel = q.s.id;
        drawRail();
      }
    }
    if (q.mode === 'cut') {
      if (app.tab !== 'diagrams') {
        drawPanel(true);
      }
    }
  };
  sv.addEventListener('pointerup', up);
  sv.addEventListener('pointercancel', up);
  sv.addEventListener('pointerleave', () => {
    if (!d) {
      $('tip').hidden = true;
    }
  });
  sv.addEventListener('keydown', (e: any) => {
    const q = e.target.closest('.dim');
    if (q && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openDim(q);
    }
  });
  // press on a tool and drag straight onto the beam
  $('tools').addEventListener('pointerdown', (e: any) => {
    const b = e.target.closest('.tl');
    if (!b || e.pointerType === 'touch') {
      return;
    }
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    let out = false;
    const was = app.tool === b.dataset.tool;
    if (!was) {
      armTool(b.dataset.tool);
    }
    const mv = (q) => {
      if (Math.hypot(q.clientX - sx, q.clientY - sy) > 10) {
        out = true;
      }
      const r = sv.getBoundingClientRect();
      if (out && q.clientY > r.top && q.clientY < r.bottom) {
        const x = snapX(geometry.inv(q.clientX - r.left));
        showTip(geometry.X(x), geometry.yt0 - 22, 'x = ' + fmt(x, 'len'));
      }
    };
    const dn = (q) => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', dn);
      const r = sv.getBoundingClientRect();
      if (out && q.clientY > r.top && q.clientY < r.bottom && q.clientX > r.left && q.clientX < r.right) {
        const t = app.tool;
        const x = snapX(geometry.inv(q.clientX - r.left));
        armTool(null);
        if (t) {
          placeItem(t, x);
        }
      } else if (out || was) {
        armTool(null);
      }
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', dn);
  });
  $('tools').addEventListener('click', (e: any) => {
    const b = e.target.closest('.tl');
    if (b && (e.detail === 0 || e.pointerType === 'touch')) {
      armTool(b.dataset.tool);
    }
  });
}

const isSpreadTool = (t) => t && /dist|tri|temp|found/.test(t);

/** Moves the cut to a pointer position, with snapping. */
export const moveCut = (px: number) => setCut(snapX(geometry.inv(px)));

/** Moves the cut to exactly x. */
export function setCut(x: number) {
  app.cut = clamp(x, 0, app.m.L);
  drawStage();
  if (['diagrams', 'section-cut', 'moving'].includes(app.tab)) {
    drawPanel(true);
  }
}

let dimRef = null;

function openDim(el) {
  const a = +el.dataset.a;
  const b = +el.dataset.b;
  const f = $('dimform');
  dimRef = [a, b];
  f.hidden = false;
  f.style.left = (geometry.X(a) + geometry.X(b)) / 2 + 'px';
  f.style.top = geometry.dimY - 6 + 'px';
  $('dim-in').value = toInput(b - a, 'len');
  setTimeout(() => $('dim-in').select());
}

export function closeDim(ok) {
  const f = $('dimform');
  if (f.hidden) {
    return;
  }
  f.hidden = true;
  if (ok) {
    const v = parse($('dim-in').value, 'len');
    if (v > 0 && Math.abs(v - (dimRef[1] - dimRef[0])) > 1e-6) {
      editModel((m) => setSpan(m, dimRef[0], dimRef[1], v));
    }
  }
}
