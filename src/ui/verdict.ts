import { hasTrain } from '../engine/solver/moving';
import { combinedEnvelope } from './compute';
import { METHODS } from '../engine/checks/capacity';
import { fmt, num, sig } from '../engine/format';
import { unit } from '../engine/units';
import { esc } from '../engine/util';
import { $ } from './dom';
import { html } from './html';
import { app } from './state';

/* ---------- verdict and warnings ---------- */
function bigNumber(v, k) {
  const u = unit(k);
  return `${num(v, k)}<small>${u}</small>`;
}

export function drawVerdict() {
  const el = $('verdict');
  const R = app.R;
  if (!R.ok) {
    el.innerHTML = html`<div class="err${app.m.sups.length ? '' : ' idle'}">
      <b
        >${!app.m.sups.length ? 'Start by adding supports' : R.code === 'mechanism' ? 'The beam is not stable yet' : 'Cannot solve this beam'}</b
      >${esc(R.err)}
    </div>`;
    return;
  }
  const c = app.ck;
  const u = c ? c.util : 0;
  const cls = u > 1 + 1e-9 ? 'no' : u > 0.9 ? 'mid' : '';
  const x = R.max;
  const d = c && c.defl.length ? c.defl.reduce((a, b) => (b.ratio > a.ratio ? b : a)) : null;
  const gv = c && c.gov;
  // with a train the numbers follow it, and the line below gives the worst position
  const E = hasTrain(app.m) ? combinedEnvelope() : null;
  const worst = (k: 'M' | 'V' | 'v', kind: string, text: string) =>
    E ? `worst position ${fmt(Math.max(Math.abs(E.worst[k].v), Math.abs(x[k].abs.v)), kind)}` : text;
  const loaded =
    Math.abs(x.M.abs.v) + Math.abs(x.V.abs.v) + Math.abs(x.v.abs.v) + Math.abs(x.N.abs.v) > 0 || !!E;
  el.innerHTML = html`<button class="c u ${cls}" data-go="checks">
      <span class="k"
        >${!loaded ? 'No load on the beam' : u > 1 + 1e-9 ? 'Fails' : 'Passes'}${gv && loaded ? `, governed by ${esc(gv.title.toLowerCase())}` : ''}</span
      >
      <div class="n">${loaded ? sig(u * 100, 3) + '%' : '0%'}<small>of capacity</small></div>
      <span class="s">${esc(METHODS[app.m.opts.method].label)}</span>
    </button>
    <button class="c" data-cutat="${x.M.abs.x}">
      <span class="k">Largest moment</span>
      <div class="n">${bigNumber(x.M.abs.v, 'moment')}</div>
      <span class="s">${worst('M', 'moment', `at x = ${fmt(x.M.abs.x, 'len')}`)}</span>
    </button>
    <button class="c" data-cutat="${x.V.abs.x}">
      <span class="k">Largest shear</span>
      <div class="n">${bigNumber(x.V.abs.v, 'force')}</div>
      <span class="s">${worst('V', 'force', `at x = ${fmt(x.V.abs.x, 'len')}`)}</span>
    </button>
    <button class="c" data-cutat="${x.v.abs.x}">
      <span class="k">Largest deflection</span>
      <div class="n">${bigNumber(x.v.abs.v, 'defl')}</div>
      <span class="s"
        >${worst('v', 'defl', d && Number.isFinite(d.over) ? `span/${sig(d.over, 3)}, limit span/${d.ref.split('/')[1]}` : `at x = ${fmt(x.v.abs.x, 'len')}`)}</span
      >
    </button>`;
}

export function drawWarnings() {
  $('warns').innerHTML = app.warn
    .map(
      (w) =>
        html`<div class="w ${w.level}">
          <i></i>
          <p><b>${esc(w.title)}.</b> ${esc(w.text)}</p>
          ${w.fix === 'include' ? '<button class="line" data-fix="include">Include them</button>' : w.fix === 'shear' ? '<button class="line" data-fix="shear">Turn on</button>' : w.fix ? '<button class="line" data-fix="size">Find a stronger section</button>' : '<span></span>'}
        </div>`,
    )
    .join('');
}
