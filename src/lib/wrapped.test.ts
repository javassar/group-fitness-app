import { describe, expect, it } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import type { GoalHistoryEntry, Member, MemberGoal, MemberPause } from '../data/types';
import {
  collapseGoalHistoryWithin24h,
  computeYearWrapped,
  type GroupYearLog,
} from './wrapped';

describe('collapseGoalHistoryWithin24h', () => {
  it('collapses multiple changes within 24 hours down to the last one', () => {
    const entries: GoalHistoryEntry[] = [
      {
        memberId: 'm1',
        oldGoal: null,
        newGoal: { type: 'days', value: 100 },
        changedAt: '2026-01-01T10:00:00Z',
        effectiveDate: '2026-01-01',
      },
      {
        memberId: 'm1',
        oldGoal: { type: 'days', value: 100 },
        newGoal: { type: 'days', value: 120 },
        changedAt: '2026-01-01T14:00:00Z',
        effectiveDate: '2026-01-01',
      },
      {
        memberId: 'm1',
        oldGoal: { type: 'days', value: 120 },
        newGoal: { type: 'days', value: 150 },
        changedAt: '2026-06-01T10:00:00Z',
        effectiveDate: '2026-06-01',
      },
      {
        memberId: 'm1',
        oldGoal: { type: 'days', value: 150 },
        newGoal: { type: 'days', value: 140 },
        changedAt: '2026-06-02T09:00:00Z',
        effectiveDate: '2026-06-02',
      },
    ];

    const collapsed = collapseGoalHistoryWithin24h(entries);
    expect(collapsed).toHaveLength(2);
    expect(collapsed[0].newGoal).toEqual({ type: 'days', value: 120 });
    expect(collapsed[0].oldGoal).toBeNull();
    expect(collapsed[1].newGoal).toEqual({ type: 'days', value: 140 });
    expect(collapsed[1].oldGoal).toEqual({ type: 'days', value: 120 });
  });
});

describe('computeYearWrapped', () => {
  it('returns null when the signed-in member has zero workouts', () => {
    const members: Member[] = [{ id: 'm1', name: 'Zero', timeZone: 'UTC' }];
    const logs: GroupYearLog[] = [
      { memberId: 'm1', logDate: '2026-05-01', status: 'no_workout' },
    ];
    expect(
      computeYearWrapped({
        year: 2026,
        signedInMemberId: 'm1',
        members,
        yearLogs: logs,
        memberGoals: [],
        goalHistory: [],
        memberPauses: [],
      })
    ).toBeNull();
  });

  it('respects pauses, rest-day tracking start, personalities, Bestie phi, solo missions, and awards', () => {
    const members: Member[] = [
      { id: 'm1', name: 'Alice', timeZone: 'UTC' },
      { id: 'm2', name: 'Bob', timeZone: 'UTC' },
      { id: 'm3', name: 'Cara', timeZone: 'UTC' },
    ];

    const logs: GroupYearLog[] = [];
    // Alice: 30 weekend workouts (Sat/Sun) starting 2026-01-03 -> Weekend Warrior (100% weekend)
    // Bob: works out same 25 Saturdays/Sundays as Alice + 5 Mondays -> strong positive phi bestie with Alice!
    // Cara: 5 workouts total -> Special Guest Appearance
    let count = 0;
    for (let month = 1; month <= 10 && count < 30; month++) {
      for (let day = 1; day <= 28 && count < 30; day++) {
        const dStr = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(
          2,
          '0'
        )}`;
        const dow = new Date(`${dStr}T00:00:00Z`).getUTCDay();
        if (dow === 6 || dow === 0) {
          logs.push({ memberId: 'm1', logDate: dStr, status: 'worked_out' });
          if (count < 25) {
            logs.push({ memberId: 'm2', logDate: dStr, status: 'worked_out' });
          }
          count += 1;
        }
      }
    }
    // Bob solo workouts on 5 Mondays (counts as solo missions)
    for (const d of [
      '2026-02-02',
      '2026-02-09',
      '2026-02-16',
      '2026-02-23',
      '2026-03-02',
    ]) {
      logs.push({ memberId: 'm2', logDate: d, status: 'worked_out' });
    }
    // Cara logs an early rest day in Jan, then 5 workouts in Nov
    logs.push({ memberId: 'm3', logDate: '2026-01-15', status: 'no_workout' });
    for (const d of [
      '2026-11-02',
      '2026-11-04',
      '2026-11-06',
      '2026-11-09',
      '2026-11-11',
    ]) {
      logs.push({ memberId: 'm3', logDate: d, status: 'worked_out' });
    }

    const pauses: MemberPause[] = [
      { id: 1, memberId: 'm1', year: 2026, startDate: '2026-12-01', endDate: '2026-12-10' },
    ];
    const goals: MemberGoal[] = [
      { memberId: 'm1', goal: { type: 'days', value: 25 }, changeCount: 0 },
      { memberId: 'm2', goal: { type: 'days', value: 40 }, changeCount: 0 },
    ];
    const goalHistory: GoalHistoryEntry[] = [
      {
        memberId: 'm1',
        oldGoal: null,
        newGoal: { type: 'days', value: 25 },
        changedAt: '2026-01-01T10:00:00Z',
        effectiveDate: '2026-01-01',
      },
      {
        memberId: 'm2',
        oldGoal: null,
        newGoal: { type: 'days', value: 40 },
        changedAt: '2026-01-01T10:00:00Z',
        effectiveDate: '2026-01-01',
      },
    ];

    const wrappedAlice = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm1',
      members,
      yearLogs: logs,
      memberGoals: goals,
      goalHistory,
      memberPauses: pauses,
      existingNextYearGoal: { type: 'days', value: 120 },
    });

    expect(wrappedAlice).not.toBeNull();
    expect(wrappedAlice!.nonPausedDays).toBe(355); // 365 - 10 paused days
    expect(wrappedAlice!.totalWorkouts).toBe(30);
    expect(wrappedAlice!.personality.title).toBe('Weekend Warrior');
    expect(wrappedAlice!.goalSummary?.metFinalGoal).toBe(true);
    expect(wrappedAlice!.goalSummary?.headline).toContain('You hit your goal of 25 days');
    expect(wrappedAlice!.bestie?.bestieName).toBe('Bob');
    expect(wrappedAlice!.bestie?.matchType).toBe('schedule');
    expect(wrappedAlice!.bestie?.isMutual).toBe(true);
    expect(wrappedAlice!.bestie?.sharedWorkoutDays).toBe(25);
    expect(wrappedAlice!.combinedWorkouts).toBe(65); // 30 + 30 + 5
    expect(wrappedAlice!.combinedYearsEquivalent).toBe('0.2');
    expect(wrappedAlice!.soloEntries[0].hasCrown).toBe(true);
    expect(wrappedAlice!.recommendation.options.map((o) => o.percent)).toEqual([8, 13, 18]);
    expect(wrappedAlice!.recommendation.existingNextYearGoal).toEqual({
      type: 'days',
      value: 120,
    });
    expect(wrappedAlice!.yearDots).toHaveLength(365);
    expect(wrappedAlice!.yearDots.filter((c) => c.state === 'paused')).toHaveLength(10);

    // Every award is unique except Special Guest Appearance
    const titles = wrappedAlice!.groupAwards.map((a) => a.title);
    expect(titles).toContain('Special Guest Appearance');
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('produces consistent personality and award assignments across demo mode data', async () => {
    const client = new MockDataClient('test');
    const year = 2026;
    const [members, workedOutDates, goals, goalHistory, pauses] = await Promise.all([
      client.listMembers(),
      client.getGroupWorkedOutDates(year),
      client.getGoals(year),
      client.getGoalHistory(year),
      client.getMemberPauses(year),
    ]);

    const perMemberLogs = await Promise.all(
      members.map(async (m) => ({
        memberId: m.id,
        logs: await client.getMemberLogs(m.id, year),
      }))
    );

    const yearLogs: GroupYearLog[] = [];
    for (const item of perMemberLogs) {
      for (const l of item.logs) {
        yearLogs.push({ memberId: item.memberId, logDate: l.date, status: l.status });
      }
    }
    expect(workedOutDates.length).toBeGreaterThan(0);

    const wrapped = computeYearWrapped({
      year,
      signedInMemberId: 'm-jackie',
      members,
      yearLogs,
      memberGoals: goals,
      goalHistory,
      memberPauses: pauses,
      referenceDate: '2026-12-20',
    });

    expect(wrapped).not.toBeNull();
    expect(wrapped!.diagnostics.length).toBeGreaterThanOrEqual(6);

    // Non-Special-Guest awards must all be unique
    const nonGuestTitles = wrapped!.groupAwards
      .filter((a) => a.id !== 'special_guest')
      .map((a) => a.title);
    expect(new Set(nonGuestTitles).size).toBe(nonGuestTitles.length);
  });
});
