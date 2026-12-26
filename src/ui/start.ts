import { EXAMPLES } from '../engine/examples';
import { parseProject } from '../engine/project';
import { SYSTEMS, setSys } from '../engine/units';
import { bindEvents } from './events';
import { bindLinks } from './header';
import { resetHistory } from './history';
import { refresh } from './refresh';
import { drawStage, drawTools } from './stage';
import { bindStage } from './stage-editing';
import { TABS, app } from './state';
import { drawPanel, drawTabs } from './tabs';
import { bindTheme } from './theme';
import { bindTrainbar } from './train';

/** Restores the last session, or opens the first example. */
export function start() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem('beamlab.v1'));
  } catch {
    /* none */
  }
  try {
    app.m = s && s.m ? parseProject(s.m) : EXAMPLES[0][2]();
  } catch {
    app.m = EXAMPLES[0][2]();
    s = null;
  }
  if (s) {
    Object.assign(app.v, s.v || {});
    if (SYSTEMS[s.sys]) {
      setSys(s.sys);
    }
    if (s.combo) {
      app.combo = s.combo;
    }
  }
  if (!(app.v.pos >= 0 && app.v.pos <= 1)) {
    app.v.pos = 0.5;
  }
  resetHistory();
  bindEvents();
  bindTrainbar();
  bindLinks();
  bindTheme(() => {
    drawStage();
    drawPanel();
  });
  drawTools();
  bindStage();
  app.tab = TABS.some((t) => t[0] === location.hash.slice(1))
    ? location.hash.slice(1)
    : s && s.tab !== 'report' && TABS.some((t) => t[0] === s.tab)
      ? s.tab
      : 'diagrams';
  drawTabs();
  refresh();
  if (document.fonts) {
    document.fonts.ready.then(() => drawStage());
  }
}
