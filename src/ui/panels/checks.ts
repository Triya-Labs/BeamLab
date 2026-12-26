import { METHODS } from '../../engine/checks/capacity';
import { fmt, sig } from '../../engine/format';
import { placeText } from '../../engine/solver/moving';
import { esc } from '../../engine/util';
import { $ } from '../dom';
import { checkField, numberField, selectField } from '../fields';
import { html } from '../html';
import { renderMath, texBlock } from '../math';
import { drawFinder } from './finder';
import { app } from '../state';

/* ---------- checks ---------- */
const level = (r) => (r > 1 + 1e-9 ? 'no' : r > 0.9 ? 'mid' : '');

export const checksPanel = (el: HTMLElement, live: boolean) => {
  const c = app.ck;
  const o = app.m.opts;
  if (!c) {
    el.innerHTML = '<div class="pad">Checks need a valid section and a stable beam.</div>';
    return;
  }
  const open = new Set([...el.querySelectorAll<HTMLElement>('.ck[open]')].map((d) => d.dataset.k));
  const rows = c.rows
    .map(
      (r) =>
        html`<details class="ck ${level(r.ratio)}" data-k="${r.key}" ${open.has(r.key) ? ' open' : ''}>
          <summary>
            <span class="nm"
              ><b>${esc(r.title)}</b><span>${r.cls ? esc(r.cls) + ', ' : ''}${esc(r.ref)}</span></span
            ><span class="gz"
              ><div class="gauge">
                <i style="width:${Math.min(100, r.ratio * 80)}%"></i>
              </div>
              <div class="vals">
                ${fmt(Math.abs(r.d), r.k)} of
                ${fmt(r.c, r.k)}${r.x != null ? `, x = ${fmt(r.x, 'len')}` : ''}${app.runs.length > 1 && r.combo ? `, ${esc(r.combo)}` : ''}${r.place ? `, ${placeText(r.place, app.m)}` : ''}
              </div></span
            ><span class="p">${sig(r.ratio * 100, 3)}%</span>
          </summary>
          <div class="wk">
            ${r.state ? html`<p class="small mute">${esc(r.state)}</p>` : ''}${r.sec ? html`<p class="small mute">Section: ${esc(r.sec)}</p>` : ''}${r.tex.map((t) => texBlock(t)).join('')}
          </div>
        </details>`,
    )
    .join('');
  const M = o.method;
  const side = html`<h2>How to check</h2>
    ${selectField(
      'opts.method',
      'Method',
      Object.entries(METHODS).map(([k, v]) => [k, v.label]),
    ).replace('f wide', 'f wide" style="grid-template-columns:72px minmax(0,1fr)')}
    <p class="help">${METHODS[M].note}.</p>
    ${M === 'asd' ? numberField('opts.kb', 'Bending × Fy', 'num', { above0: true }) + numberField('opts.kv', 'Shear × Fy', 'num', { above0: true }) + numberField('opts.ka', 'Axial × Fy', 'num', { above0: true }) + numberField('opts.ke', 'Combined × Fy', 'num', { above0: true }) : ''}
    <h3 style="margin:16px 0 4px">Lateral restraint</h3>
    ${selectField('opts.lbMode', 'Held', [
      ['span', 'at supports only'],
      ['val', 'at a set spacing'],
      ['cont', 'along its length'],
    ]).replace(
      'f wide',
      'f wide" style="grid-template-columns:72px minmax(0,1fr)',
    )}${o.lbMode === 'val' ? numberField('opts.lb', 'Unbraced length', 'len', { above0: true }) : ''}${o.lbMode === 'span' ? checkField('opts.cbAuto', 'Moment gradient factor Cb') : ''}
    <h3 style="margin:16px 0 4px">Deflection limits</h3>
    ${numberField('opts.defl', 'Span divided by', 'num', { above0: true })}${numberField('opts.deflC', 'Overhang divided by', 'num', { above0: true })}
    <h3 style="margin:16px 0 4px">Point forces on the web</h3>
    ${numberField('opts.bear', 'Bearing length', 'dim', { above0: true })}`;
  const act = document.activeElement;
  const fid = el.contains(act) ? act.id : null;
  const keep = $('finder') && live ? $('finder') : null;
  el.innerHTML = html`<div class="two">
    <div class="pad">
      <h2>
        ${c.ok ? 'Every check passes' : !c.rows.some((r) => !r.ok) ? 'Not every combination could be checked' : `${c.rows.filter((r) => !r.ok).length === 1 ? 'One check fails' : c.rows.filter((r) => !r.ok).length + ' checks fail'}`}
      </h2>
      <p class="help">The line on each bar marks 100%. Open a row to see the working.</p>
      ${rows}
      <section id="finder" style="margin-top:26px"></section>
    </div>
    <aside class="side">${side}</aside>
  </div>`;
  if (keep) {
    $('finder').replaceWith(keep);
  } else {
    drawFinder();
  }
  renderMath(el);
  if (fid && $(fid)) {
    $(fid).focus({
      preventScroll: true,
    });
  }
  for (const d of el.querySelectorAll<HTMLDetailsElement>('.ck')) {
    d.addEventListener('toggle', () => {
      if (d.open) {
        renderMath(d);
      }
    });
  }
};
