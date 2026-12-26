import { check } from '../engine/checks/check';
import { warnings } from '../engine/checks/warnings';
import {
  combineEnvelope,
  envelope,
  hasTrain,
  influence,
  movingRuns,
  trainFactor,
  trainLength,
  withTrain,
  type CombinedEnvelope,
  type Envelope,
} from '../engine/solver/moving';
import { solve } from '../engine/solver/solve';
import type { BeamModel, Place, Solution } from '../engine/types';
import { app } from './state';

/* ---------- what the train needs, kept until the beam or the train changes ---------- */
const structure = (m: BeamModel) => JSON.stringify([m.L, m.mats, m.secs, m.segs, m.sups, m.opts.shear]);

const remember = <T>(make: () => T) => {
  let key = '';
  let value: T;
  return (k: string) => {
    if (k !== key) {
      value = make();
      key = k;
    }
    return value;
  };
};

let cutX = 0;
const influenceAtCut = remember(() => influence(app.m, cutX));
const envelopeOfTrain = remember((): Envelope | null => {
  const inf = influence(app.m);
  return inf && envelope(app.m, inf, app.m.opts.movingBoth);
});

/** Influence lines with an extra station at the cut. */
export const cutInfluence = (x: number) => {
  cutX = x;
  return influenceAtCut(structure(app.m) + x);
};

export const trainEnvelope = () =>
  envelopeOfTrain(structure(app.m) + JSON.stringify([app.m.train, app.m.opts.movingBoth]));

/** Where the train stands on screen. */
export const trainPlace = (): Place => ({
  lead: app.v.pos * (app.m.L + trainLength(app.m.train)),
  dir: app.v.dir,
});

/** The beam with nothing on it but the train, at its unfactored weight. */
export const trainAlone = (): BeamModel => ({
  ...app.m,
  loads: [],
  opts: { ...app.m.opts, self: false },
  sups: app.m.sups.map((s) => ({ ...s, dy: 0, dr: 0 })),
});

/* ---------- envelopes on the diagrams ---------- */
export interface Band {
  x: number[];
  hi: ArrayLike<number>;
  lo: ArrayLike<number>;
}

let combined: Map<string, CombinedEnvelope> = new Map();

/** Train envelope on top of the other loads, for one combination. */
export function combinedEnvelope(id = app.combo): CombinedEnvelope | null {
  if (!hasTrain(app.m)) {
    return null;
  }
  if (!combined.has(id)) {
    const c = app.m.combos.find((q) => q.id === id);
    const E = trainEnvelope();
    const base = solve(app.m, c.f);
    if (!E || !base.ok) {
      return null;
    }
    combined.set(id, combineEnvelope(E, base, trainFactor(c)));
  }
  return combined.get(id);
}

const merge = (all: Band[]): Band | null =>
  all.length
    ? {
        x: all[0].x,
        hi: all[0].x.map((_, i) => Math.max(...all.map((b) => b.hi[i]))),
        lo: all[0].x.map((_, i) => Math.min(...all.map((b) => b.lo[i]))),
      }
    : null;

/** Range to shade behind a diagram, or null when no envelope is asked for. */
export function bandFor(key: string): Band | null {
  if (key !== 'V' && key !== 'M' && key !== 'v') {
    return null;
  }
  const every = app.v.env && app.m.combos.length > 1;
  if (hasTrain(app.m) && app.v.roll) {
    const ids = every ? app.m.combos.map((c) => c.id) : [app.combo];
    return merge(
      ids
        .map((id) => combinedEnvelope(id))
        .filter(Boolean)
        .map((e) => ({ x: e.x, ...e[key] })),
    );
  }
  return every
    ? merge(
        app.runs
          .filter((r) => r.R.ok && r.R.s.x.length === app.R.s.x.length)
          .map((r) => ({ x: r.R.s.x, hi: r.R.s[key], lo: r.R.s[key] })),
      )
    : null;
}

/* ---------- solving ---------- */

/** Solves the combination on screen with the train where it stands now. */
export function solveShown(): Solution {
  const m = app.m;
  if (!m.combos.some((c) => c.id === app.combo)) {
    app.combo = m.combos[0].id;
  }
  const place = hasTrain(m) ? trainPlace() : null;
  app.live = place ? withTrain(m, place) : m;
  const combo = m.combos.find((c) => c.id === app.combo);
  app.R = solve(app.live, combo.f);
  app.cur = { combo, R: app.R, place };
  return app.R;
}

/** Checks and warnings. With a train these cover every governing position, not only the one shown. */
export function runChecks() {
  const m = app.m;
  try {
    app.checked = app.R.ok && hasTrain(m) ? movingRuns(m, trainEnvelope() || undefined) : app.runs;
    app.ck = app.R.ok ? check(m, app.checked) : null;
    app.warn = app.R.ok ? warnings(m, app.checked, app.ck) : [];
  } catch (e) {
    console.error(e);
    app.ck = null;
    app.warn = [];
  }
}

/** Solves everything. `later` leaves the checks to the caller when a train makes them slow. */
export function compute(later = false) {
  const m = app.m;
  combined = new Map();
  solveShown();
  app.runs = m.combos.map((combo) =>
    combo === app.cur.combo ? app.cur : { combo, R: solve(app.live, combo.f), place: app.cur.place },
  );
  if (!later || !hasTrain(m)) {
    runChecks();
  }
  if (app.cut == null || app.cut > m.L) {
    const top = app.R.ok ? app.R.max.M.abs : null;
    app.cut = top && Math.abs(top.v) > 0 && top.x > 0 ? Math.min(m.L, top.x) : m.L * 0.4;
  }
}
