import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';

interface SwNotificationAction {
  action: string;
  title: string;
}

interface SwShowNotificationOptions extends NotificationOptions {
  actions?: SwNotificationAction[];
  renotify?: boolean;
}

interface SwWindowClient {
  url: string;
  focused?: boolean;
  focus(): Promise<SwWindowClient>;
  navigate?(url: string): Promise<SwWindowClient | null>;
  postMessage(message: unknown): void;
}

interface SwExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface SwPushEvent extends SwExtendableEvent {
  data: {
    json(): unknown;
    text(): string;
  } | null;
}

interface SwNotificationEvent extends SwExtendableEvent {
  action: string;
  notification: Notification & {
    data?: Record<string, unknown>;
  };
}

interface SwScope {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  location: Location;
  registration: ServiceWorkerRegistration & {
    showNotification(title: string, options?: SwShowNotificationOptions): Promise<void>;
  };
  clients: {
    matchAll(options?: {
      type?: 'window' | 'worker' | 'sharedworker' | 'all';
      includeUncontrolled?: boolean;
    }): Promise<SwWindowClient[]>;
    openWindow(url: string): Promise<SwWindowClient | null>;
  };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  addEventListener(type: 'push', listener: (event: SwPushEvent) => void): void;
  addEventListener(
    type: 'notificationclick',
    listener: (event: SwNotificationEvent) => void,
  ): void;
}

declare global {
  interface Window {
    __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  }
}

const sw = self as unknown as SwScope;

// 1. Precache static application shell only (injected by vite-plugin-pwa)
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Take control of open clients as soon as this Service Worker activates
// (still respects prompt-based SKIP_WAITING updates from PwaPrompts.tsx)
clientsClaim();

// SPA navigation fallback to /index.html (excluding /api/*)
const navigationHandler = createHandlerBoundToURL('/index.html');
registerRoute(
  new NavigationRoute(navigationHandler, {
    denylist: [/^\/api\//],
  }),
);

// SECURITY: Never cache authenticated Supabase API, Auth, Realtime, or Edge Function calls
registerRoute(
  ({ url }) => /^https:\/\/.*\.supabase\.co\/.*/i.test(url.href),
  new NetworkOnly(),
);

// Public Google Fonts stylesheets & webfonts
registerRoute(
  ({ url }) => /^https:\/\/fonts\.googleapis\.com\/.*/i.test(url.href),
  new StaleWhileRevalidate({
    cacheName: 'google-fonts-stylesheets',
  }),
);

registerRoute(
  ({ url }) => /^https:\/\/fonts\.gstatic\.com\/.*/i.test(url.href),
  new CacheFirst({
    cacheName: 'google-fonts-webfonts',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
    ],
  }),
);

// Respect prompt-based updates from PwaPrompts.tsx
sw.addEventListener('message', (event) => {
  if (event.data && (event.data as { type?: string }).type === 'SKIP_WAITING') {
    void sw.skipWaiting();
    clientsClaim();
  }
});

interface DailyFlowPushPayload {
  title?: string;
  body?: string;
  tag?: string;
  url?: string;
  date?: string;
  activityId?: string;
  activityKind?: 'scheduled' | 'flexible';
  notificationType?: 'scheduled' | 'flexible' | 'snooze' | 'daily_agenda';
  defaultSnoozeMinutes?: number;
  snoozeEndpoint?: string;
  snoozeToken?: string;
}

// 2. Web Push Delivery (works even when DailyFlow is closed)
sw.addEventListener('push', (event) => {
  let payload: DailyFlowPushPayload = {};
  if (event.data) {
    try {
      payload = event.data.json() as DailyFlowPushPayload;
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'DailyFlow Reminder';
  const body = payload.body || 'You have an upcoming item in DailyFlow.';
  const snoozeMinutes =
    payload.defaultSnoozeMinutes && [5, 10, 30, 60].includes(payload.defaultSnoozeMinutes)
      ? payload.defaultSnoozeMinutes
      : 10;

  const actions: SwNotificationAction[] = [{ action: 'open', title: 'Open' }];
  if (payload.activityId && payload.notificationType !== 'daily_agenda') {
    actions.push({
      action: `snooze:${snoozeMinutes}`,
      title: snoozeMinutes === 60 ? 'Snooze 1h' : `Snooze ${snoozeMinutes}m`,
    });
  }

  event.waitUntil(
    sw.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.tag || `dailyflow-${Date.now()}`,
      renotify: false,
      actions,
      data: {
        url: payload.url || '/app',
        date: payload.date,
        activityId: payload.activityId,
        activityKind: payload.activityKind,
        notificationType: payload.notificationType,
        snoozeEndpoint: payload.snoozeEndpoint,
        snoozeToken: payload.snoozeToken,
      },
    }),
  );
});

// 3. Notification Click & Background Snooze Handling
sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification.data ?? {}) as Record<string, string | undefined>;
  const action = event.action || 'open';

  if (action.startsWith('snooze:')) {
    const minutes = Number(action.split(':')[1]) || 10;
    const snoozeEndpoint = data.snoozeEndpoint;
    const snoozeToken = data.snoozeToken;

    if (snoozeEndpoint && snoozeToken) {
      event.waitUntil(
        fetch(snoozeEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: snoozeToken, snoozeMinutes: minutes }),
        }).catch(async () => {
          const fallbackUrl = new URL(data.url || '/app', sw.location.origin);
          fallbackUrl.searchParams.set('snooze', String(minutes));
          await sw.clients.openWindow(fallbackUrl.toString());
        }),
      );
      return;
    }

    const snoozeUrl = new URL(data.url || '/app', sw.location.origin);
    snoozeUrl.searchParams.set('snooze', String(minutes));
    event.waitUntil(openOrFocusUrl(snoozeUrl.toString()));
    return;
  }

  const targetUrl = new URL(data.url || '/app', sw.location.origin).toString();
  event.waitUntil(openOrFocusUrl(targetUrl));
});

async function openOrFocusUrl(targetUrl: string): Promise<void> {
  const windowClients = await sw.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });

  for (const client of windowClients) {
    if (client.url.startsWith(sw.location.origin)) {
      await client.focus();
      client.postMessage({ type: 'DAILYFLOW_NAVIGATE', url: targetUrl });
      if (client.navigate) {
        try {
          await client.navigate(targetUrl);
        } catch {
          // postMessage fallback handles SPA navigation
        }
      }
      return;
    }
  }

  await sw.clients.openWindow(targetUrl);
}
