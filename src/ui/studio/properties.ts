import { fmt, sig } from '../../engine/format';
import { FAMILY, REGION } from '../../engine/section/catalogue';
import { secProblem, secProps } from '../../engine/section/properties';
import { esc } from '../../engine/util';
import { drawSection } from '../../render/section';
import { SvgG, UI } from '../../render/svg';
import { $ } from '../dom';
import { html } from '../html';
import { app } from '../state';
import { drawing, isDraw, studio } from './state';

/* ---------- drawing and properties ---------- */
export function drawProperties() {
  const s = studio.sec;
  if (isDraw()) {
    s.prims = drawing.prims;
  }
  const err = secProblem(s);
  const p = err ? null : secProps(s);
  const pic = $('st-pic');
  const pr = $('st-prop');
  const e = $('sh-e');
  if (e) {
    e.textContent = err ? err + '.' : '';
  }
  if (pic) {
    const w = pic.clientWidth - 32 || 360;
    const h = 330;
    const g = new SvgG();
    if (p) {
      drawSection(
        g,
        s,
        {
          x: 14,
          y: 0,
          w: w - 14,
          h,
        },
        UI,
        {
          dims: true,
          pad: 44,
        },
      );
    }
    pic.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">${g}</svg>${catalogueNote(s, p)}`;
    const b = pic.querySelector('[data-geo]');
    if (b) {
      b.onclick = () => {
        s.geo = !s.geo;
        drawProperties();
      };
    }
  }
  if (!p) {
    pr.innerHTML = html`<h3>Properties</h3>
      <p class="help">${esc(err || 'Draw a closed shape to see its properties.')}</p>`;
    return;
  }
  const g = p.geo;
  const ro = app.m.mats[0].rho || 7.85e-9;
  const row = (l, v) =>
    html`<dt>${l}</dt>
      <dd>${v}</dd>`;
  pr.innerHTML = html`<h3 style="margin-bottom:8px">
      Properties${s.src === 'cat' ? (s.geo ? ', from dimensions' : ', from catalogue') : ''}
    </h3>
    <dl class="kv">
      ${row('Area A', fmt(p.A, 'area'))}${row('Mass', fmt(p.A * ro * 1e6, 'mass'))}${row('I, bending axis', fmt(p.I, 'I'))}${row('I, other axis', fmt(p.Iy, 'I'))}${row('S top', fmt(p.St, 'S'))}${row('S bottom', fmt(p.Sb, 'S'))}${row('Plastic modulus Z', fmt(p.Z, 'S'))}${row('Shape factor', sig(p.Z / p.S, 3))}${row('Radius of gyration', fmt(p.r, 'dim'))}${row('Radius, other axis', fmt(p.ry, 'dim'))}${row('Centroid from bottom', fmt(g.cb, 'dim'))}${row('Centroid from left', fmt(g.cl, 'dim'))}${row('Shear area', fmt(p.As, 'area'))}${row('Peak shear Q/Ib', sig(p.tk * p.A, 3) + ' × 1/A')}${p.J ? row('Torsion constant J', fmt(p.J, 'I')) : ''}${p.Cw ? row('Warping constant Cw', fmt(p.Cw, 'Cw')) : ''}${Math.abs(g.Ixy) > 0.002 * Math.max(g.I, g.Iy) ? row('Product of inertia', fmt(g.Ixy, 'I')) + row('Principal I, largest', fmt(g.Imax, 'I')) + row('Principal I, smallest', fmt(g.Imin, 'I')) + row('Principal angle', sig((g.theta * 180) / Math.PI, 3) + '°') : ''}
    </dl>`;
}

function catalogueNote(s, p) {
  if (!p || s.src !== 'cat') {
    return s.src === 'shape' && !p ? '' : '';
  }
  const g = p.geo;
  const c = s.cat;
  const w = (s.rot || 0) % 180;
  const I = w ? c.Iy : c.Ix;
  const dA = c.A / g.A - 1;
  const dI = I ? I / g.I - 1 : 0;
  const pc = (v) => (v > 0 ? '+' : '−') + sig(Math.abs(v) * 100, 2) + '%';
  return html`<p class="help">
      ${REGION[c.reg][0]}, ${FAMILY[c.fam]}. Compared with plain rectangles from the listed dimensions, the
      listed area is ${pc(dA)} and the listed I is ${pc(dI)}.
    </p>
    ${c.fl & 4 ? '<p style="border-left:0;padding:8px 10px;background:var(--hot);color:#1b1b1b;border-radius:6px;font-size:14px">The listed properties do not fit the listed dimensions. Beam Lab uses the values computed from the dimensions unless you switch. Confirm with the mill standard.</p>' : c.fl & 8 ? '<p class="help">A dimension was missing in the source, so it was worked out from the listed area.</p>' : c.fl & 1 ? '<p class="help">The source catalogue corrected at least one value of this row.</p>' : ''}<button
      class="line"
      data-geo
    >
      ${s.geo ? 'Use catalogue values' : 'Use values from dimensions'}
    </button>`;
}
