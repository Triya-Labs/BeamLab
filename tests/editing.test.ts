import { describe, expect, test } from 'vitest';
import { applyMethodCombos, setLength, setSpan, splitSegment, tidyModel } from '../src/engine/edit';
import { EXAMPLES, blankModel, makeModel } from '../src/engine/examples';
import { parse } from '../src/engine/parse';
import { parseProject } from '../src/engine/project';
import { solve } from '../src/engine/solver/solve';
import { SYSTEMS, UNITS, setSys, unitFactor } from '../src/engine/units';

const simple = (loads: any[]) =>
  makeModel(
    't',
    6000,
    [
      { type: 'pin', x: 0 },
      { type: 'roller', x: 6000 },
    ],
    loads,
  );

describe('parse', () => {
  test('reads sums, units and exponents', () => {
    setSys('kN');
    expect(parse('2.5', 'len')).toBe(2500);
    expect(parse('3*1.5', 'len')).toBe(4500);
    expect(parse('250 mm', 'len')).toBe(250);
    expect(parse('(1+2)/4 m', 'len')).toBe(750);
    expect(parse('1.5e3 N', 'force')).toBe(1500);
    expect(parse('-4', 'force')).toBe(-4000);
    expect(parse('12 bananas', 'force')).toBeNull();
    expect(parse('', 'force')).toBeNull();
  });

  test('reads thousands separators but never guesses a decimal comma', () => {
    setSys('kN');
    expect(parse('1,500 mm', 'len')).toBe(1500);
    expect(parse('1,50,000 N', 'force')).toBe(150000);
    expect(parse('2,5', 'len')).toBeNull();
  });

  test('accepts every unit it offers', () => {
    for (const kind in UNITS) {
      for (const [name, factor] of Object.entries(UNITS[kind] as Record<string, number>)) {
        expect(parse(`2 ${name}`, kind) / factor, `${kind} ${name}`).toBeCloseTo(
          name ? 2 : 2 * unitFactor(kind),
          9,
        );
      }
    }
    expect(Object.keys(SYSTEMS)).toContain('kN');
  });
});

describe('editing keeps the model whole', () => {
  test('swapping the ends of a triangular load swaps its intensities', () => {
    const m = simple([{ type: 'dist', x: 5000, x2: 1000, w1: 2, w2: 8 }]);
    tidyModel(m);
    expect(m.loads[0]).toMatchObject({ x: 1000, x2: 5000, w1: 8, w2: 2 });
  });

  test('two supports in one place become one', () => {
    const m = simple([]);
    m.sups[0].x = 6000;
    expect(tidyModel(m, m.sups[0].id)).not.toBe('');
    expect(m.sups.map((s) => s.type)).toEqual(['pin']);
  });

  test('shortening cuts loads at the new end and says what it removed', () => {
    const m = simple([
      { type: 'dist', x: 0, x2: 6000, w1: 0, w2: 6 },
      { type: 'dist', x: 1000, x2: 5000, w1: 0, w2: 8 },
      { type: 'point', x: 5000, F: 1, ang: 90 },
    ]);
    const note = setLength(m, 3000);
    expect(note).toContain('1 item');
    expect(m.sups[1].x).toBe(3000);
    expect(m.loads.map((l) => [l.x2, l.w2])).toEqual([
      [3000, 6],
      [3000, 4],
    ]);
  });

  test('a new span length shifts what lies beyond it', () => {
    const m = simple([{ type: 'point', x: 3000, F: 1, ang: 90 }]);
    setSpan(m, 0, 6000, 9000);
    expect([m.L, m.sups[1].x, m.loads[0].x, m.segs[0].to]).toEqual([9000, 9000, 4500, 9000]);
  });

  test('splitting a taper does not change the beam', () => {
    const m = EXAMPLES.find((e: any) => /Taper/.test(e[0]))[2]();
    const before = solve(m, { D: 1, L: 1 }).max.v.abs.v;
    splitSegment(m, m.segs[0].id, m.L * 0.4);
    expect(m.segs).toHaveLength(2);
    expect(solve(m, { D: 1, L: 1 }).max.v.abs.v / before).toBeCloseTo(1, 2);
  });

  test('limit state methods add factored combinations and allowable stress removes them', () => {
    const m = simple([]);
    m.opts.method = 'aiscL';
    applyMethodCombos(m);
    expect(m.combos.map((c) => c.kind)).toEqual(['service', 'strength', 'strength']);
    m.opts.method = 'asd';
    applyMethodCombos(m);
    expect(m.combos.map((c) => c.kind)).toEqual(['both']);
  });
});

describe('project files', () => {
  test('survive saving and opening', () => {
    for (const [, , f] of EXAMPLES as any[]) {
      const m = f();
      expect(parseProject(JSON.parse(JSON.stringify(m)))).toEqual(JSON.parse(JSON.stringify(m)));
    }
  });

  test('from before the moving load was part of the analysis still open', () => {
    const m: any = JSON.parse(JSON.stringify(blankModel()));
    delete m.opts.moving;
    delete m.opts.movingBoth;
    delete m.train;
    const p = parseProject(m);
    expect(p.opts.moving).toBe(false);
    expect(p.train.length).toBeGreaterThan(0);
  });

  test('with broken values are repaired or refused', () => {
    const m: any = JSON.parse(JSON.stringify(simple([{ type: 'point', x: 3000 }])));
    m.train = [{ d: 'x', P: null }, null];
    m.opts.defl = 0;
    const p = parseProject(m);
    expect(p.loads[0]).toMatchObject({ F: 0, ang: 90 });
    expect(p.opts.defl).toBe(325);
    expect(solve(p, { D: 1 }).ok).toBe(true);
    m.mats[0].E = 0;
    expect(() => parseProject(m)).toThrow();
    expect(() => parseProject({})).toThrow();
  });
});
