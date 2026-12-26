import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROW, catalogueStatus, fromRow } from '../src/engine/section/catalogue';
import { secProps } from '../src/engine/section/properties';

const rows = JSON.parse(readFileSync(new URL('../public/data/sections.json', import.meta.url), 'utf8'));
const find = (name: string, reg: number) => rows.find((r) => r[0] === name && r[1] === reg);

describe('section catalogue', () => {
  // [name, region, column, value in the reference table (cm units), what it is]
  it.each([
    ['ISMB300', 5, 6, 8990, 'IS 808:2021 Izz'],
    ['ISMB300', 5, 4, 46.02, 'IS 808:2021 mass'],
    ['ISMB100', 5, 8, 36.4, 'IS 808:2021 Zzz'],
    ['IPE300', 3, 10, 628.4, 'EN 10365 Wpl,y'],
    ['HE700B', 3, 6, 256900, 'EN 10365 Iy'],
    ['W12X58', 0, 7, 107 * 2.54 ** 4, 'AISC v16.0 Iy'],
    ['ISSC200', 5, 6, 5520, 'IS 808:2021 Izz'],
    ['HSS12X8X1/2', 0, 6, 333 * 2.54 ** 4, 'AISC v16.0 Ix'],
    ['PFC300X100X46', 11, 6, 8230, 'EN 10365 Iy'],
    ['SHS40X40X3.2-HF', 11, 6, 10.2, 'EN 10210-2 I'],
    ['C15X50', 0, 13, 492 * 2.54 ** 6, 'AISC v16.0 Cw'],
  ])('%s, region %i, column %i is %d (%s)', (name, reg, col, value) => {
    const r = find(name, reg);
    expect(r[col] / value).toBeCloseTo(1, 3);
    expect(r[14] & ROW.checked).toBeTruthy();
  });

  it('has unique names within a region and a full set of columns', () => {
    expect(new Set(rows.map((r) => `${r[1]} ${r[0]}`)).size).toBe(rows.length);
    expect(rows.every((r) => r.length === 15)).toBe(true);
  });

  it('never marks a conflicting or withdrawn section as checked', () => {
    expect(
      rows.filter((r) => r[14] & ROW.checked && r[14] & (ROW.conflict | ROW.guessed | ROW.withdrawn)),
    ).toEqual([]);
  });

  it('lists properties that fit the dimensions unless the row is flagged', () => {
    const bad = rows
      .filter((r) => !(r[14] & (ROW.conflict | ROW.guessed)))
      .filter((r) => {
        const s = fromRow(r);
        const g = secProps({ ...s, geo: true });
        const [a, i] = [s.cat.A / g.A, s.cat.Ix / g.I];
        const low = r[2] === 5 ? 0.7 : 0.89; // hollow sections lose their rounded corners
        return !(a > low && a < 1.11 && i > low && i < 1.11);
      })
      .map((r) => r[0]);
    expect(bad).toEqual([]);
  });

  it('says how far each section was confirmed', () => {
    expect(catalogueStatus(fromRow(find('ISMB300', 5)).cat)).toBe('Values checked against IS 808:2021.');
    expect(catalogueStatus(fromRow(find('RHS50X30X2-CF', 11)).cat)).toContain('EN 10219-2');
    expect(catalogueStatus(fromRow(find('HSS12X8X1/2', 0)).cat)).toContain('AISC');
    expect(catalogueStatus(fromRow(find('P8_STD', 0)).cat)).toContain('ASME');
    expect(catalogueStatus(fromRow(find('W36X848', 0)).cat)).toContain('Not in AISC');
    expect(catalogueStatus(fromRow(find('ISHB300-1', 5)).cat)).toContain('Not confirmed');
  });
});
