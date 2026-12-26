import type { Section } from '../types';
import { newId } from '../util';

const FAMILY_SHAPES = ['i', 'channel', 'tee', 'angle', 'angle2', 'rhs', 'pipe'];

export const FAMILY = ['I and H', 'Channel', 'Tee', 'Angle', 'Double angle', 'RHS and SHS', 'Pipe and CHS'];

export const REGION = [
  ['United States', 'US'],
  ['Australia', 'AU'],
  ['China', 'CN'],
  ['Europe', 'EU'],
  ['Germany', 'DE'],
  ['India', 'IN'],
  ['Japan', 'JP'],
  ['South Korea', 'KR'],
  ['Mexico', 'MX'],
  ['South Africa', 'ZA'],
  ['Taiwan', 'TW'],
  ['United Kingdom', 'UK'],
];

/** Bits of the last value in a catalogue row. */
export const ROW = {
  /** The listed properties do not fit the listed dimensions. */
  conflict: 4,
  /** A dimension was worked out from the listed area. */
  guessed: 8,
  /** Values match the standard named by `checkedAgainst`. */
  checked: 16,
  /** At least one value was recalculated from the dimensions. */
  derived: 32,
  /** Not in the current edition of the standard. */
  withdrawn: 64,
};

/** The reference that a checked catalogue row was compared with. */
function checkedAgainst(name: string, reg: number, fam: number) {
  const code = REGION[reg][1];
  if (name.endsWith('-CF')) {
    return 'EN 10219-2:2006';
  }
  if (name.endsWith('-HF') || (code === 'EU' && fam === 5)) {
    return 'EN 10210-2:2006';
  }
  if (fam === 6 && !name.startsWith('HSS')) {
    return 'ASME B36.10M sizes';
  }
  if (code === 'IN') {
    return 'IS 808:2021';
  }
  if (code === 'US' || code === 'MX') {
    return 'AISC Shapes Database v16.0';
  }
  return fam === 3 ? 'EN 10056-1:2017' : 'EN 10365:2017';
}

/** One sentence on how far the values of a catalogue section have been confirmed. */
export function catalogueStatus(c: { fl: number; std?: string }) {
  if (c.fl & ROW.checked) {
    return `Values checked against ${c.std || 'a current standard'}.`;
  }
  if (c.fl & ROW.withdrawn) {
    return 'Not in AISC Shapes Database v16.0, so it may no longer be rolled. Check availability and values with the mill.';
  }
  return `Not confirmed against a current standard${c.fl & ROW.derived ? '. Some values were recalculated from the dimensions' : ''}. Check the values with the mill before use.`;
}

/** Catalogue row -> project section. */
export function fromRow(r): Section {
  const [name, reg, fam, dm, mass, A, Ix, Iy, Sx, Sy, Zx, Zy, J, Cw, fl] = r;
  const sh = FAMILY_SHAPES[fam];
  const d =
    fam < 2
      ? {
          d: dm[0],
          bf: dm[1],
          tw: dm[2],
          tf: dm[3],
          k: dm[4],
        }
      : fam === 2
        ? {
            d: dm[0],
            bf: dm[1],
            tw: dm[2],
            tf: dm[3],
          }
        : fam === 3
          ? {
              h: dm[0],
              b: dm[1],
              t: dm[2],
            }
          : fam === 4
            ? {
                h: dm[0],
                b: dm[1],
                t: dm[2],
                g: 0,
              }
            : fam === 5
              ? {
                  h: dm[0],
                  b: dm[1],
                  t: dm[2],
                }
              : {
                  od: dm[0],
                  t: dm[1],
                  ca: 0,
                };
  return {
    id: newId('s'),
    name,
    src: 'cat',
    shape: sh,
    d,
    rot: 0,
    geo: !!(fl & ROW.conflict),
    cat: {
      reg,
      fam,
      mass,
      A: A * 100,
      Ix: Ix * 1e4,
      Iy: Iy ? Iy * 1e4 : null,
      Sx: Sx * 1e3,
      Sy: Sy ? Sy * 1e3 : null,
      Zx: Zx ? Zx * 1e3 : null,
      Zy: Zy ? Zy * 1e3 : null,
      J: J ? J * 1e4 : null,
      Cw: Cw ? Cw * 1e6 : null,
      fl,
      std: fl & ROW.checked ? checkedAgainst(name, reg, fam) : undefined,
    },
  };
}
