/* Cases from the maths verification of 26 December 2026. Each one gave a wrong answer once, or compares the
   engine with numbers that did not come from the engine. */
import { describe, expect, test } from 'vitest';
import { bendCap, shearCap } from '../src/engine/checks/capacity';
import { check } from '../src/engine/checks/check';
import { warnings } from '../src/engine/checks/warnings';
import { makeModel } from '../src/engine/examples';
import { handcalc } from '../src/engine/hand/handcalc';
import { fromRow } from '../src/engine/section/catalogue';
import { secProps } from '../src/engine/section/properties';
import { movingRuns, withTrain } from '../src/engine/solver/moving';
import { proof } from '../src/engine/solver/proof';
import { evalAt } from '../src/engine/solver/results';
import { solve } from '../src/engine/solver/solve';
import type { BeamModel, Options, Run, Section } from '../src/engine/types';
import reference from './fixtures/reference-beams.json';

const D = { D: 1 };
const DL = { D: 1, L: 1 };
const steel = { E: 200000, nu: 0.3, Fy: 250 };

const shape = (id: string, kind: string, d: Record<string, number>): Section => ({
  id,
  name: id,
  src: 'shape',
  shape: kind,
  d,
  rot: 0,
});
const plateI = (d: number, bf: number, tw: number, tf: number, id = 's1') =>
  shape(id, 'i', { d, bf, tw, tf });
const pin = { type: 'pin', x: 0 };
const roller = (x: number) => ({ type: 'roller', x });
const uniform = (L: number, w: number) => ({ type: 'dist', x: 0, x2: L, w1: w, w2: w });
const checked = (m: BeamModel) =>
  check(
    m,
    m.combos.map((combo): Run => ({ combo, R: solve(m, combo.f) })),
  );
const ratio = (c: ReturnType<typeof check>, key: string) => c.rows.find((r) => r.key === key).ratio;

describe('beams solved by a separate program', () => {
  // scripts outside this repository solved these by state transition matrices, not by stiffness
  test.each(reference.map((b, i) => [i, b] as const))('beam %i', (_, b) => {
    const secs = b.secs.map(([h, w], i) => shape(`s${i + 1}`, 'rect', { h, b: w }));
    const seg = (id: string, to: number, sec: string) => ({ id, to, sec, sec2: null, mat: 'm1' });
    const m = makeModel(
      't',
      b.L,
      b.sups,
      b.loads.map((l) => ({ ang: 90, ...l })),
      {
        secs,
        segs: b.split ? [seg('a', b.split, 's1'), seg('b', b.L, 's2')] : [seg('a', b.L, 's1')],
        opts: { self: false, shear: b.shear },
      },
    );
    const R = solve(m, D);
    expect(R.ok).toBe(true);
    const top = [1, 2, 3].map((k) => Math.max(...b.at.map((p) => Math.abs(p[k]))));
    for (const [x, V, M, v] of b.at) {
      const q = evalAt(R, x);
      expect(Math.abs(q.V - V)).toBeLessThan(1e-3 * top[0] + 0.5);
      expect(Math.abs(q.M - M)).toBeLessThan(1e-3 * top[1] + 0.5 * b.L);
      expect(Math.abs(q.v - v)).toBeLessThan(1e-2 * top[2] + 1e-4);
    }
  });
});

describe('moving load on a beam whose section changes', () => {
  const stepped = (P: number, taper = false) =>
    makeModel('t', 9000, [pin, roller(9000)], [], {
      secs: [plateI(300, 150, 8, 10, 's1'), plateI(300, 200, 8, 20, 's2')],
      segs: [
        { id: 'a', to: 2000, sec: 's1', sec2: taper ? 's2' : null, mat: 'm1' },
        { id: 'b', to: 7000, sec: 's2', sec2: null, mat: 'm1' },
        { id: 'c', to: 9000, sec: 's1', sec2: null, mat: 'm1' },
      ],
      train: [
        { d: 0, P },
        { d: 1800, P },
      ],
      opts: { self: false, moving: true, lbMode: 'cont', defl: 200 },
    });

  test('checks the weaker end section at its own worst position', () => {
    const m = stepped(36000);
    // both wheels right of the step, the first one on it: M = R·a
    const M = ((2 * 36000 * (9000 - 2000 - 900)) / 9000) * 2000;
    const c = check(m, movingRuns(m));
    expect(ratio(c, 'bend')).toBeCloseTo(M / (0.66 * 250 * secProps(m.secs[0]).S), 2);
    expect(c.ok).toBe(false);
  });

  test.each([false, true])('no position is worse than the ones checked (taper: %s)', (taper) => {
    const m = stepped(36000, taper);
    const every: Run[] = [];
    for (let lead = 0; lead <= 10800; lead += 100) {
      every.push({ combo: m.combos[0], R: solve(withTrain(m, { lead, dir: 1 }), DL) });
    }
    const all = check(m, every);
    const c = check(m, movingRuns(m));
    for (const key of ['bend', 'shear', 'vm', 'defl']) {
      expect(ratio(all, key)).toBeLessThanOrEqual(ratio(c, key) * 1.005);
    }
  });
});

describe('points that almost touch', () => {
  const two = (gap: number, extra: any[] = []) =>
    makeModel(
      't',
      12000,
      [pin, roller(12000), ...extra],
      [
        { type: 'point', x: 5000, F: 10000, ang: 90 },
        { type: 'point', x: 5000 + gap, F: 10000, ang: 90 },
      ],
      { opts: { self: false } },
    );

  test.each([0.02, 0.05, 0.1, 0.3, 1, 1.5, 5])('loads %f mm apart', (gap) => {
    const R = solve(two(gap), D);
    expect(R.reac[0].Fy + R.reac[1].Fy).toBeCloseTo(20000, 0);
    expect(R.reac[1].Fy / ((20000 * (5000 + gap / 2)) / 12000)).toBeCloseTo(1, 3);
    expect(proof(R).every((p) => p.ok)).toBe(true);
  });

  test('a load beside a support, and a distributed load that ends beside a point load', () => {
    const m = two(0.06, [roller(8000)]);
    m.loads.push(
      { id: 'a', case: 'D', type: 'point', x: 8000.05, F: 7000, ang: 90 },
      { id: 'b', case: 'D', type: 'dist', x: 1000, x2: 4999.9, w1: 3, w2: 5 },
    );
    const R = solve(m, D);
    const total = 27000 + 4 * 3999.9;
    expect(R.reac.reduce((s, r) => s + r.Fy, 0) / total).toBeCloseTo(1, 6);
    expect(proof(R).every((p) => p.ok)).toBe(true);
    for (const row of (handcalc(m, R, D, checked(m)) as any).cmp || []) {
      expect(row[3]).toBeLessThan(1e-5);
    }
  });

  test('two supports are refused with a reason, not solved wrongly', () => {
    const R = solve(two(0, [roller(8000), roller(8000.05)]), D);
    expect(R.ok).toBe(false);
    expect(R.code).toBe('spacing');
    expect(R.err).toContain('too close');
  });

  test('a result that does not balance is reported next to the diagrams', () => {
    const m = two(500);
    const R = solve(m, D);
    R.reac[0].Fy *= 1.01;
    expect(warnings(m, [{ combo: m.combos[0], R }]).some((w) => w.title.includes('own check'))).toBe(true);
  });
});

test('one-way supports: a support released too early is put back', () => {
  const up = { oneWay: true };
  const m = makeModel(
    't',
    12000,
    [
      { ...up, type: 'pin', x: 1491, dy: 7.695 },
      { ...up, type: 'roller', x: 2760, dy: 1.258 },
      { ...up, type: 'roller', x: 5379, dy: 0 },
      { ...up, type: 'roller', x: 8160, dy: 5.095 },
      { ...up, type: 'spring', x: 9635, dy: 0, ky: 1627, kr: 0 },
    ],
    [
      { type: 'point', x: 4944, F: 2516, ang: 90 },
      { type: 'point', x: 1103, F: 2158, ang: 90 },
      { type: 'dist', x: 0, x2: 12000, w1: 0.61, w2: 1.785 },
    ],
    {
      // the reference answer was worked out for this section, before the catalogue was revalidated
      secs: [
        {
          ...fromRow(['I300', 5, 0, [300, 140, 7.5, 12.4, 29.25], 44.164, 56.26, 8603.6, 453.9, 573.6, 64.8]),
          id: 's1',
        },
      ],
      opts: { self: false },
    },
  );
  const R = solve(m, D);
  // trying every set of touching supports leaves only this one: B, C and E carry the beam
  expect([...R.lifted].sort()).toEqual(['S1', 'S4']);
  expect(Math.abs(R.max.M.abs.v) / 1e6).toBeCloseTo(9.74, 1); // was 21.7
});

test('one-way supports: the beam never passes through a support that was released', () => {
  let seed = 3333;
  const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let solved = 0;
  for (let i = 0; i < 1500; i++) {
    const L = 12000;
    const n = 3 + Math.floor(r() * 4);
    const sups: any[] = [];
    for (let j = 0; j < n; j++) {
      sups.push({
        type: j ? 'roller' : 'pin',
        x: j ? ((j + r() * 0.6) * L) / n : r() * 1500,
        oneWay: true,
        dy: r() < 0.3 ? r() * 8 : 0,
      });
    }
    const loads: any[] = [{ type: 'dist', x: 0, x2: L, w1: r() * 4, w2: r() * 4 }];
    for (let j = 1 + Math.floor(r() * 4); j > 0; j--) {
      loads.push({ type: 'point', x: r() * L, F: (r() - 0.2) * 40000, ang: 90 });
    }
    const m = makeModel('t', L, sups, loads, { opts: { self: false } });
    const R = solve(m, D);
    if (!R.ok) {
      continue;
    }
    solved++;
    for (const s of m.sups) {
      if (R.lifted.includes(s.id)) {
        expect(evalAt(R, s.x).v).toBeGreaterThan(-s.dy - 1e-3);
      } else {
        expect(R.reac.find((q) => q.id === s.id).Fy).toBeGreaterThan(-1);
      }
    }
  }
  expect(solved).toBeGreaterThan(1300);
}, 30_000);

describe('IS 800:2007', () => {
  const o = { method: 'is800', kb: 0.66, kv: 0.4 } as Options;
  const Vd = (tw: number) => {
    const s = plateI(832, 300, tw, 16);
    return shearCap(o, s, secProps(s), steel).Vc / 1e3;
  };

  test('shear buckling of a web without stiffeners, cl. 8.4.2.2 (a)', () => {
    // worked by hand: τcr = 5.35π²E/12(1−ν²)(d/t)², λw = √(fy/√3τcr), then τb for each range
    expect(Vd(12)).toBeCloseTo(1259.7, 0); // d/tw = 66.7, yields
    expect(Vd(8)).toBeCloseTo(562.7, 0); // λw = 1.22, elastic
    expect(Vd(6)).toBeCloseTo(237.4, 0); // λw = 1.63, elastic
  });

  test('a thin web that used to pass at 89% fails', () => {
    const fixed = (x: number) => ({ type: 'fixed', x });
    const m = makeModel('t', 6000, [fixed(0), fixed(6000)], [uniform(6000, 105)], {
      secs: [plateI(832, 300, 6, 16)],
      opts: { self: false, method: 'is800', lbMode: 'cont' },
    });
    expect(ratio(checked(m), 'shear')).toBeCloseTo(1.33, 2);
  });

  test('a slender flange counts only up to 13.6ε', () => {
    const s = plateI(500, 480, 12, 10);
    // compression flange cut from 480 to 2 × 13.6 × 10 = 272 mm
    const [Af, Aw, Ac] = [4800, 5760, 2720];
    const yc = (Af * 5 + Aw * 250 + Ac * 495) / (Af + Aw + Ac);
    const I =
      Af * (yc - 5) ** 2 +
      (480 * 10 ** 3) / 12 +
      Ac * (495 - yc) ** 2 +
      (272 * 10 ** 3) / 12 +
      Aw * (250 - yc) ** 2 +
      (12 * 480 ** 3) / 12;
    const Md = ((I / (500 - yc)) * 250) / 1.1;
    const cap = bendCap(o, s, secProps(s), steel, 0, 1, 1);
    expect(cap.Mc / Md).toBeCloseTo(1, 4);
    const m = makeModel('t', 6000, [pin, roller(6000)], [uniform(6000, 115)], {
      secs: [s],
      opts: { self: false, method: 'is800', lbMode: 'cont', bear: 200 },
    });
    expect(ratio(checked(m), 'bend')).toBeGreaterThan(1.15);
  });

  test('strength never rises when the plate gets thinner', () => {
    for (const make of [
      (t: number) => plateI(800, 300, t, 20),
      (t: number) => plateI(500, 400, 10, 2 * t),
      (t: number) => shape('s1', 'pipe', { od: 1200, t, ca: 0 }),
      (t: number) => shape('s1', 'rhs', { h: 500, b: 300, t }),
    ]) {
      let last = Infinity;
      for (let t = 12; t >= 4; t -= 0.25) {
        const s = make(t);
        const M = bendCap(o, s, secProps(s), steel, 0, 1, 1).Mc;
        const V = shearCap(o, s, secProps(s), steel).Vc;
        expect(M).toBeLessThan(last);
        expect(V).toBeGreaterThan(0);
        last = M;
      }
    }
  });
});

describe('AISC 360-16', () => {
  const o = { method: 'aiscL', kb: 0.66, kv: 0.4 } as Options;

  test('rolled W shapes match Manual Table 3-2', () => {
    const s: Section = {
      id: 's1',
      name: 'W18X50',
      src: 'cat',
      shape: 'i',
      rot: 0,
      d: { d: 456.95, bf: 190.37, tw: 9.017, tf: 14.478, k: 31.75 },
      cat: { A: 9483.9, Ix: 332990000, Iy: 16691000, Zx: 1655100, Zy: 272030, J: 516130, Cw: 816930e6 },
    };
    const mat = { E: 199948, nu: 0.3, Fy: 344.74 };
    const p = secProps(s);
    const kipft = 1.35582e6;
    expect(bendCap(o, s, p, mat, 0, 1, 1).Mc / kipft / 379).toBeCloseTo(1, 2);
    expect(Math.abs(bendCap(o, s, p, mat, 16.9 * 304.8, 1, 1).Mc / kipft / 233 - 1)).toBeLessThan(0.01);
    expect(shearCap(o, s, p, mat).Vc / 4448.22 / 192).toBeCloseTo(1, 2);
  });

  test('flange of a welded section uses kc and 0.7Fy', () => {
    const s = plateI(800, 480, 8, 10);
    const kc = 4 / Math.sqrt(780 / 8);
    const S = secProps(s).S;
    // b/2t = 24 is beyond 0.95√(kc·E/0.7Fy) = 20.4, so F3-2 applies
    expect(bendCap(o, s, secProps(s), steel, 0, 1, 1).Mc).toBeCloseTo(
      (0.9 * 0.9 * 200000 * kc * S) / 24 ** 2,
      -2,
    );
    const m = makeModel('t', 12000, [pin, roller(12000)], [uniform(12000, 36)], {
      secs: [s],
      opts: { self: false, method: 'aiscL', lbMode: 'cont', bear: 300 },
    });
    expect(ratio(checked(m), 'bend')).toBeCloseTo(1.25, 2);
  });

  test('a non-compact web loses strength between λp and λr (F4)', () => {
    const cap = (tw: number) => {
      const s = plateI(800, 250, tw, 14);
      const p = secProps(s);
      return bendCap(o, s, p, steel, 0, 1, 1).Mc / (0.9 * 250 * p.S);
    };
    expect(cap(8)).toBeGreaterThan(1.1); // compact: Mp
    expect(cap(4.8)).toBeCloseTo(1, 1); // almost slender: My
  });

  test('thin RHS webs buckle in shear (G4)', () => {
    const s = shape('s1', 'rhs', { h: 400, b: 200, t: 4 });
    const l = 388 / 4;
    const Cv2 = (1.51 * 5 * 200000) / (l * l * 250);
    expect(shearCap(o, s, secProps(s), steel).Vc).toBeCloseTo(0.9 * 0.6 * 250 * 2 * 388 * 4 * Cv2, 0);
  });
});
