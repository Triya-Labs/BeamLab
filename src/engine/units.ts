/* Beam Lab core: namespace, units, number formatting, small helpers.
   Internal base units everywhere: N, mm, MPa (N/mm²), tonne, second, °C, rad. */

const LBF = 4.4482216152605;

const IN = 25.4;

const KGF = 9.80665;

// unit symbol -> factor to base
export const UNITS = {
  len: {
    m: 1000,
    mm: 1,
    cm: 10,
    ft: 12 * IN,
    in: IN,
  },
  dim: {
    mm: 1,
    cm: 10,
    m: 1000,
    in: IN,
    ft: 12 * IN,
  },
  defl: {
    mm: 1,
    cm: 10,
    in: IN,
  },
  force: {
    kN: 1e3,
    N: 1,
    kgf: KGF,
    tf: 1e3 * KGF,
    kip: 1e3 * LBF,
    lbf: LBF,
  },
  moment: {
    'kN·m': 1e6,
    'N·m': 1e3,
    'N·mm': 1,
    'kgf·m': KGF * 1e3,
    'tf·m': KGF * 1e6,
    'kip·ft': 1e3 * LBF * 12 * IN,
    'lbf·ft': LBF * 12 * IN,
    'lbf·in': LBF * IN,
  },
  dist: {
    'kN/m': 1,
    'N/m': 1e-3,
    'N/mm': 1,
    'kgf/m': KGF / 1e3,
    'tf/m': KGF,
    'kip/ft': (1e3 * LBF) / (12 * IN),
    'lbf/ft': LBF / (12 * IN),
    'lbf/in': LBF / IN,
  },
  stress: {
    MPa: 1,
    'N/mm²': 1,
    'kgf/cm²': KGF / 100,
    ksi: (1e3 * LBF) / (IN * IN),
    psi: LBF / (IN * IN),
  },
  E: {
    GPa: 1e3,
    MPa: 1,
    'kgf/cm²': KGF / 100,
    ksi: (1e3 * LBF) / (IN * IN),
    psi: LBF / (IN * IN),
  },
  area: {
    'cm²': 100,
    'mm²': 1,
    'in²': IN * IN,
  },
  I: {
    'cm⁴': 1e4,
    'mm⁴': 1,
    'in⁴': IN ** 4,
  },
  S: {
    'cm³': 1e3,
    'mm³': 1,
    'in³': IN ** 3,
  },
  Cw: {
    'cm⁶': 1e6,
    'mm⁶': 1,
    'in⁶': IN ** 6,
  },
  mass: {
    'kg/m': 1,
    'lb/ft': 0.45359237 / 0.3048,
  },
  totmass: {
    kg: 1,
    lb: 0.45359237,
  },
  ky: {
    'kN/mm': 1e3,
    'N/mm': 1,
    'kgf/mm': KGF,
    'kip/in': (1e3 * LBF) / IN,
    'lbf/in': LBF / IN,
  },
  kr: {
    'kN·m/rad': 1e6,
    'N·mm/rad': 1,
    'kgf·m/rad': KGF * 1e3,
    'kip·ft/rad': 1e3 * LBF * 12 * IN,
    'lbf·ft/rad': LBF * 12 * IN,
  },
  kf: {
    'kN/m²': 1e-3,
    'N/mm²': 1,
    'kgf/m²': KGF * 1e-6,
    'kip/ft²': (1e3 * LBF) / (12 * IN) ** 2,
    'lbf/ft²': LBF / (12 * IN) ** 2,
  },
  slope: {
    mrad: 1e-3,
    rad: 1,
    '°': Math.PI / 180,
  },
  angle: {
    '°': 1,
  },
  temp: {
    '°C': 1,
    '°F': 5 / 9,
  },
  rho: {
    'kg/m³': 1e-12,
    'lb/ft³': 16.01846e-12,
  },
  ei: {
    'kN·m²': 1e9,
    'N·mm²': 1,
    'kgf·m²': KGF * 1e6,
    'kip·ft²': 1e3 * LBF * (12 * IN) ** 2,
    'lbf·ft²': LBF * (12 * IN) ** 2,
  },
  num: {
    '': 1,
  },
  freq: {
    Hz: 1,
  },
  speed: {
    'm/s': 1,
  },
};

const COMMON = {
  slope: 'mrad',
  angle: '°',
  num: '',
  freq: 'Hz',
};

const SI = {
  dim: 'mm',
  defl: 'mm',
  area: 'cm²',
  I: 'cm⁴',
  S: 'cm³',
  Cw: 'cm⁶',
  mass: 'kg/m',
  totmass: 'kg',
  temp: '°C',
  rho: 'kg/m³',
  E: 'GPa',
  stress: 'MPa',
  len: 'm',
};

const US = {
  dim: 'in',
  defl: 'in',
  area: 'in²',
  I: 'in⁴',
  S: 'in³',
  Cw: 'in⁶',
  mass: 'lb/ft',
  totmass: 'lb',
  temp: '°F',
  rho: 'lb/ft³',
  len: 'ft',
};

export const SYSTEMS = {
  kN: {
    label: 'kN, m',
    note: 'mm, MPa',
    u: {
      ...COMMON,
      ...SI,
      force: 'kN',
      moment: 'kN·m',
      dist: 'kN/m',
      ky: 'kN/mm',
      kr: 'kN·m/rad',
      kf: 'kN/m²',
      ei: 'kN·m²',
    },
  },
  N: {
    label: 'N, mm',
    note: 'MPa',
    u: {
      ...COMMON,
      ...SI,
      len: 'mm',
      force: 'N',
      moment: 'N·mm',
      dist: 'N/mm',
      ky: 'N/mm',
      kr: 'N·mm/rad',
      kf: 'N/mm²',
      ei: 'N·mm²',
      E: 'MPa',
    },
  },
  kgf: {
    label: 'kgf, m',
    note: 'mm, kgf/cm²',
    u: {
      ...COMMON,
      ...SI,
      force: 'kgf',
      moment: 'kgf·m',
      dist: 'kgf/m',
      stress: 'kgf/cm²',
      ky: 'kgf/mm',
      kr: 'kgf·m/rad',
      kf: 'kgf/m²',
      ei: 'kgf·m²',
    },
  },
  kip: {
    label: 'kip, ft',
    note: 'in, ksi',
    u: {
      ...COMMON,
      ...US,
      force: 'kip',
      moment: 'kip·ft',
      dist: 'kip/ft',
      stress: 'ksi',
      E: 'ksi',
      ky: 'kip/in',
      kr: 'kip·ft/rad',
      kf: 'kip/ft²',
      ei: 'kip·ft²',
    },
  },
  lbf: {
    label: 'lbf, ft',
    note: 'in, psi',
    u: {
      ...COMMON,
      ...US,
      force: 'lbf',
      moment: 'lbf·ft',
      dist: 'lbf/ft',
      stress: 'psi',
      E: 'ksi',
      ky: 'lbf/in',
      kr: 'lbf·ft/rad',
      kf: 'lbf/ft²',
      ei: 'lbf·ft²',
    },
  },
};

export let sys = 'kN';

export const unit = (k) => SYSTEMS[sys].u[k] ?? '';

export const unitFactor = (k) => (UNITS[k] || UNITS.num)[unit(k)] ?? 1;

export const setSys = (s) => {
  if (SYSTEMS[s]) {
    sys = s;
  }
};
