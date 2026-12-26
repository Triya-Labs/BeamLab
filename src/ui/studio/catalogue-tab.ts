import { num } from '../../engine/format';
import { REGION, ROW, fromRow } from '../../engine/section/catalogue';
import { unit } from '../../engine/units';
import { esc } from '../../engine/util';
import { catalogue, rows } from '../catalogue-data';
import { $ } from '../dom';
import { html } from '../html';
import { drawProperties } from './properties';
import { studio } from './state';

/* ---------- catalogue ---------- */
const COLUMNS = [
  [0, 'Section', null],
  [1, '', null, 'hs'],
  [3, 'Depth', 'dim'],
  [4, 'Mass', 'mass'],
  [6, 'Ix', 'I'],
  [8, 'Sx', 'S'],
];

const cellValue = (r, c) => (c === 3 ? r[3][0] : r[c]);

export async function drawCatalogue() {
  const n = $('ct-n');
  if (!rows) {
    n.textContent = 'Loading 4,923 sections';
    try {
      await catalogue();
    } catch {
      n.innerHTML =
        'The catalogue could not be loaded. <button class="line" id="ct-again">Try again</button>';
      $('ct-again').onclick = drawCatalogue;
      return;
    }
    if (!$('ct-n')) {
      return;
    }
  }
  const norm = (s) => s.toLowerCase().replace(/[\s_-]/g, '');
  const q = norm(studio.q);
  const [sc, sd] = studio.sort;
  const L = rows.filter(
    (r) =>
      (studio.reg === '' || r[1] === +studio.reg) &&
      (studio.fam === '' || r[2] === +studio.fam) &&
      (!q || norm(r[0]).includes(q)),
  );
  if (studio.sort[0] !== 5) {
    L.sort(
      (a, b) =>
        sd *
        (sc === 0
          ? a[0].localeCompare(b[0], undefined, {
              numeric: true,
            })
          : cellValue(a, sc) - cellValue(b, sc)),
    );
  }
  $('ct-n').textContent =
    `${L.length.toLocaleString('en-US')} section${L.length === 1 ? '' : 's'}${L.length ? '' : '. Try fewer letters, or another country.'}`;
  const t = document.querySelector<HTMLTableElement>('#studio .cat');
  t.tHead.innerHTML = html`<tr>
    ${COLUMNS.map(([c, h, k, cl]) => `<th class="${cl || ''}"${sc === c ? ` aria-sort="${sd > 0 ? 'ascending' : 'descending'}"` : ''}>${h ? html`<button data-sort="${c}">${h}${k ? `, ${unit(k)}` : ''}${sc === c ? (sd > 0 ? ' ↑' : ' ↓') : ''}</button>` : ''}</th>`).join('')}
  </tr>`;
  t.tBodies[0].innerHTML =
    L.slice(0, studio.show)
      .map(
        (r) =>
          html`<tr
            data-i="${rows.indexOf(r)}"
            tabindex="0"
            class="${studio.sec.src === 'cat' && studio.sec.name === r[0] && studio.sec.cat.reg === r[1] ? 'on' : ''}"
          >
            <td>
              ${esc(r[0])}${r[14] & (ROW.conflict | ROW.guessed) ? '<span class="fl" title="Catalogue data conflicts with its own dimensions"></span>' : ''}
            </td>
            <td class="hs mute">${REGION[r[1]][1]}</td>
            <td>${num(r[3][0], 'dim')}</td>
            <td>${num(r[4], 'mass')}</td>
            <td>${num(r[6] * 1e4, 'I')}</td>
            <td>${num(r[8] * 1e3, 'S')}</td>
          </tr>`,
      )
      .join('') +
    (L.length > studio.show
      ? html`<tr>
          <td colspan="6">
            <button class="line" id="ct-more">Show ${Math.min(300, L.length - studio.show)} more</button>
          </td>
        </tr>`
      : '');
  t.onclick = (e: any) => {
    const b = e.target.closest('[data-sort]');
    if (b) {
      const c = +b.dataset.sort;
      studio.sort = [c, studio.sort[0] === c ? -studio.sort[1] : 1];
      drawCatalogue();
      return;
    }
    if (e.target.id === 'ct-more') {
      studio.show += 300;
      drawCatalogue();
      return;
    }
    const r = e.target.closest('tr[data-i]');
    if (r) {
      choose(r);
    }
  };
  t.onkeydown = (e: any) => {
    const r = e.target.closest('tr[data-i]');
    if (r && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      choose(r);
    }
  };
  const choose = (r) => {
    studio.sec = fromRow(rows[+r.dataset.i]);
    $('st-name').value = studio.sec.name;
    for (const q of t.querySelectorAll('tr.on')) {
      q.classList.remove('on');
    }
    r.classList.add('on');
    drawProperties();
  };
}
