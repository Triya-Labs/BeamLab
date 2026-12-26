/* Data that makes up a beam project. Base units everywhere: N, mm, MPa, tonne, °C. */

export type SupportType =
  'pin' | 'roller' | 'fixed' | 'sleeve' | 'guide' | 'spring' | 'semi' | 'hinge' | 'found';

export interface Support {
  id: string;
  type: SupportType;
  x: number;
  /** End of an elastic foundation. */
  x2?: number;
  ky?: number;
  kr?: number;
  kf?: number;
  /** Settlement, downward positive. */
  dy?: number;
  dr?: number;
  /** The support can push but not pull. */
  oneWay?: boolean;
}

export type LoadCase = 'D' | 'L' | 'W' | 'E' | 'O';

export interface Load {
  id: string;
  type: 'point' | 'dist' | 'moment' | 'temp';
  case: LoadCase;
  x: number;
  x2?: number;
  /** Point force, downward positive, at `ang` degrees to the beam (90 = straight down). */
  F?: number;
  ang?: number;
  M?: number;
  w1?: number;
  w2?: number;
  dT?: number;
  dG?: number;
  off?: boolean;
  /** Placed by the load train, not by the user. */
  axle?: boolean;
}

export interface Material {
  id: string;
  name: string;
  E: number;
  nu: number;
  Fy: number;
  Fu: number;
  rho: number;
  alpha: number;
}

export interface Section {
  id?: string;
  name?: string;
  src: 'cat' | 'shape' | 'draw';
  shape?: string;
  d?: Record<string, number>;
  rot?: number;
  prims?: any[];
  /** Catalogue section that uses values computed from its dimensions. */
  geo?: boolean;
  cat?: any;
}

/** Runs from the end of the previous segment to `to`. A second section makes it a taper. */
export interface Segment {
  id: string;
  to: number;
  sec: string;
  sec2?: string | null;
  mat: string;
}

export interface Combo {
  id: string;
  name: string;
  kind: 'both' | 'strength' | 'service';
  f: Partial<Record<LoadCase, number>>;
  /** Added by picking this design method; removed again when the method changes. */
  auto?: string;
}

/** One axle of the load train: distance behind the first axle, and its load. */
export interface Axle {
  d: number;
  P: number;
}

/** Where the train stands. `lead` is how far the first axle has travelled from its entry end. */
export interface Place {
  lead: number;
  /** 1 enters at the left end, −1 at the right end. */
  dir: 1 | -1;
}

export interface Options {
  self: boolean;
  shear: boolean;
  method: 'asd' | 'aiscA' | 'aiscL' | 'is800';
  kb: number;
  kv: number;
  ka: number;
  ke: number;
  defl: number;
  deflC: number;
  lbMode: 'span' | 'val' | 'cont';
  lb: number;
  cbAuto: boolean;
  bear: number;
  /** The load train is part of the analysis. */
  moving: boolean;
  /** The train can cross in either direction. */
  movingBoth: boolean;
}

export interface BeamModel {
  v: number;
  name: string;
  L: number;
  mats: Material[];
  secs: Section[];
  segs: Segment[];
  sups: Support[];
  loads: Load[];
  opts: Options;
  combos: Combo[];
  info: Record<string, string>;
  train: Axle[];
}

export interface Peak {
  v: number;
  x: number;
}

/** Result of one solve. When `ok` is false only `err` and `code` are set. */
export interface Solution {
  ok: boolean;
  err?: string;
  code?: 'section' | 'length' | 'mechanism' | 'singular' | 'axial' | 'contact' | 'spacing';
  det?: any;
  m?: BeamModel;
  xs?: number[];
  keys?: number[];
  els?: any[];
  reac?: Reaction[];
  act?: any;
  scaleF?: number;
  /** Values at both ends of every element: x, V, M, N, slope t, deflection v. */
  s?: Record<'x' | 'V' | 'M' | 'N' | 't' | 'v', number[]>;
  max?: Record<'V' | 'M' | 'N' | 't' | 'v', { pos: Peak; neg: Peak; abs: Peak }>;
  /** Ids of one-way supports the beam has lifted off. */
  lifted?: string[];
  [internal: string]: any;
}

export interface Reaction {
  id: string;
  x: number;
  Fy: number;
  M: number;
  Fx: number;
  v: number;
  shared: boolean;
  off: boolean;
}

/** One combination solved, with the train at `place` when there is one. */
export interface Run {
  combo: Combo;
  R: Solution;
  place?: Place | null;
}
