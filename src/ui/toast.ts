import { $ } from './dom';

let toastTimer: ReturnType<typeof setTimeout>;

export function toast(t: string) {
  const e = $('toast');
  e.textContent = t;
  e.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    e.hidden = true;
  }, 4200);
}
