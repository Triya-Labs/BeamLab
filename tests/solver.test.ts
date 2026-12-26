import { describe, expect, test } from 'vitest';
import { check } from '../src/engine/checks/check';
import { warnings } from '../src/engine/checks/warnings';
import { EXAMPLES, makeModel } from '../src/engine/examples';
import { handcalc } from '../src/engine/hand/handcalc';
import { propsAt } from '../src/engine/model';
import { proof } from '../src/engine/solver/proof';
import { solve } from '../src/engine/solver/solve';

const DL = { D: 1, L: 1 };

const beam = (L: number, sups: any[], loads: any[]) =>
  makeModel('t', L, sups, loads, { opts: { self: false } });

const rigidity = (m: any) => m.mats[0].E * propsAt(m, 1, 1).p.I;

describe('textbook beams', () => {
  const w = 10;
  const L = 6000;
  const udl = [{ type: 'dist', x: 0, x2: L, w1: w, w2: w }];

  test('simply supported, uniform load', () => {
    const m = beam(
      L,
      [
        { type: 'pin', x: 0 },
        { type: 'roller', x: L },
      ],
      udl,
    );
    const R = solve(m, DL);
    expect(R.max.M.abs.v).toBeCloseTo((w * L * L) / 8, -1);
    expect(-R.max.v.abs.v / ((5 * w * L ** 4) / (384 * rigidity(m)))).toBeCloseTo(1, 5);
  });

  test('cantilever with an end load', () => {
    const m = beam(L, [{ type: 'fixed', x: 0 }], [{ type: 'point', x: L, F: 5000, ang: 90 }]);
    const R = solve(m, DL);
    expect(R.max.M.abs.v).toBeCloseTo(-5000 * L, 0);
    expect(-R.max.v.abs.v / ((5000 * L ** 3) / (3 * rigidity(m)))).toBeCloseTo(1, 5);
  });

  test('fixed at both ends, uniform load', () => {
    const m = beam(
      L,
      [
        { type: 'fixed', x: 0 },
        { type: 'fixed', x: L },
      ],
      udl,
    );
    const R = solve(m, DL);
    expect(R.max.M.neg.v / ((-w * L * L) / 12)).toBeCloseTo(1, 5);
    expect(R.max.M.pos.v / ((w * L * L) / 24)).toBeCloseTo(1, 4);
  });
});

test.each(EXAMPLES.map((e: any) => [e[0], e[2]]))('%s: solver, hand calculation and proofs agree', (_, f) => {
  const m = (f as any)();
  const c = m.combos[0];
  const R = solve(m, c.f);
  expect(R.ok).toBe(true);
  expect(proof(R).filter((p) => !p.ok)).toEqual([]);
  const h: any = handcalc(m, R, c.f, check(m, [{ combo: c, R }]));
  for (const row of h.cmp || []) {
    expect(row[3]).toBeLessThan(1e-5);
  }
});

test('random beams satisfy equilibrium', () => {
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const L = 3000 + r() * 12000;
    const sups: any[] = [{ type: r() < 0.5 ? 'pin' : 'fixed', x: 0 }];
    for (let k = 1 + Math.floor(r() * 3); k > 0; k--) {
      sups.push({
        type: r() < 0.7 ? 'roller' : 'spring',
        x: L * (0.2 + 0.25 * k + 0.05 * r()),
        ky: 2000,
        kr: 0,
      });
    }
    const loads: any[] = [];
    let total = 0;
    for (let k = 1 + Math.floor(r() * 4); k > 0; k--) {
      const x = r() * L * 0.8;
      if (r() < 0.5) {
        const F = 1000 + r() * 40000;
        loads.push({ type: 'point', x, F, ang: 90 });
        total += F;
      } else {
        const x2 = x + L * 0.15;
        const [w1, w2] = [r() * 20, r() * 20];
        loads.push({ type: 'dist', x, x2, w1, w2 });
        total += ((w1 + w2) / 2) * (x2 - x);
      }
    }
    const R = solve(beam(L, sups, loads), DL);
    expect(R.ok).toBe(true);
    const up = R.reac.reduce((s, q) => s + q.Fy, 0);
    // loads that end a hair apart make tiny elements, which costs a few digits
    expect(Math.abs(up / total - 1)).toBeLessThan(1e-4);
    // moment must vanish at the free right end
    expect(Math.abs(R.s.M.at(-1)) / (total * L)).toBeLessThan(1e-4);
  }
});

describe('checks', () => {
  test('a load case that no combination counts gives a warning with a fix', () => {
    const m = beam(
      6000,
      [
        { type: 'pin', x: 0 },
        { type: 'roller', x: 6000 },
      ],
      [{ type: 'point', x: 3000, F: 9000, ang: 90, case: 'W' }],
    );
    const runs = m.combos.map((combo) => ({ combo, R: solve(m, combo.f) }));
    expect(warnings(m, runs, check(m, runs)).find((w) => w.fix === 'include')?.level).toBe('stop');
  });

  test('a combination that cannot be solved is not a pass', () => {
    const m = beam(
      6000,
      [
        { type: 'pin', x: 0, oneWay: true },
        { type: 'roller', x: 3000, oneWay: true },
      ],
      [
        { type: 'point', x: 1500, F: 9000, ang: 90 },
        { type: 'point', x: 6000, F: 9000, ang: 90, case: 'L' },
      ],
    );
    m.combos.push({ id: 'c2', name: 'Heavy tip', kind: 'both', f: { D: 1, L: 3 } });
    m.combos[0].f.L = 0;
    const runs = m.combos.map((combo) => ({ combo, R: solve(m, combo.f) }));
    expect(runs.map((r) => r.R.ok)).toEqual([true, false]);
    const c = check(m, runs);
    expect(c.ok).toBe(false);
    expect(warnings(m, runs, c).some((w) => w.title.includes('Heavy tip'))).toBe(true);
  });

  test('IS 800 gives a welded section less lateral buckling strength than a rolled one', () => {
    const m = beam(
      6000,
      [
        { type: 'pin', x: 0 },
        { type: 'roller', x: 6000 },
      ],
      [{ type: 'dist', x: 0, x2: 6000, w1: 10, w2: 10 }],
    );
    m.opts.method = 'is800';
    const limit = () => {
      const runs = m.combos.map((combo) => ({ combo, R: solve(m, combo.f) }));
      return check(m, runs).rows.find((r) => r.key === 'bend').c;
    };
    const rolled = limit();
    m.secs[0].geo = true;
    const computed = limit();
    m.secs[0] = { ...m.secs[0], src: 'shape', cat: undefined };
    expect(limit()).toBeLessThan(0.95 * computed);
    expect(rolled).toBeGreaterThan(0);
  });
});
