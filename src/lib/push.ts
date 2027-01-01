// Web Push browser helpers for subscription management and VAPID key conversion.
import { isPushSupported } from './platform';

export interface PushSubscriptionClient {
  savePushSubscription(
    memberId: string,
    sub: { endpoint: string; p256dh: string; auth: string }
  ): Promise<void>;
  removePushSubscription(endpoint: string): Promise<void>;
}

export interface PushSyncDeps {
  isSupported?: () => boolean;
  getPermission?: () => NotificationPermission | null;
  getSubscription?: () => Promise<PushSubscription | null>;
}

function getDefaultPermission(): NotificationPermission | null {
  return typeof Notification !== 'undefined' ? Notification.permission : null;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

  const rawData = globalThis.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getExistingSubscription(): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToPush(vapidPublicKey: string): Promise<PushSubscription> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Notifications are not supported on this device.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted.');
  }

  let registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    registration = await navigator.serviceWorker.register('/sw.js');
  }
  await navigator.serviceWorker.ready;
  const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

  return await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });
}

export async function unsubscribeFromPush(): Promise<string | null> {
  try {
    const sub = await getExistingSubscription();
    if (!sub) return null;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    return endpoint;
  } catch {
    return null;
  }
}

export function extractSubscriptionKeys(sub: PushSubscription): {
  endpoint: string;
  p256dh: string;
  auth: string;
} {
  const json = sub.toJSON();
  const endpoint = sub.endpoint;
  const p256dh = json.keys?.p256dh ?? '';
  const auth = json.keys?.auth ?? '';
  if (!endpoint || !p256dh || !auth) {
    throw new Error('Push subscription is missing required keys. Try turning reminders on again.');
  }
  return { endpoint, p256dh, auth };
}

/**
 * Best-effort sync that binds the device's existing granted browser push subscription
 * to the specified member in Supabase. Non-throwing for background/session transitions.
 */
export async function syncPushSubscriptionForMember(
  client: Pick<PushSubscriptionClient, 'savePushSubscription'>,
  memberId: string,
  deps?: PushSyncDeps & { existingSub?: PushSubscription | null }
): Promise<boolean> {
  const supported = (deps?.isSupported ?? isPushSupported)();
  if (!supported) return false;

  const permission = (deps?.getPermission ?? getDefaultPermission)();
  if (permission !== 'granted') return false;

  try {
    const sub =
      deps && 'existingSub' in deps
        ? (deps.existingSub ?? null)
        : await (deps?.getSubscription ?? getExistingSubscription)();
    if (!sub) return false;
    const keys = extractSubscriptionKeys(sub);
    await client.savePushSubscription(memberId, keys);
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes this device's push endpoint from the server when signing out to the Name Picker
 * WITHOUT unsubscribing the browser PushSubscription, so picking another member (or
 * switching back) automatically re-binds notifications to whoever is signed in.
 */
export async function detachPushSubscriptionOnMemberSwitch(
  client: Pick<PushSubscriptionClient, 'removePushSubscription'>,
  deps?: Pick<PushSyncDeps, 'getSubscription'>,
  shouldAbort?: () => boolean
): Promise<boolean> {
  try {
    const sub = await (deps?.getSubscription ?? getExistingSubscription)();
    if (!sub || shouldAbort?.()) return false;
    await client.removePushSubscription(sub.endpoint);
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes this device's push endpoint from the server AND unsubscribes in the browser
 * when fully logging out of the group passcode.
 */
export async function cleanupDevicePushSubscription(
  client: Pick<PushSubscriptionClient, 'removePushSubscription'>,
  deps?: Pick<PushSyncDeps, 'getSubscription'>,
  shouldAbort?: () => boolean
): Promise<void> {
  try {
    const sub = await (deps?.getSubscription ?? getExistingSubscription)();
    if (!sub || shouldAbort?.()) return;
    try {
      await client.removePushSubscription(sub.endpoint);
    } finally {
      if (!shouldAbort?.()) {
        await sub.unsubscribe().catch(() => undefined);
      }
    }
  } catch {
    // Continue even if cleanup fails
  }
}

export interface PushSyncManager {
  syncActiveMemberId(memberId: string | null): void;
  bindMember(client: Pick<PushSubscriptionClient, 'savePushSubscription'>, memberId: string): Promise<boolean>;
  detachOnMemberSwitch(client: Pick<PushSubscriptionClient, 'removePushSubscription'>): Promise<boolean>;
  cleanupOnGroupLogout(client: Pick<PushSubscriptionClient, 'removePushSubscription'>): Promise<void>;
}

/**
 * Serializes device push bind/detach/cleanup calls so rapid member switching
 * ("Not you?" -> another person -> back) always settles on the active signed-in member.
 */
export function createPushSyncManager(deps?: PushSyncDeps): PushSyncManager {
  let activeMemberId: string | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const enqueue = <T,>(task: () => Promise<T>): Promise<T> => {
    const next = queue.catch(() => undefined).then(task);
    queue = next;
    return next;
  };

  return {
    syncActiveMemberId(memberId: string | null) {
      activeMemberId = memberId;
    },

    bindMember(client, memberId) {
      activeMemberId = memberId;
      return enqueue(async () => {
        if (activeMemberId !== memberId) return false;
        return syncPushSubscriptionForMember(client, memberId, deps);
      });
    },

    detachOnMemberSwitch(client) {
      activeMemberId = null;
      return enqueue(async () => {
        if (activeMemberId !== null) return false;
        return detachPushSubscriptionOnMemberSwitch(client, deps, () => activeMemberId !== null);
      });
    },

    cleanupOnGroupLogout(client) {
      activeMemberId = null;
      return enqueue(async () => {
        if (activeMemberId !== null) return;
        await cleanupDevicePushSubscription(client, deps, () => activeMemberId !== null);
      });
    },
  };
}

export async function sendTestNotification(passcode: string, memberId: string): Promise<void> {
  const response = await fetch('/api/send-test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ passcode, memberId }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMsg = data?.error || `Request failed with status ${response.status}`;
    throw new Error(errorMsg);
  }

  if (data?.sent === 0 && data?.failed > 0) {
    throw new Error('Test notification failed to send.');
  }
}

