import { app } from './state';

export const DIAGRAMS = {
  V: ['Shear force', 'force'],
  M: ['Bending moment', 'moment'],
  t: ['Slope', 'slope'],
  v: ['Deflection', 'defl'],
  N: ['Axial force', 'force'],
};

/* ---------- diagrams ---------- */
export function diagramKeys(R) {
  return ['V', 'M', ...(app.v.slope ? ['t'] : []), 'v', ...(Math.abs(R.max.N.abs.v) > 0 ? ['N'] : [])];
}
