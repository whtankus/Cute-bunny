const CACHE_NAME = "cute-bunny-shell-v405";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=milestone-shine-20261124",
  "./polish.css?v=bearfriend-name-only-20261127",
  "./button-interactions.css?v=nav-3d-depth-20261118",
  "./swipe-gestures.css?v=20261121-2",
  "./swipe-gestures.js?v=20261121-2",
  "./app.js?v=42",
  "./bear-pose-engine.js?v=20261128",
  "./bearfriend-home.js?v=20261129-scene-lifecycle-2",
  "./bearfriend-home-view.js?v=20261129-scene-lifecycle-2",
  "./bearfriend-home.css?v=20261129-scene-lifecycle-2",
  "./bearfriend-home-controls.css?v=20261128",
  "./src/core/dom.js",
  "./src/services/supabase-client.js",
  "./src/services/media-optimizer.js",
  "./src/services/api.js",
  "./src/features/notes/chat-events.js",
  "./src/features/home/home.js",
  "./src/features/photos/photos.js",
  "./src/features/notes/notes.js",
  "./src/features/music/music.js",
  "./src/features/friends/friends.js",
  "./src/features/notifications/notifications.js",
  "./src/features/profile/profile.js",
  "./src/features/streak/streak.js",
  "./src/styles/tokens.css",
  "./src/styles/features/base-home.css",
  "./src/styles/features/base-photos.css",
  "./src/styles/features/base-notes.css",
  "./src/styles/features/base-music.css",
  "./src/styles/features/base-friends.css",
  "./src/styles/features/base-notifications.css",
  "./src/styles/features/base-profile.css",
  "./src/styles/features/base-streak.css",
  "./src/styles/features/home.css",
  "./src/styles/features/photos.css",
  "./src/styles/features/notes.css",
  "./src/styles/features/music.css",
  "./src/styles/features/friends.css",
  "./src/styles/features/notifications.css",
  "./src/styles/features/profile.css",
  "./src/styles/features/streak.css",
  "./bear-hugs-progression.css?v=bearfriend-name-only-20261127",
  "./bear-hugs-progression.js?v=bearfriend-name-only-20261127",
  "./manifest.webmanifest",
  "./supabase-config.js",
  "./bunny-app-icon-192.png",
  "./bunny-app-icon-512.png",
  "./apple-touch-icon.png"
];

const SHELL_FILES = new Set([
  "index.html",
  "style.css",
  "polish.css",
  "button-interactions.css",
  "swipe-gestures.css",
  "swipe-gestures.js",
  "app.js",
  "bear-pose-engine.js",
  "bearfriend-home.js",
  "bearfriend-home-view.js",
  "bearfriend-home.css",
  "bearfriend-home-controls.css",
  "dom.js",
  "supabase-client.js",
  "media-optimizer.js",
  "api.js",
  "chat-events.js",
  "home.js",
  "photos.js",
  "notes.js",
  "music.js",
  "friends.js",
  "notifications.js",
  "profile.js",
  "streak.js",
  "tokens.css",
  "base-home.css",
  "base-photos.css",
  "base-notes.css",
  "base-music.css",
  "base-friends.css",
  "base-notifications.css",
  "base-profile.css",
  "base-streak.css",
  "home.css",
  "photos.css",
  "notes.css",
  "music.css",
  "friends.css",
  "notifications.css",
  "profile.css",
  "streak.css",
  "bear-hugs-progression.css",
  "bear-hugs-progression.js",
  "sw.js",
  "manifest.webmanifest",
  "supabase-config.js"
]);

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key.startsWith("cute-bunny-shell-") && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isShellRequest =
    request.mode === "navigate" ||
    SHELL_FILES.has(url.pathname.split("/").pop());

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    // Always ask the network first for the app shell so web and installed-PWA
    // clients cannot stay pinned to an old HTML, CSS, or JavaScript copy.
    if (isShellRequest) {
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") {
          return (await cache.match("./index.html")) || Response.error();
        }
        return Response.error();
      }
    }

    // Keep cache-first behaviour for non-shell assets to retain offline support.
    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      return Response.error();
    }
  })());
});


self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || "./", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        await client.focus();
        client.postMessage({ type: "CUTE_BUNNY_NOTIFICATION_OPEN", notificationId: event.notification.data?.notificationId || "" });
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});
