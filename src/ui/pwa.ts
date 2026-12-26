import { registerSW } from 'virtual:pwa-register';
import { $ } from './dom';
import { toast } from './toast';

/** Offline support. A new version waits until the user agrees to reload, so no work is interrupted. */
export function registerPwa() {
  const update = registerSW({
    onOfflineReady: () => toast('Beam Lab is ready to work offline.'),
    onNeedRefresh: () => {
      $('update').hidden = false;
    },
  });
  $('up-go').onclick = () => update(true);
  $('up-no').onclick = () => {
    $('update').hidden = true;
  };
}
