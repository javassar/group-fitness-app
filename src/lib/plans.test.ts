import { describe, expect, it } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import { todayLocal } from './dates';
import {
  addDays,
  computeCopyLastWeekUpdates,
  getPlannerFetchRange,
  getPlannerWeekDates,
} from './plans';

describe('Planner date helpers', () => {
  it('addDays handles month and year boundaries cleanly', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-01-02', -3)).toBe('2026-12-30');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('getPlannerWeekDates returns Sunday-to-Saturday for prev, this, and next week', () => {
    // Wed Nov 25, 2026 -> this week Sun Nov 22 .. Sat Nov 28
    const prev = getPlannerWeekDates('2026-11-25', 'prev');
    const cur = getPlannerWeekDates('2026-11-25', 'this');
    const next = getPlannerWeekDates('2026-11-25', 'next');

    expect(prev[0].date).toBe('2026-11-15');
    expect(prev[6].date).toBe('2026-11-21');
    expect(cur[0].date).toBe('2026-11-22');
    expect(cur[6].date).toBe('2026-11-28');
    expect(next[0].date).toBe('2026-11-29');
    expect(next[6].date).toBe('2026-12-05');
  });

  it('getPlannerFetchRange spans last week through next week with timezone buffer', () => {
    const range = getPlannerFetchRange('2026-11-25');
    expect(range).toEqual({
      startDate: '2026-11-14',
      endDate: '2026-12-06',
    });
  });

  it('computeCopyLastWeekUpdates copies only onto empty editable days without overwriting', () => {
    const todayDate = '2026-11-25'; // Wednesday
    const prevWeek = getPlannerWeekDates(todayDate, 'prev'); // Nov 15..21
    const thisWeek = getPlannerWeekDates(todayDate, 'this'); // Nov 22..28

    const prevMap = new Map<string, string>([
      ['2026-11-15', 'yoga'], // Sun -> target Nov 22 (past, must NOT copy)
      ['2026-11-18', 'pilates'], // Wed -> target Nov 25 (today, empty -> SHOULD copy)
      ['2026-11-19', 'run'], // Thu -> target Nov 26 (future, already has 'lift' -> must NOT overwrite)
      ['2026-11-20', '   '], // Fri -> whitespace only -> must NOT copy
      ['2026-11-21', '5k'], // Sat -> target Nov 28 (future, empty -> SHOULD copy)
    ]);

    const existingMap = new Map<string, string>([
      ['2026-11-26', 'lift'],
    ]);

    const updates = computeCopyLastWeekUpdates({
      targetWeekDates: thisWeek,
      previousWeekDates: prevWeek,
      todayDate,
      existingPlansByDate: existingMap,
      previousPlansByDate: prevMap,
    });

    expect(updates).toEqual([
      { date: '2026-11-25', text: 'pilates' },
      { date: '2026-11-28', text: '5k' },
    ]);
  });
});

describe('MockDataClient plans support', () => {
  it('reads seeded demo plans, edits/deletes plans, and rejects past dates', async () => {
    const client = new MockDataClient('test');
    const today = todayLocal();
    const { startDate, endDate } = getPlannerFetchRange(today);

    const initial = await client.getPlans(startDate, endDate);
    expect(initial.some((p) => p.memberId === 'm-jackie' && p.date === today)).toBe(
      true
    );

    const tomorrow = addDays(today, 1);
    await client.setPlan('m-jackie', tomorrow, '  tempo run  ');
    const afterAdd = await client.getPlans(tomorrow, tomorrow);
    expect(afterAdd.find((p) => p.memberId === 'm-jackie')?.text).toBe('tempo run');

    // Whitespace-only deletes the plan
    await client.setPlan('m-jackie', tomorrow, '   ');
    const afterDelete = await client.getPlans(tomorrow, tomorrow);
    expect(afterDelete.find((p) => p.memberId === 'm-jackie')).toBeUndefined();

    // Past dates are rejected
    const yesterday = addDays(today, -1);
    await expect(client.setPlan('m-jackie', yesterday, 'yoga')).rejects.toThrow(
      'past plans cannot be edited'
    );
  });
});
