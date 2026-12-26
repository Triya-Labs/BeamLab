import { isPoint } from '../model';
import type { BeamModel } from '../types';

/** Points closer than this share of the length are one point. Smaller elements would ruin the arithmetic. */
export const MERGE = 1e-4;
/** Closer than this is a rounding difference, not a gap someone typed. */
const SAME = 1e-6;

export interface Snapped {
  m: BeamModel;
  /** Two supports or hinges that are apart, but too close to solve. */
  clash?: [number, number];
}

/** Moves points that almost touch onto each other. Beam ends win, then supports and hinges, then the rest.
    Returns the same model when nothing has to move. */
export function snapModel(m: BeamModel): Snapped {
  const L = m.L;
  const tol = MERGE * L;
  const anchors = [0, L];
  let moved = false;
  const to = (x: number) => {
    let best = x;
    let gap = tol;
    for (const a of anchors) {
      const d = Math.abs(a - x);
      if (d < gap) {
        best = a;
        gap = d;
      }
    }
    if (best === x) {
      anchors.push(x);
    } else {
      moved = true;
    }
    return best;
  };

  const place = new Map<string, number>();
  for (const s of m.sups) {
    if (!isPoint(s) && s.type !== 'hinge') {
      continue;
    }
    const x = to(s.x);
    // merging two supports, or a support and a hinge, would change how the beam is held
    if (x !== 0 && x !== L && Math.abs(x - s.x) > SAME * L) {
      return { m, clash: [x, s.x] };
    }
    place.set(s.id, x);
  }
  const segs = m.segs.map((s) => ({ ...s, to: to(s.to) }));
  const sups = m.sups.map((s) =>
    s.type === 'found' ? { ...s, x: to(s.x), x2: to(s.x2) } : { ...s, x: place.get(s.id) },
  );
  const loads = m.loads.map((l) => {
    const x = to(l.x);
    if (l.type !== 'dist' && l.type !== 'temp') {
      return { ...l, x };
    }
    const x2 = to(l.x2);
    if (l.type === 'temp') {
      return { ...l, x, x2 };
    }
    // the total load stays the same, also when the patch is too short to model
    const length = l.x2 - l.x;
    if (x === x2 && length > 0) {
      return { ...l, type: 'point' as const, x, F: ((l.w1 + l.w2) / 2) * length, ang: 90 };
    }
    const k = x2 > x && length > 0 ? length / (x2 - x) : 1;
    return { ...l, x, x2, w1: l.w1 * k, w2: l.w2 * k };
  });
  return { m: moved ? { ...m, segs, sups, loads } : m };
}
