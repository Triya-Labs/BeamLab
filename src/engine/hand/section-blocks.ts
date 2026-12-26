import { sig } from '../format';
import { plainNumber } from './helpers';
import { secProps } from '../section/properties';
import { tx } from '../tex';
import { unit } from '../units';

export function secParts(sec) {
  // rectangles that make up a standard shape, before rotation: [name, b, h, x, y, sign]
  const d = sec.d;
  const o = [];
  const R = (n, b, h, x, y, s = 1) => b > 0 && h > 0 && o.push([n, b, h, x, y, s]);
  switch (sec.shape) {
    case 'i':
      R('Bottom flange', d.bf, d.tf, 0, d.tf / 2);
      R('Web', d.tw, d.d - 2 * d.tf, 0, d.d / 2);
      R('Top flange', d.bf, d.tf, 0, d.d - d.tf / 2);
      break;
    case 'iu':
      R('Bottom flange', d.bb, d.tb, 0, d.tb / 2);
      R('Web', d.tw, d.d - d.tt - d.tb, 0, d.tb + (d.d - d.tt - d.tb) / 2);
      R('Top flange', d.bt, d.tt, 0, d.d - d.tt / 2);
      break;
    case 'icp':
      R('Bottom plate', d.bp, d.tp, 0, -d.tp / 2);
      R('Bottom flange', d.bf, d.tf, 0, d.tf / 2);
      R('Web', d.tw, d.d - 2 * d.tf, 0, d.d / 2);
      R('Top flange', d.bf, d.tf, 0, d.d - d.tf / 2);
      R('Top plate', d.bp, d.tp, 0, d.d + d.tp / 2);
      break;
    case 'channel':
      R('Bottom flange', d.bf, d.tf, d.bf / 2, d.tf / 2);
      R('Web', d.tw, d.d - 2 * d.tf, d.tw / 2, d.d / 2);
      R('Top flange', d.bf, d.tf, d.bf / 2, d.d - d.tf / 2);
      break;
    case 'channel2':
      for (const s of [1, -1]) {
        R('Bottom flange', d.bf, d.tf, s * (d.g / 2 + d.bf / 2), d.tf / 2);
        R('Web', d.tw, d.d - 2 * d.tf, s * (d.g / 2 + d.tw / 2), d.d / 2);
        R('Top flange', d.bf, d.tf, s * (d.g / 2 + d.bf / 2), d.d - d.tf / 2);
      }
      break;
    case 'tee':
      R('Stem', d.tw, d.d - d.tf, 0, (d.d - d.tf) / 2);
      R('Flange', d.bf, d.tf, 0, d.d - d.tf / 2);
      break;
    case 'angle':
      R('Vertical leg', d.t, d.h, d.t / 2, d.h / 2);
      R('Horizontal leg', d.b - d.t, d.t, d.t + (d.b - d.t) / 2, d.t / 2);
      break;
    case 'angle2':
      for (const s of [1, -1]) {
        R('Vertical leg', d.t, d.h, s * (d.g / 2 + d.t / 2), d.h / 2);
        R('Horizontal leg', d.b - d.t, d.t, s * (d.g / 2 + d.t + (d.b - d.t) / 2), d.h - d.t / 2);
      }
      break;
    case 'rhs':
      R('Outer rectangle', d.b, d.h, 0, d.h / 2);
      R('Hollow', d.b - 2 * d.t, d.h - 2 * d.t, 0, d.h / 2, -1);
      break;
    case 'box':
      R('Outer rectangle', d.b, d.h, 0, d.h / 2);
      R('Hollow', d.b - 2 * d.tw, d.h - 2 * d.tf, 0, d.h / 2, -1);
      break;
    case 'rect':
      R('Rectangle', d.b, d.h, 0, d.h / 2);
      break;
    case 'ring':
      R('Shell strip', d.bs, d.ts, 0, d.ts / 2);
      R('Ring web', d.tw, d.hw, 0, d.ts + d.hw / 2);
      R('Ring flange', d.bf, d.tf, 0, d.ts + d.hw + d.tf / 2);
      break;
  }
  const r = (sec.rot || 0) % 360;
  return o.map(([n, b, h, x, y, s]) =>
    r === 90
      ? [n, h, b, -y, x, s]
      : r === 180
        ? [n, b, h, -x, -y, s]
        : r === 270
          ? [n, h, b, y, -x, s]
          : [n, b, h, x, y, s],
  );
}

export function secHand(sec) {
  const p = secProps(sec);
  const B = [];
  const g = p.geo;
  const L = 'dim';
  B.push({
    h: `Section properties: ${sec.name}`,
  });
  if ((sec.shape === 'pipe' || sec.shape === 'shell') && sec.src !== 'draw') {
    const D = g.h;
    const i = D - 2 * (sec.d.t - (sec.d.ca || 0));
    B.push(
      {
        e: `D_o = ${tx.q(D, L)},\\qquad D_i = D_o - 2(t - c) = ${tx.q(i, L)}`,
      },
      {
        e: `A = \\frac{\\pi}{4}\\left(D_o^2 - D_i^2\\right) = ${tx.q(g.A, 'area')}`,
      },
      {
        e: `I = \\frac{\\pi}{64}\\left(D_o^4 - D_i^4\\right) = ${tx.q(g.I, 'I')}`,
      },
    );
  } else if (sec.shape === 'round' && sec.src !== 'draw') {
    B.push({
      e: `A = \\frac{\\pi d^2}{4} = ${tx.q(g.A, 'area')},\\qquad I = \\frac{\\pi d^4}{64} = ${tx.q(g.I, 'I')}`,
    });
  } else {
    const ps = sec.src === 'draw' ? [] : secParts(sec);
    if (ps.length) {
      const y0 = Math.min(...ps.map((q) => q[4] - q[2] / 2));
      let A = 0;
      let S = 0;
      for (const q of ps) {
        A += q[5] * q[1] * q[2];
        S += q[5] * q[1] * q[2] * (q[4] - y0);
      }
      const yc = S / A;
      B.push({
        p: 'Split the shape into rectangles. Heights $y$ are measured from the bottom fibre.',
      });
      const rows = ps.map(([n, b, h, , y, s]) => {
        const a = s * b * h;
        const dy = y - y0 - yc;
        return [
          n,
          `${plainNumber(b, L)} × ${plainNumber(h, L)}`,
          tx.n(a, 'area'),
          tx.n(y - y0, L),
          tx.n((s * b * h ** 3) / 12, 'I'),
          tx.n(a * dy * dy, 'I'),
        ];
      });
      let I0 = 0;
      let Ad = 0;
      for (const [, b, h, , y, s] of ps) {
        I0 += (s * b * h ** 3) / 12;
        Ad += s * b * h * (y - y0 - yc) ** 2;
      }
      rows.push(['Total', '', tx.n(A, 'area'), tx.n(yc, L), tx.n(I0, 'I'), tx.n(Ad, 'I')]);
      const u = (k) => unit(k);
      B.push({
        t: {
          head: [
            'Part',
            `b × h, ${u(L)}`,
            `A, ${u('area')}`,
            `y, ${u(L)}`,
            `bh³/12, ${u('I')}`,
            `Ad², ${u('I')}`,
          ],
          rows: rows.map((r) => r.map((c) => String(c).replace(/\{,\}/g, ','))),
          total: true,
        },
      });
      B.push({
        e: `\\bar y = \\frac{\\Sigma Ay}{\\Sigma A} = ${tx.q(yc, L)},\\qquad I = \\Sigma\\left(\\frac{bh^3}{12} + Ad^2\\right) = ${tx.q(I0 + Ad, 'I')}`,
      });
    } else {
      B.push(
        {
          p: 'No textbook formula covers this outline, so the width $b(y)$ is integrated strip by strip.',
        },
        {
          e: `A = \\int b\\,dy = ${tx.q(g.A, 'area')},\\qquad \\bar y = \\frac1A\\int y\\,b\\,dy = ${tx.q(g.cb, L)}`,
        },
        {
          e: `I = \\int (y-\\bar y)^2\\,b\\,dy = ${tx.q(g.I, 'I')}`,
        },
      );
    }
  }
  if (p.source === 'catalogue') {
    B.push({
      p: `The catalogue lists $I = ${tx.q(p.I, 'I')}$, which is ${sig(Math.abs(p.I / g.I - 1) * 100, 2)}% ${p.I >= g.I ? 'above' : 'below'} the value from plain rectangles${p.I >= g.I ? ' because it includes the root fillets' : ''}. The catalogue value is used from here on.`,
    });
  }
  B.push({
    e: `S_t = \\frac{I}{c_t} = \\frac{${tx.n(p.I, 'I')}\\,\\text{${unit('I').replace('⁴', '')}}^4}{${tx.q(g.ct, L)}} = ${tx.q(p.St, 'S')},\\qquad S_b = \\frac{I}{c_b} = ${tx.q(p.Sb, 'S')}`,
  });
  return B;
}
