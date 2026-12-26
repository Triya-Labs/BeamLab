import { setLength } from '../engine/edit';
import { toInput } from '../engine/format';
import { unit } from '../engine/units';
import { esc } from '../engine/util';
import { html } from './html';
import { app } from './state';

interface FieldOptions {
  /** Smallest value accepted, in base units. */
  min?: number;
  /** Only values above zero. */
  above0?: boolean;
}

export const numberField = (path: string, label: string, kind: string, o: FieldOptions = {}) => {
  const v = getPath(path) ?? 0;
  const idn = 'f-' + path.replace(/\W+/g, '-');
  return html`<div class="f">
    <span data-scrub="${idn}"><label for="${idn}">${label}</label></span
    ><input
      id="${idn}"
      data-b="${path}"
      data-k="${kind}"
      inputmode="decimal"
      autocomplete="off"
      value="${esc(toInput(v, kind))}"
      ${o.min != null ? ` data-min="${o.min}"` : ''}${o.above0 ? ' data-above0' : ''}
    /><em>${unit(kind)}</em>
  </div>`;
};

export const selectField = (path, label, opts) => {
  const v = getPath(path);
  const idn = 'f-' + path.replace(/\W+/g, '-');
  return html`<div class="f wide">
    <label for="${idn}">${label}</label
    ><select id="${idn}" data-b="${path}">
      ${opts.map(([k, t]) => html`<option value="${esc(k)}" ${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}
    </select>
  </div>`;
};

export const checkField = (path, label, title = '') =>
  html`<label class="chk" title="${esc(title)}"
    ><input
      type="checkbox"
      id="f-${path.replace(/\W+/g, '-')}"
      data-b="${path}"
      ${getPath(path) ? ' checked' : ''}
    />${label}</label
  >`;

/* path: "m.L", "opts.kb", "loads:ID:x", "secs:ID:d.bf", "view.snap" */
export function resolvePath(path) {
  let o;
  let k;
  if (path.includes(':')) {
    const [c, id, p] = path.split(':');
    o = app.m[c].find((z) => z.id === id);
    const s = p.split('.');
    k = s.pop();
    for (const q of s) {
      o = o[q];
    }
  } else {
    const s = path.split('.');
    k = s.pop();
    o = s[0] === 'm' ? app.m : s[0] === 'v' ? app.v : app.m[s[0]];
    for (const q of s.slice(1)) {
      o = o[q];
    }
  }
  return [o, k];
}

const getPath = (p) => {
  const [o, k] = resolvePath(p);
  return o ? o[k] : undefined;
};

/** Writes a field into the model. Returns a message when that removed something. */
export function setPath(p: string, v: any): string {
  if (p === 'm.L') {
    return setLength(app.m, v);
  }
  const [o, k] = resolvePath(p);
  if (o) {
    o[k] = v;
  }
  return '';
}
