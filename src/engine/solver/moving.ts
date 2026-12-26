/* Moving loads. A train of axles is placed on the beam as ordinary point loads, so every result
   (reactions, diagrams, checks, hand calculation) sees it. Envelopes come from unit-load responses. */

import type { Axle, BeamModel, Combo, Load, Place, Run, Solution } from '../types';
import { fmt } from '../format';
import { clone } from '../util';
import { determinacy } from './determinacy';
import { propsAt } from '../model';
import { evalAt } from './results';
import { snapModel } from './snap';
import { recover, solve } from './solve';
import { factor, prepare, restrain } from './stiffness';

export const trainLength = (train: Axle[]) => Math.max(0, ...train.map((a) => a.d));

/** True when the beam carries a load train. */
export const hasTrain = (m: BeamModel) => m.opts.moving && m.train.some((a) => a.P);

/** Position of an axle on the beam axis. It may lie off the beam. */
export const axleX = (a: Axle, p: Place, L: number) => (p.dir > 0 ? p.lead - a.d : L - p.lead + a.d);

export const axlesOnBeam = (m: BeamModel, p: Place) =>
  m.train.map((a) => ({ x: axleX(a, p, m.L), P: a.P })).filter((a) => a.P && a.x >= 0 && a.x <= m.L);

/** The model with the train standing at `place` as live point loads. */
export function withTrain(m: BeamModel, place: Place): BeamModel {
  const axles: Load[] = axlesOnBeam(m, place).map((a, i) => ({
    id: `axle${i + 1}`,
    type: 'point',
    case: 'L',
    x: a.x,
    F: a.P,
    ang: 90,
    axle: true,
  }));
  return { ...m, loads: [...m.loads, ...axles] };
}

/** Responses to a unit downward load at each station; `xc` adds values at a cut. */
export function influence(m: BeamModel, xc?: number, n = 100) {
  const snapped = snapModel(m);
  if (snapped.clash) {
    return null;
  }
  const lin = clone(snapped.m);
  lin.loads = [];
  lin.opts.self = false;
  const det = determinacy(m);
  if (!det.stable) {
    return null;
  }
  // a wheel standing on a support causes no shear, one just beside it causes the most: add both sides
  const beside = m.sups
    .flatMap((s) => [s.x - m.L * 0.002, s.x + m.L * 0.002])
    .filter((x) => x > 0 && x < m.L);
  const P = prepare(lin, { n, extra: xc == null ? beside : [...beside, xc] });
  const { K, fixed } = restrain(P, null, null, true);
  const inv = factor(K, P.nd, fixed);
  if (!inv) {
    return null;
  }
  const rows = [];
  for (let i = 0; i < P.N; i++) {
    const unit = { P: [{ x: P.xs[i], P: 1, H: 0 }], M: [], q: [], T: [] };
    const r: Solution = recover(lin, P, K, fixed, inv, unit, null, det, {});
    if (!r.ok) {
      return null;
    }
    const left = xc == null ? null : evalAt(r, xc, -1);
    rows.push({
      x: P.xs[i],
      R: Object.fromEntries(r.reac.map((q) => [q.id, q.Fy])),
      M: left?.M,
      Vl: left?.V,
      v: left?.v,
      all: {
        M: Float64Array.from(r.s.M),
        V: Float64Array.from(r.s.V),
        v: Float64Array.from(r.s.v),
      },
      sx: r.s.x,
    });
  }
  return { xs: P.xs as number[], rows, sx: rows[0].sx as number[], xc };
}

/** Highest and lowest value at each station, and the train position that causes it. */
export interface Band {
  hi: Float64Array;
  lo: Float64Array;
  hiAt: Int32Array;
  loAt: Int32Array;
}

export interface ReactionRange {
  max: number;
  min: number;
  maxAt: number;
  minAt: number;
}

export interface Envelope {
  /** Stations; every inner node appears twice, as the end of one element and the start of the next. */
  x: number[];
  places: Place[];
  M: Band;
  V: Band;
  v: Band;
  R: Record<string, ReactionRange>;
}

const band = (n: number): Band => ({
  hi: new Float64Array(n),
  lo: new Float64Array(n),
  hiAt: new Int32Array(n).fill(-1),
  loAt: new Int32Array(n).fill(-1),
});

/** Every position worth trying: an even sweep plus each axle standing on each node. */
function trainPlaces(train: Axle[], xs: number[], L: number, both: boolean, steps: number): Place[] {
  const len = trainLength(train);
  const leads = new Set<number>();
  for (let i = 0; i <= steps; i++) {
    leads.add(((L + len) * i) / steps);
  }
  for (const a of train) {
    for (const x of xs) {
      leads.add(x + a.d);
    }
  }
  const right: Place[] = [...leads].map((lead) => ({ lead, dir: 1 }));
  // a train that reads the same from both ends gives the same result either way
  const mirrored = train.every((a) => train.some((b) => Math.abs(b.d - (len - a.d)) < 1e-6 && b.P === a.P));
  if (!both || mirrored) {
    return right;
  }
  const left: Place[] = [];
  const back = new Set<number>(leads);
  for (const a of train) {
    for (const x of xs) {
      back.add(L - x + a.d);
    }
  }
  for (const lead of back) {
    left.push({ lead, dir: -1 });
  }
  return [...right, ...left];
}

/** Envelope of the train alone, with no other load and no load factor. */
export function envelope(
  m: BeamModel,
  inf: NonNullable<ReturnType<typeof influence>>,
  both = true,
  steps = 160,
): Envelope {
  const L = m.L;
  const n = inf.sx.length;
  const X = inf.xs;
  const train = m.train.filter((a) => a.P);
  const E: Envelope = {
    x: inf.sx,
    places: trainPlaces(train, X, L, both, steps),
    M: band(n),
    V: band(n),
    v: band(n),
    R: Object.fromEntries(
      Object.keys(inf.rows[0].R).map((id) => [id, { max: 0, min: 0, maxAt: -1, minAt: -1 }]),
    ),
  };
  const locate = (x: number) => {
    let a = 0;
    let b = X.length - 1;
    while (b - a > 1) {
      const c = (a + b) >> 1;
      if (X[c] <= x) {
        a = c;
      } else {
        b = c;
      }
    }
    return [a, b, (x - X[a]) / (X[b] - X[a] || 1)];
  };
  const sum = {
    M: new Float64Array(n),
    V: new Float64Array(n),
    v: new Float64Array(n),
  };
  const keys = ['M', 'V', 'v'] as const;
  E.places.forEach((place, at) => {
    const R: Record<string, number> = {};
    for (const k of keys) {
      sum[k].fill(0);
    }
    for (const a of train) {
      const x = axleX(a, place, L);
      if (x < 0 || x > L) {
        continue;
      }
      const [i, j, t] = locate(x);
      const p = inf.rows[i];
      const q = inf.rows[j];
      const wp = a.P * (1 - t);
      const wq = a.P * t;
      for (const k of keys) {
        const out = sum[k];
        const pk = p.all[k];
        const qk = q.all[k];
        for (let s = 0; s < n; s++) {
          out[s] += wp * pk[s] + wq * qk[s];
        }
      }
      for (const id in p.R) {
        R[id] = (R[id] || 0) + wp * p.R[id] + wq * q.R[id];
      }
    }
    for (const k of keys) {
      const e = E[k];
      const val = sum[k];
      for (let s = 0; s < n; s++) {
        if (val[s] > e.hi[s]) {
          e.hi[s] = val[s];
          e.hiAt[s] = at;
        }
        if (val[s] < e.lo[s]) {
          e.lo[s] = val[s];
          e.loAt[s] = at;
        }
      }
    }
    for (const id in R) {
      const r = E.R[id];
      if (R[id] > r.max) {
        r.max = R[id];
        r.maxAt = at;
      }
      if (R[id] < r.min) {
        r.min = R[id];
        r.minAt = at;
      }
    }
  });
  return E;
}

export interface Worst {
  v: number;
  x: number;
  place: Place | null;
}

export interface CombinedEnvelope {
  x: number[];
  M: { hi: number[]; lo: number[] };
  V: { hi: number[]; lo: number[] };
  v: { hi: number[]; lo: number[] };
  worst: { M: Worst; V: Worst; v: Worst };
  R: Record<string, { max: number; min: number; maxAt: Place | null; minAt: Place | null }>;
  /** Positions behind every extreme, to be solved exactly. */
  places: Place[];
}

/** Adds the train envelope, times its load factor, to a solved beam that carries the other loads.
    Pass no base to get the train alone. */
export function combineEnvelope(E: Envelope, base: Solution | null, f = 1): CombinedEnvelope {
  const n = E.x.length;
  const places = new Map<number, Place>();
  const place = (i: number) => {
    if (i < 0) {
      return null;
    }
    places.set(i, E.places[i]);
    return E.places[i];
  };
  const worst: any = {};
  const out: any = {};
  // stations come in pairs: even ones start an element (right side of the node), odd ones end it
  const fixed = E.x.map((x, i) => (base ? evalAt(base, x, i % 2 ? -1 : 1) : { M: 0, V: 0, v: 0 }));
  // a negative factor turns the highest value into the lowest
  const [up, down] = f >= 0 ? (['hi', 'lo'] as const) : (['lo', 'hi'] as const);
  for (const k of ['M', 'V', 'v'] as const) {
    const hi: number[] = [];
    const lo: number[] = [];
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      hi.push(fixed[i][k] + f * E[k][up][i]);
      lo.push(fixed[i][k] + f * E[k][down][i]);
      if (hi[i] > hi[a]) {
        a = i;
      }
      if (lo[i] < lo[b]) {
        b = i;
      }
    }
    const top = { v: hi[a], x: E.x[a], place: place(E[k][`${up}At`][a]) };
    const low = { v: lo[b], x: E.x[b], place: place(E[k][`${down}At`][b]) };
    worst[k] = Math.abs(top.v) >= Math.abs(low.v) ? top : low;
    out[k] = { hi, lo };
  }
  const R: CombinedEnvelope['R'] = {};
  for (const id in E.R) {
    const e = E.R[id];
    const r0 = base?.reac.find((q) => q.id === id)?.Fy ?? 0;
    const ends = [
      { v: r0 + f * e.max, at: place(e.maxAt) },
      { v: r0 + f * e.min, at: place(e.minAt) },
    ].sort((p, q) => q.v - p.v);
    R[id] = {
      max: ends[0].v,
      min: ends[1].v,
      maxAt: ends[0].at,
      minAt: ends[1].at,
    };
  }
  return { x: E.x, ...out, worst, R, places: [...places.values()] };
}

/** Positions behind the peaks of every stretch between supports and section changes. A stretch with its own
    section can fail while the largest moment of the span is somewhere stronger, so each one is covered. */
function stretchPeaks(m: BeamModel, E: Envelope, C: CombinedEnvelope, f: number): Place[] {
  const cuts = [...new Set([0, ...m.sups.map((s) => s.x), ...m.segs.map((s) => s.to), m.L])].sort(
    (a, b) => a - b,
  );
  const tol = 1e-6 * m.L;
  const [up, down] = f >= 0 ? (['hiAt', 'loAt'] as const) : (['loAt', 'hiAt'] as const);
  // moment and shear are compared as stresses, because a taper changes the section inside a stretch
  const stress = E.x.map((x, i) => {
    const p = propsAt(m, x, i % 2 ? -1 : 1).p;
    return { M: 1 / p.S, V: p.tk, v: 1 };
  });
  const found = new Set<number>();
  for (let c = 1; c < cuts.length; c++) {
    for (const k of ['M', 'V', 'v'] as const) {
      let hi = -1;
      let lo = -1;
      let top = 0;
      let low = 0;
      E.x.forEach((x, i) => {
        // both sides of a node share its x: keep the side that lies in this stretch
        const inside =
          i % 2 ? x > cuts[c - 1] + tol && x <= cuts[c] + tol : x >= cuts[c - 1] - tol && x < cuts[c] - tol;
        if (!inside) {
          return;
        }
        const a = C[k].hi[i] * stress[i][k];
        const b = C[k].lo[i] * stress[i][k];
        if (E[k][up][i] >= 0 && a > top) {
          top = a;
          hi = E[k][up][i];
        }
        if (E[k][down][i] >= 0 && b < low) {
          low = b;
          lo = E[k][down][i];
        }
      });
      for (const at of [hi, lo]) {
        if (at >= 0) {
          found.add(at);
        }
      }
    }
  }
  return [...found].map((i) => E.places[i]);
}

/** Says where the train stands. */
export const placeText = (p: Place, m: BeamModel) =>
  `first axle at x = ${fmt(axleX({ d: 0, P: 0 }, p, m.L), 'len')}${m.opts.movingBoth ? `, heading ${p.dir > 0 ? 'right' : 'left'}` : ''}`;

export const trainFactor = (c: Combo) => c.f.L ?? 0;

/** Solves every combination with the train off the beam and at each governing position. */
export function movingRuns(m: BeamModel, E?: Envelope): Run[] {
  const runs: Run[] = [];
  let env = E;
  for (const combo of m.combos) {
    const R = solve(m, combo.f);
    runs.push({ combo, R, place: null });
    const f = trainFactor(combo);
    if (!f) {
      continue;
    }
    if (!env) {
      const inf = influence(m);
      if (!inf) {
        return runs;
      }
      env = envelope(m, inf, m.opts.movingBoth);
    }
    const seen = new Set<string>();
    const C = combineEnvelope(env, R.ok ? R : null, f);
    for (const place of [...C.places, ...stretchPeaks(m, env, C, f)]) {
      const key = `${place.dir}|${place.lead.toFixed(3)}`;
      if (!seen.has(key)) {
        seen.add(key);
        runs.push({ combo, place, R: solve(withTrain(m, place), combo.f) });
      }
    }
  }
  return runs;
}
