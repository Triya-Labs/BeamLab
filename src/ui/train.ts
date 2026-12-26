/* The moving load bar under the beam: roll, position, direction. */

import { axleX, hasTrain, trainLength } from '../engine/solver/moving';
import { fmt } from '../engine/format';
import type { Place } from '../engine/types';
import { trainPlace } from './compute';
import { $ } from './dom';
import { editModel, persist } from './history';
import { refreshPlace } from './refresh';
import { app } from './state';

/** Seconds the train takes from one end to the other. */
const CROSSING = 7;

let rolling = false;

let frame = 0;

/** Puts the train on the beam if it is not there yet. */
export function startTrain() {
  if (!app.m.opts.moving) {
    editModel((m) => {
      m.opts.moving = true;
    });
  }
}

export function moveTrain(pos: number, dir = app.v.dir) {
  startTrain();
  app.v.pos = Math.min(1, Math.max(0, pos));
  app.v.dir = dir;
  refreshPlace();
}

/** Shows a governing position. */
export function goToPlace(p: Place) {
  stopTrain();
  moveTrain(p.lead / (app.m.L + trainLength(app.m.train)), p.dir);
  persist();
}

export function stopTrain() {
  if (rolling) {
    rolling = false;
    cancelAnimationFrame(frame);
    persist();
    drawTrainbar();
  }
}

export function toggleRoll() {
  if (rolling) {
    stopTrain();
    return;
  }
  startTrain();
  rolling = true;
  if (app.v.pos >= 0.999) {
    app.v.pos = 0;
  }
  let last = performance.now();
  const step = (now: number) => {
    if (!rolling) {
      return;
    }
    if (!hasTrain(app.m)) {
      stopTrain();
      return;
    }
    const pos = app.v.pos + (now - last) / 1000 / CROSSING;
    last = now;
    moveTrain(pos % 1);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  drawTrainbar();
}

export function drawTrainbar() {
  const on = hasTrain(app.m);
  $('trainbar').hidden = !on && app.tab !== 'moving';
  $('tb-play').textContent = rolling ? 'Pause' : 'Roll the load';
  $('tb-off').hidden = !on;
  $('tb-dir').hidden = !app.m.opts.movingBoth;
  $('tb-dir').textContent = app.v.dir > 0 ? 'Heading right' : 'Heading left';
  const s = $('tb-pos');
  // the slider follows the beam: left on screen is left on the beam
  const at = app.v.dir > 0 ? app.v.pos : 1 - app.v.pos;
  s.value = String(at * 1000);
  const x = axleX(app.m.train[0], trainPlace(), app.m.L);
  const text = !on
    ? 'The moving load is off'
    : x < 0
      ? 'First axle is off the left end'
      : x > app.m.L
        ? 'First axle is off the right end'
        : `First axle at x = ${fmt(x, 'len')}`;
  $('tb-at').textContent = text;
  s.setAttribute('aria-valuetext', text);
}

export function bindTrainbar() {
  $('tb-play').onclick = toggleRoll;
  $('tb-pos').oninput = (e: any) => {
    stopTrain();
    const at = e.target.value / 1000;
    moveTrain(app.v.dir > 0 ? at : 1 - at);
  };
  $('tb-pos').onchange = () => persist();
  $('tb-dir').onclick = () => {
    moveTrain(1 - app.v.pos, app.v.dir > 0 ? -1 : 1);
    persist();
  };
  $('tb-off').onclick = () => {
    stopTrain();
    editModel((m) => {
      m.opts.moving = false;
    });
  };
}
