export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );

let uid = 0;

export const newId = (p) => p + (Date.now() % 1e7).toString(36) + (++uid).toString(36);

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const lerp = (a, b, t) => a + (b - a) * t;

export const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));
