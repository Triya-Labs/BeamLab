import { esc } from '../engine/util';
import { INK } from '../render/svg';
import { newPdf } from './fonts';

const CSSF = {
  sans: ['Archivo Variable,Archivo,Helvetica,Arial,sans-serif', 400],
  bold: ['Archivo Variable,Archivo,Helvetica,Arial,sans-serif', 600],
  main: ['KaTeX_Main,Times,serif', 400],
  math: ['KaTeX_Math,Times,serif', 400],
};

const round3 = (v) => Math.round(v * 1000) / 1000;

export function toSvg(ops) {
  return `<svg viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" role="img">${ops
    .map((o) => {
      if (o.k === 'text') {
        const [f, w] = CSSF[o.font];
        return `<text x="${round3(o.x)}" y="${round3(o.y)}" font-family="${f}" font-weight="${w}"${o.font === 'math' ? ' font-style="italic"' : ''} font-size="${round3(o.size)}" fill="${o.f}"${o.rot ? ` text-anchor="middle" transform="rotate(${o.rot} ${round3(o.x)} ${round3(o.y)})"` : ''}>${esc(o.t)}</text>`;
      }
      if (o.k === 'img') {
        return `<image href="${o.h}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.v}" preserveAspectRatio="none"/>`;
      }
      const s = o.s || {};
      const st = ` fill="${s.f ? (s.f === 'ink' ? INK.ink : s.f) : 'none'}"${s.s ? ` stroke="${s.s === 'ink' ? INK.ink : s.s}" stroke-width="${round3(s.w ?? 0.25)}" stroke-linejoin="round"` : ''}${s.d ? ` stroke-dasharray="${s.d}"` : ''}${s.o != null ? ` opacity="${s.o}"` : ''}`;
      return o.k === 'circ'
        ? `<circle cx="${round3(o.x)}" cy="${round3(o.y)}" r="${round3(o.r)}"${st}/>`
        : `<path d="M${o.p.map((v) => round3(v[0]) + ' ' + round3(v[1])).join('L')}${o.z ? 'Z' : ''}"${st}/>`;
    })
    .join('')}</svg>`;
}

export function toPdf(rec, title) {
  const d = newPdf();
  d.setProperties({
    title,
    creator: 'Beam Lab',
  });
  const hex = (c: string): [number, number, number] => {
    c = c === 'ink' ? INK.ink : c;
    return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
  };
  d.setLineJoin('round');
  rec.pages.forEach((ops, i) => {
    if (i) {
      d.addPage();
    }
    let op = 1;
    const al = (v) => {
      if (v !== op) {
        d.setGState(
          d.GState({
            opacity: v,
            'stroke-opacity': v,
          }),
        );
        op = v;
      }
    };
    for (const o of ops) {
      if (o.k === 'text') {
        al(1);
        d.setFont(o.font, 'normal');
        d.setFontSize((o.size * 72) / 25.4);
        d.setTextColor(...hex(o.f));
        if (o.rot) {
          const a = (-o.rot * Math.PI) / 180;
          d.text(o.t, o.x - (Math.cos(a) * o.w) / 2, o.y + (Math.sin(a) * o.w) / 2, {
            angle: -o.rot,
          });
        } else {
          d.text(o.t, o.x, o.y);
        }
        continue;
      }
      if (o.k === 'img') {
        al(1);
        d.addImage(o.h, 'PNG', o.x, o.y, o.w, o.v);
        continue;
      }
      const s = o.s || {};
      al(s.o ?? 1);
      if (s.f) {
        d.setFillColor(...hex(s.f));
      }
      if (s.s) {
        d.setDrawColor(...hex(s.s));
        d.setLineWidth(s.w ?? 0.25);
        d.setLineDashPattern(s.d ? String(s.d).split(/[ ,]+/).map(Number) : [], 0);
      }
      const m = s.f && s.s ? 'FD' : s.f ? 'F' : 'S';
      if (o.k === 'circ') {
        d.circle(o.x, o.y, o.r, m);
      } else if (o.p.length > 1) {
        const v = [];
        for (let j = 1; j < o.p.length; j++) {
          v.push([o.p[j][0] - o.p[j - 1][0], o.p[j][1] - o.p[j - 1][1]]);
        }
        d.lines(v, o.p[0][0], o.p[0][1], [1, 1], m, !!o.z);
      }
    }
    al(1);
  });
  return d;
}
