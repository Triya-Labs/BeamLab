export const studio = {
  tab: 'cat',
  seg: null,
  key: 'sec' as 'sec' | 'sec2',
  /** The user typed a name, so picking a shape keeps it. */
  named: false,
  sec: null,
  q: '',
  reg: '',
  fam: '',
  sort: [5, 1],
  show: 120,
};

export const drawing = {
  prims: [],
  sel: -1,
  vx: -1,
  tool: 'move',
  hole: false,
  grid: 10,
  hist: [],
  fut: [],
  view: null,
  draft: null,
};

export const isDraw = () => studio.sec && studio.sec.src === 'draw';
