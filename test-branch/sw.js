/* Northstar service worker. It exists so phones can install Northstar to the home screen.
   It deliberately caches nothing: every load comes straight from the network, so people
   always get the current version and the 1.0 launch reload can never serve stale code. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* network only: let the browser handle it */ });
