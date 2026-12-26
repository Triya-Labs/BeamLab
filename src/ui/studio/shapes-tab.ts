import { sig, toInput, toUnit } from '../../engine/format';
import { parse } from '../../engine/parse';
import { SHAPES } from '../../engine/section/shapes';
import { unit } from '../../engine/units';
import { esc, newId } from '../../engine/util';
import { $ } from '../dom';
import { html } from '../html';
import { sectionThumb } from '../icons';
import { drawProperties } from './properties';
import { studio } from './state';

/* ---------- standard shapes ---------- */
const shapeThumb = (k) => {
  const d = Object.fromEntries(SHAPES[k].f.map((f) => [f[0], f[2]]));
  return sectionThumb(
    {
      src: 'shape',
      shape: k,
      d,
      rot: 0,
    },
    46,
    46,
  );
};

export function pickShape(k) {
  studio.sec = {
    id: newId('s'),
    name: SHAPES[k].label,
    src: 'shape',
    shape: k,
    d: Object.fromEntries(SHAPES[k].f.map((f) => [f[0], f[2]])),
    rot: 0,
  };
  studio.named = false;
}

export function drawShapeControls() {
  const el = $('sh-l');
  const s = studio.sec;
  const gr: Record<string, string[]> = {};
  for (const k in SHAPES) {
    (gr[SHAPES[k].group] = gr[SHAPES[k].group] || []).push(k);
  }
  el.innerHTML = html`<h3 style="margin-bottom:4px">${esc(SHAPES[s.shape].label)}</h3>
    ${SHAPES[s.shape].f.map(([k, l]) => html`<div class="f"><label for="sd-${k}">${l}</label><input id="sd-${k}" data-d="${k}" inputmode="decimal" value="${toInput(s.d[k] || 0, 'dim')}" /><em>${unit('dim')}</em></div>`).join('')}
    <p id="sh-e" style="color:var(--bad)"></p>
    ${Object.entries(gr)
      .map(
        ([g, ks]) =>
          html`<h3 style="margin:16px 0 6px">${g}</h3>
            <div class="shapes">
              ${ks.map((k) => html`<button data-sh="${k}" class="${k === s.shape ? 'on' : ''}">${shapeThumb(k)}${SHAPES[k].label}</button>`).join('')}
            </div>`,
      )
      .join('')}`;
  el.oninput = (e: any) => {
    const k = e.target.dataset.d;
    if (!k) {
      return;
    }
    const v = parse(e.target.value, 'dim');
    e.target.classList.toggle('bad', v == null || v < 0);
    if (v != null && v >= 0) {
      s.d[k] = v;
      if (s.d.k) {
        delete s.d.k;
      }
      if (!studio.named) {
        autoName();
      }
      drawProperties();
    }
  };
  el.onclick = (e: any) => {
    const b = e.target.closest('[data-sh]');
    if (b) {
      pickShape(b.dataset.sh);
      autoName();
      drawShapeControls();
      drawProperties();
    }
  };
}

function autoName() {
  const s = studio.sec;
  const n = (v) => sig(toUnit(v, 'dim'), 4).replace(/,/g, '');
  const d = s.d;
  const u = {
    pipe: () => `Pipe ${n(d.od)} × ${n(d.t)}`,
    shell: () => `Shell ${n(d.id)} ID × ${n(d.t)}`,
    rhs: () => `RHS ${n(d.h)} × ${n(d.b)} × ${n(d.t)}`,
    rect: () => `Rectangle ${n(d.b)} × ${n(d.h)}`,
    round: () => `Round ${n(d.d)}`,
    i: () => `I ${n(d.d)} × ${n(d.bf)}`,
    channel: () => `Channel ${n(d.d)} × ${n(d.bf)}`,
    tee: () => `Tee ${n(d.d)} × ${n(d.bf)}`,
    angle: () => `Angle ${n(d.h)} × ${n(d.b)} × ${n(d.t)}`,
    box: () => `Box ${n(d.h)} × ${n(d.b)}`,
  }[s.shape];
  s.name = u ? u() : SHAPES[s.shape].label;
  $('st-name').value = s.name;
}
