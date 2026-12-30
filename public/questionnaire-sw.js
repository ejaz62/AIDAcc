/*
 * Lets the installed questionnaire open without internet. It only ever keeps the page and its files:
 * answers are never stored or sent from here, so an offline phone cannot look as if it had submitted.
 * Registered with the scope /business-questionnaire, so the rest of the website is untouched.
 */
const CACHE = "aida-questionnaire-v1";
const PAGE = "/business-questionnaire";
const MAX_FILES = 120;

const isFile = (url) => url.origin === location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/questionnaire/"));

/** Keeps the newest page together with the scripts and styles it names. */
async function keepPage(response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+\.(?:js|css|woff2)[^"'\\\s)]*/g) ?? [])];
  await Promise.all(files.map(async (f) => (await cache.match(f)) || cache.add(f)));
  await cache.put(PAGE, response);
  const keys = await cache.keys();
  const old = keys.filter((k) => new URL(k.url).pathname !== PAGE && !files.includes(new URL(k.url).pathname + new URL(k.url).search));
  await Promise.all(old.slice(0, Math.max(0, keys.length - MAX_FILES)).map((k) => cache.delete(k)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch(PAGE, { cache: "no-store" })
      .then((r) => (r.ok ? keepPage(r) : Promise.reject(new Error("Page not available"))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("aida-questionnaire-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate" && url.pathname === PAGE) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && !response.redirected) event.waitUntil(keepPage(response.clone()).catch(() => {}));
          return response;
        })
        .catch(async () => (await caches.match(PAGE)) ?? Response.error()),
    );
    return;
  }
  if (isFile(url)) {
    event.respondWith(
      caches.match(request).then(
        (kept) =>
          kept ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
            }
            return response;
          }),
      ),
    );
  }
});
