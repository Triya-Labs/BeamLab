import { check } from '../../engine/checks/check';
import { num, sig, toInput } from '../../engine/format';
import { parse } from '../../engine/parse';
import { FAMILY, REGION, ROW, fromRow } from '../../engine/section/catalogue';
import { hasTrain, movingRuns } from '../../engine/solver/moving';
import { solve } from '../../engine/solver/solve';
import { unit } from '../../engine/units';
import { clone, esc, newId } from '../../engine/util';
import { catalogue } from '../catalogue-data';
import { $ } from '../dom';
import { editModel } from '../history';
import { html } from '../html';
import { app } from '../state';
import { toast } from '../toast';

const finderState = {
  reg: '5',
  fam: 'ih',
  depth: null,
};

export function drawFinder() {
  const el = $('finder');
  el.innerHTML = html`<h2>Find the lightest section that passes</h2>
    <p class="help">
      Tries catalogue sections from light to heavy, re-solving the beam for each one. Rows with conflicting
      catalogue data, and sizes no longer in the current standard, are skipped.
    </p>
    <div class="bar" style="padding:4px 0 10px">
      <label class="f" style="grid-template-columns:auto auto;min-height:0"
        >From
        <select id="fd-reg" style="width:auto">
          <option value="">All countries</option>
          ${REGION.map((r, i) => html`<option value="${i}" ${String(i) === finderState.reg ? ' selected' : ''}>${r[0]}</option>`).join('')}
        </select></label
      ><label class="f" style="grid-template-columns:auto auto;min-height:0"
        >Shape
        <select id="fd-fam" style="width:auto">
          ${FAMILY.map((r, i) => html`<option value="${i}" ${String(i) === finderState.fam ? ' selected' : ''}>${r}</option>`).join('')}
        </select></label
      ><label class="f" style="grid-template-columns:auto 80px auto;min-height:0"
        >Max depth
        <input
          id="fd-dep"
          inputmode="decimal"
          placeholder="any"
          value="${finderState.depth ? toInput(finderState.depth, 'dim') : ''}"
        /><em>${unit('dim')}</em></label
      ><button class="solid" id="fd-go">Find sections</button>
    </div>
    <div id="fd-out"></div>`;
  $('fd-go').onclick = runFinder;
}

async function runFinder() {
  const out = $('fd-out');
  const btn = $('fd-go');
  btn.disabled = true;
  out.innerHTML = '<p class="help">Loading the catalogue</p>';
  let cat;
  try {
    cat = await catalogue();
  } catch {
    out.innerHTML =
      '<p class="help">The catalogue could not be loaded. Check the connection and try again.</p>';
    btn.disabled = false;
    return;
  }
  finderState.reg = $('fd-reg').value;
  finderState.fam = $('fd-fam').value;
  finderState.depth = parse($('fd-dep').value, 'dim');
  const m = clone(app.m);
  const fy = Math.min(...m.mats.map((q) => q.Fy));
  const Mx = Math.max(...app.checked.filter((r) => r.R.ok).map((r) => Math.abs(r.R.max.M.abs.v)));
  const L = cat
    .filter(
      (r) =>
        (finderState.reg === '' || r[1] === +finderState.reg) &&
        r[2] === +finderState.fam &&
        !(r[14] & (ROW.conflict | ROW.guessed | ROW.withdrawn)) &&
        (!finderState.depth || r[3][0] <= finderState.depth),
    )
    .sort((a, b) => a[4] - b[4]);
  const hit = [];
  let n = 0;
  let t = performance.now();
  m.segs = [
    {
      ...m.segs[0],
      to: m.L,
      sec2: null,
    },
  ];
  for (const r of L) {
    n++;
    const s = fromRow(r);
    s.id = m.segs[0].sec;
    if (Math.min(s.cat.Sx, s.cat.Ix / (r[3][0] / 2)) * fy * 1.4 < Mx * 0.6) {
      continue;
    }
    m.secs = [s];
    const runs = hasTrain(m) ? movingRuns(m) : m.combos.map((c) => ({ combo: c, R: solve(m, c.f) }));
    if (runs.some((q) => !q.R.ok)) {
      continue;
    }
    const c = check(m, runs);
    if (c.ok) {
      const v = Math.max(...runs.map((q) => Math.abs(q.R.max.v.abs.v)));
      hit.push({
        r,
        s,
        u: c.util,
        g: c.gov.title,
        v,
      });
      if (hit.length >= 6) {
        break;
      }
    }
    if (performance.now() - t > 40) {
      out.innerHTML = html`<p class="help">Checked ${n} of ${L.length}</p>`;
      await new Promise((q) => setTimeout(q));
      t = performance.now();
      if (!out.isConnected) {
        return;
      }
    }
  }
  btn.disabled = false;
  out.innerHTML = hit.length
    ? html`<div class="scroll">
          <table class="t">
            <thead>
              <tr>
                <th>Section</th>
                <th class="r">Mass, ${unit('mass')}</th>
                <th class="r">Depth, ${unit('dim')}</th>
                <th class="r">Used</th>
                <th>Governed by</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${hit
                .map(
                  (h, i) =>
                    html`<tr>
                      <td>
                        <b>${esc(h.r[0])}</b>
                        <span class="mute">${REGION[h.r[1]][1]}</span>
                      </td>
                      <td class="r">${num(h.r[4], 'mass')}</td>
                      <td class="r">${num(h.r[3][0], 'dim')}</td>
                      <td class="r">${sig(h.u * 100, 3)}%</td>
                      <td>${esc(h.g)}</td>
                      <td class="r">
                        <button class="line" data-use="${i}">Use</button>
                      </td>
                    </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
        ${app.m.segs.length > 1 ? '<p class="help">These are for one uniform section along the whole beam. Using one replaces all segments.</p>' : ''}`
    : html`<p>
        No section in this set passes. Try another shape or country, allow more depth, or add lateral
        restraint.
      </p>`;
  out.onclick = (e: any) => {
    const b = e.target.closest('[data-use]');
    if (!b) {
      return;
    }
    const h = hit[+b.dataset.use];
    editModel((q) => {
      const s = {
        ...h.s,
        id: newId('s'),
      };
      q.secs = [s];
      q.segs = [
        {
          ...q.segs[0],
          to: q.L,
          sec: s.id,
          sec2: null,
        },
      ];
    });
    toast(`${h.r[0]} applied to the beam`);
  };
}
