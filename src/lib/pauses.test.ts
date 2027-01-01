import { describe, expect, it, vi } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import type { MemberPause } from '../data/types';
import {
  computeMemberPauseSummary,
  enumerateDateRange,
  getHistoryUnloggedDates,
} from './pauses';

describe('enumerateDateRange', () => {
  it('enumerates dates across month boundaries', () => {
    const range = enumerateDateRange('2026-02-27', '2026-03-02');
    expect(range).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
  });

  it('returns empty array when start is after end', () => {
    expect(enumerateDateRange('2026-05-10', '2026-05-01')).toEqual([]);
  });

  it('handles single day range', () => {
    expect(enumerateDateRange('2026-04-15', '2026-04-15')).toEqual(['2026-04-15']);
  });
});

describe('computeMemberPauseSummary', () => {
  const memberId = 'm1';
  const year = 2026;

  it('returns unpaused state when no pauses exist', () => {
    const summary = computeMemberPauseSummary(memberId, [], year, '2026-07-01');
    expect(summary.isPaused).toBe(false);
    expect(summary.pausedAt).toBeNull();
    expect(summary.pausedDates).toEqual([]);
    expect(summary.pausedDaysCount).toBe(0);
    expect(summary.pausedDaysElapsed).toBe(0);
  });

  it('handles completed past pauses', () => {
    const pauses: MemberPause[] = [
      {
        memberId,
        year,
        startDate: '2026-03-01',
        endDate: '2026-03-05', // 5 days: Mar 1, 2, 3, 4, 5
      },
    ];
    const summary = computeMemberPauseSummary(memberId, pauses, year, '2026-07-01');
    expect(summary.isPaused).toBe(false);
    expect(summary.pausedAt).toBeNull();
    expect(summary.pausedDaysCount).toBe(5);
    expect(summary.pausedDaysElapsed).toBe(5);
    expect(summary.pausedDates).toEqual([
      '2026-03-01',
      '2026-03-02',
      '2026-03-03',
      '2026-03-04',
      '2026-03-05',
    ]);
  });

  it('handles currently active pause', () => {
    const pauses: MemberPause[] = [
      {
        memberId,
        year,
        startDate: '2026-06-28',
        endDate: null,
      },
    ];
    // Today is 2026-07-01 -> active pause extends from 2026-06-28 to 2026-07-01 (4 days)
    const summary = computeMemberPauseSummary(memberId, pauses, year, '2026-07-01');
    expect(summary.isPaused).toBe(true);
    expect(summary.pausedAt).toBe('2026-06-28');
    expect(summary.pausedDaysCount).toBe(4);
    expect(summary.pausedDaysElapsed).toBe(4);
    expect(summary.pausedDates).toEqual([
      '2026-06-28',
      '2026-06-29',
      '2026-06-30',
      '2026-07-01',
    ]);
  });

  it('combines multiple past and active pauses without duplicates', () => {
    const pauses: MemberPause[] = [
      {
        memberId,
        year,
        startDate: '2026-01-10',
        endDate: '2026-01-12', // 3 days
      },
      {
        memberId,
        year,
        startDate: '2026-11-01',
        endDate: null, // from Nov 1 to Nov 2 (2 days)
      },
      {
        memberId: 'm2', // different member
        year,
        startDate: '2026-05-01',
        endDate: null,
      },
    ];
    const summary = computeMemberPauseSummary(memberId, pauses, year, '2026-11-02');
    expect(summary.isPaused).toBe(true);
    expect(summary.pausedAt).toBe('2026-11-01');
    expect(summary.pausedDaysCount).toBe(5);
    expect(summary.pausedDaysElapsed).toBe(5);
    expect(summary.pausedDates).toContain('2026-01-10');
    expect(summary.pausedDates).toContain('2026-11-02');
  });
});

describe('MockDataClient retrospective pause editing and deletion', () => {
  it('supports adding, editing, and deleting pauses in the current year and ending prior-year carryovers', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-15T19:00:00.000Z'));
    try {
      const client = new MockDataClient('test');

      // Turn pause on in 2026 (at Dec 29 via fake clock, then advance to Jan 15, 2027)
      vi.setSystemTime(new Date('2026-12-29T19:00:00.000Z'));
      await client.setMemberPause('m-jan', 2026, true);

      vi.setSystemTime(new Date('2027-01-15T19:00:00.000Z'));
      const carriedList = await client.getMemberPauses(2027);
      const janCarry = carriedList.find(
        (p) => p.memberId === 'm-jan' && p.year === 2027 && p.endDate === null
      );
      expect(janCarry?.id).toBeDefined();

      // Take back the carried 2027 pause completely via deleteMemberPause
      await client.deleteMemberPause('m-jan', 2027, janCarry!.id!);
      const afterCarryDelete = await client.getMemberPauses(2027);
      expect(afterCarryDelete.filter((p) => p.memberId === 'm-jan')).toHaveLength(0);
      // 2026 pause remains preserved through Dec 31, 2026
      const past2026 = await client.getMemberPauses(2026);
      expect(
        past2026.find((p) => p.memberId === 'm-jan')?.endDate
      ).toBe('2026-12-31');

      // Add a past pause range in 2027 (Jan 4 - Jan 8), then edit to Jan 4 - Jan 6 (forgot to turn off)
      await client.saveMemberPause('m-jan', 2027, {
        startDate: '2027-01-04',
        endDate: '2027-01-08',
      });
      const addedList = await client.getMemberPauses(2027);
      const added = addedList.find((p) => p.memberId === 'm-jan');
      expect(added?.startDate).toBe('2027-01-04');
      expect(added?.endDate).toBe('2027-01-08');

      await client.saveMemberPause('m-jan', 2027, {
        id: added!.id!,
        startDate: '2027-01-04',
        endDate: '2027-01-06',
      });
      const editedList = await client.getMemberPauses(2027);
      const editedSummary = computeMemberPauseSummary(
        'm-jan',
        editedList,
        2027,
        '2027-01-15'
      );
      expect(editedSummary.pausedDates).toEqual([
        '2027-01-04',
        '2027-01-05',
        '2027-01-06',
      ]);

      // Validation guards
      await expect(
        client.saveMemberPause('m-jan', 2027, {
          startDate: '2027-01-10',
          endDate: '2027-01-05',
        })
      ).rejects.toThrow('end date cannot be before start date');

      await expect(
        client.saveMemberPause('m-jan', 2027, {
          startDate: '2026-12-31',
          endDate: '2027-01-02',
        })
      ).rejects.toThrow('start date must be between Jan 1 and today');

      // Delete that edited pause
      await client.deleteMemberPause('m-jan', 2027, added!.id!);
      const finalList = await client.getMemberPauses(2027);
      expect(finalList.filter((p) => p.memberId === 'm-jan')).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('getHistoryUnloggedDates', () => {
  it('includes unlogged Dec 25-31 grace days during Jan 1-7 while excluding logged and paused dates', () => {
    const result = getHistoryUnloggedDates({
      year: 2027,
      memberToday: '2027-01-03',
      minDate: '2026-12-27',
      loggedDates: ['2026-12-28', '2026-12-30', '2027-01-01'],
      memberId: 'm1',
      memberPauses: [
        { memberId: 'm1', year: 2027, startDate: '2027-01-02', endDate: '2027-01-02' },
      ],
      prevYearPauses: [
        { memberId: 'm1', year: 2026, startDate: '2026-12-29', endDate: '2026-12-29' },
      ],
    });

    expect(result).toEqual(['2026-12-31', '2026-12-27']);
  });

  it('on Jan 1 shows unlogged prior-year grace days and excludes Jan 1 itself', () => {
    const result = getHistoryUnloggedDates({
      year: 2027,
      memberToday: '2027-01-01',
      minDate: '2026-12-25',
      loggedDates: ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'],
      memberId: 'm1',
    });

    expect(result).toEqual(['2026-12-31', '2026-12-30']);
  });
});
