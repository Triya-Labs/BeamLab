import { hasTrain } from '../engine/solver/moving';
import { compute, runChecks, solveShown } from './compute';
import { drawHeader } from './header';
import { drawRail, drawSheet } from './rail';
import { drawStage, drawViewbar } from './stage';
import { app } from './state';
import { drawPanel } from './tabs';
import { drawTrainbar } from './train';
import { drawVerdict, drawWarnings } from './verdict';

let frameRequest = 0;

let slowTimer: ReturnType<typeof setTimeout>;

/** Tabs quick enough to redraw on every frame. The others wait for a pause. */
const quick = () => ['diagrams', 'section-cut', 'moving'].includes(app.tab);

function drawSoon(after: () => void) {
  if (!frameRequest) {
    frameRequest = requestAnimationFrame(() => {
      frameRequest = 0;
      drawStage();
      drawTrainbar();
      drawVerdict();
      if (quick()) {
        drawPanel(true);
      }
    });
  }
  clearTimeout(slowTimer);
  slowTimer = setTimeout(after, 220);
}

/** level: 'live' while dragging or typing, 'full' after a commit */
export function refresh(level: 'live' | 'full' = 'full') {
  compute(level === 'live');
  if (level === 'full') {
    clearTimeout(slowTimer);
    drawAll();
    return;
  }
  drawSoon(() => {
    if (hasTrain(app.m)) {
      runChecks();
      drawVerdict();
    }
    if (!quick()) {
      drawPanel(true);
    }
    drawWarnings();
  });
}

/** Only the train moved: the checks already cover every position, so just the picture changes. */
export function refreshPlace() {
  solveShown();
  drawSoon(() => {
    if (!quick()) {
      drawPanel(true);
    }
  });
}

export function drawAll() {
  drawHeader();
  drawRail();
  drawStage();
  drawViewbar();
  drawTrainbar();
  drawVerdict();
  drawWarnings();
  drawPanel();
  drawSheet();
}
