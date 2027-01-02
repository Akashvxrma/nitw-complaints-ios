/* global self, caches, fetch, URL, setTimeout, clearTimeout */
// Offline shell (NFR-01): network first, cached copy after 4 s or on failure. Built files come from the cache first.
// API answers and evidence links belong to one viewer, so they are never cached, on this origin or any other.
const CACHE = 'nitw-hostel-__VERSION__';
const PRECACHE = ['__PRECACHE__'];
const TIMEOUT_MS = 4000;

/** While a release is spreading, a file it has not reached yet answers with the page. Kept as a script, that would break
 * the app until the next release, so the install fails instead and the browser tries it again later. */
async function precache(cache, path) {
  const response = await fetch(path);
  const isPage = (response.headers.get('Content-Type') ?? '').includes('text/html');
  if (!response.ok || isPage !== (path === '/')) throw new Error(`Not ready: ${path}`);
  await cache.put(path, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => Promise.all(PRECACHE.map((path) => precache(cache, path)))).then(() => self.skipWaiting()),
  );
});

/** Keeps the built files of the release before this one: a page still open on it asks for its next part by the old name. */
async function tidy() {
  const older = (await caches.keys()).filter((name) => name.startsWith('nitw-hostel-') && name !== CACHE);
  const previous = older.pop(); // in the order they were made
  await Promise.all(older.map((name) => caches.delete(name)));
  if (!previous) return;
  const cache = await caches.open(previous);
  const kept = await cache.keys();
  await Promise.all(kept.filter(({ url }) => !new URL(url).pathname.startsWith('/assets/')).map((request) => cache.delete(request)));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    tidy().then(() => self.clients.claim()),
  );
});

/** Whole same-origin files only (the Cache API refuses a 206), and only a real page may replace the shell. */
const cacheable = (request, response) =>
  response.status === 200 &&
  response.type === 'basic' &&
  // A page is HTML and nothing else is: after a release, a script that is gone answers with the page.
  (request.mode === 'navigate') === (response.headers.get('Content-Type') ?? '').includes('text/html');

/** Files under /assets/ have their content in their name, so a copy is never out of date. */
async function cacheFirst(event) {
  // Any of our caches: the release before this one is still there for pages opened under it.
  return (await caches.match(event.request, { ignoreVary: true })) ?? networkFirst(event);
}

async function networkFirst(event) {
  const { request } = event;
  const cache = await caches.open(CACHE);
  // Every client route is the same shell.
  const key = request.mode === 'navigate' ? '/' : request;
  const cached = () => cache.match(key, { ignoreVary: true });
  const network = fetch(request);
  // Beside the answer, not before it: a slow or failed write (storage full) must not hold up or lose a good response.
  // Still runs when the cached copy won, so the next visit gets the fresh one.
  event.waitUntil(
    network.then((response) => cacheable(request, response) && cache.put(key, response.clone())).catch(() => undefined),
  );
  let timer;
  const timeout = new Promise((done) => {
    timer = setTimeout(done, TIMEOUT_MS);
  });
  try {
    return (await Promise.race([network, timeout])) ?? (await cached()) ?? (await network);
  } catch (error) {
    const fallback = await cached();
    if (fallback) return fallback;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(url.pathname.startsWith('/assets/') ? cacheFirst(event) : networkFirst(event));
});
