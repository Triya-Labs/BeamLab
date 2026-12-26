/* Section studio: catalogue, standard shapes, free drawing with live properties. */

import { fmt, num, toInput } from '../../engine/format';
import { parse } from '../../engine/parse';
import { bounds, scan } from '../../engine/section/geometry';
import { circlePrim, rectPrim } from '../../engine/section/shapes';
import { unit } from '../../engine/units';
import { clamp } from '../../engine/util';
import { SvgG, UI } from '../../render/svg';
import { $ } from '../dom';
import { html } from '../html';
import { drawProperties } from './properties';
import { drawing, studio } from './state';

/* ---------- free drawing ---------- */
const clonePrims = (p) =>
  p.map((q) => ({
    ...q,
    p: q.p && q.p.map((v) => v.slice()),
  }));

export function loadDraw(p) {
  drawing.prims = clonePrims(p);
  if (drawing.prims.length) {
    const b = bounds(drawing.prims);
    const cx = (b.x0 + b.x1) / 2;
    const cy = b.y0;
    for (const q of drawing.prims) {
      if (q.t === 'circ') {
        q.x -= cx;
        q.y -= cy;
      } else {
        for (const v of q.p) {
          v[0] -= cx;
          v[1] -= cy;
        }
      }
    }
  }
  drawing.hist = [];
  drawing.fut = [];
  drawing.sel = -1;
  drawing.vx = -1;
  drawing.view = null;
  drawing.draft = null;
  drawing.tool = drawing.prims.length ? 'move' : 'poly';
  const b = drawing.prims.length ? bounds(drawing.prims) : null;
  const H = b ? Math.max(b.y1 - b.y0, b.x1 - b.x0) : 200;
  drawing.grid = H > 1500 ? 50 : H > 500 ? 20 : H > 120 ? 10 : H > 40 ? 5 : 1;
}

const snapToGrid = (v) => Math.round(v / drawing.grid) * drawing.grid;

function markHistory() {
  drawing.hist.push(JSON.stringify(drawing.prims));
  if (drawing.hist.length > 80) {
    drawing.hist.shift();
  }
  drawing.fut = [];
}

const fitView = () => {
  const b = drawing.prims.length
    ? bounds(drawing.prims)
    : {
        x0: -100,
        x1: 100,
        y0: 0,
        y1: 200,
      };
  const r = $('pad').getBoundingClientRect();
  const W = r.width || 700;
  const H = r.height || 420;
  const s = Math.min((W - 120) / Math.max(1, b.x1 - b.x0), (H - 100) / Math.max(1, b.y1 - b.y0));
  drawing.view = {
    s,
    x: W / 2 - ((b.x0 + b.x1) / 2) * s,
    y: H / 2 + ((b.y0 + b.y1) / 2) * s,
  };
};

export function drawDrawingPanel() {
  $('dr-l').innerHTML = html`<div class="bar" style="padding:0 0 10px;gap:6px 10px">
      <div class="seg" id="dr-t">
        ${[
          ['move', 'Select'],
          ['poly', 'Outline'],
          ['rect', 'Rectangle'],
          ['circ', 'Circle'],
        ]
          .map(([k, t]) => html`<button data-t="${k}">${t}</button>`)
          .join('')}
      </div>
      <label class="chk"><input type="checkbox" id="dr-h" ${drawing.hole ? ' checked' : ''} />As a hole</label
      ><label class="chk"
        >Grid
        <select id="dr-g" style="height:32px;width:auto">
          ${(unit('dim') === 'in'
            ? [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2].map((i) => i * 25.4)
            : [1, 2, 5, 10, 20, 50]
          )
            .concat([drawing.grid])
            .filter((v, i, a) => a.findIndex((q) => Math.abs(q - v) < 1e-9) === i)
            .sort((a, b) => a - b)
            .map(
              (v) =>
                html`<option value="${v}" ${Math.abs(v - drawing.grid) < 1e-9 ? ' selected' : ''}>
                  ${fmt(v, 'dim', 3)}
                </option>`,
            )
            .join('')}
        </select></label
      ><span class="grow"></span><button class="ghost" id="dr-u">Undo</button
      ><button class="ghost" id="dr-f">Fit</button><button class="ghost" id="dr-m">Mirror</button
      ><button class="ghost" id="dr-c">Clear</button><button class="line" id="dr-i">Import DXF</button>
    </div>
    <svg id="pad" tabindex="0" aria-label="Drawing area"></svg>
    <p class="help" id="dr-hint"></p>
    <div id="dr-n"></div>`;
  $('dr-t').onclick = (e: any) => {
    const b = e.target.closest('[data-t]');
    if (b) {
      drawing.tool = b.dataset.t;
      drawing.draft = null;
      if (drawing.tool !== 'move') {
        drawing.sel = -1;
        drawing.vx = -1;
      }
      drawPad();
    }
  };
  $('dr-h').onchange = (e: any) => {
    drawing.hole = e.target.checked;
    if (drawing.sel >= 0) {
      markHistory();
      drawing.prims[drawing.sel].hole = drawing.hole;
      updateDrawing();
    }
  };
  $('dr-g').onchange = (e: any) => {
    drawing.grid = +e.target.value;
    drawPad();
  };
  $('dr-u').onclick = () => {
    if (drawing.draft && drawing.draft.p && drawing.draft.p.length) {
      drawing.draft.p.pop();
      drawPad();
      return;
    }
    if (drawing.hist.length) {
      drawing.fut.push(JSON.stringify(drawing.prims));
      drawing.prims = JSON.parse(drawing.hist.pop());
      drawing.sel = -1;
      updateDrawing();
    }
  };
  $('dr-f').onclick = () => {
    fitView();
    drawPad();
  };
  $('dr-c').onclick = () => {
    if (drawing.prims.length) {
      markHistory();
      drawing.prims = [];
      drawing.sel = -1;
      drawing.tool = 'poly';
      updateDrawing();
    }
  };
  $('dr-i').onclick = () => $('file').click();
  $('dr-m').onclick = () => {
    if (!drawing.prims.length) {
      return;
    }
    markHistory();
    const f = (q) =>
      q.t === 'circ'
        ? {
            ...q,
            x: -q.x,
          }
        : {
            ...q,
            p: q.p.map((v) => [-v[0], v[1]]).reverse(),
          };
    const src = drawing.sel >= 0 ? [drawing.prims[drawing.sel]] : drawing.prims;
    drawing.prims.push(...src.map(f));
    updateDrawing();
  };
  bindPad();
  requestAnimationFrame(() => {
    fitView();
    drawPad();
  });
}

function updateDrawing() {
  studio.sec.prims = drawing.prims;
  drawPad();
  drawProperties();
}

const HINTS = {
  move: 'Drag a shape or a corner. Click a grey dot to add a corner. Scroll to zoom, drag empty space to pan.',
  poly: 'Click corner by corner. Click the first corner again, or double-click, to close the outline.',
  rect: 'Drag from one corner to the opposite one.',
  circ: 'Drag outward from the centre.',
};

function drawPad() {
  const el = $('pad');
  if (!el) {
    return;
  }
  if (!drawing.view) {
    fitView();
  }
  const { s, x: ox, y: oy } = drawing.view;
  const X = (v) => ox + v * s;
  const Y = (v) => oy - v * s;
  const g = new SvgG();
  const r = el.getBoundingClientRect();
  const W = r.width;
  const H = r.height;
  for (const b of $('dr-t').children) {
    b.classList.toggle('on', b.dataset.t === drawing.tool);
  }
  $('dr-hint').textContent = HINTS[drawing.tool];
  let st = drawing.grid;
  while (st * s < 9) {
    st *= 5;
  }
  for (let x = Math.ceil(-ox / s / st) * st; X(x) < W; x += st) {
    g.line(X(x), 0, X(x), H, {
      s: UI.line,
      w: Math.round(x / st) % 5 ? 0.5 : 1,
    });
  }
  for (let y = Math.ceil((oy - H) / s / st) * st; Y(y) > 0; y += st) {
    g.line(0, Y(y), W, Y(y), {
      s: UI.line,
      w: Math.round(y / st) % 5 ? 0.5 : 1,
    });
  }
  const path = (q) =>
    q.t === 'circ'
      ? `M${X(q.x) - q.r * s} ${Y(q.y)}a${q.r * s} ${q.r * s} 0 1 0 ${2 * q.r * s} 0a${q.r * s} ${q.r * s} 0 1 0 ${-2 * q.r * s} 0Z`
      : 'M' + q.p.map((v) => X(v[0]) + ' ' + Y(v[1])).join('L') + 'Z';
  drawing.prims.forEach((q, i) => {
    if (!q.hole) {
      g.raw(
        `<path d="${path(q)}" data-p="${i}" fill="var(--steel)" stroke="${i === drawing.sel ? 'var(--ink)' : 'var(--mute)'}" stroke-width="${i === drawing.sel ? 2.4 : 1.4}" style="cursor:move"/>`,
      );
    }
  });
  drawing.prims.forEach((q, i) => {
    if (q.hole) {
      g.raw(
        `<path d="${path(q)}" data-p="${i}" fill="var(--soft)" stroke="${i === drawing.sel ? 'var(--ink)' : 'var(--mute)'}" stroke-width="${i === drawing.sel ? 2.4 : 1.4}" stroke-dasharray="5 3" style="cursor:move"/>`,
      );
    }
  });
  const p = drawing.prims.some((q) => !q.hole) ? scan(drawing.prims) : null;
  if (p) {
    g.line(X(p.B.x0) - 16, Y(p.yc), X(p.B.x1) + 16, Y(p.yc), {
      s: UI.M,
      w: 1.1,
      d: '7 3 1.5 3',
    });
    g.line(X(p.xc), Y(p.B.y1) - 14, X(p.xc), Y(p.B.y0) + 14, {
      s: UI.M,
      w: 1.1,
      d: '7 3 1.5 3',
    });
    g.circle(X(p.xc), Y(p.yc), 3.4, {
      f: UI.M,
    });
    g.text(X((p.B.x0 + p.B.x1) / 2), Y(p.B.y0) + 32, fmt(p.w, 'dim'), {
      a: 'middle',
      f: UI.mute,
    });
    g.text(X(p.B.x0) - 24, Y((p.B.y0 + p.B.y1) / 2), fmt(p.h, 'dim'), {
      a: 'middle',
      f: UI.mute,
      rot: -90,
    });
  }
  const q = drawing.prims[drawing.sel];
  if (q && drawing.tool === 'move') {
    if (q.t === 'circ') {
      g.raw(`<circle class="vx" data-v="r" cx="${X(q.x + q.r)}" cy="${Y(q.y)}" r="6"/>`);
    } else {
      q.p.forEach((v, i) => {
        const n = q.p[(i + 1) % q.p.length];
        if (Math.hypot(n[0] - v[0], n[1] - v[1]) * s > 26) {
          g.raw(
            `<circle class="mid" data-e="${i}" cx="${X((v[0] + n[0]) / 2)}" cy="${Y((v[1] + n[1]) / 2)}" r="4.5"/>`,
          );
        }
      });
      q.p.forEach((v, i) =>
        g.raw(
          `<circle class="vx${i === drawing.vx ? ' on' : ''}" data-v="${i}" cx="${X(v[0])}" cy="${Y(v[1])}" r="6"/>`,
        ),
      );
    }
  }
  const d = drawing.draft;
  if (d) {
    if (d.k === 'poly') {
      const pts = [...d.p, ...(d.c ? [d.c] : [])].map((v) => [X(v[0]), Y(v[1])]);
      g.poly(pts, {
        s: UI.ink,
        w: 2,
        d: drawing.hole ? '5 3' : '',
      });
      d.p.forEach((v, i) =>
        g.circle(X(v[0]), Y(v[1]), i ? 3.5 : 6, {
          f: i ? UI.ink : 'var(--hot)',
          s: UI.ink,
          w: 1.4,
        }),
      );
      if (d.c && d.p.length) {
        const a = d.p[d.p.length - 1];
        g.text(
          X(d.c[0]) + 12,
          Y(d.c[1]) - 10,
          `${num(Math.abs(d.c[0] - a[0]), 'dim')} × ${fmt(Math.abs(d.c[1] - a[1]), 'dim')}`,
          {
            b: 1,
            halo: 1,
          },
        );
      }
    } else if (d.k === 'rect') {
      g.rect(
        X(Math.min(d.a[0], d.c[0])),
        Y(Math.max(d.a[1], d.c[1])),
        Math.abs(d.c[0] - d.a[0]) * s,
        Math.abs(d.c[1] - d.a[1]) * s,
        {
          s: UI.ink,
          w: 2,
          f: 'var(--hot)',
          o: 0.4,
        },
      );
      g.text(
        X(d.c[0]) + 12,
        Y(d.c[1]) - 10,
        `${num(Math.abs(d.c[0] - d.a[0]), 'dim')} × ${fmt(Math.abs(d.c[1] - d.a[1]), 'dim')}`,
        {
          b: 1,
          halo: 1,
        },
      );
    } else {
      const R = Math.hypot(d.c[0] - d.a[0], d.c[1] - d.a[1]);
      g.circle(X(d.a[0]), Y(d.a[1]), R * s, {
        s: UI.ink,
        w: 2,
      });
      g.text(X(d.c[0]) + 12, Y(d.c[1]) - 10, `Ø ${fmt(2 * R, 'dim')}`, {
        b: 1,
        halo: 1,
      });
    }
  }
  el.innerHTML = String(g);
  drawCorners();
}

function drawCorners() {
  const el = $('dr-n');
  const q = drawing.prims[drawing.sel];
  if (el.contains(document.activeElement)) {
    return;
  }
  if (!q) {
    el.innerHTML = drawing.prims.length
      ? ''
      : '<p class="help">You can also start from a catalogue or standard shape: select it, then come back to this tab to edit its outline.</p>';
    return;
  }
  $('dr-h').checked = !!q.hole;
  const f = (id, v) =>
    `<input data-n="${id}" value="${toInput(v, 'dim')}" inputmode="decimal" style="height:32px" aria-label="${id}">`;
  el.innerHTML = html`<div class="bar" style="padding:4px 0">
      <h3>${q.hole ? 'Hole' : 'Solid'}, ${q.t === 'circ' ? 'circle' : q.p.length + ' corners'}</h3>
      <button class="line" id="dn-dup">Duplicate</button><button class="line" id="dn-del">Delete</button>
    </div>
    ${
      q.t === 'circ'
        ? html`<table class="t" style="max-width:420px">
            <thead>
              <tr>
                <th>Centre x</th>
                <th>Centre y</th>
                <th>Radius</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>${f('x', q.x)}</td>
                <td>${f('y', q.y)}</td>
                <td>${f('r', q.r)}</td>
              </tr>
            </tbody>
          </table>`
        : html`<div class="scroll" style="max-height:170px;overflow:auto">
            <table class="t" style="max-width:380px">
              <thead>
                <tr>
                  <th>Corner</th>
                  <th>x, ${unit('dim')}</th>
                  <th>y, ${unit('dim')}</th>
                </tr>
              </thead>
              <tbody>
                ${q.p
                  .map(
                    (v, i) =>
                      html`<tr>
                        <td>${i + 1}</td>
                        <td>${f(i + '|0', v[0])}</td>
                        <td>${f(i + '|1', v[1])}</td>
                      </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
    }`;
  $('dn-del').onclick = () => {
    markHistory();
    drawing.prims.splice(drawing.sel, 1);
    drawing.sel = -1;
    updateDrawing();
  };
  $('dn-dup').onclick = () => {
    markHistory();
    const c = clonePrims([q])[0];
    const o = drawing.grid * 2;
    if (c.t === 'circ') {
      c.x += o;
      c.y += o;
    } else {
      c.p.forEach((v) => {
        v[0] += o;
        v[1] += o;
      });
    }
    drawing.prims.push(c);
    drawing.sel = drawing.prims.length - 1;
    updateDrawing();
  };
  el.onchange = (e: any) => {
    const k = e.target.dataset.n;
    if (!k) {
      return;
    }
    const v = parse(e.target.value, 'dim');
    if (v == null || (k === 'r' && v <= 0)) {
      e.target.classList.add('bad');
      return;
    }
    markHistory();
    if (k.includes('|')) {
      const [i, j] = k.split('|');
      q.p[+i][+j] = v;
    } else {
      q[k] = v;
    }
    e.target.blur();
    updateDrawing();
  };
}

function bindPad() {
  const el = $('pad');
  let d = null;
  const raw = (e) => {
    const r = el.getBoundingClientRect();
    return [
      (e.clientX - r.left - drawing.view.x) / drawing.view.s,
      (drawing.view.y - (e.clientY - r.top)) / drawing.view.s,
    ];
  };
  const sn = (e) => raw(e).map(snapToGrid);
  const close = () => {
    const p = drawing.draft.p.filter((v, i, a) => !i || v[0] !== a[i - 1][0] || v[1] !== a[i - 1][1]);
    drawing.draft = null;
    if (p.length >= 3) {
      markHistory();
      drawing.prims.push({
        t: 'poly',
        p,
        hole: drawing.hole,
      });
      drawing.sel = drawing.prims.length - 1;
      drawing.tool = 'move';
    }
    updateDrawing();
  };
  el.onpointerdown = (e: any) => {
    if (e.button > 1) {
      return;
    }
    el.setPointerCapture(e.pointerId);
    el.focus({
      preventScroll: true,
    });
    const c = sn(e);
    const t = e.target;
    if (drawing.tool === 'poly') {
      if (!drawing.draft) {
        drawing.draft = {
          k: 'poly',
          p: [],
          c: null,
        };
      }
      const p = drawing.draft.p;
      if (p.length > 2 && Math.hypot(p[0][0] - raw(e)[0], p[0][1] - raw(e)[1]) * drawing.view.s < 11) {
        close();
        return;
      }
      p.push(c);
      drawing.draft.c = c;
      drawPad();
      return;
    }
    if (drawing.tool === 'rect' || drawing.tool === 'circ') {
      drawing.draft = {
        k: drawing.tool,
        a: c,
        c,
      };
      d = {
        m: 'new',
      };
      return;
    }
    const v = t.dataset;
    if (v.v != null) {
      markHistory();
      d = {
        m: 'v',
        i: v.v,
      };
      drawing.vx = v.v === 'r' ? -1 : +v.v;
    } else if (v.e != null) {
      markHistory();
      const q = drawing.prims[drawing.sel];
      const i = +v.e;
      q.p.splice(i + 1, 0, c);
      drawing.vx = i + 1;
      d = {
        m: 'v',
        i: i + 1,
      };
    } else if (v.p != null) {
      drawing.sel = +v.p;
      drawing.vx = -1;
      d = {
        m: 's',
        a: raw(e),
        o: clonePrims([drawing.prims[drawing.sel]])[0],
        f: 0,
      };
    } else {
      drawing.sel = -1;
      d = {
        m: 'pan',
        x: e.clientX,
        y: e.clientY,
        v: {
          ...drawing.view,
        },
      };
    }
    drawPad();
  };
  el.onpointermove = (e: any) => {
    if (drawing.tool === 'poly' && drawing.draft && !d) {
      drawing.draft.c = sn(e);
      drawPad();
      return;
    }
    if (!d) {
      return;
    }
    const c = sn(e);
    const q = drawing.prims[drawing.sel];
    if (d.m === 'new') {
      drawing.draft.c = c;
      drawPad();
      return;
    }
    if (d.m === 'pan') {
      drawing.view = {
        ...d.v,
        x: d.v.x + e.clientX - d.x,
        y: d.v.y + e.clientY - d.y,
      };
      drawPad();
      return;
    }
    if (d.m === 'v') {
      if (d.i === 'r') {
        q.r = Math.max(drawing.grid / 2, snapToGrid(Math.hypot(raw(e)[0] - q.x, raw(e)[1] - q.y)));
      } else {
        q.p[+d.i] = c;
      }
      updateDrawing();
      return;
    }
    const r = raw(e);
    const dx = snapToGrid(r[0] - d.a[0]);
    const dy = snapToGrid(r[1] - d.a[1]);
    if (!dx && !dy && !d.f) {
      return;
    }
    if (!d.f) {
      markHistory();
      d.f = 1;
    }
    if (q.t === 'circ') {
      q.x = d.o.x + dx;
      q.y = d.o.y + dy;
    } else {
      q.p = d.o.p.map((v) => [v[0] + dx, v[1] + dy]);
    }
    updateDrawing();
  };
  el.onpointerup = () => {
    if (d && d.m === 'new') {
      const { k, a, c } = drawing.draft;
      drawing.draft = null;
      if (k === 'rect' && Math.abs(c[0] - a[0]) > 0 && Math.abs(c[1] - a[1]) > 0) {
        markHistory();
        drawing.prims.push(
          rectPrim(
            Math.min(a[0], c[0]),
            Math.min(a[1], c[1]),
            Math.abs(c[0] - a[0]),
            Math.abs(c[1] - a[1]),
            drawing.hole,
          ),
        );
        drawing.sel = drawing.prims.length - 1;
        drawing.tool = 'move';
      } else if (k === 'circ' && Math.hypot(c[0] - a[0], c[1] - a[1]) > 0) {
        markHistory();
        drawing.prims.push(circlePrim(a[0], a[1], Math.hypot(c[0] - a[0], c[1] - a[1]), drawing.hole));
        drawing.sel = drawing.prims.length - 1;
        drawing.tool = 'move';
      }
      updateDrawing();
    }
    d = null;
  };
  el.ondblclick = () => {
    if (drawing.draft && drawing.draft.k === 'poly') {
      close();
    }
  };
  el.onwheel = (e: any) => {
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const f = Math.exp(-e.deltaY * 0.0015);
    const v = drawing.view;
    const s = clamp(v.s * f, 1e-3, 200);
    const k = s / v.s;
    drawing.view = {
      s,
      x: x - (x - v.x) * k,
      y: y - (y - v.y) * k,
    };
    drawPad();
  };
  el.onkeydown = (e: any) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && drawing.sel >= 0) {
      e.preventDefault();
      markHistory();
      const q = drawing.prims[drawing.sel];
      if (drawing.vx >= 0 && q.p && q.p.length > 3) {
        q.p.splice(drawing.vx, 1);
        drawing.vx = -1;
      } else {
        drawing.prims.splice(drawing.sel, 1);
        drawing.sel = -1;
      }
      updateDrawing();
    } else if (e.key === 'Escape' && drawing.draft) {
      e.preventDefault();
      e.stopPropagation();
      drawing.draft = null;
      drawPad();
    } else if (e.key === 'Enter' && drawing.draft) {
      close();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      $('dr-u').click();
    }
  };
}
