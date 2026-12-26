import { UNITS, unitFactor } from './units';

/** Removes thousands separators (1,500 or 1,50,000). Any other comma, such as 2,5, is refused:
    reading it as 25 would be a silent factor of ten. */
function dropGrouping(s: string): string {
  const out = s.replace(/(?<![\d.])\d{1,3}(?:,\d{2,3})*,\d{3}(?![\d,])/g, (n) => n.replace(/,/g, ''));
  return out.includes(',') ? '' : out;
}

/** Reads "2.5", "3*1.2", "1/3", "250 mm", "12 ft" → base units; null when unreadable. */
export function parse(str: string, k: string): number | null {
  let s = dropGrouping(String(str).trim().replace(/−/g, '-'));
  if (!s) {
    return null;
  }
  let f = unitFactor(k);
  const table = UNITS[k] || UNITS.num;
  const names = Object.keys(table)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const norm = (x) =>
    x
      .toLowerCase()
      .replace(/[·.*\s-]/g, '')
      .replace(/\^/g, '')
      .replace(/²/g, '2')
      .replace(/³/g, '3')
      .replace(/⁴/g, '4');
  // the sum comes first (numbers may carry an exponent), then the unit, if any
  const [, sum, name] = /^((?:\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[\s()+*/^-])*)(.*)$/i.exec(s) ?? [];
  if (name) {
    const hit = names.find((n) => norm(n) === norm(name));
    if (!hit) {
      return null;
    }
    f = table[hit];
    s = sum.trim();
  }
  const v = calc(s);
  return v == null ? null : v * f;
}

export function calc(s: string): number | null {
  // + - * / ( ) and powers, no eval
  let i = 0;
  const ws = () => {
    while (s[i] === ' ') {
      i++;
    }
  };
  function atom() {
    ws();
    if (s[i] === '(') {
      i++;
      const v = add();
      ws();
      if (s[i++] !== ')') {
        throw 0;
      }
      return v;
    }
    if (s[i] === '-') {
      i++;
      return -atom();
    }
    if (s[i] === '+') {
      i++;
      return atom();
    }
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) {
      throw 0;
    }
    i += m[0].length;
    return +m[0];
  }
  function pow() {
    let v = atom();
    ws();
    if (s[i] === '^') {
      i++;
      v = v ** pow();
    }
    return v;
  }
  function mul() {
    let v = pow();
    for (;;) {
      ws();
      if (s[i] === '*') {
        i++;
        v *= pow();
      } else if (s[i] === '/') {
        i++;
        v /= pow();
      } else {
        return v;
      }
    }
  }
  function add() {
    let v = mul();
    for (;;) {
      ws();
      if (s[i] === '+') {
        i++;
        v += mul();
      } else if (s[i] === '-') {
        i++;
        v -= mul();
      } else {
        return v;
      }
    }
  }
  try {
    const v = add();
    ws();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}
