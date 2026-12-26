import { BUG_URL, HELP_URL, HOME_URL } from '../links';
import { $ } from './dom';
import { sys } from '../engine/units';
import { app } from './state';

/** Links in the top bar. */
export function bindLinks() {
  $('b-home').href = HOME_URL;
  $('b-bug').href = BUG_URL;
  $('b-help').href = HELP_URL;
}

/* ---------- header ---------- */
export function drawHeader() {
  $('title').value = app.m.name;
  $('units').value = $('units-2').value = sys; // the second one is in the File menu on phones
  $('b-undo').disabled = !app.hist.length;
  $('b-redo').disabled = !app.fut.length;
}
