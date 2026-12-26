import '@fontsource-variable/archivo/standard.css';
import './styles/help.css';
import { VERSION } from './links';

for (const e of document.querySelectorAll('[data-version]')) {
  e.textContent = VERSION;
}
