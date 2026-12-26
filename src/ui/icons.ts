import { secProps } from '../engine/section/properties';
import { drawSection } from '../render/section';
import { SvgG, UI } from '../render/svg';
import { arrow, curl, drawSupport } from '../render/symbols';

/* ---------- small UI pieces ---------- */
export const toolIcon = (type: string, load = false) => {
  const g = new SvgG();
  const T = UI;
  if (load) {
    const c = T.load;
    if (type === 'point') {
      arrow(g, 14, 3, 14, 24, c, 2.4, 9);
    } else if (type === 'incl') {
      arrow(g, 5, 5, 20, 23, c, 2.4, 9);
    } else if (type === 'dist') {
      g.line(3, 6, 25, 6, {
        s: c,
        w: 2,
      });
      for (const x of [4, 14, 24]) {
        arrow(g, x, 6, x, 23, c, 1.6, 6);
      }
    } else if (type === 'tri') {
      g.line(3, 20, 25, 5, {
        s: c,
        w: 2,
      });
      for (const [x, y] of [
        [13, 13],
        [19, 9],
        [24.4, 5.6],
      ]) {
        arrow(g, x, y, x, 23, c, 1.6, 6);
      }
    } else if (type === 'moment') {
      curl(g, 14, 15, 9, true, c, 2.3, 8);
    } else {
      g.rect(3, 9, 22, 11, {
        f: c,
        o: 0.25,
      });
      g.text(14, 19, 'ΔT', {
        size: 13,
        a: 'middle',
        f: c,
        b: 1,
      });
    }
    if (type !== 'temp') {
      g.line(1, 25.5, 27, 25.5, {
        s: T.ink,
        w: 1.6,
      });
    }
    return `<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">${g}</svg>`;
  }
  if (type === 'found') {
    g.line(1, 6, 29, 6, {
      s: T.ink,
      w: 3,
    });
    for (const x of [5, 15, 25]) {
      const p = [[x, 7]];
      for (let i = 0; i < 5; i++) {
        p.push([x + (i % 2 ? 3 : -3), 9 + i * 2.4]);
      }
      p.push([x, 22]);
      g.poly(p, {
        s: T.react,
        w: 1.3,
      });
    }
    g.line(1, 22.5, 29, 22.5, {
      s: T.ink,
      w: 1.5,
    });
  } else if (type === 'hinge') {
    g.line(1, 15, 29, 15, {
      s: T.ink,
      w: 4,
    });
    drawSupport(g, 'hinge', 15, 15, T, 1, 1, {});
  } else if (type === 'fixed' || type === 'guide' || type === 'sleeve') {
    const sl = type === 'sleeve';
    g.line(sl ? 2 : 9, 15, 28, 15, {
      s: T.ink,
      w: 4,
    });
    drawSupport(g, type, sl ? 14 : type === 'guide' ? 12 : 8, 15, T, 0.8, 1, {
      h: sl ? 12 : 10,
      cy: 15,
    });
  } else {
    g.line(2, 4, 28, 4, {
      s: T.ink,
      w: 3.4,
    });
    drawSupport(g, type, 15, 5.5, T, 0.8, 1, {
      h: 8,
    });
  }
  return `<svg viewBox="0 0 30 30" width="28" height="28" aria-hidden="true">${g}</svg>`;
};

export const LOADS = {
  point: ['Point load', 'Force at one place'],
  incl: ['Inclined load', 'Force at an angle, adds axial force'],
  dist: ['Uniform load', 'Click for a whole span, or drag from one end to the other'],
  tri: ['Varying load', 'Triangle or trapezoid. Click or drag'],
  moment: ['Moment', 'Concentrated couple'],
  temp: ['Temperature', 'Uniform change or a top to bottom gradient'],
};

/* ---------- rail ---------- */
export const CLOSE_ICON =
  '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l12 12M16 4L4 16"/></svg>';

export const sectionThumb = (sec, w = 34, h = 34) => {
  const g = new SvgG();
  if (secProps(sec)) {
    drawSection(
      g,
      sec,
      {
        x: 0,
        y: 0,
        w,
        h,
      },
      {
        ...UI,
        k: 0.7,
      },
      {
        pad: 4,
        axes: false,
      },
    );
  }
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${g}</svg>`;
};
