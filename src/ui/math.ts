import { esc } from '../engine/util';
import { html } from './html';

/* ---------- equations on screen ---------- */
type Katex = typeof import('katex').default;

let katex: Katex | null = null;

let loading: Promise<Katex> | null = null;

/** The renderer is a separate chunk, fetched the first time an equation is shown. */
export const loadKatex = () =>
  (loading ||= import('./katex')
    .then((k) => (katex = k.default))
    .catch((e) => {
      loading = null;
      throw e;
    }));

export const texFix = (s) =>
  s.replace(/\\text\{([^{}]*·[^{}]*)\}/g, (_, t) =>
    t
      .split('·')
      .map((q) => `\\text{${q}}`)
      .join('{\\cdot}'),
  );

export const plainTex = (s) =>
  s
    .replace(/\\(?:d|t)?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)')
    .replace(/\\text\{([^{}]*)\}/g, '$1')
    .replace(/\\,|\\;|\\quad|\\qquad/g, ' ')
    .replace(/\\(?:left|right)/g, '')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/[{}]/g, '');

export function renderMath(el) {
  const q = [...el.querySelectorAll('[data-tex]')] as any[];
  if (!q.length) {
    return;
  }
  const go = (k: Katex) => {
    for (const e of q) {
      if (e.isConnected || !e._d) {
        e._d = 1;
        try {
          k.render(texFix(e.dataset.tex), e, {
            throwOnError: false,
            strict: false,
            displayMode: false,
          });
        } catch {
          /* keep text */
        }
      }
    }
  };
  if (katex) {
    go(katex);
  } else {
    loadKatex()
      .then(go)
      .catch(() => {});
  }
}

export const texBlock = (s, c = '') =>
  html`<div class="eq ${c}" data-tex="${esc(s)}">${esc(plainTex(s))}</div>`;

export const texInline = (s) =>
  esc(s).replace(/\$([^$]+)\$/g, (_, a) => html`<span data-tex="${a}">${plainTex(a)}</span>`);
