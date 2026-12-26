import { unit, unitFactor } from './units';

function groupThousands(s) {
  // thousands separators on the integer part
  const m = /^(-?)(\d+)(\.\d+)?$/.exec(s);
  if (!m) {
    return s;
  }
  return m[1] + m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (m[3] || '');
}

/** Significant-figure format that never shows exponent for everyday sizes. */
export function sig(v, n = 4, grouped = true) {
  if (v == null || Number.isNaN(v)) {
    return '–';
  }
  if (!Number.isFinite(v)) {
    return v > 0 ? '∞' : '−∞';
  }
  const a = Math.abs(v);
  if (a < 1e-12) {
    return '0';
  }
  if (a >= 1e9 || a < 1e-4) {
    const e = Math.floor(Math.log10(a));
    const m = v / 10 ** e;
    return m.toFixed(n - 1).replace(/\.?0+$/, '') + 'e' + e;
  }
  const d = Math.max(0, n - 1 - Math.floor(Math.log10(a)));
  let s = v.toFixed(Math.min(d, 8));
  if (s.includes('.')) {
    s = s.replace(/\.?0+$/, '');
  }
  if (s === '-0') {
    s = '0';
  }
  return grouped ? groupThousands(s) : s;
}

export const toUnit = (v, k) => v / unitFactor(k);

export const num = (v, k, n = 4) => sig(toUnit(v, k), n).replace('-', '−');

export const fmt = (v, k, n = 4) => {
  const u = unit(k);
  return num(v, k, n) + (u && u !== '°' ? ' ' + u : u);
};

/** Plain number string for an <input>. */
export const toInput = (v, k) => (v == null || Number.isNaN(v) ? '' : String(+toUnit(v, k).toPrecision(7)));
