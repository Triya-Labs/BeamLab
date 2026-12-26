import { fmt, num, sig, toInput } from '../engine/format';
import { CASES, SUPPORTS, isPoint, supName } from '../engine/model';
import { unit } from '../engine/units';
import { checkField, numberField, selectField } from './fields';
import { html } from './html';
import { app } from './state';

export function itemForm(s) {
  const p = (app.m.sups.includes(s) ? 'sups:' : 'loads:') + s.id + ':';
  let h = '';
  if (p[0] === 's') {
    h +=
      selectField(
        p + 'type',
        'Type',
        Object.entries(SUPPORTS).map(([k, v]) => [k, v.label]),
      ) + html`<p class="help">${SUPPORTS[s.type].help}.</p>`;
    h +=
      s.type === 'found'
        ? numberField(p + 'x', 'From', 'len') +
          numberField(p + 'x2', 'To', 'len') +
          numberField(p + 'kf', 'Stiffness k', 'kf', { min: 0 })
        : numberField(p + 'x', 'Position x', 'len');
    if (s.type === 'spring') {
      h +=
        numberField(p + 'ky', 'Vertical stiffness', 'ky', { min: 0 }) +
        numberField(p + 'kr', 'Rotational stiffness', 'kr', { min: 0 });
    }
    if (s.type === 'semi') {
      h += numberField(p + 'kr', 'Rotational stiffness', 'kr', { min: 0 });
    }
    if (isPoint(s) && !['spring', 'guide'].includes(s.type)) {
      h += numberField(p + 'dy', 'Settlement, down', 'defl');
    }
    if (['pin', 'roller', 'spring'].includes(s.type)) {
      h += checkField(
        p + 'oneWay',
        'One-way: beam can lift off',
        'The support only pushes up. If the load would pull the beam off, it is released.',
      );
    }
  } else {
    if (s.type === 'point') {
      h +=
        numberField(p + 'F', 'Force, down', 'force') +
        numberField(p + 'x', 'Position x', 'len') +
        numberField(p + 'ang', 'Angle to beam', 'angle');
    } else if (s.type === 'moment') {
      h +=
        html`<div class="f">
            <span data-scrub="f-mabs"><label for="f-mabs">Moment</label></span
            ><input
              id="f-mabs"
              data-mabs="${s.id}"
              inputmode="decimal"
              value="${toInput(Math.abs(s.M), 'moment')}"
            /><em>${unit('moment')}</em>
          </div>
          <div class="f wide">
            <span class="no">Direction</span>
            <div class="seg">
              <button data-dir="1" class="${s.M >= 0 ? 'on' : ''}">↺ Counter</button
              ><button data-dir="-1" class="${s.M < 0 ? 'on' : ''}">↻ Clock</button>
            </div>
          </div>` + numberField(p + 'x', 'Position x', 'len');
    } else if (s.type === 'dist') {
      h +=
        numberField(p + 'w1', 'Start intensity', 'dist') +
        numberField(p + 'w2', 'End intensity', 'dist') +
        numberField(p + 'x', 'From', 'len') +
        numberField(p + 'x2', 'To', 'len');
    } else {
      h +=
        numberField(p + 'dT', 'Uniform change', 'temp') +
        numberField(p + 'dG', 'Bottom minus top', 'temp') +
        numberField(p + 'x', 'From', 'len') +
        numberField(p + 'x2', 'To', 'len') +
        html`<p class="help">
          A uniform change only causes force when the beam is held at both ends along its axis.
        </p>`;
    }
    h +=
      selectField(p + 'case', 'Load case', Object.entries(CASES)) +
      checkField(p + 'on_', 'Include in the analysis')
        .replace(/( checked)?>Incl/, (s.off ? '' : ' checked') + '>Incl')
        .replace('data-b=', 'data-toggle="' + s.id + '" data-x=');
  }
  return (
    h +
    html`<div class="acts">
      <button class="line" data-dup="${s.id}">Duplicate</button
      ><button class="line" data-del="${s.id}">Delete</button>
    </div>`
  );
}

export function describe(s) {
  const x = fmt(s.x, 'len');
  const r = s.x2 != null ? `${num(s.x, 'len')} to ${fmt(s.x2, 'len')}` : x;
  if (app.m.sups.includes(s)) {
    return [isPoint(s) ? supName(app.m, s.id) + '  ' + SUPPORTS[s.type].label : SUPPORTS[s.type].label, r];
  }
  if (s.type === 'point') {
    return [fmt(s.F, 'force') + (s.ang !== 90 ? `, ${sig(s.ang, 3)}°` : ''), x];
  }
  if (s.type === 'moment') {
    return [fmt(Math.abs(s.M), 'moment') + (s.M >= 0 ? ' ↺' : ' ↻'), x];
  }
  if (s.type === 'dist') {
    return [
      Math.abs(s.w1 - s.w2) < 1e-12 ? fmt(s.w1, 'dist') : `${num(s.w1, 'dist')} to ${fmt(s.w2, 'dist')}`,
      r,
    ];
  }
  return ['Temperature', r];
}
