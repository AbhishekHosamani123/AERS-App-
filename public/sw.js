/* ============================================================
   AERS web app — offline shell service worker (PWA install)
   Makes the installed Home-Screen app work without internet for
   every screen, lesson, quiz and worksheet (same behaviour as the
   Android APK). Lesson videos are NOT cached (they stream; the
   built-in transcript mode covers them when offline).
   ============================================================ */

const VERSION = 'aers-offline-shell-v2';

/* The complete set of static app imagery in /public. Precaching it on install
   guarantees the installed app looks right offline even on its very first
   offline session (images requested during the pre-SW first visit would
   otherwise be missing from the cache). Videos stay excluded (stream-only). */
const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  // imagery
  '/AERS_Officel_Logo.png',
  '/aers_journey_map.jpg',
  '/bag.png',
  '/banner.png',
  '/bell_icon.png',
  '/Blue_closed_book.png',
  '/brush.png',
  '/cap.png',
  '/clock.png',
  '/Golden_close_book.png',
  '/Green_closed_book.png',
  '/Journey_background.png',
  '/Journey_baground.png',
  '/new journey baground.png',
  '/new_journey_baground.png',
  '/last_book.png',
  '/leaf.png',
  '/Open_Book.png',
  '/pencil.png',
  '/png1.png',
  '/star.png',
  '/favicon.svg',
  '/icons.svg',
  // icons
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  // home-screen shortcut icons
  '/shortcuts/leaderboard.png',
  '/shortcuts/leaderboard.svg',
  '/shortcuts/passport.png',
  '/shortcuts/passport.svg',
  '/shortcuts/progress.png',
  '/shortcuts/progress.svg',
  '/shortcuts/schedule.png',
  '/shortcuts/schedule.svg',
  // demo avatars
  '/students/student1.jpg',
  '/students/student2.jpg',
  '/students/student3.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) =>
        // allSettled: one missing/renamed file must never break the install
        Promise.allSettled(PRECACHE.map((u) => cache.add(u)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Only our own origin; never touch cross-origin traffic.
  if (url.origin !== self.location.origin) return;

  // Lesson videos stream from the network (not cached).
  if (url.pathname.startsWith('/videos/')) return;

  // Immutable hashed build assets + local media -> cache-first, then net.
  if (
    url.pathname.startsWith('/assets/') ||
    /\.(png|jpe?g|svg|webp|gif|ico|woff2?|css|js)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(VERSION).then((cache) =>
        cache.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }

  // Navigations -> network-first; offline (or an unrouted path) falls back to
  // the cached shell, which then client-side routes to wherever the learner
  // left off. Works on hosts without SPA-rewrite config too.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && req.mode === 'navigate') {
          caches.open(VERSION).then((c) => c.put('/index.html', res.clone()));
        }
        if (res && res.status === 404 && req.mode === 'navigate') {
          return caches.match('/index.html').then((r) => r || res);
        }
        return res;
      })
      .catch(() =>
        caches.match('/index.html').then((r) => r || Response.error())
      )
  );
});
