import { describe, expect, it, vi } from 'vitest';
import {
  createPushSyncManager,
  detachPushSubscriptionOnMemberSwitch,
  extractSubscriptionKeys,
  syncPushSubscriptionForMember,
  urlBase64ToUint8Array,
} from './push';

describe('urlBase64ToUint8Array', () => {
  it('converts standard base64 without padding', () => {
    // "AQAB" decodes to bytes [1, 0, 1]
    const result = urlBase64ToUint8Array('AQAB');
    expect(Array.from(result)).toEqual([1, 0, 1]);
  });

  it('converts base64 string that requires padding', () => {
    // "AQ" needs 2 "=" padding characters to decode to byte [1]
    const result2 = urlBase64ToUint8Array('AQ');
    expect(Array.from(result2)).toEqual([1]);

    // "AQI" needs 1 "=" padding character to decode to bytes [1, 2]
    const result3 = urlBase64ToUint8Array('AQI');
    expect(Array.from(result3)).toEqual([1, 2]);
  });

  it('correctly handles URL-safe characters "-" and "_"', () => {
    // In base64url, "-" replaces "+" and "_" replaces "/".
    // "+/8=" decodes to bytes [251, 255].
    const result = urlBase64ToUint8Array('-_8');
    expect(Array.from(result)).toEqual([251, 255]);
  });
});

describe('extractSubscriptionKeys', () => {
  it('returns endpoint and encryption keys when present', () => {
    const fakeSub = {
      endpoint: 'https://push.example.com/abc',
      toJSON: () => ({ keys: { p256dh: 'p256-key', auth: 'auth-key' } }),
    } as unknown as PushSubscription;

    expect(extractSubscriptionKeys(fakeSub)).toEqual({
      endpoint: 'https://push.example.com/abc',
      p256dh: 'p256-key',
      auth: 'auth-key',
    });
  });

  it('throws when required encryption keys are missing', () => {
    const brokenSub = {
      endpoint: 'https://push.example.com/abc',
      toJSON: () => ({ keys: {} }),
    } as unknown as PushSubscription;

    expect(() => extractSubscriptionKeys(brokenSub)).toThrow(
      /missing required keys/i
    );
  });
});

function makeFakeSub(endpoint = 'https://push.example.com/device-1') {
  const unsubscribe = vi.fn().mockResolvedValue(true);
  const sub = {
    endpoint,
    unsubscribe,
    toJSON: () => ({ keys: { p256dh: 'p256-key', auth: 'auth-key' } }),
  } as unknown as PushSubscription;
  return { sub, unsubscribe };
}

describe('syncPushSubscriptionForMember', () => {
  it('upserts the active browser subscription for the given member when granted', async () => {
    const { sub } = makeFakeSub();
    const savePushSubscription = vi.fn().mockResolvedValue(undefined);

    const synced = await syncPushSubscriptionForMember(
      { savePushSubscription },
      'jeannie',
      {
        isSupported: () => true,
        getPermission: () => 'granted',
        getSubscription: async () => sub,
      }
    );

    expect(synced).toBe(true);
    expect(savePushSubscription).toHaveBeenCalledWith('jeannie', {
      endpoint: 'https://push.example.com/device-1',
      p256dh: 'p256-key',
      auth: 'auth-key',
    });
  });

  it('skips silently when permission is not granted or no browser subscription exists', async () => {
    const { sub } = makeFakeSub();
    const savePushSubscription = vi.fn().mockResolvedValue(undefined);

    expect(
      await syncPushSubscriptionForMember({ savePushSubscription }, 'jeannie', {
        isSupported: () => true,
        getPermission: () => 'default',
        getSubscription: async () => sub,
      })
    ).toBe(false);

    expect(
      await syncPushSubscriptionForMember({ savePushSubscription }, 'jeannie', {
        isSupported: () => true,
        getPermission: () => 'granted',
        getSubscription: async () => null,
      })
    ).toBe(false);

    expect(savePushSubscription).not.toHaveBeenCalled();
  });
});

describe('detachPushSubscriptionOnMemberSwitch', () => {
  it('removes the server row without unsubscribing the browser PushSubscription', async () => {
    const { sub, unsubscribe } = makeFakeSub();
    const removePushSubscription = vi.fn().mockResolvedValue(undefined);

    const detached = await detachPushSubscriptionOnMemberSwitch(
      { removePushSubscription },
      { getSubscription: async () => sub }
    );

    expect(detached).toBe(true);
    expect(removePushSubscription).toHaveBeenCalledWith('https://push.example.com/device-1');
    expect(unsubscribe).not.toHaveBeenCalled();
  });
});

describe('createPushSyncManager', () => {
  it('re-binds an existing subscription when switching members and leaves browser push active', async () => {
    const { sub, unsubscribe } = makeFakeSub();
    let storedBinding: string | null = 'jackie';

    const client = {
      savePushSubscription: vi.fn(async (memberId: string) => {
        storedBinding = memberId;
      }),
      removePushSubscription: vi.fn(async () => {
        storedBinding = null;
      }),
    };

    const manager = createPushSyncManager({
      isSupported: () => true,
      getPermission: () => 'granted',
      getSubscription: async () => sub,
    });

    // Click "Not you?" from Jackie, wait on NamePicker -> server row removed
    await manager.detachOnMemberSwitch(client);
    expect(storedBinding).toBeNull();
    expect(unsubscribe).not.toHaveBeenCalled();

    // Sign in as Jeannie -> existing browser subscription automatically binds to Jeannie
    await manager.bindMember(client, 'jeannie');
    expect(storedBinding).toBe('jeannie');
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it('settles on the final member after rapid switching without race conditions', async () => {
    const { sub } = makeFakeSub();
    let storedBinding: string | null = 'jackie';
    const events: string[] = [];

    const client = {
      savePushSubscription: vi.fn(async (memberId: string) => {
        await new Promise((r) => setTimeout(r, 15));
        storedBinding = memberId;
        events.push(`save:${memberId}`);
      }),
      removePushSubscription: vi.fn(async () => {
        await new Promise((r) => setTimeout(r, 25));
        storedBinding = null;
        events.push('remove');
      }),
    };

    const manager = createPushSyncManager({
      isSupported: () => true,
      getPermission: () => 'granted',
      getSubscription: async () => sub,
    });

    // Rapid switch: Jackie -> Not you? -> Jeannie -> Not you? -> Jackie
    const p1 = manager.detachOnMemberSwitch(client);
    const p2 = manager.bindMember(client, 'jeannie');
    const p3 = manager.detachOnMemberSwitch(client);
    const p4 = manager.bindMember(client, 'jackie');
    await Promise.all([p1, p2, p3, p4]);

    // Earlier detaches and intermediate Jeannie bind are skipped once activeMemberId is Jackie
    expect(storedBinding).toBe('jackie');
    expect(events).toEqual(['save:jackie']);
  });

  it('unsubscribes browser push and removes server row on full group logout', async () => {
    const { sub, unsubscribe } = makeFakeSub();
    let storedBinding: string | null = 'jackie';

    const client = {
      savePushSubscription: vi.fn(async (memberId: string) => {
        storedBinding = memberId;
      }),
      removePushSubscription: vi.fn(async () => {
        storedBinding = null;
      }),
    };

    const manager = createPushSyncManager({
      isSupported: () => true,
      getPermission: () => 'granted',
      getSubscription: async () => sub,
    });

    await manager.cleanupOnGroupLogout(client);
    expect(storedBinding).toBeNull();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
