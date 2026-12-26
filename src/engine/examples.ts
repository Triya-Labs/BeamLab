/* Starting models. Lengths mm, forces N, distributed loads N/mm. */

import { MATERIALS } from './materials';
import type { Axle, BeamModel, Combo, Options, Section, Segment } from './types';
import { fromRow } from './section/catalogue';

const mats = (n) => ({
  ...MATERIALS.find((m) => m.name === n),
  id: 'm1',
});

const ISMB300 = [
  'ISMB300',
  5,
  0,
  [300, 140, 7.5, 12.4, 29.25],
  44.164,
  56.26,
  8603.6,
  453.9,
  573.6,
  64.8,
  641.28,
  125.39,
  21.665,
  93859,
  0,
];

const ISMB400 = [
  'ISMB400',
  5,
  0,
  [400, 140, 8.9, 16, 32.8],
  61.544,
  78.4,
  20458,
  622.1,
  1022.9,
  88.9,
  1176.1,
  149.6,
  46.6,
  219000,
  0,
];

const catalogueSection = (row, id = 's1') => ({
  ...fromRow(row),
  id,
});

const shapeSection = (id, name, shape, d, rot = 0): Section => ({
  id,
  name,
  src: 'shape',
  shape,
  d,
  rot,
});

export const OPT: Options = {
  self: true,
  shear: false,
  method: 'asd',
  kb: 0.66,
  kv: 0.4,
  ka: 0.6,
  ke: 0.9,
  defl: 325,
  deflC: 150,
  lbMode: 'span',
  lb: 3000,
  cbAuto: true,
  bear: 100,
  moving: false,
  movingBoth: true,
};

const defaultCombos = (): Combo[] => [
  {
    id: 'c1',
    name: 'Dead + Live',
    kind: 'both',
    f: {
      D: 1,
      L: 1,
      W: 0,
      E: 0,
      O: 1,
    },
  },
];

interface ModelParts {
  mat?: string;
  secs?: Section[];
  segs?: Segment[];
  opts?: Partial<Options>;
  combos?: Combo[];
  train?: Axle[];
}

export function makeModel(name: string, L: number, sups: any[], loads: any[], o: ModelParts = {}): BeamModel {
  return {
    v: 1,
    name,
    L,
    mats: [mats(o.mat || 'IS 2062 E250')],
    secs: o.secs || [catalogueSection(ISMB300)],
    segs: o.segs || [
      {
        id: 'g1',
        to: L,
        sec: 's1',
        sec2: null,
        mat: 'm1',
      },
    ],
    sups: sups.map((s, i) => ({
      id: 'S' + (i + 1),
      ...s,
    })),
    loads: loads.map((l, i) => ({
      id: 'L' + (i + 1),
      case: 'D',
      ...l,
    })),
    opts: {
      ...OPT,
      ...o.opts,
    },
    combos: o.combos || defaultCombos(),
    info: {},
    train: o.train || [
      {
        d: 0,
        P: 20000,
      },
      {
        d: 1200,
        P: 20000,
      },
    ],
  };
}

const dist = (x, x2, w1, w2 = w1, c = 'D') => ({
  type: 'dist',
  x,
  x2,
  w1,
  w2,
  case: c,
});

const point = (x, F, c = 'D', ang = 90) => ({
  type: 'point',
  x,
  F,
  ang,
  case: c,
});

const pin = (x) => ({
  type: 'pin',
  x,
});

const roller = (x) => ({
  type: 'roller',
  x,
});

const fixed = (x) => ({
  type: 'fixed',
  x,
});

const hinge = (x) => ({
  type: 'hinge',
  x,
});

export const EXAMPLES: [name: string, text: string, make: () => BeamModel][] = [
  [
    'Platform beam with overhang',
    'Uniform dead and live load, point load at the free end',
    () =>
      makeModel(
        'Sample platform beam',
        8000,
        [pin(0), roller(6000)],
        [dist(0, 8000, 6), dist(0, 6000, 5, 5, 'L'), point(8000, 8000, 'L'), point(3000, 12000, 'D')],
        {
          opts: {
            lbMode: 'val',
            lb: 3000,
          },
        },
      ),
  ],
  [
    'Simply supported',
    'Uniform load. The first beam in every textbook',
    () =>
      makeModel('Simply supported beam', 6000, [pin(0), roller(6000)], [dist(0, 6000, 10)], {
        opts: {
          lbMode: 'val',
          lb: 2000,
        },
      }),
  ],
  [
    'Cantilever',
    'Triangular load with an inclined tip load',
    () => makeModel('Cantilever', 3000, [fixed(0)], [dist(0, 3000, 12, 0), point(3000, 8000, 'D', 60)]),
  ],
  [
    'Propped cantilever',
    'Indeterminate to degree 1',
    () =>
      makeModel('Propped cantilever', 6000, [fixed(0), roller(6000)], [dist(0, 6000, 15)], {
        opts: {
          lbMode: 'val',
          lb: 2000,
        },
      }),
  ],
  [
    'Fixed at both ends',
    'Indeterminate to degree 2, off-centre load',
    () => makeModel('Fixed beam', 6000, [fixed(0), fixed(6000)], [point(2000, 60000)]),
  ],
  [
    'Three-span continuous',
    'Pattern live load and a middle support that settles 5 mm',
    () =>
      makeModel(
        'Three-span beam',
        18000,
        [
          pin(0),
          roller(6000),
          {
            type: 'roller',
            x: 12000,
            dy: 5,
          },
          roller(18000),
        ],
        [dist(0, 18000, 8), dist(0, 6000, 12, 12, 'L'), dist(12000, 18000, 12, 12, 'L')],
        {
          opts: {
            lbMode: 'val',
            lb: 2000,
          },
        },
      ),
  ],
  [
    'Gerber beam',
    'Two internal hinges keep it determinate',
    () =>
      makeModel(
        'Gerber beam',
        18000,
        [pin(0), roller(6000), hinge(7500), hinge(10500), roller(12000), roller(18000)],
        [dist(0, 18000, 9), point(9000, 15000)],
      ),
  ],
  [
    'Horizontal vessel on saddles',
    'Shell as a beam, 1,500 ID with 3 mm corrosion',
    () =>
      makeModel(
        'Horizontal vessel on two saddles',
        9000,
        [pin(1600), roller(7400)],
        [dist(0, 9000, 18.1, 18.1, 'D'), point(4500, 15000, 'D')],
        {
          mat: 'SA-516 Gr 70',
          secs: [
            shapeSection('s1', 'Shell 1500 ID × 12', 'shell', {
              id: 1500,
              t: 12,
              ca: 3,
            }),
          ],
          opts: {
            lbMode: 'cont',
            shear: true,
          },
        },
      ),
  ],
  [
    'Stepped shaft',
    'Three diameters between bearings',
    () =>
      makeModel('Stepped shaft', 1200, [pin(100), roller(1100)], [point(450, 12000), point(800, 9000)], {
        mat: 'S355',
        secs: [
          shapeSection('s1', 'Round 60', 'round', {
            d: 60,
          }),
          shapeSection('s2', 'Round 90', 'round', {
            d: 90,
          }),
        ],
        segs: [
          {
            id: 'g1',
            to: 300,
            sec: 's1',
            sec2: null,
            mat: 'm1',
          },
          {
            id: 'g2',
            to: 900,
            sec: 's2',
            sec2: null,
            mat: 'm1',
          },
          {
            id: 'g3',
            to: 1200,
            sec: 's1',
            sec2: null,
            mat: 'm1',
          },
        ],
        opts: {
          shear: true,
          lbMode: 'cont',
        },
      }),
  ],
  [
    'Tapered cantilever',
    'Built-up I section, 600 deep at the wall, 250 at the tip',
    () =>
      makeModel('Tapered bracket', 4000, [fixed(0)], [dist(0, 4000, 8), point(4000, 40000)], {
        secs: [
          shapeSection('s1', 'Plate I 600', 'i', {
            d: 600,
            bf: 200,
            tw: 10,
            tf: 16,
          }),
          shapeSection('s2', 'Plate I 250', 'i', {
            d: 250,
            bf: 200,
            tw: 10,
            tf: 16,
          }),
        ],
        segs: [
          {
            id: 'g1',
            to: 4000,
            sec: 's1',
            sec2: 's2',
            mat: 'm1',
          },
        ],
      }),
  ],
  [
    'Beam on elastic foundation',
    'Winkler springs under the full length',
    () =>
      makeModel(
        'Sleeper on soil',
        8000,
        [
          {
            type: 'found',
            x: 0,
            x2: 8000,
            kf: 12,
          },
        ],
        [point(2500, 80000), point(5500, 80000)],
        {
          opts: {
            lbMode: 'cont',
          },
        },
      ),
  ],
  [
    'Runway beam',
    'Two crane wheels rolling over it, checked at their worst positions',
    () =>
      makeModel('Crane runway beam', 7000, [pin(0), roller(7000)], [], {
        secs: [catalogueSection(ISMB400)],
        train: [
          {
            d: 0,
            P: 35000,
          },
          {
            d: 1800,
            P: 35000,
          },
        ],
        opts: {
          lbMode: 'val',
          lb: 3500,
          defl: 500,
          moving: true,
        },
      }),
  ],
];

export const blankModel = () =>
  makeModel('Untitled beam', 6000, [], [], {
    opts: {
      self: false,
    },
  });
