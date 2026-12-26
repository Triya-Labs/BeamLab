import { sig, toUnit } from './format';
import { unit } from './units';

export const tx = {
  n: (v: number, k: string, d = 4) => sig(toUnit(v, k), d).replace(/,/g, '{,}'),
  u: (k) => {
    const u = unit(k);
    return u
      ? '\\,\\text{' +
          u.replace(/[²³⁴⁶]$/, '') +
          '}' +
          ({
            '²': '^2',
            '³': '^3',
            '⁴': '^4',
            '⁶': '^6',
          }[u.slice(-1)] || '')
      : '';
  },
  q: (v: number, k: string, d?: number) => tx.n(v, k, d) + tx.u(k),
  r: (v, d = 3) => sig(v, d).replace(/,/g, '{,}'),
};
