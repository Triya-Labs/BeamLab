import { describe, expect, test } from 'vitest';
import { check } from '../src/engine/checks/check';
import { ignoredCases, warnings } from '../src/engine/checks/warnings';
import { EXAMPLES, makeModel } from '../src/engine/examples';
import { combineEnvelope, envelope, influence, movingRuns, withTrain } from '../src/engine/solver/moving';
import { solve } from '../src/engine/solver/solve';
import type { Axle, Options } from '../src/engine/types';

const DL = { D: 1, L: 1 };

const beam = (train: Axle[], opts: Partial<Options> = {}, loads: any[] = [], sups?: any[]) =>
  makeModel(
    't',
    8000,
    sups ?? [
      { type: 'pin', x: 0 },
      { type: 'roller', x: 8000 },
    ],
    loads,
    {
      train,
      opts: { self: false, moving: true, ...opts },
    },
  );

const envelopeOf = (m: ReturnType<typeof beam>) => envelope(m, influence(m), m.opts.movingBoth);

describe('a train standing on the beam', () => {
  test('changes reactions, shear, moment and deflection with its position', () => {
    const m = beam([{ d: 0, P: 10000 }]);
    for (const x of [1000, 4000, 7000]) {
      const R = solve(withTrain(m, { lead: x, dir: 1 }), DL);
      expect(R.reac[0].Fy).toBeCloseTo((10000 * (8000 - x)) / 8000, 3);
      expect(R.reac[1].Fy).toBeCloseTo((10000 * x) / 8000, 3);
      expect(R.max.M.abs.v).toBeCloseTo((10000 * x * (8000 - x)) / 8000, 0);
      expect(Math.abs(R.max.V.abs.v)).toBeCloseTo((10000 * Math.max(x, 8000 - x)) / 8000, 3);
      expect(R.max.v.abs.v).toBeLessThan(0);
    }
  });

  test('counts only the axles that are on the beam', () => {
    const m = beam([
      { d: 0, P: 10000 },
      { d: 3000, P: 20000 },
    ]);
    const total = (lead: number) =>
      solve(withTrain(m, { lead, dir: 1 }), DL).reac.reduce((s, r) => s + r.Fy, 0);
    expect(total(2000)).toBeCloseTo(10000, 3);
    expect(total(5000)).toBeCloseTo(30000, 3);
    expect(total(9000)).toBeCloseTo(20000, 3);
  });

  test('uses the live load factor of the combination', () => {
    const m = beam([{ d: 0, P: 10000 }]);
    const live = withTrain(m, { lead: 4000, dir: 1 });
    expect(solve(live, { D: 1, L: 1.5 }).max.M.abs.v).toBeCloseTo(1.5 * 2e7, 0);
    expect(solve(live, { D: 1, L: 0 }).max.M.abs.v).toBeCloseTo(0, 6);
  });
});

describe('envelope', () => {
  const uneven = [
    { d: 0, P: 35000 },
    { d: 2100, P: 90000 },
  ];

  test('is never beaten by solving any position directly', () => {
    const sups = [
      { type: 'pin', x: 0 },
      { type: 'roller', x: 4700 },
      { type: 'roller', x: 8000 },
    ];
    const m = beam(uneven, {}, [{ type: 'dist', x: 0, x2: 8000, w1: 6, w2: 6 }], sups);
    const C = combineEnvelope(envelopeOf(m), solve(m, DL), 1);
    for (const dir of [1, -1] as const) {
      for (let lead = 0; lead <= 10100; lead += 370) {
        const R = solve(withTrain(m, { lead, dir }), DL);
        for (const k of ['M', 'V', 'v'] as const) {
          expect(Math.abs(R.max[k].abs.v)).toBeLessThanOrEqual(Math.abs(C.worst[k].v) * 1.002);
        }
      }
    }
  });

  test('reports a position that really gives the worst value', () => {
    const m = beam(uneven, {}, [{ type: 'dist', x: 0, x2: 8000, w1: 6, w2: 6 }]);
    const { worst } = combineEnvelope(envelopeOf(m), solve(m, DL), 1);
    for (const k of ['M', 'V', 'v'] as const) {
      const R = solve(withTrain(m, worst[k].place), DL);
      expect(Math.abs(R.max[k].abs.v) / Math.abs(worst[k].v)).toBeCloseTo(1, 2);
    }
  });

  test('finds the shear of a wheel just beside a support', () => {
    const { worst } = combineEnvelope(envelopeOf(beam([{ d: 0, P: 10000 }])), null);
    expect(Math.abs(worst.V.v) / 10000).toBeGreaterThan(0.997);
  });

  test('covers both directions of an uneven train', () => {
    const one = combineEnvelope(envelopeOf(beam(uneven, { movingBoth: false })), null);
    const both = combineEnvelope(envelopeOf(beam(uneven)), null);
    // the heavy axle can lead or trail, so the end reactions become equal
    const [a, b] = Object.values(both.R);
    expect(a.max).toBeCloseTo(b.max, 0);
    const [c, d] = Object.values(one.R);
    expect(Math.abs(c.max - d.max)).toBeGreaterThan(1000);
  });
});

describe('checks', () => {
  test('use the worst positions, wherever the train is shown', () => {
    const m = EXAMPLES.find((e: any) => e[0] === 'Runway beam')[2]();
    const parked = check({ ...m, opts: { ...m.opts, moving: false } }, [
      { combo: m.combos[0], R: solve(m, m.combos[0].f) },
    ]);
    const rolled = check(m, movingRuns(m));
    expect(parked.util).toBeLessThan(0.1);
    expect(rolled.util).toBeGreaterThan(0.8); // 0.87 with ISMB300 from IS 808:2021
    expect(rolled.gov.place).toBeTruthy();
  });

  test('warn when no combination counts the train', () => {
    const m = beam([{ d: 0, P: 10000 }]);
    m.combos[0].f.L = 0;
    expect(ignoredCases(m)).toEqual(['L']);
    const runs = movingRuns(m);
    expect(warnings(m, runs, check(m, runs)).some((w) => w.fix === 'include')).toBe(true);
  });
});
