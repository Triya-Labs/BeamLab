import { fmt, toInput } from '../../engine/format';
import { isPoint, spec, supName } from '../../engine/model';
import { parse } from '../../engine/parse';
import {
  axlesOnBeam,
  combineEnvelope,
  hasTrain,
  placeText,
  trainFactor,
  withTrain,
  type Worst,
} from '../../engine/solver/moving';
import { solve } from '../../engine/solver/solve';
import type { Place } from '../../engine/types';
import { unit } from '../../engine/units';
import { clamp, lerp } from '../../engine/util';
import { SvgG, UI } from '../../render/svg';
import { arrow } from '../../render/symbols';
import { combinedEnvelope, cutInfluence, trainAlone, trainEnvelope, trainPlace } from '../compute';
import { DIAGRAMS } from '../diagram-info';
import { $ } from '../dom';
import { checkField } from '../fields';
import { editModel } from '../history';
import { html } from '../html';
import { currentGeometry } from '../stage';
import { app } from '../state';
import { goToPlace } from '../train';
import { paintDiagram } from './diagrams';

/* ---------- moving load ---------- */
/** Preset trains: distance behind the first axle in m, axle load in kN. */
const TRAINS: [string, [number, number][]][] = [
  ['One wheel', [[0, 20]]],
  [
    'Two-wheel trolley',
    [
      [0, 20],
      [1.2, 20],
    ],
  ],
  [
    'Forklift',
    [
      [0, 40],
      [1.6, 10],
    ],
  ],
  [
    'Crane end carriage',
    [
      [0, 60],
      [3, 60],
    ],
  ],
  [
    'Three-axle truck',
    [
      [0, 35],
      [4.3, 145],
      [8.6, 145],
    ],
  ],
];

/** Quantity shown by the influence line: M, Vl, v, or R followed by a support id. */
let quantity = 'M';

const KEYS = ['V', 'M', 'v'] as const;

const placeData = (p: Place) => `${p.lead}|${p.dir}`;

export const movingPanel = (el: HTMLElement, live: boolean) => {
  const m = app.m;
  const on = hasTrain(m);
  const xc = clamp(app.cut, m.L * 0.002, m.L * 0.998);
  const inf = cutInfluence(xc);
  if (!inf) {
    el.innerHTML = '<div class="pad">Moving loads need a stable beam.</div>';
    return;
  }
  const sup = m.sups.filter((s) => isPoint(s) && spec(s).y > 0).sort((a, b) => a.x - b.x);
  const qs = [
    ['M', 'Moment at the cut'],
    ['Vl', 'Shear left of the cut'],
    ['v', 'Deflection at the cut'],
    ...sup.map((s) => ['R' + s.id, `Reaction at ${supName(m, s.id)}`]),
  ];
  if (!qs.some((q) => q[0] === quantity)) {
    quantity = 'M';
  }
  // what the diagrams and the worst cases show: the shown combination, or the train by itself
  const alone = app.v.alone;
  const E = on ? (alone ? combineEnvelope(trainEnvelope(), null) : combinedEnvelope()) : null;
  const R = alone && on ? solve(withTrain(trainAlone(), trainPlace()), { L: 1 }) : app.R;
  if (!live || !$('mv1') || !!$('mvV') !== !!E) {
    build();
  }
  paint();

  function build() {
    const act = document.activeElement;
    const fid = el.contains(act) ? act.id : null;
    const f = trainFactor(app.cur.combo);
    const worst = (title: string, w: Worst, kind: string) =>
      html`<tr>
        <td>${title}<br /><span class="small mute">at x = ${fmt(w.x, 'len')}</span></td>
        <td class="r">${fmt(w.v, kind)}</td>
        <td class="r">
          ${w.place ? html`<button class="line" data-place="${placeData(w.place)}" title="Move the train: ${placeText(w.place, m)}">Show</button>` : ''}
        </td>
      </tr>`;
    const reaction = (title: string, v: number, at: Place | null) =>
      html`<tr>
        <td>${title}</td>
        <td class="r">${fmt(v, 'force')}</td>
        <td class="r">
          ${at ? html`<button class="line" data-place="${placeData(at)}" title="Move the train: ${placeText(at, m)}">Show</button>` : ''}
        </td>
      </tr>`;
    el.innerHTML = html`<div class="two">
      <div>
        ${
          E
            ? html`<div class="bar">
                  <div class="seg" role="group" aria-label="Loads in the diagrams">
                    <button data-alone="" class="${alone ? '' : 'on'}" aria-pressed="${!alone}">
                      With the other loads</button
                    ><button data-alone="1" class="${alone ? 'on' : ''}" aria-pressed="${alone}">
                      Train alone
                    </button>
                  </div>
                  <span class="small mute"
                    >The solid line is the train where it stands now. The dashed lines are the highest and
                    lowest value over all positions.</span
                  >
                </div>
                ${KEYS.map(
                  (k) =>
                    html`<div class="dg">
                      <div class="cap">${DIAGRAMS[k][0]}<span id="mvn${k}"></span></div>
                      <svg id="mv${k}" role="img" aria-label="${DIAGRAMS[k][0]} under the moving load"></svg>
                    </div>`,
                ).join('')}`
            : html`<p class="pad">
                Press <b>Roll the load</b> above, or choose a preset, to put the train on the beam. Reactions,
                shear, moment, deflection and the checks then include it.
              </p>`
        }
        <div class="bar">
          <label class="f" style="grid-template-columns:auto auto;min-height:0"
            >Influence line for
            <select id="mv-q" style="width:auto">
              ${qs.map((q) => html`<option value="${q[0]}" ${q[0] === quantity ? ' selected' : ''}>${q[1]}</option>`).join('')}
            </select></label
          ><span class="small mute" id="mv-cut"></span>
        </div>
        <div class="dg">
          <div class="cap">Influence line<span>effect of a unit load standing at each point</span></div>
          <svg id="mv1" role="img" aria-label="Influence line"></svg>
        </div>
      </div>
      <aside class="side">
        <h2>Load train</h2>
        ${checkField('opts.moving', 'Include it in the analysis')}${checkField('opts.movingBoth', 'It can cross in both directions')}
        <p class="help">
          The train counts as live load${on && f !== 1 ? `, times ${f} in the combination shown` : ''}. Checks
          use its worst positions in every combination. Add any impact factor to the axle loads yourself.
        </p>
        <div class="f wide" style="grid-template-columns:72px minmax(0,1fr)">
          <label for="mv-pre">Preset</label
          ><select id="mv-pre">
            <option value="">Choose</option>
            ${TRAINS.map((t, i) => html`<option value="${i}">${t[0]}</option>`).join('')}
          </select>
        </div>
        <table class="t">
          <thead>
            <tr>
              <th>Behind the first, ${unit('len')}</th>
              <th>Load, ${unit('force')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${m.train
              .map(
                (a, i) =>
                  html`<tr>
                    <td>
                      <input
                        id="tr-d${i}"
                        data-tr="${i}|d"
                        inputmode="decimal"
                        value="${toInput(a.d, 'len')}"
                        aria-label="Distance of axle ${i + 1}"
                      />
                    </td>
                    <td>
                      <input
                        id="tr-p${i}"
                        data-tr="${i}|P"
                        inputmode="decimal"
                        value="${toInput(a.P, 'force')}"
                        aria-label="Load of axle ${i + 1}"
                      />
                    </td>
                    <td>
                      ${m.train.length > 1 ? html`<button class="x" data-trx="${i}" aria-label="Remove axle ${i + 1}">×</button>` : ''}
                    </td>
                  </tr>`,
              )
              .join('')}
          </tbody>
        </table>
        <div class="acts">
          <button class="line" id="tr-add">Add axle</button>
        </div>
        ${
          E
            ? html`<h2 style="margin:22px 0 4px">Worst cases</h2>
                <p class="help">
                  ${alone ? 'Train alone, no load factor.' : 'With the other loads and their factors.'}
                </p>
                <table class="t">
                  <tbody>
                    ${worst('Moment', E.worst.M, 'moment')}${worst('Shear', E.worst.V, 'force')}${worst('Deflection', E.worst.v, 'defl')}${sup
                      .map((s) => {
                        const r = E.R[s.id];
                        const name = `Reaction ${supName(m, s.id)}`;
                        return (
                          reaction(name, r.max, r.maxAt) +
                          (r.min < -1e-6 * Math.abs(r.max) ? reaction(`${name}, uplift`, r.min, r.minAt) : '')
                        );
                      })
                      .join('')}
                  </tbody>
                </table>`
            : ''
        }
      </aside>
    </div>`;
    bind();
    if (fid && $(fid)) {
      $(fid).focus({ preventScroll: true });
    }
  }

  function paint() {
    const W = $('mv1').parentElement.clientWidth || el.clientWidth || 700;
    const ml = W < 560 ? 34 : 60;
    // line up with the beam above when the column is as wide as the stage
    const X = W === el.clientWidth ? currentGeometry().X : (x: number) => ml + (x / m.L) * (W - 2 * ml);
    const show = (id: string, H: number, g: SvgG) => {
      const s = $(id);
      s.setAttribute('viewBox', `0 0 ${W} ${H}`);
      s.style.height = H + 'px';
      s.innerHTML = String(g);
    };
    $('mv-cut').textContent = `Cut at x = ${fmt(xc, 'len')}. Drag it on the beam above.`;
    if (E && R.ok) {
      for (const k of KEYS) {
        const top = R.max[k].abs;
        $('mvn' + k).textContent = `now ${fmt(top.v, DIAGRAMS[k][1])} at x = ${fmt(top.x, 'len')}`;
        show(
          'mv' + k,
          172,
          paintDiagram(k, W, 172, {
            R,
            X,
            band: { x: E.x, ...E[k] },
            bare: true,
          }),
        );
      }
    }
    // influence line with the train standing on it
    const H = 184;
    const val = (r: (typeof inf.rows)[0]): number =>
      quantity[0] === 'R' ? r.R[quantity.slice(1)] || 0 : r[quantity as 'M' | 'Vl' | 'v'];
    const g = new SvgG();
    const ys = inf.rows.map(val);
    const hi = Math.max(0, ...ys);
    const lo = Math.min(0, ...ys);
    const z = 62 + (H - 84) * (hi / (hi - lo || 1));
    const sc = (H - 84) / (hi - lo || 1);
    const Y = (v: number) => z - v * sc;
    const col = { M: UI.M, Vl: UI.V, v: UI.v }[quantity] || UI.react;
    const pt = inf.rows.map((r, i) => [X(r.x), Y(ys[i])]);
    g.poly([[X(0), z], ...pt, [X(m.L), z]], { f: col, o: 0.16 }, true);
    g.poly(pt, { s: col, w: 2.1 });
    g.line(X(0), z, X(m.L), z, { s: UI.ink, w: 1 });
    if (on) {
      let sum = 0;
      for (const a of axlesOnBeam(m, trainPlace())) {
        let i = 0;
        while (i < inf.rows.length - 2 && inf.rows[i + 1].x < a.x) {
          i++;
        }
        const p = inf.rows[i];
        const q = inf.rows[i + 1];
        const y = lerp(val(p), val(q), (a.x - p.x) / (q.x - p.x || 1));
        sum += a.P * y;
        arrow(g, X(a.x), Y(y) - 30, X(a.x), Y(y) - 2, UI.load, 2.4, 9);
      }
      const kind = quantity === 'M' ? 'moment' : quantity === 'v' ? 'defl' : 'force';
      g.text(X(m.L), H - 6, `Train alone, now: ${fmt(sum, kind)}`, {
        a: 'end',
        b: 1,
        size: 15,
        halo: 1,
      });
    }
    show('mv1', H, g);
  }

  function bind() {
    $('mv-q').onchange = (e: any) => {
      quantity = e.target.value;
      movingPanel(el, true);
    };
    for (const b of el.querySelectorAll<HTMLElement>('[data-alone]')) {
      b.onclick = () => {
        app.v.alone = !!b.dataset.alone;
        movingPanel(el, false);
      };
    }
    for (const b of el.querySelectorAll<HTMLElement>('[data-place]')) {
      b.onclick = () => {
        const [lead, dir] = b.dataset.place.split('|').map(Number);
        goToPlace({ lead, dir: dir as Place['dir'] });
      };
    }
    $('mv-pre').onchange = (e: any) => {
      if (e.target.value !== '') {
        editModel((q) => {
          q.train = TRAINS[+e.target.value][1].map(([d, p]) => ({
            d: d * 1000,
            P: p * 1000,
          }));
          q.opts.moving = true;
        });
      }
    };
    $('tr-add').onclick = () =>
      editModel((q) => {
        const l = q.train[q.train.length - 1];
        q.train.push({ d: l.d + 1200, P: l.P });
      });
    for (const i of el.querySelectorAll<HTMLInputElement>('[data-tr]')) {
      i.onchange = () => {
        const [n, k] = i.dataset.tr.split('|');
        const v = parse(i.value, k === 'd' ? 'len' : 'force');
        if (v == null || (k === 'd' && v < 0)) {
          i.classList.add('bad');
          return;
        }
        editModel((q) => {
          q.train[+n][k as 'd' | 'P'] = v;
          sortTrain(q.train);
        });
      };
    }
    for (const b of el.querySelectorAll<HTMLElement>('[data-trx]')) {
      b.onclick = () =>
        editModel((q) => {
          q.train.splice(+b.dataset.trx, 1);
          sortTrain(q.train);
        });
    }
  }
};

/** Axles in order, measured from the first one. */
function sortTrain(train: { d: number }[]) {
  train.sort((a, b) => a.d - b.d);
  const d0 = train[0].d;
  for (const a of train) {
    a.d -= d0;
  }
}
