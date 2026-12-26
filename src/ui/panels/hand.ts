import { sig } from '../../engine/format';
import { handcalc } from '../../engine/hand/handcalc';
import { placeText } from '../../engine/solver/moving';
import { proof } from '../../engine/solver/proof';
import { esc } from '../../engine/util';
import { $ } from '../dom';
import { html } from '../html';
import { plainTex, renderMath, texBlock, texFix, texInline } from '../math';
import { app } from '../state';
import { toast } from '../toast';

/* ---------- hand calculation ---------- */
const blockTable = (t) =>
  html`<div class="scroll">
    <table class="t" style="width:auto;min-width:min(100%,460px)">
      <thead>
        <tr>
          ${t.head.map((h, i) => `<th class="${i ? 'r' : ''}">${esc(h)}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${t.rows
          .map(
            (r, j) =>
              html`<tr class="${t.total && j === t.rows.length - 1 ? 'tot' : ''}">
                ${r.map((c, i) => `<td class="${i ? 'r' : ''}">${!i && t.math0 ? html`<span data-tex="${esc(c)}">${esc(plainTex(c))}</span>` : esc(c)}</td>`).join('')}
              </tr>`,
          )
          .join('')}
      </tbody>
    </table>
  </div>`;

export const handPanel = (el: HTMLElement, live: boolean) => {
  const h: any = handcalc(app.live, app.R, app.cur.combo.f, app.ck);
  const proof_ = proof(app.R);
  const kind = {
    statics: 'Solved by equilibrium alone',
    force: 'Solved by the force method',
    foundation: 'Beam on elastic foundation',
    none: 'Hand calculation not available for this layout',
  }[h.method];
  const st = $('work').scrollTop;
  el.innerHTML = html`<div class="hc">
    <div class="bar" style="padding:8px 0">
      <h2 style="font-size:22px">${kind}</h2>
      <span class="grow"></span><button class="line" id="cp-tex">Copy as LaTeX</button>
    </div>
    ${app.runs.length > 1 ? html`<p class="help">Combination: ${esc(app.cur.combo.name)}, factors included.</p>` : ''}${app.cur.place ? html`<p class="help">Moving load: ${placeText(app.cur.place, app.m)}.</p>` : ''}${h.blocks.map((b) => (b.h ? html`<h3>${texInline(b.h)}</h3>` : b.p ? html`<p>${texInline(b.p)}</p>` : b.e ? texBlock(b.e, b.key ? 'key' : '') : blockTable(b.t))).join('')}
    ${
      h.cmp
        ? html`<h3>Two routes, one answer</h3>
            <p>
              The numbers above come from equilibrium, virtual work and direct integration. The solver uses
              the stiffness method, a separate route.
            </p>
            <div class="scroll">
              <table class="t" style="width:auto;min-width:min(100%,520px)">
                <thead>
                  <tr>
                    <th>Quantity</th>
                    <th class="r">By hand</th>
                    <th class="r">Stiffness method</th>
                    <th class="r">Difference</th>
                  </tr>
                </thead>
                <tbody>
                  ${h.cmp
                    .map(
                      (c) =>
                        html`<tr>
                          <td>
                            <span data-tex="${esc(c[0])}">${esc(plainTex(c[0]))}</span>
                          </td>
                          <td class="r">${esc(c[1])}</td>
                          <td class="r">${esc(c[2])}</td>
                          <td class="r">${c[3] < 1e-6 ? 'none' : sig(c[3] * 100, 2) + '%'}</td>
                        </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
        : ''
    }
    <h3>Is the answer physically right?</h3>
    ${proof_
      .map(
        (p) =>
          html`<p style="display:flex;gap:12px;align-items:baseline">
            <b style="color:var(--${p.ok ? 'ok' : 'bad'});flex:none">${p.ok ? 'Yes' : 'Check'}</b
            ><span
              >${p.label}${p.note ? ' (' + p.note + ')' : ''}:
              <span data-tex="${esc(p.eq)}">${esc(plainTex(p.eq))}</span
              >${p.a != null ? `, ${sig(p.a / 1000, 5)} J against ${sig(p.b / 1000, 5)} J` : `, off by ${sig(p.rel, 2)} relative`}</span
            >
          </p>`,
      )
      .join('')}
  </div>`;
  if (live) {
    $('work').scrollTop = st;
  }
  renderMath(el);
  $('cp-tex').onclick = () => {
    const s = h.blocks
      .map((b) =>
        b.h
          ? `\\section*{${b.h}}`
          : b.p
            ? texFix(b.p)
            : b.e
              ? `\\[ ${texFix(b.e)} \\]`
              : `\\begin{tabular}{${b.t.head.map((_, i) => (i ? 'r' : 'l')).join('')}}\n${[b.t.head, ...b.t.rows].map((r) => r.map((c, i) => (b.t.math0 && !i && r !== b.t.head ? `$${c}$` : c)).join(' & ')).join(' \\\\\n')}\n\\end{tabular}`,
      )
      .join('\n\n');
    navigator.clipboard.writeText(s).then(
      () => toast('LaTeX copied'),
      () => toast('The browser blocked copying'),
    );
  };
};
