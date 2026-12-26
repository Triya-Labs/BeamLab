import { fmt, num } from '../engine/format';
import { MATERIALS } from '../engine/materials';
import { CASES, secById } from '../engine/model';
import { canTaper } from '../engine/section/properties';
import { SHAPES } from '../engine/section/shapes';
import { esc } from '../engine/util';
import { $ } from './dom';
import { checkField, numberField } from './fields';
import { html } from './html';
import { CLOSE_ICON, sectionThumb, toolIcon } from './icons';
import { describe, itemForm } from './item-form';
import { app, findItem } from './state';

const sum = (a: number[]) => a.reduce((p, q) => p + q, 0);

export function drawRail() {
  const m = app.m;
  const el = $('rail');
  const act: any = document.activeElement;
  const fid = act && el.contains(act) ? act.id : null;
  const st = el.scrollTop;
  const rowOf = (s) => {
    const [a, b] = describe(s);
    const on = app.sel === s.id;
    const ic = m.sups.includes(s)
      ? toolIcon(s.type)
      : toolIcon(
          s.type === 'dist' && s.w1 !== s.w2 ? 'tri' : s.type === 'point' && s.ang !== 90 ? 'incl' : s.type,
          true,
        );
    return html`<div class="row${on ? ' on' : ''}${s.off ? ' off' : ''}" data-row="${s.id}">
      <button class="hd" data-sel="${s.id}" aria-expanded="${on}">
        ${ic}<b>${esc(a)}</b
        ><span class="v"
          >${esc(b)}${m.loads.includes(s) && m.combos.length > 1 ? `<br>${CASES[s.case || 'D']}` : ''}</span
        ></button
      >${on ? itemForm(s) : ''}
    </div>`;
  };
  let x0 = 0;
  const segs = m.segs
    .map((s, i) => {
      const a = secById(m, s.sec);
      const b = s.sec2 && s.sec2 !== s.sec ? secById(m, s.sec2) : null;
      const on = app.sel === s.id;
      const r = `${num(x0, 'len')} to ${fmt(s.to, 'len')}`;
      const mt = m.mats.find((q) => q.id === s.mat);
      x0 = s.to;
      return html`<div class="row${on ? ' on' : ''}">
        <button class="hd" data-sel="${s.id}" aria-expanded="${on}">
          ${sectionThumb(a)}<span
            ><b>${esc(a.name)}${b ? ' to ' + esc(b.name) : ''}</b><br /><span class="small mute"
              >${esc(mt.name)}</span
            ></span
          ><span class="v">${m.segs.length > 1 ? r : ''}</span></button
        >${
          on
            ? `${i < m.segs.length - 1 ? numberField(`segs:${s.id}:to`, 'Ends at x', 'len') : ''}<div class="acts"><button class="line" data-pick="${s.id}">Change section</button><button class="line" data-pick2="${s.id}">${b ? 'Change end section' : 'Taper to…'}</button>${b ? html`<button class="line" data-untaper="${s.id}">Remove taper</button>` : ''}<button class="line" data-split="${s.id}">Split</button>${m.segs.length > 1 ? html`<button class="line" data-delseg="${s.id}">Delete</button>` : ''}</div>${b && !canTaper(a, b) ? '<p class="help">A taper needs the same shape at both ends, so the first section is used all along.</p>' : ''}${a.src !== 'draw' && a.src !== 'cat' ? html`<p class="help">Dimensions of ${esc(a.name)}</p>` + SHAPES[a.shape].f.map(([k, l]) => numberField(`secs:${a.id}:d.${k}`, l, 'dim')).join('') : ''}
        ${materialForm(s, mt)}`
            : ''
        }
      </div>`;
    })
    .join('');
  el.innerHTML = html`<section class="grp">
      <header><h2>Beam</h2></header>
      ${numberField('m.L', 'Total length', 'len', { above0: true })}${checkField('opts.self', 'Include self weight')}${checkField('opts.shear', 'Include shear deformation', 'Timoshenko beam: adds the deflection caused by shear')}
    </section>
    <section class="grp">
      <header>
        <h2>Section and material</h2>
        <button
          class="ghost"
          data-split="${splitAt()}"
          title="Cut the segment in two at the cut line, then give each part its own section"
        >
          Split
        </button>
      </header>
      ${segs}
    </section>
    <section class="grp">
      <header><h2>Supports</h2></header>
      ${
        m.sups
          .slice()
          .sort((a, b) => a.x - b.x)
          .map(rowOf)
          .join('') || '<p class="help">Pick a support above the beam, then click where it goes.</p>'
      }
    </section>
    <section class="grp">
      <header><h2>Loads</h2></header>
      ${
        m.loads
          .slice()
          .sort((a, b) => a.x - b.x)
          .map(rowOf)
          .join('') || '<p class="help">Pick a load above the beam, then click where it goes.</p>'
      }
      ${checkField('opts.moving', `Moving load: ${m.train.length} axle${m.train.length > 1 ? 's' : ''}, ${fmt(sum(m.train.map((a) => a.P)), 'force')}`, 'A train of axles that rolls along the beam. Set it up in the Moving load tab.')}
    </section>
    <section class="grp">
      <header>
        <h2>Load combinations</h2>
        <button class="ghost" data-addc>Add</button>
      </header>
      ${comboTable()}
    </section>`;
  el.scrollTop = st;
  if (fid && $(fid)) {
    $(fid).focus({
      preventScroll: true,
    });
    if ($(fid).select && act.type !== 'checkbox') {
      $(fid).select();
    }
  }
}

const splitAt = () => {
  const m = app.m;
  return (m.segs.find((s) => app.cut < s.to - 1e-6 * m.L) || m.segs[m.segs.length - 1]).id;
};

function materialForm(s, mt) {
  const same = MATERIALS.findIndex((q) => q.name === mt.name);
  const p = `mats:${mt.id}:`;
  return html`<div class="f wide" style="margin-top:8px">
      <label for="f-mat">Material</label
      ><select id="f-mat" data-mat="${s.id}">
        ${MATERIALS.map((q, i) => html`<option value="${i}" ${i === same ? ' selected' : ''}>${q.name}</option>`).join('')}${same < 0 ? html`<option selected value="-1">${esc(mt.name)}</option>` : ''}
      </select>
    </div>
    <details>
      <summary class="small mute" style="cursor:pointer;padding:6px 0">Material properties</summary>
      ${numberField(p + 'E', 'Elastic modulus E', 'E', { above0: true })}${numberField(p + 'nu', 'Poisson ratio', 'num', { min: 0 })}${numberField(p + 'Fy', 'Yield strength Fy', 'stress', { above0: true })}${numberField(p + 'Fu', 'Tensile strength Fu', 'stress', { above0: true })}${numberField(p + 'rho', 'Density', 'rho', { min: 0 })}
    </details>`;
}

function comboTable() {
  const m = app.m;
  const cs = Object.keys(CASES);
  const used = cs.filter(
    (c) =>
      m.loads.some((l) => (l.case || 'D') === c) ||
      c === 'D' ||
      c === 'L' ||
      m.combos.some((q) => q.id !== 'c1' && q.f[c]),
  );
  return html`<table class="cmb">
    <thead>
      <tr>
        <th>Show</th>
        <th>Name</th>
        ${used.map((c) => `<th title="${CASES[c]} factor">${c}</th>`).join('')}
        <th></th>
      </tr>
    </thead>
    <tbody>
      ${m.combos
        .map(
          (c) =>
            html`<tr class="${c.id === app.combo ? 'on' : ''}">
                <td style="width:34px;padding-left:9px">
                  <input
                    type="radio"
                    name="cmb"
                    id="cr-${c.id}"
                    data-combo="${c.id}"
                    aria-label="Show ${esc(c.name)}"
                    ${c.id === app.combo ? ' checked' : ''}
                  />
                </td>
                <td>
                  <input id="cn-${c.id}" data-cname="${c.id}" value="${esc(c.name)}" aria-label="Name" />
                </td>
                ${used.map((k) => `<td style="width:40px"><input id="cf-${c.id}-${k}" data-cf="${c.id}|${k}" value="${c.f[k] ?? 0}" aria-label="${CASES[k]} factor" inputmode="decimal"></td>`).join('')}
                <td style="width:26px">
                  ${m.combos.length > 1 ? html`<button class="x" style="width:26px" data-cdel="${c.id}" aria-label="Delete ${esc(c.name)}">${CLOSE_ICON}</button>` : ''}
                </td>
              </tr>
              <tr>
                <td></td>
                <td colspan="${used.length + 1}">
                  <select id="ck-${c.id}" data-ckind="${c.id}" style="height:30px" aria-label="Use for">
                    <option value="both" ${c.kind === 'both' ? ' selected' : ''}>
                      Strength and deflection
                    </option>
                    <option value="strength" ${c.kind === 'strength' ? ' selected' : ''}>
                      Strength only
                    </option>
                    <option value="service" ${c.kind === 'service' ? ' selected' : ''}>
                      Deflection only
                    </option>
                  </select>
                </td>
              </tr>`,
        )
        .join('')}
    </tbody>
  </table>`;
}

export function drawSheet() {
  // small screens: the selected item opens at the bottom
  const s = app.sel && findItem(app.sel);
  const el = $('sheet');
  if (!s || innerWidth > 1120) {
    el.hidden = true;
    return;
  }
  const act: any = document.activeElement;
  const fid = el.contains(act) ? act.id : null;
  el.hidden = false;
  el.innerHTML =
    html`<div class="dh">
      <h2>${esc(describe(s)[0])}</h2>
      <button class="solid" data-sel="${s.id}">Done</button>
    </div>` + itemForm(s);
  if (fid && $(fid)) {
    $(fid).focus({
      preventScroll: true,
    });
  }
}
