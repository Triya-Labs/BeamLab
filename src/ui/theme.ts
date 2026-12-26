import { $ } from './dom';

/* The page starts light. A saved choice is applied by public/theme.js before the first paint. */

export const THEME_KEY = 'beamlab.theme';

const BAR = { light: '#ffffff', dark: '#151515' };

export const isDark = () => document.documentElement.dataset.theme === 'dark';

function paintButton() {
  const next = isDark() ? 'light' : 'dark';
  const b = $('b-theme');
  b.title = `Switch to ${next} theme`;
  b.setAttribute('aria-label', b.title);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', BAR[isDark() ? 'dark' : 'light']);
}

/** Wires the theme button. `redraw` repaints what CSS cannot reach, such as the canvas. */
export function bindTheme(redraw: () => void) {
  paintButton();
  $('b-theme').onclick = () => {
    const theme = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage may be off */
    }
    paintButton();
    redraw();
  };
}
