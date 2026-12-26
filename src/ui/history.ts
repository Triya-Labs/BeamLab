import { tidyModel } from '../engine/edit';
import type { BeamModel } from '../engine/types';
import { sys } from '../engine/units';
import { $ } from './dom';
import { refresh } from './refresh';
import { app, findItem } from './state';
import { toast } from './toast';

/* ---------- history ---------- */
let lastSaved = '';

/** Starts a fresh history from the model as it is now. */
export function resetHistory() {
  app.hist = [];
  app.fut = [];
  lastSaved = JSON.stringify(app.m);
}

export function commit() {
  const s = JSON.stringify(app.m);
  if (s !== lastSaved) {
    app.hist.push(lastSaved);
    if (app.hist.length > 150) {
      app.hist.shift();
    }
    app.fut = [];
    lastSaved = s;
    persist();
  }
  refresh();
}

/** Applies an edit, puts the model in order and records one undo step.
    `keep` is the item that wins when two supports meet. */
export function editModel(fn: (m: BeamModel) => unknown, keep = app.sel) {
  fn(app.m);
  const note = tidyModel(app.m, keep);
  commit();
  if (note) {
    toast(note);
  }
}

export function undo(d: 1 | -1) {
  const a = d < 0 ? app.hist : app.fut;
  const b = d < 0 ? app.fut : app.hist;
  if (!a.length) {
    return;
  }
  b.push(lastSaved);
  lastSaved = a.pop();
  app.m = JSON.parse(lastSaved);
  if (app.sel && !findItem(app.sel)) {
    app.sel = null;
  }
  persist();
  refresh();
}

export function persist() {
  try {
    localStorage.setItem(
      'beamlab.v1',
      JSON.stringify({
        m: app.m,
        v: app.v,
        sys: sys,
        combo: app.combo,
        tab: app.tab,
      }),
    );
  } catch {
    /* storage may be off */
  }
}

export function loadModel(m: BeamModel) {
  app.m = m;
  app.sel = null;
  app.tool = null;
  app.cut = null;
  app.combo = m.combos[0].id;
  tidyModel(app.m);
  commit();
  $('work').scrollTop = 0;
}
