/* Cross-section engine.
   Every shape becomes solid and void primitives (polygons, circles). Properties come from integrating
   the actual width b(y) strip by strip, so overlaps and holes are always counted once. */

const polygon = (...p) => ({
  t: 'poly',
  p,
});

export const rectPrim = (x, y, w, h, hole: boolean | number = false) => ({
  t: 'poly',
  p: [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ],
  hole: !!hole,
});

export const circlePrim = (x, y, r, hole: boolean | number = false) => ({
  t: 'circ',
  x,
  y,
  r,
  hole: !!hole,
});

// Saint-Venant J of a rectangle a × b
const rectTorsion = (x, y) => {
  const a = Math.max(x, y);
  const b = Math.min(x, y);
  return a * b ** 3 * (1 / 3 - ((0.21 * b) / a) * (1 - b ** 4 / (12 * a ** 4)));
};

/* f: [key, label, default, unit kind?]   make(d) -> primitives   tor(d) -> {J, Cw}   bad(d) -> message */
export const SHAPES = {
  pipe: {
    label: 'Hollow cylinder',
    group: 'Vessel and pipe',
    f: [
      ['od', 'Outside diameter', 1000],
      ['t', 'Wall thickness', 12],
      ['ca', 'Corrosion allowance (inside)', 0],
    ],
    make: (d) => [circlePrim(0, 0, d.od / 2), circlePrim(0, 0, d.od / 2 - (d.t - (d.ca || 0)), 1)],
    tor: (d) => {
      const i = d.od - 2 * (d.t - (d.ca || 0));
      return {
        J: (Math.PI / 32) * (d.od ** 4 - i ** 4),
        Cw: 0,
      };
    },
    bad: (d) =>
      d.t * 2 >= d.od
        ? 'Wall is thicker than the radius'
        : (d.ca || 0) >= d.t
          ? 'Corrosion allowance uses up the whole wall'
          : '',
  },
  shell: {
    label: 'Vessel shell (by inside dia.)',
    group: 'Vessel and pipe',
    f: [
      ['id', 'Inside diameter', 1500],
      ['t', 'Nominal thickness', 14],
      ['ca', 'Corrosion allowance (inside)', 3],
    ],
    make: (d) => [circlePrim(0, 0, d.id / 2 + d.t), circlePrim(0, 0, d.id / 2 + (d.ca || 0), 1)],
    tor: (d) => ({
      J: (Math.PI / 32) * ((d.id + 2 * d.t) ** 4 - (d.id + 2 * (d.ca || 0)) ** 4),
      Cw: 0,
    }),
    bad: (d) => ((d.ca || 0) >= d.t ? 'Corrosion allowance uses up the whole wall' : ''),
  },
  rhs: {
    label: 'Hollow rectangle',
    group: 'Hollow',
    f: [
      ['h', 'Depth', 200],
      ['b', 'Width', 100],
      ['t', 'Wall thickness', 6],
    ],
    make: (d) => [rectPrim(0, 0, d.b, d.h), rectPrim(d.t, d.t, d.b - 2 * d.t, d.h - 2 * d.t, 1)],
    tor: (d) => ({
      J: (2 * d.t * ((d.b - d.t) * (d.h - d.t)) ** 2) / (d.b + d.h - 2 * d.t),
      Cw: 0,
    }),
    bad: (d) => (2 * d.t >= Math.min(d.b, d.h) ? 'Walls meet in the middle: reduce the thickness' : ''),
  },
  box: {
    label: 'Box girder',
    group: 'Hollow',
    f: [
      ['h', 'Depth', 600],
      ['b', 'Width', 400],
      ['tw', 'Web thickness', 10],
      ['tf', 'Flange thickness', 16],
    ],
    make: (d) => [rectPrim(0, 0, d.b, d.h), rectPrim(d.tw, d.tf, d.b - 2 * d.tw, d.h - 2 * d.tf, 1)],
    tor: (d) => ({
      J: (4 * ((d.b - d.tw) * (d.h - d.tf)) ** 2) / ((2 * (d.b - d.tw)) / d.tf + (2 * (d.h - d.tf)) / d.tw),
      Cw: 0,
    }),
    bad: (d) => (2 * d.tw >= d.b || 2 * d.tf >= d.h ? 'Walls meet in the middle: reduce the thickness' : ''),
  },
  rect: {
    label: 'Solid rectangle',
    group: 'Solid',
    f: [
      ['h', 'Depth', 200],
      ['b', 'Width', 100],
    ],
    make: (d) => [rectPrim(0, 0, d.b, d.h)],
    tor: (d) => ({
      J: rectTorsion(d.b, d.h),
      Cw: 0,
    }),
  },
  round: {
    label: 'Solid round',
    group: 'Solid',
    f: [['d', 'Diameter', 100]],
    make: (d) => [circlePrim(0, 0, d.d / 2)],
    tor: (d) => ({
      J: (Math.PI * d.d ** 4) / 32,
      Cw: 0,
    }),
  },
  trap: {
    label: 'Trapezoid or triangle',
    group: 'Solid',
    f: [
      ['h', 'Depth', 200],
      ['bt', 'Top width', 100],
      ['bb', 'Bottom width', 200],
    ],
    make: (d) => [polygon([-d.bb / 2, 0], [d.bb / 2, 0], [d.bt / 2, d.h], [-d.bt / 2, d.h])],
    zero: ['bt', 'bb'],
    bad: (d) => (d.bt + d.bb <= 0 ? 'At least one width must be above zero' : ''),
  },
  hex: {
    label: 'Hexagon bar',
    group: 'Solid',
    f: [['af', 'Across flats', 60]],
    make: (d) => {
      const r = d.af / Math.sqrt(3);
      return [
        {
          t: 'poly',
          p: [0, 1, 2, 3, 4, 5].map((i) => [
            r * Math.cos((i * Math.PI) / 3),
            r * Math.sin((i * Math.PI) / 3),
          ]),
        },
      ];
    },
    tor: (d) => ({
      J: 0.1154 * d.af ** 4,
      Cw: 0,
    }),
  },
  i: {
    label: 'I section',
    group: 'Open',
    f: [
      ['d', 'Depth', 300],
      ['bf', 'Flange width', 150],
      ['tw', 'Web thickness', 8],
      ['tf', 'Flange thickness', 12],
    ],
    make: (d) => {
      const a = d.bf / 2;
      const w = d.tw / 2;
      const h = d.d;
      const f = d.tf;
      return [
        polygon(
          [-a, 0],
          [a, 0],
          [a, f],
          [w, f],
          [w, h - f],
          [a, h - f],
          [a, h],
          [-a, h],
          [-a, h - f],
          [-w, h - f],
          [-w, f],
          [-a, f],
        ),
      ];
    },
    tor: (d) => {
      const h0 = d.d - d.tf;
      return {
        J: (2 * d.bf * d.tf ** 3 + h0 * d.tw ** 3) / 3,
        Cw: (((d.tf * d.bf ** 3) / 6) * h0 * h0) / 4,
      };
    },
    bad: (d) =>
      2 * d.tf >= d.d
        ? 'Flanges overlap: reduce the flange thickness'
        : d.tw > d.bf
          ? 'Web is wider than the flange'
          : '',
  },
  iu: {
    label: 'Plate girder, unequal flanges',
    group: 'Open',
    f: [
      ['d', 'Depth', 600],
      ['bt', 'Top flange width', 200],
      ['tt', 'Top flange thickness', 16],
      ['bb', 'Bottom flange width', 300],
      ['tb', 'Bottom flange thickness', 20],
      ['tw', 'Web thickness', 10],
    ],
    make: (d) => {
      const a = d.bt / 2;
      const b = d.bb / 2;
      const w = d.tw / 2;
      const h = d.d;
      return [
        polygon(
          [-b, 0],
          [b, 0],
          [b, d.tb],
          [w, d.tb],
          [w, h - d.tt],
          [a, h - d.tt],
          [a, h],
          [-a, h],
          [-a, h - d.tt],
          [-w, h - d.tt],
          [-w, d.tb],
          [-b, d.tb],
        ),
      ];
    },
    tor: (d) => {
      const h0 = d.d - (d.tt + d.tb) / 2;
      const a = (d.tt * d.bt ** 3) / 12;
      const b = (d.tb * d.bb ** 3) / 12;
      return {
        J: (d.bt * d.tt ** 3 + d.bb * d.tb ** 3 + h0 * d.tw ** 3) / 3,
        Cw: (h0 * h0 * a * b) / (a + b),
      };
    },
    bad: (d) => (d.tt + d.tb >= d.d ? 'Flanges overlap' : ''),
  },
  icp: {
    label: 'I section with cover plates',
    group: 'Built-up',
    f: [
      ['d', 'I depth', 300],
      ['bf', 'I flange width', 150],
      ['tw', 'Web thickness', 8],
      ['tf', 'Flange thickness', 12],
      ['bp', 'Plate width', 180],
      ['tp', 'Plate thickness', 12],
    ],
    make: (d) => [
      ...SHAPES.i.make(d),
      rectPrim(-d.bp / 2, d.d, d.bp, d.tp),
      rectPrim(-d.bp / 2, -d.tp, d.bp, d.tp),
    ],
    bad: (d) => SHAPES.i.bad(d),
  },
  channel: {
    label: 'Channel',
    group: 'Open',
    f: [
      ['d', 'Depth', 200],
      ['bf', 'Flange width', 75],
      ['tw', 'Web thickness', 6],
      ['tf', 'Flange thickness', 11],
    ],
    make: (d) => [
      polygon(
        [0, 0],
        [d.bf, 0],
        [d.bf, d.tf],
        [d.tw, d.tf],
        [d.tw, d.d - d.tf],
        [d.bf, d.d - d.tf],
        [d.bf, d.d],
        [0, d.d],
      ),
    ],
    tor: (d) => {
      const h = d.d - d.tf;
      const b = d.bf - d.tw / 2;
      return {
        J: (2 * b * d.tf ** 3 + h * d.tw ** 3) / 3,
        Cw: (((d.tf * b ** 3 * h * h) / 12) * (3 * b * d.tf + 2 * h * d.tw)) / (6 * b * d.tf + h * d.tw),
      };
    },
    bad: (d) => (2 * d.tf >= d.d ? 'Flanges overlap' : d.tw >= d.bf ? 'Web is wider than the flange' : ''),
  },
  channel2: {
    label: 'Double channel',
    group: 'Built-up',
    f: [
      ['d', 'Depth', 200],
      ['bf', 'Flange width', 75],
      ['tw', 'Web thickness', 6],
      ['tf', 'Flange thickness', 11],
      ['g', 'Gap back to back', 10],
    ],
    make: (d) => {
      const c = SHAPES.channel.make(d)[0].p;
      return [
        {
          t: 'poly',
          p: c.map((q) => [q[0] + d.g / 2, q[1]]),
        },
        {
          t: 'poly',
          p: c.map((q) => [-q[0] - d.g / 2, q[1]]).reverse(),
        },
      ];
    },
    zero: ['g'],
    bad: (d) => SHAPES.channel.bad(d),
  },
  tee: {
    label: 'Tee',
    group: 'Open',
    f: [
      ['d', 'Depth', 150],
      ['bf', 'Flange width', 150],
      ['tw', 'Stem thickness', 8],
      ['tf', 'Flange thickness', 12],
    ],
    make: (d) => {
      const a = d.bf / 2;
      const w = d.tw / 2;
      return [
        polygon(
          [-w, 0],
          [w, 0],
          [w, d.d - d.tf],
          [a, d.d - d.tf],
          [a, d.d],
          [-a, d.d],
          [-a, d.d - d.tf],
          [-w, d.d - d.tf],
        ),
      ];
    },
    tor: (d) => ({
      J: (d.bf * d.tf ** 3 + (d.d - d.tf / 2) * d.tw ** 3) / 3,
      Cw: (d.bf ** 3 * d.tf ** 3) / 144 + ((d.d - d.tf / 2) ** 3 * d.tw ** 3) / 36,
    }),
    bad: (d) => (d.tf >= d.d ? 'Flange is thicker than the tee depth' : ''),
  },
  angle: {
    label: 'Angle',
    group: 'Open',
    f: [
      ['h', 'Vertical leg', 100],
      ['b', 'Horizontal leg', 75],
      ['t', 'Thickness', 8],
    ],
    make: (d) => [polygon([0, 0], [d.b, 0], [d.b, d.t], [d.t, d.t], [d.t, d.h], [0, d.h])],
    tor: (d) => ({
      J: ((d.h + d.b - d.t) * d.t ** 3) / 3,
      Cw: (d.t ** 3 * ((d.h - d.t / 2) ** 3 + (d.b - d.t / 2) ** 3)) / 36,
    }),
    bad: (d) => (d.t >= Math.min(d.h, d.b) ? 'Thickness is larger than a leg' : ''),
  },
  angle2: {
    label: 'Double angle',
    group: 'Built-up',
    f: [
      ['h', 'Vertical leg', 100],
      ['b', 'Horizontal leg', 75],
      ['t', 'Thickness', 8],
      ['g', 'Gap back to back', 10],
    ],
    make: (d) => {
      const c = SHAPES.angle.make(d)[0].p;
      return [
        {
          t: 'poly',
          p: c.map((q) => [q[0] + d.g / 2, d.h - q[1]]).reverse(),
        },
        {
          t: 'poly',
          p: c.map((q) => [-q[0] - d.g / 2, d.h - q[1]]),
        },
      ];
    },
    zero: ['g'],
    bad: (d) => SHAPES.angle.bad(d),
  },
  ring: {
    label: 'Stiffening ring on shell strip',
    group: 'Vessel and pipe',
    f: [
      ['bs', 'Effective shell width', 200],
      ['ts', 'Shell thickness', 14],
      ['hw', 'Ring web height', 120],
      ['tw', 'Ring web thickness', 12],
      ['bf', 'Ring flange width', 100],
      ['tf', 'Ring flange thickness', 12],
    ],
    make: (d) => [
      rectPrim(-d.bs / 2, 0, d.bs, d.ts),
      rectPrim(-d.tw / 2, d.ts, d.tw, d.hw),
      rectPrim(-d.bf / 2, d.ts + d.hw, d.bf, d.tf),
    ],
    zero: ['tf'],
  },
};

for (const k of ['pipe', 'shell']) {
  SHAPES[k].zero = ['ca'];
}
