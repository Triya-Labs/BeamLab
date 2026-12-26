import { parseDxf } from '../../engine/dxf';
import { secById } from '../../engine/model';
import { FAMILY, REGION } from '../../engine/section/catalogue';
import { canTaper, secPrims, secProblem, secProps } from '../../engine/section/properties';
import { clone, esc, newId } from '../../engine/util';
import { $ } from '../dom';
import { editModel } from '../history';
import { html } from '../html';
import { app } from '../state';
import { drawCatalogue } from './catalogue-tab';
import { drawDrawingPanel, loadDraw } from './drawing-tab';
import { drawProperties } from './properties';
import { drawShapeControls, pickShape } from './shapes-tab';
import { drawing, isDraw, studio } from './state';
import { toast } from '../toast';

export function openStudio(segId: string, key: 'sec' | 'sec2' = 'sec') {
  const m = app.m;
  const s = m.segs.find((q) => q.id === segId);
  studio.seg = segId;
  studio.key = key;
  studio.sec = clone(secById(m, s[key] || s.sec));
  studio.tab = studio.sec.src === 'cat' ? 'cat' : studio.sec.src === 'draw' ? 'draw' : 'shape';
  if (key === 'sec2' && studio.tab === 'cat') {
    studio.tab = 'cat';
  }
  if (isDraw()) {
    loadDraw(studio.sec.prims);
  }
  if (studio.sec.src === 'cat' && studio.q === '' && studio.reg === '') {
    studio.reg = String(studio.sec.cat.reg);
  }
  drawFrame();
  $('studio').showModal();
  drawBody();
}

function drawFrame() {
  const m = app.m;
  const many = m.segs.length > 1;
  $('studio').innerHTML = html`<div class="st-top">
      <h2 id="st-t">${studio.key === 'sec2' ? 'Section at the end of the taper' : 'Choose a section'}</h2>
      <div class="seg" role="tablist">
        ${[
          ['cat', 'Catalogue'],
          ['shape', 'Standard shapes'],
          ['draw', 'Draw your own'],
        ]
          .map(
            ([k, t]) =>
              html`<button
                role="tab"
                data-st="${k}"
                class="${studio.tab === k ? 'on' : ''}"
                aria-selected="${studio.tab === k}"
              >
                ${t}
              </button>`,
          )
          .join('')}
      </div>
      <span class="grow"></span><button class="ghost" data-close>Cancel</button>
    </div>
    <div id="st-body"></div>
    <footer>
      <label for="st-name" class="small mute">Name</label
      ><input id="st-name" maxlength="60" value="${esc(studio.sec.name)}" /><button
        class="line"
        id="st-rot"
        title="Turn the section by 90°"
      >
        Turn 90°</button
      ><span class="grow"></span
      >${many && studio.key === 'sec' ? html`<label class="chk"><input type="checkbox" id="st-all" />Use for every segment</label>` : ''}<button
        class="solid"
        id="st-use"
      >
        Use this section
      </button>
    </footer>`;
  $('studio').onclick = onStudioClick;
  $('st-name').oninput = (e: any) => {
    studio.sec.name = e.target.value;
    studio.named = true;
  };
  $('st-rot').onclick = () => {
    studio.sec.rot = ((studio.sec.rot || 0) + 90) % 360;
    drawProperties();
    if (studio.tab !== 'cat' && studio.tab !== 'draw') {
      drawShapeControls();
    }
  };
  $('st-use').onclick = useSection;
}

function onStudioClick(e) {
  if (e.target === $('studio')) {
    return;
  }
  const b = e.target.closest('[data-st]');
  if (!b) {
    return;
  }
  studio.tab = b.dataset.st;
  if (studio.tab === 'draw' && !isDraw()) {
    const src = studio.sec;
    const ok = !secProblem(src);
    loadDraw(
      ok
        ? secPrims(src).map((p) => ({
            ...p,
            p: p.p && p.p.map((v) => v.slice()),
          }))
        : [],
    );
    studio.sec = {
      id: newId('s'),
      name: 'Drawn section',
      src: 'draw',
      rot: 0,
      prims: drawing.prims,
    };
  }
  if (studio.tab === 'shape' && studio.sec.src === 'draw') {
    pickShape('i');
  }
  for (const q of document.querySelectorAll<HTMLElement>('[data-st]')) {
    q.classList.toggle('on', q.dataset.st === studio.tab);
    q.setAttribute('aria-selected', String(q.dataset.st === studio.tab));
  }
  $('st-name').value = studio.sec.name;
  drawBody();
}

function useSection() {
  if (isDraw()) {
    studio.sec.prims = clone(drawing.prims);
  }
  const e = secProblem(studio.sec);
  if (e) {
    toast(e + '.');
    return;
  }
  if (!secProps(studio.sec)) {
    toast('This outline has no area. Close the shape and try again.');
    return;
  }
  const all = $('st-all') && $('st-all').checked;
  const m = app.m;
  const seg = m.segs.find((q) => q.id === studio.seg);
  const base = secById(m, seg.sec);
  if (studio.key === 'sec2' && !canTaper(base, studio.sec)) {
    toast(
      'A taper needs the same kind of shape at both ends. Change the start section first, or split the beam and use a step.',
    );
    return;
  }
  const same = m.secs.find(
    (q) =>
      JSON.stringify({
        ...q,
        id: 0,
      }) ===
      JSON.stringify({
        ...studio.sec,
        id: 0,
      }),
  );
  const n = same
    ? null
    : {
        ...clone(studio.sec),
        id: newId('s'),
        name: (studio.sec.name || 'Section').trim(),
      };
  editModel((q) => {
    if (n) {
      q.secs.push(n);
    }
    const id = n ? n.id : same.id;
    if (all) {
      for (const s of q.segs) {
        s.sec = id;
        if (s.sec2) {
          s.sec2 = null;
        }
      }
    } else {
      const s = q.segs.find((z) => z.id === studio.seg);
      s[studio.key] = id;
      if (studio.key === 'sec' && s.sec2 && !canTaper(n || same, secById(q, s.sec2))) {
        s.sec2 = null;
      }
    }
  });
  $('studio').close();
}

function drawBody() {
  const el = $('st-body');
  if (studio.tab === 'cat') {
    el.innerHTML = html`<div>
        <div class="flt">
          <input
            id="ct-q"
            type="search"
            placeholder="Search, for example ISMB 300 or W12"
            aria-label="Search sections"
            value="${esc(studio.q)}"
          /><select id="ct-r" aria-label="Country">
            <option value="">All countries</option>
            ${REGION.map((r, i) => html`<option value="${i}" ${studio.reg === String(i) ? ' selected' : ''}>${r[0]}</option>`).join('')}</select
          ><select id="ct-f" aria-label="Shape">
            <option value="">All shapes</option>
            ${FAMILY.map((r, i) => html`<option value="${i}" ${studio.fam === String(i) ? ' selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <p class="help" id="ct-n"></p>
        <div class="cat-box">
          <table class="cat">
            <thead></thead>
            <tbody></tbody>
          </table>
        </div>
      </div>
      <div id="st-pic"></div>
      <div id="st-prop"></div>`;
    $('ct-q').oninput = (e: any) => {
      studio.q = e.target.value;
      studio.show = 120;
      drawCatalogue();
    };
    $('ct-r').onchange = (e: any) => {
      studio.reg = e.target.value;
      studio.show = 120;
      drawCatalogue();
    };
    $('ct-f').onchange = (e: any) => {
      studio.fam = e.target.value;
      studio.show = 120;
      drawCatalogue();
    };
    drawCatalogue();
  } else if (studio.tab === 'shape') {
    if (studio.sec.src === 'cat') {
      const c = studio.sec;
      studio.sec = {
        id: c.id,
        name: c.name + ' (edited)',
        src: 'shape',
        shape: c.shape,
        d: {
          ...c.d,
        },
        rot: c.rot,
      };
      $('st-name').value = studio.sec.name;
    }
    el.innerHTML = '<div id="sh-l"></div><div id="st-pic"></div><div id="st-prop"></div>';
    drawShapeControls();
  } else {
    el.innerHTML = '<div id="dr-l" style="grid-column:span 2"></div><div id="st-prop"></div>';
    drawDrawingPanel();
  }
  drawProperties();
}

export function importDxf(t, name) {
  const p = parseDxf(t);
  if (!p.length) {
    toast(
      'No closed outlines found. The DXF needs closed polylines, circles, or lines and arcs that join up.',
    );
    return;
  }
  if (!$('studio').open) {
    studio.seg = app.m.segs[0].id;
    studio.key = 'sec';
  }
  studio.sec = {
    id: newId('s'),
    name: name || 'Imported outline',
    src: 'draw',
    rot: 0,
    prims: [],
  };
  loadDraw(p);
  studio.sec.prims = drawing.prims;
  studio.tab = 'draw';
  drawFrame();
  if (!$('studio').open) {
    $('studio').showModal();
  }
  drawBody();
  toast(`Imported ${p.length} outline${p.length > 1 ? 's' : ''}. Holes were detected automatically.`);
}
