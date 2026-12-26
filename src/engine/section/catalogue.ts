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
    geo: !!(fl & 4),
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
    },
  };
}
