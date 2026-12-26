import { $ } from './dom';
import { persist } from './history';
import { html } from './html';
import { PANELS } from './panels/index';
import { TABS, app } from './state';
import { drawTrainbar } from './train';

export const toTabs = () => {
  const w = $('work');
  const t =
    $('panel').getBoundingClientRect().top -
    w.getBoundingClientRect().top +
    w.scrollTop -
    $('tabs').offsetHeight;
  w.scrollTop = t;
};

/* ---------- tabs ---------- */
export function drawTabs() {
  $('tabs').innerHTML = TABS.map(
    ([k, t]) =>
      html`<button role="tab" id="t-${k}" aria-selected="${app.tab === k}" data-tab="${k}">${t}</button>`,
  ).join('');
}

export function goToTab(t: string, push = true) {
  if (!TABS.some((q) => q[0] === t)) {
    t = 'diagrams';
  }
  app.tab = t;
  drawTabs();
  drawTrainbar();
  drawPanel();
  persist();
  const b = $('t-' + t);
  const n = $('tabs');
  if (b) {
    if (b.offsetLeft < n.scrollLeft) {
      n.scrollLeft = b.offsetLeft - 10;
    } else if (b.offsetLeft + b.offsetWidth > n.scrollLeft + n.clientWidth) {
      n.scrollLeft = b.offsetLeft + b.offsetWidth - n.clientWidth + 10;
    }
  }
  if (push) {
    try {
      history.replaceState(null, '', '#' + t);
    } catch {
      /* framed */
    }
  }
}

export function drawPanel(live = false) {
  const el = $('panel');
  const p = PANELS[app.tab];
  if (!p) {
    return;
  }
  if (!app.R.ok && app.tab !== 'report') {
    el.innerHTML = '<div class="pad mute">Results appear here as soon as the beam is stable.</div>';
    el._k = null;
    return;
  }
  try {
    p(el, !!live && el._k === app.tab);
    el._k = app.tab;
  } catch (e) {
    console.error(e);
    el.innerHTML = '<div class="pad">This view hit an error. Undo the last change and try again.</div>';
    el._k = null;
  }
}
