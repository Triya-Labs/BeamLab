import { blankModel } from '../engine/examples';
import { toUnit } from '../engine/format';
import { supName } from '../engine/model';
import { parseProject } from '../engine/project';
import { placeText } from '../engine/solver/moving';
import { SYSTEMS, setSys, sys, unit } from '../engine/units';
import { HELP_URL } from '../links';
import { showAbout, showExamples, showHelp } from './dialogs';
import { $ } from './dom';
import { diagramSvg } from './export-svg';
import { loadModel } from './history';
import { app } from './state';
import { importDxf } from './studio/dialog';
import { toast } from './toast';

/* ---------- files ---------- */
/** Offers data as a download. */
export function saveFile(name: string, data: string | Blob) {
  const fn = name
    .replace(/[^\p{L}\p{N} ._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  a.download = fn;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const fileBase = () => (app.m.name || 'Beam').trim() || 'Beam';

const csvText = (s: string) => `"${String(s).replace(/"/g, '""')}"`;

function exportCsv() {
  const R = app.R;
  if (!R.ok) {
    return toast('Fix the beam first, then export.');
  }
  const u = (k) => unit(k);
  const q = [
    `Beam Lab results,${csvText(app.m.name)}`,
    `Combination,${csvText(app.cur.combo.name)}`,
    ...(app.cur.place ? [`Moving load,${csvText(placeText(app.cur.place, app.m))}`] : []),
    '',
    `Support,x (${u('len')}),Vertical reaction (${u('force')}),Moment (${u('moment')}),Horizontal (${u('force')})`,
  ];
  const n = (v, k) => +toUnit(v, k).toPrecision(8);
  for (const r of R.reac) {
    q.push(
      [supName(app.m, r.id), n(r.x, 'len'), n(r.Fy, 'force'), n(r.M, 'moment'), n(r.Fx, 'force')].join(','),
    );
  }
  q.push(
    '',
    `x (${u('len')}),V (${u('force')}),M (${u('moment')}),N (${u('force')}),Slope (${u('slope')}),Deflection (${u('defl')})`,
  );
  const s = R.s;
  for (let i = 0; i < s.x.length; i++) {
    if (i && s.x[i] === s.x[i - 1] && s.V[i] === s.V[i - 1] && s.M[i] === s.M[i - 1]) {
      continue;
    }
    q.push(
      [
        n(s.x[i], 'len'),
        n(s.V[i], 'force'),
        n(s.M[i], 'moment'),
        n(s.N[i], 'force'),
        n(s.t[i], 'slope'),
        n(s.v[i], 'defl'),
      ].join(','),
    );
  }
  saveFile(fileBase() + ' results.csv', q.join('\n'));
}

export async function openFile(f) {
  try {
    const t = await f.text();
    if (/\.dxf$/i.test(f.name)) {
      importDxf(t, f.name.replace(/\.dxf$/i, ''));
      return;
    }
    const j = JSON.parse(t);
    const m = parseProject(j.model || j);
    if (SYSTEMS[j.units]) {
      setSys(j.units);
    }
    loadModel(m);
    toast(`Opened ${f.name}`);
  } catch (e) {
    toast(e instanceof SyntaxError ? 'This file is not a Beam Lab project.' : e.message);
  }
}

export const fileActions = {
  ex: () => showExamples(),
  new() {
    loadModel(blankModel());
  },
  open() {
    $('file').click();
  },
  save() {
    saveFile(
      fileBase() + ' beamlab.json',
      JSON.stringify(
        {
          app: 'Beam Lab',
          version: 1,
          units: sys,
          model: app.m,
        },
        null,
        1,
      ),
    );
  },
  csv: exportCsv,
  svg() {
    const s = diagramSvg();
    if (s) {
      saveFile(fileBase() + ' diagrams.svg', s);
    }
  },
  async png() {
    const s = diagramSvg();
    if (!s) {
      return;
    }
    const i = new Image();
    i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
    await i.decode();
    const c = document.createElement('canvas');
    c.width = i.width * 2;
    c.height = i.height * 2;
    const x = c.getContext('2d');
    x.scale(2, 2);
    x.drawImage(i, 0, 0);
    c.toBlob((b) => saveFile(fileBase() + ' diagrams.png', b));
  },
  guide: () => window.open(HELP_URL, '_blank'),
  help: showHelp,
  about: showAbout,
};
