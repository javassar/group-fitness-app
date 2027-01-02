import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearGoalSetupSkipped,
  clearNoGoalTodayBannerDismissed,
  clearUnfeasibleGoalDismissal,
  getEarlyGoalConfirmed,
  getGoalSetupSkipped,
  getNoGoalTodayBannerDismissed,
  getSeenSmallWinIds,
  getStoredNewYearsEligible,
  getStoredSmallWinsMode,
  getUnfeasibleGoalDismissal,
  isUnfeasibleGoalDismissedOnDate,
  markSmallWinSeen,
  setEarlyGoalConfirmed,
  setGoalSetupSkipped,
  setNoGoalTodayBannerDismissed,
  setStoredNewYearsEligible,
  setStoredSmallWinsMode,
  setUnfeasibleGoalDismissal,
} from './storage';

describe('unfeasible goal alert dismissal persistence', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hides until the remind date when set to remind tomorrow, then reappears at midnight', () => {
    setUnfeasibleGoalDismissal('m1', 2026, { mode: 'until', remindOnDate: '2026-12-21' });
    const saved = getUnfeasibleGoalDismissal('m1', 2026);
    expect(saved).toEqual({ mode: 'until', remindOnDate: '2026-12-21' });

    expect(isUnfeasibleGoalDismissedOnDate(saved, '2026-12-20')).toBe(true);
    expect(isUnfeasibleGoalDismissedOnDate(saved, '2026-12-21')).toBe(false);
    expect(isUnfeasibleGoalDismissedOnDate(saved, '2026-12-25')).toBe(false);
  });

  it('hides for the rest of the year without spilling over to another member, year, or demo mode', () => {
    setUnfeasibleGoalDismissal('m1', 2026, { mode: 'year' }, false);

    const m1 = getUnfeasibleGoalDismissal('m1', 2026, false);
    expect(m1).toEqual({ mode: 'year' });
    expect(isUnfeasibleGoalDismissedOnDate(m1, '2026-12-31')).toBe(true);

    expect(getUnfeasibleGoalDismissal('m2', 2026, false)).toBeNull();
    expect(getUnfeasibleGoalDismissal('m1', 2027, false)).toBeNull();
    expect(getUnfeasibleGoalDismissal('m1', 2026, true)).toBeNull();
  });

  it('clears saved dismissal when a member adjusts their goal', () => {
    setUnfeasibleGoalDismissal('m1', 2026, { mode: 'year' });
    clearUnfeasibleGoalDismissal('m1', 2026);
    expect(getUnfeasibleGoalDismissal('m1', 2026)).toBeNull();
    expect(isUnfeasibleGoalDismissedOnDate(null, '2026-12-20')).toBe(false);
  });

  it('handles storage errors safely without throwing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });

    expect(getUnfeasibleGoalDismissal('m1', 2026)).toBeNull();
    expect(() => setUnfeasibleGoalDismissal('m1', 2026, { mode: 'year' })).not.toThrow();
    expect(() => clearUnfeasibleGoalDismissal('m1', 2026)).not.toThrow();
    expect(getEarlyGoalConfirmed('m1', 2027)).toBe(false);
    expect(() => setEarlyGoalConfirmed('m1', 2027)).not.toThrow();
  });

  it('persists early goal confirmation per member, year, and demo scope', () => {
    expect(getEarlyGoalConfirmed('m1', 2027, false)).toBe(false);
    setEarlyGoalConfirmed('m1', 2027, false);
    expect(getEarlyGoalConfirmed('m1', 2027, false)).toBe(true);
    expect(getEarlyGoalConfirmed('m2', 2027, false)).toBe(false);
    expect(getEarlyGoalConfirmed('m1', 2028, false)).toBe(false);
    expect(getEarlyGoalConfirmed('m1', 2027, true)).toBe(false);
  });

  it('persists and clears goal setup skip & Today banner dismissal cleanly', () => {
    expect(getGoalSetupSkipped('m1', 2026, false)).toBe(false);
    setGoalSetupSkipped('m1', 2026, false);
    expect(getGoalSetupSkipped('m1', 2026, false)).toBe(true);
    expect(getGoalSetupSkipped('m1', 2027, false)).toBe(false);
    expect(getGoalSetupSkipped('m1', 2026, true)).toBe(false);
    clearGoalSetupSkipped('m1', 2026, false);
    expect(getGoalSetupSkipped('m1', 2026, false)).toBe(false);

    expect(getNoGoalTodayBannerDismissed('m1', 2026, false)).toBe(false);
    setNoGoalTodayBannerDismissed('m1', 2026, false);
    expect(getNoGoalTodayBannerDismissed('m1', 2026, false)).toBe(true);
    clearNoGoalTodayBannerDismissed('m1', 2026, false);
    expect(getNoGoalTodayBannerDismissed('m1', 2026, false)).toBe(false);
  });

  it('caches New Year theme eligibility per member, occurrence year, and demo scope', () => {
    expect(getStoredNewYearsEligible('m1', 2027, false)).toBeNull();

    setStoredNewYearsEligible('m1', 2027, true, false);
    expect(getStoredNewYearsEligible('m1', 2027, false)).toBe(true);
    expect(getStoredNewYearsEligible('m2', 2027, false)).toBeNull();
    expect(getStoredNewYearsEligible('m1', 2028, false)).toBeNull();
    expect(getStoredNewYearsEligible('m1', 2027, true)).toBeNull();

    setStoredNewYearsEligible('m1', 2027, false, false);
    expect(getStoredNewYearsEligible('m1', 2027, false)).toBe(false);
  });

  it('persists opt-in Small Wins mode and seen win IDs per member and demo scope', () => {
    expect(getStoredSmallWinsMode('m1', false)).toBe('off');
    setStoredSmallWinsMode('m1', 'more', false);
    expect(getStoredSmallWinsMode('m1', false)).toBe('more');
    expect(getStoredSmallWinsMode('m2', false)).toBe('off');
    expect(getStoredSmallWinsMode('m1', true)).toBe('off');

    setStoredSmallWinsMode('m1', 'off', false);
    expect(getStoredSmallWinsMode('m1', false)).toBe('off');

    expect(getSeenSmallWinIds('m1', 2027, false).size).toBe(0);
    markSmallWinSeen('m1', 2027, 'milestone:10', false);
    expect(getSeenSmallWinIds('m1', 2027, false).has('milestone:10')).toBe(true);
    expect(getSeenSmallWinIds('m1', 2027, true).has('milestone:10')).toBe(false);
  });
});
