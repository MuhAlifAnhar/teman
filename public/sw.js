/* TEMAN Service Worker — PWA Caching, Offline Fallback & FCM Web Push */
const STATIC_CACHE = "teman-static-v1";
const PRECACHE_URLS = [
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

// Halaman & path sensitif: selalu Network Only (jangan simpan data pribadi / token ke CacheStorage)
const SENSITIVE_PATH_PREFIXES = [
  "/api/",
  "/admin",
  "/settings",
  "/assistant",
  "/notifications",
  "/activities",
  "/projects",
  "/checklists",
  "/calendar",
  "/dashboard",
  "/login",
  "/register",
  "/forgot-password",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    /\.(?:png|jpg|jpeg|svg|webp|ico|woff2?|css|js)$/i.test(url.pathname)
  );
}

function isSensitivePath(pathname) {
  return SENSITIVE_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1) API data: Network Only (tanpa menyimpan data pribadi/token di cache)
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // 2) Navigasi halaman: Network Only dengan fallback ke /offline saat koneksi terputus
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match("/offline");
        if (cachedOffline) return cachedOffline;
        return new Response(
          "Anda sedang offline. Periksa koneksi internet Anda dan coba lagi.",
          {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          }
        );
      })
    );
    return;
  }

  // 3) Path sensitif non-navigasi (RSC payload, dll.): Network Only
  if (isSensitivePath(url.pathname)) {
    return;
  }

  // 4) Static assets: Cache First
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
  }
});

// =========================================================================
// Web Push / Firebase Cloud Messaging (FCM) Background Handling
// =========================================================================
self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "TEMAN", body: event.data.text() };
  }

  const notificationObj = payload.notification || {};
  const dataObj = payload.data || {};

  const title = notificationObj.title || dataObj.title || payload.title || "TEMAN — Pengingat";
  const body =
    notificationObj.body ||
    dataObj.body ||
    payload.body ||
    "Anda memiliki pengingat aktivitas baru.";
  const targetUrl =
    dataObj.url ||
    (payload.fcmOptions && payload.fcmOptions.link) ||
    (dataObj.activityId ? `/activities/${dataObj.activityId}` : "/dashboard");
  const tag =
    dataObj.tag ||
    dataObj.reminderId ||
    notificationObj.tag ||
    `teman-${Date.now()}`;

  const options = {
    body,
    icon: notificationObj.icon || "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag,
    renotify: false,
    requireInteraction: dataObj.requireInteraction === "true",
    data: {
      url: targetUrl,
      activityId: dataObj.activityId || null,
      reminderId: dataObj.reminderId || null,
      category: dataObj.category || "activity_reminder",
    },
    actions: dataObj.activityId
      ? [
          { action: "open", title: "Buka Aktivitas" },
          { action: "close", title: "Tutup" },
        ]
      : [{ action: "open", title: "Buka TEMAN" }],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "close") return;

  const rawUrl = (event.notification.data && event.notification.data.url) || "/dashboard";
  const resolvedUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url === resolvedUrl && "focus" in client) {
            return client.focus();
          }
        }
        for (const client of windowClients) {
          if (
            client.url.startsWith(self.location.origin) &&
            "navigate" in client &&
            "focus" in client
          ) {
            return client.navigate(resolvedUrl).then(() => client.focus());
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(resolvedUrl);
        }
        return undefined;
      })
  );
});
