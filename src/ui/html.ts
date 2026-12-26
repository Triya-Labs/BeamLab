/** Template tag for markup. It only joins the pieces; escape user text with `esc` before passing it in. */
export const html = (parts: TemplateStringsArray, ...values: unknown[]): string =>
  parts.reduce((out, part, i) => out + part + (i < values.length ? String(values[i]) : ''), '');
