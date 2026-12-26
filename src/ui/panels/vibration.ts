import { fmt, num, sig } from '../../engine/format';
import { calc } from '../../engine/parse';
import { modes } from '../../engine/solver/modes';
import { SvgG, UI } from '../../render/svg';
import { drawSupport } from '../../render/symbols';
import { $ } from '../dom';
import { html } from '../html';
import { app } from '../state';
import { drawPanel } from '../tabs';

/* ---------- vibration ---------- */
const vibration = {
  load: true,
  rpm: null,
};

let vibrationFrame = 0;

export const vibrationPanel = (el: HTMLElement, live: boolean) => {
  const m = app.m;
  const r = modes(m, 4, vibration.load, {
    D: 1,
    L: 0,
    O: 1,
  });
  cancelAnimationFrame(vibrationFrame);
  if (!r || !r.modes.length) {
    el.innerHTML = '<div class="pad">No vibration modes for this beam.</div>';
    return;
  }
  const W = el.clientWidth || 700;
  const st = $('work').scrollTop;
  const near = vibration.rpm
    ? r.modes.reduce((a, b) =>
        Math.abs(b.f - vibration.rpm / 60) < Math.abs(a.f - vibration.rpm / 60) ? b : a,
      )
    : null;
  const sep = near ? (near.f / (vibration.rpm / 60) - 1) * 100 : 0;
  el.innerHTML = html`<div class="two">
    <div>
      ${r.modes
        .map(
          (q, i) =>
            html`<div class="dg">
              <div class="cap">
                Mode ${i + 1}: ${sig(q.f, 4)} Hz<span>${num(q.f * 60, 'num', 4)} rpm</span>
              </div>
              <svg id="vb${i}"></svg>
            </div>`,
        )
        .join('')}
    </div>
    <aside class="side">
      <h2>Free vibration</h2>
      <p class="help">
        Lowest natural frequencies of the beam in the plane shown, from its own mass and stiffness. Undamped.
      </p>
      <label class="chk"
        ><input type="checkbox" id="vb-l" ${vibration.load ? ' checked' : ''} />Count dead load as mass</label
      >
      <dl class="kv" style="margin:8px 0 18px">
        <dt>Vibrating mass</dt>
        <dd>${fmt(r.mass * 1000, 'totmass')}</dd>
      </dl>
      <h3>Equipment on the beam</h3>
      <label class="f"
        ><span class="no">Running speed</span
        ><input id="vb-r" inputmode="numeric" value="${vibration.rpm || ''}" placeholder="none" /><em
          >rpm</em
        ></label
      >${near ? html`<p style="margin-top:8px"><b style="color:var(--${Math.abs(sep) < 20 ? 'bad' : 'ok'})">${Math.abs(sep) < 20 ? 'Too close.' : 'Well separated.'}</b> The nearest mode is ${sig(near.f, 3)} Hz, ${sig(Math.abs(sep), 2)}% ${sep > 0 ? 'above' : 'below'} the running speed of ${sig(vibration.rpm / 60, 3)} Hz. A common target is at least 20% either way.</p>` : '<p class="help">Enter a speed to see how far it sits from resonance.</p>'}
    </aside>
  </div>`;
  $('vb-l').onchange = (e: any) => {
    vibration.load = e.target.checked;
    drawPanel();
  };
  $('vb-r').onchange = (e: any) => {
    vibration.rpm = calc(e.target.value.trim()) || null;
    drawPanel();
  };
  if (live) {
    $('work').scrollTop = st;
  }
  const H = 124;
  const w = $('vb0').parentNode.clientWidth || W;
  const ml = w < 560 ? 34 : 60;
  const X = (x) => ml + (x / m.L) * (w - 2 * ml);
  const draw = (t) =>
    r.modes.forEach((q, i) => {
      const g = new SvgG();
      const c = 72;
      const a = 30;
      const s = Math.cos(t * (1.6 + i * 0.9));
      g.line(X(0), c, X(m.L), c, {
        s: UI.mute,
        w: 1,
        d: '3 4',
      });
      const p = q.xs.map((x, j) => [X(x), c - q.v[j] * a * s]);
      const e = q.xs.map((x, j) => [X(x), c - q.v[j] * a]);
      const f = q.xs.map((x, j) => [X(x), c + q.v[j] * a]);
      g.poly(
        [...e, ...f.reverse()],
        {
          f: UI.v,
          o: 0.1,
        },
        true,
      );
      g.poly(p, {
        s: UI.v,
        w: 4,
        j: 'round',
      });
      for (const u of m.sups) {
        if (u.type !== 'found') {
          drawSupport(
            g,
            u.type,
            X(u.x),
            c + 3,
            {
              ...UI,
            },
            0.62,
            u.x > m.L / 2 ? -1 : 1,
            {
              h: 18,
              cy: c,
            },
          );
        }
      }
      const v = $('vb' + i);
      if (v) {
        v.setAttribute('viewBox', `0 0 ${w} ${H}`);
        v.style.height = H + 'px';
        v.innerHTML = String(g);
      }
    });
  draw(0);
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
    const t0 = performance.now();
    const f = (t) => {
      if (app.tab !== 'vibration' || !$('vb0')) {
        return;
      }
      draw((t - t0) / 500);
      vibrationFrame = requestAnimationFrame(f);
    };
    vibrationFrame = requestAnimationFrame(f);
  }
};
