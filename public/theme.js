// Runs before the first paint, so a saved dark theme does not flash white. Light is the default.
try {
  if (localStorage.getItem('beamlab.theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
    document.querySelector('meta[name=theme-color]').content = '#151515';
  }
} catch (e) {
  /* storage may be off */
}
