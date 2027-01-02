// Registers the service worker, and moves a page that has been open since before a release onto the new one.
import type { AnyRouter } from '@tanstack/react-router';

const CHECK_MS = 60 * 60_000;

export function keepUpToDate(router: Pick<AnyRouter, 'subscribe'>, sw = navigator.serviceWorker, reload = () => window.location.reload()) {
  let controlled = sw.controller !== null;
  let replaced = false;
  sw.addEventListener('controllerchange', () => {
    // The first worker ever takes over a page that is already current.
    replaced ||= controlled;
    controlled = true;
  });
  // Between two pages, when nothing typed can be lost.
  router.subscribe('onResolved', ({ pathChanged }) => {
    if (replaced && pathChanged) reload();
  });

  let checked = Date.now();
  // Without a worker (private windows, storage turned off) the app still works online.
  void sw.register('/sw.js').then((registration) => {
    // An installed app can stay open for days, and the browser looks for a new worker only on a page load.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' || Date.now() - checked < CHECK_MS) return;
      checked = Date.now();
      registration.update().catch(() => undefined); // offline: asked again on a later return
    });
  }).catch(() => undefined);
}
