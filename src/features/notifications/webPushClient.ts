import type { RegisterPushSubscriptionInput } from '@/types/notification';

export type BrowserNotificationPermission =
  | 'default'
  | 'granted'
  | 'denied'
  | 'unsupported';

export interface PushCapabilities {
  notificationApiSupported: boolean;
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  isSecureContext: boolean;
  vapidConfigured: boolean;
  canPromptNotificationPermission: boolean;
  canUseBackgroundPush: boolean;
  unsupportedReason: string | null;
}

export function getVapidPublicKey(): string | null {
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Starts the browser's native Notification permission prompt immediately.
 * MUST be invoked synchronously inside a direct user click/tap handler
 * before any `await` or React unmount.
 */
export function startBrowserPermissionRequest(): Promise<BrowserNotificationPermission> | null {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return null;
  }
  if (Notification.permission !== 'default') {
    return null;
  }
  try {
    return Notification.requestPermission();
  } catch {
    return null;
  }
}

export function getPushCapabilities(): PushCapabilities {
  if (typeof window === 'undefined') {
    return {
      notificationApiSupported: false,
      serviceWorkerSupported: false,
      pushManagerSupported: false,
      isSecureContext: false,
      vapidConfigured: false,
      canPromptNotificationPermission: false,
      canUseBackgroundPush: false,
      unsupportedReason: 'Notifications require a browser environment.',
    };
  }

  const notificationApiSupported = typeof Notification !== 'undefined';
  const serviceWorkerSupported = 'serviceWorker' in navigator;
  const pushManagerSupported = 'PushManager' in window;
  const isSecureContext = Boolean(window.isSecureContext);
  const vapidConfigured = Boolean(getVapidPublicKey());

  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  const canPromptNotificationPermission =
    notificationApiSupported && isSecureContext && !(isIOS && !isStandalone);

  let unsupportedReason: string | null = null;
  if (!isSecureContext) {
    unsupportedReason = 'Background push notifications require HTTPS (or localhost).';
  } else if (isIOS && !isStandalone) {
    unsupportedReason =
      'On iOS, install DailyFlow to your Home Screen first to enable push notifications.';
  } else if (!notificationApiSupported || !serviceWorkerSupported || !pushManagerSupported) {
    unsupportedReason =
      'This browser does not support Web Push notifications. Use Chrome, Edge, or Android PWA.';
  } else if (!vapidConfigured) {
    unsupportedReason =
      'Background push VAPID key is not configured yet (VITE_VAPID_PUBLIC_KEY). Browser and in-app notifications still work while DailyFlow is open.';
  }

  return {
    notificationApiSupported,
    serviceWorkerSupported,
    pushManagerSupported,
    isSecureContext,
    vapidConfigured,
    canPromptNotificationPermission,
    canUseBackgroundPush:
      canPromptNotificationPermission &&
      serviceWorkerSupported &&
      pushManagerSupported &&
      vapidConfigured,
    unsupportedReason,
  };
}

export function detectDeviceMetadata(): {
  deviceLabel: string;
  platform: string;
  userAgent: string;
} {
  if (typeof navigator === 'undefined') {
    return { deviceLabel: 'Web Browser', platform: 'web', userAgent: '' };
  }

  const ua = navigator.userAgent || '';
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  let os = 'Desktop';
  let platform = 'desktop';
  if (/Android/i.test(ua)) {
    os = 'Android';
    platform = isStandalone ? 'android-pwa' : 'android-web';
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    os = 'iOS';
    platform = isStandalone ? 'ios-pwa' : 'ios-web';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
    platform = isStandalone ? 'windows-pwa' : 'windows-web';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS';
    platform = isStandalone ? 'macos-pwa' : 'macos-web';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
    platform = isStandalone ? 'linux-pwa' : 'linux-web';
  }

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  const deviceLabel = isStandalone ? `${os} · Installed PWA` : `${os} · ${browser}`;
  return { deviceLabel, platform, userAgent: ua.slice(0, 220) };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function waitForWorkerActivation(
  worker: ServiceWorker,
  timeoutMs: number,
): Promise<boolean> {
  if (worker.state === 'activated') return true;
  if (worker.state === 'redundant') return false;

  return new Promise<boolean>((resolve) => {
    const timer = window.setTimeout(() => {
      worker.removeEventListener('statechange', onStateChange);
      resolve(worker.state === 'activated');
    }, timeoutMs);

    const onStateChange = () => {
      if (worker.state === 'activated') {
        window.clearTimeout(timer);
        worker.removeEventListener('statechange', onStateChange);
        resolve(true);
      } else if (worker.state === 'redundant') {
        window.clearTimeout(timer);
        worker.removeEventListener('statechange', onStateChange);
        resolve(false);
      }
    };

    worker.addEventListener('statechange', onStateChange);
  });
}

/**
 * Resolves an ACTIVE ServiceWorkerRegistration so PushManager.subscribe()
 * never fails with "no active Service Worker" on first install or update.
 */
export async function getReadyServiceWorkerRegistration(
  timeoutMs = 6000,
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) {
      return existing;
    }

    const pendingWorker = existing?.installing ?? existing?.waiting ?? null;
    if (existing && pendingWorker) {
      const activated = await waitForWorkerActivation(pendingWorker, timeoutMs);
      if (activated && existing.active) {
        return existing;
      }
    }

    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
    ]);

    return readyReg?.active ? readyReg : null;
  } catch {
    return null;
  }
}

export async function getCurrentBrowserPushEndpoint(): Promise<string | null> {
  const registration = await getReadyServiceWorkerRegistration(2500);
  if (!registration?.pushManager) return null;
  try {
    const sub = await registration.pushManager.getSubscription();
    return sub?.endpoint ?? null;
  } catch {
    return null;
  }
}

export async function subscribeBrowserPush(): Promise<RegisterPushSubscriptionInput> {
  const vapidPublicKey = getVapidPublicKey();
  if (!vapidPublicKey) {
    throw new Error(
      'Background push VAPID public key (VITE_VAPID_PUBLIC_KEY) is not configured yet.',
    );
  }

  const registration = await getReadyServiceWorkerRegistration(6000);
  if (!registration?.active || !registration.pushManager) {
    throw new Error(
      'No active Service Worker is ready yet. Reload the production/HTTPS app (Service Workers are disabled in dev mode) and try again.',
    );
  }

  let sub = await registration.pushManager.getSubscription();
  if (!sub) {
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
  const auth = arrayBufferToBase64Url(sub.getKey('auth'));
  if (!sub.endpoint || !p256dh || !auth) {
    throw new Error('Browser returned an incomplete push subscription.');
  }

  const meta = detectDeviceMetadata();
  return {
    endpoint: sub.endpoint,
    p256dh,
    auth,
    deviceLabel: meta.deviceLabel,
    platform: meta.platform,
    userAgent: meta.userAgent,
  };
}

export async function unsubscribeBrowserPush(): Promise<string | null> {
  const registration = await getReadyServiceWorkerRegistration();
  if (!registration?.pushManager) return null;
  try {
    const sub = await registration.pushManager.getSubscription();
    if (!sub) return null;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    return endpoint;
  } catch {
    return null;
  }
}
