/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Activate updated service worker immediately so new reminder fixes take effect right away.
self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

const BASE_URL = import.meta.env.BASE_URL || '/';

// SPA navigation fallback (never intercept API, WebSocket, or dev virtual routes)
try {
  const navHandler = createHandlerBoundToURL('index.html');
  const navigationRoute = new NavigationRoute(navHandler, {
    denylist: [/^\/api\//, /^\/ws\//, /^\/__/, /\/[^/?]+\.[^/]+$/],
  });
  registerRoute(navigationRoute);
} catch {
  // In dev mode before index.html is precached, skip NavigationRoute binding.
}

// Runtime caching for Google Fonts stylesheets & font files
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new StaleWhileRevalidate({
    cacheName: 'google-fonts-stylesheets',
    plugins: [new CacheableResponsePlugin({ statuses: [0, 200] })],
  }),
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'google-fonts-webfonts',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
    ],
  }),
);

// Runtime caching for same-origin static icons & images
registerRoute(
  ({ request, sameOrigin }) =>
    sameOrigin && (request.destination === 'image' || request.destination === 'font'),
  new CacheFirst({
    cacheName: 'pharmamate-static-assets',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  }),
);

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  rxId?: string;
  tag?: string;
}

type ExtendedNotificationOptions = NotificationOptions & {
  renotify?: boolean;
  vibrate?: number[];
  actions?: Array<{ action: string; title: string }>;
};

self.addEventListener('push', (event: PushEvent) => {
  let payload: PushPayload = {};
  if (event.data) {
    try {
      payload = event.data.json() as PushPayload;
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'Pharmamate Reminder';
  const options: ExtendedNotificationOptions = {
    body: payload.body || 'It is time to check your medication schedule.',
    icon: `${BASE_URL}pwa-192x192.png`,
    badge: `${BASE_URL}pwa-192x192.png`,
    tag: payload.tag || (payload.rxId ? `pharmamate-rx-${payload.rxId}` : 'pharmamate-reminder'),
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: {
      url: payload.url || BASE_URL,
      rxId: payload.rxId || null,
    },
    actions: [{ action: 'open', title: 'Open Schedule' }],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const data = (event.notification.data || {}) as { url?: string; rxId?: string | null };
  const targetUrl = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : BASE_URL;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            client.postMessage({
              type: 'PHARMAMATE_NOTIFICATION_CLICK',
              rxId: data.rxId || null,
              url: targetUrl,
            });
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
