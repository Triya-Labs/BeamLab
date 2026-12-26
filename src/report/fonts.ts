import type { jsPDF } from 'jspdf';
import { loadKatex } from '../ui/math';

const FONT = {
  sans: 'Archivo-400',
  bold: 'Archivo-600',
  main: 'KaTeX_Main-Regular',
  math: 'KaTeX_Math-Italic',
};

let readyPromise = null;

let fontFiles = null;

let Pdf: typeof jsPDF;

let meter: jsPDF;

const toBase64 = (b) => {
  const u = new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) {
    s += String.fromCharCode(...u.subarray(i, i + 8192));
  }
  return btoa(s);
};

export function loadReportFonts() {
  return (
    readyPromise ||
    (readyPromise = (async () => {
      const f = Object.keys(FONT);
      const [pdf, , ...bufs] = await Promise.all([
        import('jspdf'),
        loadKatex().catch(() => 0), // its fonts draw the maths in the preview
        ...f.map((k) =>
          fetch(`${import.meta.env.BASE_URL}fonts/${FONT[k]}.ttf`).then((r) => {
            if (!r.ok) {
              throw new Error('font');
            }
            return r.arrayBuffer();
          }),
        ),
      ]);
      Pdf = pdf.jsPDF;
      fontFiles = Object.fromEntries(f.map((k, i) => [k, toBase64(bufs[i])]));
      meter = newPdf();
    })().catch((e) => {
      readyPromise = null;
      throw e;
    }))
  );
}

export function newPdf() {
  const d = new Pdf({
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  for (const k in fontFiles) {
    d.addFileToVFS(k + '.ttf', fontFiles[k]);
    d.addFont(k + '.ttf', k, 'normal');
  }
  return d;
}

const widthCache = new Map();

export const measureText = (f, s) => {
  const k = f + s;
  let w = widthCache.get(k);
  if (w == null) {
    meter.setFont(f, 'normal');
    w = meter.getStringUnitWidth(s);
    widthCache.set(k, w);
  }
  return w;
};

/* characters outside Archivo Latin fall back to the maths fonts; superscript digits are drawn raised */
const SUPERSCRIPTS = {
  '⁴': '4',
  '⁶': '6',
};

const GREEK_LETTERS = /[α-ωϕϵ]/;

const LATIN = /[\u0020-\u00ff–—‘’“”•…]/;

export function fontRuns(t, f) {
  const o = [];
  for (const ch of String(t).replace(/−/g, '–').replace(/↺/g, 'ccw').replace(/↻/g, 'cw').replace(/≤/g, '≤')) {
    const k = SUPERSCRIPTS[ch]
      ? [f, SUPERSCRIPTS[ch], 1]
      : LATIN.test(ch)
        ? [f, ch, 0]
        : GREEK_LETTERS.test(ch)
          ? ['math', ch, 0]
          : ['main', ch, 0];
    const l = o[o.length - 1];
    if (l && l[0] === k[0] && l[2] === k[2]) {
      l[1] += k[1];
    } else {
      o.push(k);
    }
  }
  return o;
}
