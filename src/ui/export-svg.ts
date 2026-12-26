import { placeText } from '../engine/solver/moving';
import { drawBeam, profile } from '../render/beam';
import { drawDiagram } from '../render/diagram';
import { INK, SvgG } from '../render/svg';
import { DIAGRAMS, diagramKeys } from './diagram-info';
import { bandFor } from './compute';
import { app } from './state';
import { toast } from './toast';

/** Stand-alone SVG of beam and diagrams with fixed colours. */
export const diagramSvg = () => {
  if (!app.R.ok) {
    toast('Fix the beam first, then export.');
    return null;
  }
  const W = 1000;
  const ml = 70;
  const L = app.m.L;
  const X = (x) => ml + (x / L) * (W - 2 * ml);
  const g = new SvgG();
  const C = {
    ...INK,
    size: 13,
    k: 1,
  };
  const R = app.R;
  const th = 60;
  const yt0 = 130;
  const cy = yt0 + th / 2;
  const pr = profile(app.m, th, 12);
  const up = [];
  const lo = [];
  g.rect(0, 0, W, 2000, {
    f: '#fff',
  });
  g.text(ml, 26, app.m.name, {
    size: 18,
    b: 1,
    f: C.ink,
  });
  g.text(W - ml, 26, app.cur.combo.name + (app.cur.place ? `, ${placeText(app.cur.place, app.m)}` : ''), {
    size: 13,
    a: 'end',
    f: C.mute,
  });
  for (let i = 0; i <= 200; i++) {
    const x = (L * i) / 200;
    const z = pr(x) / 2;
    up.push([X(x), cy - z]);
    lo.push([X(x), cy + z]);
  }
  g.poly(
    [...up, ...lo.reverse()],
    {
      f: C.steel,
      s: C.ink,
      w: 1.5,
    },
    true,
  );
  drawBeam(g, app.live, {
    X,
    yt: (x) => cy - pr(x) / 2,
    yb: (x) => cy + pr(x) / 2,
    yc: () => cy,
    yt0,
    yb0: yt0 + th,
    T: C,
    k: 1,
    reac: true,
    R,
    dims: yt0 + th + 150,
    x0: 4,
    x1: W - 4,
  });
  let y = yt0 + th + 176;
  for (const k of diagramKeys(R)) {
    g.text(ml, y + 12, DIAGRAMS[k][0], {
      size: 14,
      b: 1,
      f: C.ink,
    });
    drawDiagram(g, R, k, {
      X,
      y: y + 14,
      h: 150,
      T: C,
      x0: 6,
      x1: W - 6,
      flip: k === 'M' && app.v.flip,
      band: bandFor(k),
    });
    y += 172;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y + 10}" viewBox="0 0 ${W} ${y + 10}" font-family="Archivo,Helvetica,Arial,sans-serif"><style>.halo{paint-order:stroke;stroke:#fff;stroke-width:4px}</style>${g}</svg>`;
};
