import { describe, expect, it } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import type {
  GoalHistoryEntry,
  Member,
  MemberGoal,
  MemberPause,
  Plan,
  PlanRoutine,
} from '../data/types';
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

  it('awards Master Plan Keeper cleanly with >=20 planned days, >=70% follow-through, and skips when leader already won', () => {
    const members: Member[] = [
      { id: 'm1', name: 'Top Athlete', timeZone: 'UTC' },
      { id: 'm2', name: 'Planner', timeZone: 'UTC' },
      { id: 'm3', name: 'Short Planner', timeZone: 'UTC' },
      { id: 'm4', name: 'Metronome', timeZone: 'UTC' },
    ];

    const logs: GroupYearLog[] = [];
    const plans: Plan[] = [];
    const planRoutines: PlanRoutine[] = [];

    // m1: works out every single day for Jan-Feb (59 days) -> wins Most Ripped
    for (let day = 1; day <= 31; day++) {
      logs.push({
        memberId: 'm1',
        logDate: `2026-01-${String(day).padStart(2, '0')}`,
        status: 'worked_out',
      });
    }
    for (let day = 1; day <= 28; day++) {
      logs.push({
        memberId: 'm1',
        logDate: `2026-02-${String(day).padStart(2, '0')}`,
        status: 'worked_out',
      });
    }

    // m4: steady 3x/week every single week across Jan-Feb (0.0 weekly SD except partial weeks -> wins Most Consistent)
    const janDates = Array.from({ length: 31 }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`);
    const febDates = Array.from({ length: 28 }, (_, i) => `2026-02-${String(i + 1).padStart(2, '0')}`);
    const m2Calendar = [...janDates, ...febDates];
    for (const d of m2Calendar) {
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow === 2 || dow === 4 || dow === 6) {
        logs.push({ memberId: 'm4', logDate: d, status: 'worked_out' });
      }
    }

    // m2: plans Mon(1), Wed(3), Fri(5) via weekly routine from 2026-01-01, skips 2026-01-02 (Fri),
    // works out 21 of 24 planned days (88% >= 70%) with uneven weekly rhythm so doesn't win Most Consistent
    planRoutines.push({
      id: 'r-m2',
      memberId: 'm2',
      text: 'Strength + Run',
      frequency: 'weekly',
      weekdays: [1, 3, 5],
      monthlyOrdinal: null,
      startDate: '2026-01-01',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });
    plans.push({
      memberId: 'm2',
      date: '2026-01-02',
      text: '',
      isSkip: true,
      updatedAt: '2026-01-02T00:00:00Z',
    });

    let m2PlannedMatched = 0;
    let m2PlannedWorked = 0;
    for (const d of m2Calendar) {
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (d !== '2026-01-02' && (dow === 1 || dow === 3 || dow === 5)) {
        m2PlannedMatched += 1;
        if (m2PlannedWorked < 21) {
          logs.push({ memberId: 'm2', logDate: d, status: 'worked_out' });
          m2PlannedWorked += 1;
        }
      }
    }
    expect(m2PlannedMatched).toBeGreaterThanOrEqual(20);

    // m3: plans 10 single days and completes 10/10 (100%, but < 20 planned days -> excluded)
    // plus works out 15 other days (25 total) so in primaryPool
    for (let day = 1; day <= 25; day++) {
      const d = `2026-01-${String(day).padStart(2, '0')}`;
      logs.push({ memberId: 'm3', logDate: d, status: 'worked_out' });
      if (day <= 10) {
        plans.push({
          memberId: 'm3',
          date: d,
          text: 'Lift',
          updatedAt: `${d}T00:00:00Z`,
        });
      }
    }

    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm2',
      members,
      yearLogs: logs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      plans,
      planRoutines,
      referenceDate: '2026-02-28',
    });

    expect(wrapped).not.toBeNull();
    const m2Diag = wrapped!.diagnostics.find((d) => d.memberId === 'm2');
    expect(m2Diag?.plannedDays).toBe(m2PlannedMatched);
    expect(m2Diag?.plannedKeptDays).toBe(21);
    expect(m2Diag?.awardTitle).toBe('Master Plan Keeper');
    expect(m2Diag?.awardReason).toContain('of planned days');

    // Now make m1 ALSO plan 20 days at 100% follow-through (higher than m2).
    // Since m1 already wins Most Ripped, Master Plan Keeper must skip instead of dropping to m2!
    for (let day = 1; day <= 20; day++) {
      plans.push({
        memberId: 'm1',
        date: `2026-01-${String(day).padStart(2, '0')}`,
        text: 'Daily train',
        updatedAt: '2026-01-01T00:00:00Z',
      });
    }
    const wrappedSkipped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm2',
      members,
      yearLogs: logs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      plans,
      planRoutines,
      referenceDate: '2026-02-28',
    });
    expect(
      wrappedSkipped!.groupAwards.some((a) => a.title === 'Master Plan Keeper')
    ).toBe(false);
  });
});
