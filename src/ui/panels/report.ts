import { esc } from '../../engine/util';
import { compose, reportParts } from '../../report/compose';
import { loadReportFonts } from '../../report/fonts';
import { toPdf, toSvg } from '../../report/output';
import { $ } from '../dom';
import { saveFile } from '../files';
import { html } from '../html';
import { app } from '../state';
import { toast } from '../toast';

/* ---------- flowing layout ---------- */
const PARTS = {
  input: 'Input data',
  diagrams: 'Diagrams',
  table: 'Values along the beam',
  checks: 'Checks with working',
  hand: 'Hand calculation',
  proof: 'Verification and basis',
};

export const reportPanel = (el: HTMLElement, live: boolean) => {
  const I = app.m.info || (app.m.info = {});
  if (!live || !el.querySelector('.rep')) {
    const f = (k, l) =>
      html`<div class="f">
        <span>${l}</span
        ><input id="ri-${k}" data-b="info.${k}" data-k="text" maxlength="80" value="${esc(I[k] || '')}" />
      </div>`;
    el.innerHTML = html`<div class="rep">
      <div class="side">
        <button class="solid" id="rp-dl" style="width:100%;min-height:44px">Download PDF</button>
        <h3 style="margin:18px 0 4px">Title block</h3>
        ${f('company', 'Company')}${f('project', 'Project')}${f('client', 'Client')}${f('doc', 'Document no.')}${f('rev', 'Revision')}${f('by', 'Prepared by')}${f('chk', 'Checked by')}${f('date', 'Date')}
        <h3 style="margin:18px 0 4px">Include</h3>
        ${Object.entries(PARTS)
          .map(
            ([k, t]) =>
              html`<label class="chk"
                ><input
                  type="checkbox"
                  data-part-on="${k}"
                  ${reportParts.on[k] ? ' checked' : ''}
                />${t}</label
              >`,
          )
          .join('')}
        <p class="help" id="rp-n" style="margin-top:10px"></p>
      </div>
      <div class="pages" id="rp-p"><p>Preparing the preview</p></div>
    </div>`;
    for (const c of el.querySelectorAll<HTMLInputElement>('[data-part-on]')) {
      c.onchange = () => {
        reportParts.on[c.dataset.partOn] = c.checked;
        drawPreview();
      };
    }
    $('rp-dl').onclick = async () => {
      const b = $('rp-dl');
      b.disabled = true;
      b.textContent = 'Building PDF';
      try {
        await loadReportFonts();
        const d = toPdf(compose(), app.m.name);
        await saveFile((app.m.name || 'Beam') + '.pdf', d.output('blob'));
      } catch (e) {
        console.error(e);
        toast('The PDF could not be built. Check the connection and try again.');
      }
      b.disabled = false;
      b.textContent = 'Download PDF';
    };
  }
  drawPreview();
};

let previewTicket = 0;

async function drawPreview() {
  const id = ++previewTicket;
  try {
    await loadReportFonts();
  } catch {
    const p = $('rp-p');
    if (p) {
      p.innerHTML =
        '<p>The report fonts could not be loaded. Check the connection and open this tab again.</p>';
    }
    return;
  }
  if (id !== previewTicket) {
    return;
  }
  const p = $('rp-p');
  if (!p) {
    return;
  }
  const r = compose();
  p.innerHTML = r.pages.map(toSvg).join('');
  $('rp-n').textContent = `${r.pages.length} page${r.pages.length > 1 ? 's' : ''}, A4`;
}
