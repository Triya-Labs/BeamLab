import type { check } from '../engine/checks/check';
import type { Warning } from '../engine/checks/warnings';
import type { BeamModel, Load, Run, Solution, Support } from '../engine/types';

export interface ViewOptions {
  field: 'fringe' | 'sigma' | 'util' | 'plain';
  bend: boolean;
  reac: boolean;
  flip: boolean;
  /** Envelope over the load combinations. */
  env: boolean;
  /** Envelope over the positions of the moving load. */
  roll: boolean;
  slope: boolean;
  snap: number;
  /** Position of the load train, 0 at entry to 1 when the last axle has left. */
  pos: number;
  dir: 1 | -1;
  /** Moving load tab: leave the other loads out. */
  alone: boolean;
}

interface AppState {
  /** The project being edited. */
  m: BeamModel;
  /** The project with the load train standing where it is shown. Same as `m` without a train. */
  live: BeamModel;
  combo: string;
  tab: string;
  sel: string | null;
  tool: string | null;
  cut: number | null;
  /** Fibre height in the section cut, 0 at the bottom to 1 at the top. */
  fy: number | null;
  /** Every combination, with the train where it is shown. */
  runs: Run[];
  /** What the checks looked at: with a train, also its governing positions. */
  checked: Run[];
  /** The combination on screen. */
  cur: Run;
  /** Result on screen, same as `cur.R`. */
  R: Solution;
  ck: ReturnType<typeof check> | null;
  warn: Warning[];
  v: ViewOptions;
  hist: string[];
  fut: string[];
  /** Legend values of the colour field. */
  lg?: any;
}

export const app = {
  m: null,
  live: null,
  combo: 'c1',
  tab: 'diagrams',
  sel: null,
  tool: null,
  cut: null,
  fy: null,
  runs: [],
  checked: [],
  cur: null,
  R: null,
  ck: null,
  warn: [],
  v: {
    field: 'fringe',
    bend: true,
    reac: true,
    flip: false,
    env: false,
    roll: true,
    slope: false,
    snap: 0,
    pos: 0.5,
    dir: 1,
    alone: false,
  },
  hist: [],
  fut: [],
} as AppState;

export const TABS = [
  ['diagrams', 'Diagrams'],
  ['section-cut', 'Section cut'],
  ['checks', 'Checks'],
  ['hand', 'Hand calculation'],
  ['moving', 'Moving load'],
  ['vibration', 'Vibration'],
  ['report', 'Report'],
];

export const findItem = (id: string): any =>
  app.m.sups.find((s: Support) => s.id === id) || app.m.loads.find((l: Load) => l.id === id);
