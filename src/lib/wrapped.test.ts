import { describe, expect, it, vi } from 'vitest';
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
    // Metronome beats Weekend Warrior in priority so steady weekenders don't get double-labeled with Weekend Champion
    expect(wrappedAlice!.personality.title).toBe('Metronome');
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
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T19:00:00.000Z'));
    try {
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
    } finally {
      vi.useRealTimers();
    }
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
      endDate: null,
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

  it('awards Real-Time Regular to the most timely same-day logger and never assigns Goal Getter as a backup', () => {
    const members: Member[] = [
      { id: 'm1', name: 'Ace', timeZone: 'UTC' },
      { id: 'm2', name: 'Timely', timeZone: 'UTC' },
      { id: 'm3', name: 'Steady', timeZone: 'UTC' },
    ];

    const logs: GroupYearLog[] = [];
    // m1: works out Jan 1..40 (40 workouts -> wins Most Ripped)
    for (let day = 1; day <= 40; day++) {
      const logDate =
        day <= 31
          ? `2026-01-${String(day).padStart(2, '0')}`
          : `2026-02-${String(day - 31).padStart(2, '0')}`;
      logs.push({
        memberId: 'm1',
        logDate,
        status: 'worked_out',
        loggedSameDay: day <= 5,
      });
    }

    // m3: works out Jan 1..28 (higher overlap with m1 than m2 has -> m1 & m3 pair on Bestie; meets 20-day goal -> backup, NEVER Goal Getter)
    for (let day = 1; day <= 28; day++) {
      logs.push({
        memberId: 'm3',
        logDate: `2026-01-${String(day).padStart(2, '0')}`,
        status: 'worked_out',
        loggedSameDay: false,
      });
    }

    // m2: works out Jan 1..25 (same days as m1 -> 0 solo days) + 10 rest days in Apr, with 22 logged same-day -> Real-Time Regular
    for (let day = 1; day <= 25; day++) {
      logs.push({
        memberId: 'm2',
        logDate: `2026-01-${String(day).padStart(2, '0')}`,
        status: 'worked_out',
        loggedSameDay: day <= 15,
      });
    }
    for (let day = 1; day <= 10; day++) {
      logs.push({
        memberId: 'm2',
        logDate: `2026-04-${String(day).padStart(2, '0')}`,
        status: 'no_workout',
        loggedSameDay: day <= 7,
      });
    }

    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm2',
      members,
      yearLogs: logs,
      memberGoals: [{ memberId: 'm3', goal: { type: 'days', value: 20 }, changeCount: 0 }],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-06-30',
    });

    expect(wrapped).not.toBeNull();
    const m2Diag = wrapped!.diagnostics.find((d) => d.memberId === 'm2');
    expect(m2Diag?.sameDayLogs).toBe(22);
    expect(m2Diag?.awardTitle).toBe('Real-Time Regular');
    expect(m2Diag?.awardReason).toContain('22 days on the very day');
    expect(wrapped!.bestie?.bestieWorkoutPercent).toBe(wrapped!.diagnostics.find((d) => d.memberId === wrapped!.bestie?.bestieMemberId)?.workoutPct);

    const m3Diag = wrapped!.diagnostics.find((d) => d.memberId === 'm3');
    expect(m3Diag?.goalMet).toBe(true);
    expect(m3Diag?.awardTitle).not.toBe('Goal Getter');
  });

  it('folds the final goal target cleanly into goal-change narrative lines', () => {
    const members: Member[] = [{ id: 'm1', name: 'Alex', timeZone: 'UTC' }];
    const makeWorkouts = (count: number): GroupYearLog[] => {
      const out: GroupYearLog[] = [];
      for (let i = 0; i < count; i++) {
        const d = new Date(Date.UTC(2026, 0, 1 + i));
        out.push({
          memberId: 'm1',
          logDate: d.toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
      return out;
    };

    // Lowered percent goal: 40% (~146 days) -> 32%
    const lowered = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm1',
      members,
      yearLogs: makeWorkouts(120),
      memberGoals: [{ memberId: 'm1', goal: { type: 'percent', value: 32 }, changeCount: 1 }],
      goalHistory: [
        {
          memberId: 'm1',
          oldGoal: null,
          newGoal: { type: 'percent', value: 40 },
          changedAt: '2026-01-01T10:00:00Z',
          effectiveDate: '2026-01-01',
        },
        {
          memberId: 'm1',
          oldGoal: { type: 'percent', value: 40 },
          newGoal: { type: 'percent', value: 32 },
          changedAt: '2026-06-01T10:00:00Z',
          effectiveDate: '2026-06-01',
        },
      ],
      memberPauses: [],
    });
    expect(lowered?.goalSummary?.changeLine).toBe(
      'You started with a 40% goal (~146 days) and adjusted to 32% along the way.'
    );

    // Raised percent goal without hitting earlier: 40% -> 45%
    const raised = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm1',
      members,
      yearLogs: makeWorkouts(170),
      memberGoals: [{ memberId: 'm1', goal: { type: 'percent', value: 45 }, changeCount: 1 }],
      goalHistory: [
        {
          memberId: 'm1',
          oldGoal: null,
          newGoal: { type: 'percent', value: 40 },
          changedAt: '2026-01-01T10:00:00Z',
          effectiveDate: '2026-01-01',
        },
        {
          memberId: 'm1',
          oldGoal: { type: 'percent', value: 40 },
          newGoal: { type: 'percent', value: 45 },
          changedAt: '2026-02-01T10:00:00Z',
          effectiveDate: '2026-02-01',
        },
      ],
      memberPauses: [],
    });
    expect(raised?.goalSummary?.changeLine).toBe(
      'You started with a 40% goal (~146 days) and raised it to 45%.'
    );
  });

  it('triggers steady month/weekday flags strictly by magnitude spread rather than tie count', () => {
    const members: Member[] = [{ id: 'm1', name: 'Alex', timeZone: 'UTC' }];

    // Scenario A: Spread of 3 across all 12 months (10..13 workouts/month -> spread = 3 <= 3 -> isMonthSteady = true)
    // and weekdays within 8pp -> isWeekdaySteady = true
    const uniformSteadyLogs: GroupYearLog[] = [];
    for (let i = 0; i < 365; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      const month = parseInt(d.slice(5, 7), 10);
      const monthDay = parseInt(d.slice(8, 10), 10);
      // 10 workouts in Jan-Jun (days 1..10), 13 workouts in Jul-Dec (days 1..13)
      if (monthDay <= (month <= 6 ? 10 : 13)) {
        uniformSteadyLogs.push({ memberId: 'm1', logDate: d, status: 'worked_out' });
      }
    }
    const wrappedSteady = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm1',
      members,
      yearLogs: uniformSteadyLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
    });
    expect(wrappedSteady!.bestMonthWorkouts - wrappedSteady!.quietestMonthWorkouts).toBe(3);
    expect(wrappedSteady!.isMonthSteady).toBe(true);
    expect(wrappedSteady!.powerDayPercent - wrappedSteady!.weakestDayPercent).toBeLessThanOrEqual(8);
    expect(wrappedSteady!.isWeekdaySteady).toBe(true);

    // Scenario B: 5 months tied at 12 workouts and 7 months at 8 workouts (spread = 4 > 3 -> NOT steady)
    // and only Mon/Wed/Fri worked out (> 8pp spread -> NOT steady even with 3-way tie)
    const tiedSpikyLogs: GroupYearLog[] = [];
    for (let month = 1; month <= 12; month++) {
      const target = month <= 5 ? 12 : 8; // 5-way tie at 12, spread 4 > 3
      let added = 0;
      for (let day = 1; day <= 28 && added < target; day++) {
        const d = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
        if (dow === 1 || dow === 3 || dow === 5) {
          tiedSpikyLogs.push({ memberId: 'm1', logDate: d, status: 'worked_out' });
          added += 1;
        }
      }
    }
    const wrappedTiedSpiky = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm1',
      members,
      yearLogs: tiedSpikyLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
    });
    expect(wrappedTiedSpiky!.bestMonths).toHaveLength(5);
    expect(wrappedTiedSpiky!.isMonthSteady).toBe(false);
    expect(wrappedTiedSpiky!.powerDayPercent - wrappedTiedSpiky!.weakestDayPercent).toBeGreaterThan(8);
    expect(wrappedTiedSpiky!.isWeekdaySteady).toBe(false);
  });

  it('awards Track Star right after Goal Crusher for the longest on-track goal streak (>=14 days)', () => {
    const members: Member[] = [
      { id: 'm1', name: 'Ace', timeZone: 'UTC' },
      { id: 'm2', name: 'SteadyTrack', timeZone: 'UTC' },
      { id: 'm3', name: 'ConsistentPerson', timeZone: 'UTC' },
    ];

    const logs: GroupYearLog[] = [];
    // m1: works out every day Jan 1..Mar 31 (90 days -> wins Most Ripped)
    for (let i = 0; i < 90; i++) {
      logs.push({
        memberId: 'm1',
        logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }
    // m3: steady 3x/week (Tue/Thu/Sat) -> lowest weeklyStdDev -> wins Most Consistent
    for (let i = 0; i < 90; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      if (dow === 2 || dow === 4 || dow === 6) {
        logs.push({
          memberId: 'm3',
          logDate: d.toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    }
    // m2: builds an early lead Jan 1..25 (25 workouts) + erratic 2x/week later (20 more -> 45 total, goal = 45 days)
    // Stays on track all 90 days (longestOnTrackRun = 90) with higher weeklyStdDev than m3 and goalRatio = 1.0 (< 1.1)
    for (let i = 0; i < 25; i++) {
      logs.push({
        memberId: 'm2',
        logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }
    for (let i = 25; i < 90 && logs.filter((l) => l.memberId === 'm2').length < 45; i += 3) {
      logs.push({
        memberId: 'm2',
        logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }

    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm2',
      members,
      yearLogs: logs,
      memberGoals: [
        { memberId: 'm2', goal: { type: 'days', value: 45 }, changeCount: 0 },
        { memberId: 'm3', goal: { type: 'days', value: 250 }, changeCount: 0 },
      ],
      goalHistory: [
        {
          memberId: 'm2',
          oldGoal: null,
          newGoal: { type: 'days', value: 45 },
          changedAt: '2026-01-01T00:00:00Z',
          effectiveDate: '2026-01-01',
        },
        {
          memberId: 'm3',
          oldGoal: null,
          newGoal: { type: 'days', value: 250 },
          changedAt: '2026-01-01T00:00:00Z',
          effectiveDate: '2026-01-01',
        },
      ],
      memberPauses: [],
      referenceDate: '2026-03-31',
    });

    const m2Diag = wrapped!.diagnostics.find((d) => d.memberId === 'm2');
    expect(m2Diag?.awardTitle).toBe('Track Star');
    expect(m2Diag?.awardReason).toContain('on-track goal streak');
    expect(wrapped!.goalSummary?.isFullYearOnTrackStreak).toBe(true);
  });

  it('orders Solo Adventurer after Weekend Champion, grants a cheeky 2-way Solo tie, and omits Goal Shapeshifter', () => {
    const members: Member[] = [
      { id: 'm1', name: 'Ace', timeZone: 'UTC' },
      { id: 'm2', name: 'WeekendLead', timeZone: 'UTC' },
      { id: 'm3', name: 'SoloOne', timeZone: 'UTC' },
      { id: 'm4', name: 'SoloTwo', timeZone: 'UTC' },
      { id: 'm5', name: 'MetronomeLead', timeZone: 'UTC' },
      { id: 'm6', name: 'TrackLead', timeZone: 'UTC' },
    ];

    const logs: GroupYearLog[] = [];
    // m1: works out every Tue/Wed/Thu across Jan..Aug (~105 workouts -> wins Most Ripped)
    for (let i = 0; i < 240; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      if (dow === 2 || dow === 3 || dow === 4) {
        logs.push({
          memberId: 'm1',
          logDate: d.toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    }

    // m5: works out exactly every Tue & Thu Jan..Aug (weeklyStdDev = 0 -> wins Most Consistent)
    for (let i = 0; i < 240; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      if (dow === 2 || dow === 4) {
        logs.push({
          memberId: 'm5',
          logDate: d.toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    }

    // m6: works out every Tue + Wed across Jan..Aug (~68 workouts, overlaps m1 so 0 solo days, goal = 40 days -> longest streak all 240 days -> wins Track Star)
    for (let i = 0; i < 240; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      if (dow === 2 || dow === 3) {
        logs.push({
          memberId: 'm6',
          logDate: d.toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    }

    // m2: 20 weekend workouts (100% weekend share -> wins Weekend Champion); m1 also trains those weekends (16% weekend share) so m2 has 0 solo days
    for (let i = 0; i < 70 && logs.filter((l) => l.memberId === 'm2').length < 20; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      if (dow === 0 || dow === 6) {
        const ds = d.toISOString().slice(0, 10);
        logs.push({ memberId: 'm2', logDate: ds, status: 'worked_out' });
        logs.push({ memberId: 'm1', logDate: ds, status: 'worked_out' });
      }
    }

    // m3 (SoloOne) & m4 (SoloTwo): work out on 18 shared Fridays + 6 distinct solo Mondays each (balanced H1/H2 so neither wins On the Rise)
    let sharedFridays = 0;
    for (let i = 0; i < 180 && sharedFridays < 18; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      if (d.getUTCDay() === 5) {
        const ds = d.toISOString().slice(0, 10);
        logs.push({ memberId: 'm3', logDate: ds, status: 'worked_out' });
        logs.push({ memberId: 'm4', logDate: ds, status: 'worked_out' });
        sharedFridays += 1;
      }
    }
    const soloDatesM3 = [
      '2026-06-01', '2026-06-08', '2026-06-15', // 3 H1 Mondays
      '2026-07-06', '2026-07-13', '2026-07-20', // 3 H2 Mondays
    ];
    const soloDatesM4 = [
      '2026-05-04', '2026-06-22', '2026-06-29', // 3 H1 Mondays
      '2026-07-27', '2026-08-03', '2026-08-10', // 3 H2 Mondays
    ];
    for (const d3 of soloDatesM3) {
      logs.push({ memberId: 'm3', logDate: d3, status: 'worked_out' });
    }
    for (const d4 of soloDatesM4) {
      logs.push({ memberId: 'm4', logDate: d4, status: 'worked_out' });
    }

    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm3',
      members,
      yearLogs: logs,
      memberGoals: [
        { memberId: 'm3', goal: { type: 'days', value: 120 }, changeCount: 4 },
        { memberId: 'm6', goal: { type: 'days', value: 50 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'm6', oldGoal: null, newGoal: { type: 'days', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'm3', oldGoal: null, newGoal: { type: 'days', value: 80 }, changedAt: '2026-06-01T00:00:00Z', effectiveDate: '2026-06-01' },
        { memberId: 'm3', oldGoal: { type: 'days', value: 80 }, newGoal: { type: 'days', value: 90 }, changedAt: '2026-06-15T00:00:00Z', effectiveDate: '2026-06-15' },
        { memberId: 'm3', oldGoal: { type: 'days', value: 90 }, newGoal: { type: 'days', value: 100 }, changedAt: '2026-07-01T00:00:00Z', effectiveDate: '2026-07-01' },
        { memberId: 'm3', oldGoal: { type: 'days', value: 100 }, newGoal: { type: 'days', value: 110 }, changedAt: '2026-07-15T00:00:00Z', effectiveDate: '2026-07-15' },
        { memberId: 'm3', oldGoal: { type: 'days', value: 110 }, newGoal: { type: 'days', value: 120 }, changedAt: '2026-08-01T00:00:00Z', effectiveDate: '2026-08-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-08-31',
    });

    const m3Award = wrapped!.groupAwards.find((a) => a.memberId === 'm3');
    const m4Award = wrapped!.groupAwards.find((a) => a.memberId === 'm4');
    expect(m3Award?.title).toBe('Solo Adventurer');
    expect(m4Award?.title).toBe('Solo Adventurer');
    expect(m3Award?.reason).toContain('SoloTwo');
    expect(m3Award?.reason).toContain('going solo together');
    expect(m4Award?.reason).toContain('SoloOne');
    expect(wrapped!.groupAwards.some((a) => a.id === 'goal_shapeshifter')).toBe(false);
  });

  it('supports 3+-way Most Ripped ties, Track Star full-year/fluctuation/goal-size tiebreakers, and 3-decimal Most Consistent tiebreakers', () => {
    // 1. Most Ripped 3-way tie
    const rippedMembers: Member[] = [
      { id: 'r1', name: 'R1', timeZone: 'UTC' },
      { id: 'r2', name: 'R2', timeZone: 'UTC' },
      { id: 'r3', name: 'R3', timeZone: 'UTC' },
    ];
    const rippedLogs: GroupYearLog[] = [];
    for (let i = 0; i < 60; i++) {
      const ds = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      for (const m of rippedMembers) {
        rippedLogs.push({ memberId: m.id, logDate: ds, status: 'worked_out' });
      }
    }
    const wrappedRipped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'r1',
      members: rippedMembers,
      yearLogs: rippedLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-04-01',
    });
    expect(
      wrappedRipped!.groupAwards.filter((a) => a.id === 'most_ripped')
    ).toHaveLength(3);

    // 2. Track Star full-year 3-way tie (all 3 stayed on track all 90 active days)
    const fullMembers: Member[] = [
      { id: 'a', name: 'Ace', timeZone: 'UTC' },
      { id: 't1', name: 'T1', timeZone: 'UTC' },
      { id: 't2', name: 'T2', timeZone: 'UTC' },
      { id: 't3', name: 'T3', timeZone: 'UTC' },
    ];
    const fullLogs: GroupYearLog[] = [];
    for (let i = 0; i < 90; i++) {
      const utc = Date.UTC(2026, 0, 1 + i);
      const d = new Date(utc);
      const ds = d.toISOString().slice(0, 10);
      fullLogs.push({ memberId: 'a', logDate: ds, status: 'worked_out' }); // wins Most Ripped
      // Sun-Sat aligned alternating 7-day / 1-day (Wed only) weeks -> weeklyStdDev > 2.5 (> 1.5), max break 6d (< 10)
      const calWeekIdx = Math.floor((utc - Date.UTC(2026, 0, 4)) / (7 * 86400000));
      const shouldTrain =
        calWeekIdx < 0 || calWeekIdx % 2 === 0 || d.getUTCDay() === 3;
      if (shouldTrain) {
        for (const id of ['t1', 't2', 't3']) {
          fullLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
        }
      }
    }
    const wrappedFullTrack = computeYearWrapped({
      year: 2026,
      signedInMemberId: 't1',
      members: fullMembers,
      yearLogs: fullLogs,
      memberGoals: [
        { memberId: 't1', goal: { type: 'days', value: 65 }, changeCount: 0 },
        { memberId: 't2', goal: { type: 'days', value: 65 }, changeCount: 0 },
        { memberId: 't3', goal: { type: 'days', value: 65 }, changeCount: 0 },
      ],
      goalHistory: ['t1', 't2', 't3'].map((id) => ({
        memberId: id,
        oldGoal: null,
        newGoal: { type: 'days', value: 65 },
        changedAt: '2026-01-01T00:00:00Z',
        effectiveDate: '2026-01-01',
      })),
      memberPauses: [],
      referenceDate: '2026-03-31',
    });
    const fullTrackAwards = wrappedFullTrack!.groupAwards.filter(
      (a) => a.id === 'track_star'
    );
    expect(fullTrackAwards).toHaveLength(3);
    expect(fullTrackAwards[0].reason).toBe(
      'Shared a 3-way tie by staying on track for the entire year (90 consecutive days).'
    );

    // 3. Track Star non-full-year 3-way tie with equal fewest fluctuations (0 changes) broken to top 2 by finalGoalTarget
    const midMembers: Member[] = [
      { id: 'a', name: 'Ace', timeZone: 'UTC' },
      { id: 'k1', name: 'K1', timeZone: 'UTC' },
      { id: 'k2', name: 'K2', timeZone: 'UTC' },
      { id: 'k3', name: 'K3', timeZone: 'UTC' },
    ];
    const midLogs: GroupYearLog[] = [];
    for (let i = 0; i < 120; i++) {
      const utc = Date.UTC(2026, 0, 1 + i);
      const d = new Date(utc);
      const ds = d.toISOString().slice(0, 10);
      midLogs.push({ memberId: 'a', logDate: ds, status: 'worked_out' }); // Most Ripped
      // Goals start Feb 1 (so longestOnTrackRun = 89 < nonPausedDays 120 -> NOT full year).
      // Train Jan 1..23 (max break 8d < 10 so Best Comeback stays inactive, ahead of 110/90/70 goals on Feb 1) + 7/1 alternating weeks in Feb..Apr
      const calWeekIdx = Math.floor((utc - Date.UTC(2026, 0, 4)) / (7 * 86400000));
      const shouldTrain =
        i < 23 || (i >= 31 && (calWeekIdx % 2 === 0 || d.getUTCDay() === 3));
      if (shouldTrain) {
        for (const id of ['k1', 'k2', 'k3']) {
          midLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
        }
      }
    }
    const wrappedMidTrack = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'k1',
      members: midMembers,
      yearLogs: midLogs,
      memberGoals: [
        { memberId: 'k1', goal: { type: 'days', value: 110 }, changeCount: 0 },
        { memberId: 'k2', goal: { type: 'days', value: 90 }, changeCount: 0 },
        { memberId: 'k3', goal: { type: 'days', value: 70 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'k1', oldGoal: null, newGoal: { type: 'days', value: 110 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
        { memberId: 'k2', oldGoal: null, newGoal: { type: 'days', value: 90 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
        { memberId: 'k3', oldGoal: null, newGoal: { type: 'days', value: 70 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-04-30',
    });
    const trackWinners = wrappedMidTrack!.groupAwards
      .filter((a) => a.id === 'track_star')
      .map((a) => a.memberId)
      .sort();
    // 110 vs 90 vs 70 -> k2 is distant from k1 (>5%) and equidistant from k3, so solo #1 (k1) wins alone
    expect(trackWinners).toEqual(['k1']);

    // When k2 is within 5% of k1 (107 vs 110) and k3 is distant (70), k1 & k2 co-win
    const wrappedCloseTrack = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'k1',
      members: midMembers,
      yearLogs: midLogs,
      memberGoals: [
        { memberId: 'k1', goal: { type: 'days', value: 110 }, changeCount: 0 },
        { memberId: 'k2', goal: { type: 'days', value: 107 }, changeCount: 0 },
        { memberId: 'k3', goal: { type: 'days', value: 70 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'k1', oldGoal: null, newGoal: { type: 'days', value: 110 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
        { memberId: 'k2', oldGoal: null, newGoal: { type: 'days', value: 107 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
        { memberId: 'k3', oldGoal: null, newGoal: { type: 'days', value: 70 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-04-30',
    });
    expect(
      wrappedCloseTrack!.groupAwards
        .filter((a) => a.id === 'track_star')
        .map((a) => a.memberId)
        .sort()
    ).toEqual(['k1', 'k2']);

    // 4. Most Consistent 4-way tie on weeklyStdDev -> distant #2 loses to solo #1 (60 vs 48 vs 36)
    // and close #1/#2 far ahead of #3 co-win (100 vs 96 vs 48)
    const consMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'c1', name: 'C1', timeZone: 'UTC' },
      { id: 'c2', name: 'C2', timeZone: 'UTC' },
      { id: 'c3', name: 'C3', timeZone: 'UTC' },
      { id: 'c4', name: 'C4', timeZone: 'UTC' },
    ];
    const consLogs: GroupYearLog[] = [];
    // Reference 2026-02-28 (Sun..Sat full + partial weeks): let c1..c4 all have stdDev 0 across exact full weeks Jan 4..Feb 28 (8 exact Sun-Sat weeks!):
    // c1: 5/wk (40 workouts), c2: 4/wk (32 workouts), c3: 3/wk (24 workouts), c4: 2/wk -> wait: < 20? 3/wk is 24, so give Jan 4..Mar 28 (12 exact Sun-Sat weeks!):
    // c1: 5/wk (60), c2: 4/wk (48), c3: 3/wk (36), c4: 2/wk (24) — all have weeklyStdDev = 0.000!
    // Put ace at 7/wk from Jan 4..Mar 28 + Jan 1..3 = 87 workouts (wins Most Ripped; also overlaps to avoid solo differences, use Mon-Fri <= 5 so weekend < 40%)
    for (let i = 0; i < 87; i++) {
      const ds = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      consLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' });
    }
    // 12 exact Sun..Sat weeks from 2026-01-04 (Sun) to 2026-03-28 (Sat) = 84 days
    // Start logging rest on 2026-01-04 for c1..c4 so firstLogDate starts right at the first Sunday (no partial Jan 1-3 week!)
    for (let w = 0; w < 12; w++) {
      for (let d = 0; d < 7; d++) {
        const ds = new Date(Date.UTC(2026, 0, 4 + w * 7 + d)).toISOString().slice(0, 10);
        // Only count Mon(1)..Fri(5) for workouts so weekend share = 0%
        if (d === 0) {
          for (const id of ['c1', 'c2', 'c3', 'c4']) {
            consLogs.push({ memberId: id, logDate: ds, status: 'no_workout' });
          }
          continue;
        }
        if (d >= 1 && d <= 5) consLogs.push({ memberId: 'c1', logDate: ds, status: 'worked_out' });
        if (d >= 1 && d <= 4) consLogs.push({ memberId: 'c2', logDate: ds, status: 'worked_out' });
        if (d >= 1 && d <= 3) consLogs.push({ memberId: 'c3', logDate: ds, status: 'worked_out' });
        if (d >= 1 && d <= 2) consLogs.push({ memberId: 'c4', logDate: ds, status: 'worked_out' });
      }
    }
    const wrappedCons = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'c1',
      members: consMembers,
      yearLogs: consLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-03-28',
    });
    const consWinners = wrappedCons!.groupAwards
      .filter((a) => a.id === 'most_consistent')
      .map((a) => a.memberId)
      .sort();
    expect(consWinners).toEqual(['c1']);

    // Close Most Consistent pair (100 vs 96 with #3 at 48 -> c1 & c2 co-win)
    const consCloseMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'c1', name: 'C1', timeZone: 'UTC' },
      { id: 'c2', name: 'C2', timeZone: 'UTC' },
      { id: 'c3', name: 'C3', timeZone: 'UTC' },
    ];
    const consCloseLogs: GroupYearLog[] = [];
    // Jan 4..Jun 27 = 25 exact Sun..Sat weeks (175 days + Jan 1..3 = 178 days)
    for (let i = 0; i < 178; i++) {
      consCloseLogs.push({
        memberId: 'ace',
        logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }
    for (let w = 0; w < 25; w++) {
      for (let d = 0; d < 7; d++) {
        const ds = new Date(Date.UTC(2026, 0, 4 + w * 7 + d)).toISOString().slice(0, 10);
        if (d === 0) {
          consCloseLogs.push({ memberId: 'c1', logDate: ds, status: 'no_workout' });
          if (w >= 1) {
            consCloseLogs.push({ memberId: 'c2', logDate: ds, status: 'no_workout' });
            consCloseLogs.push({ memberId: 'c3', logDate: ds, status: 'no_workout' });
          }
          continue;
        }
        if (d >= 1 && d <= 4) consCloseLogs.push({ memberId: 'c1', logDate: ds, status: 'worked_out' }); // 100
        if (w >= 1 && d >= 1 && d <= 4) consCloseLogs.push({ memberId: 'c2', logDate: ds, status: 'worked_out' }); // 96
        if (w >= 1 && d >= 1 && d <= 2) consCloseLogs.push({ memberId: 'c3', logDate: ds, status: 'worked_out' }); // 48
      }
    }
    const wrappedConsClose = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'c1',
      members: consCloseMembers,
      yearLogs: consCloseLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-06-27',
    });
    expect(
      wrappedConsClose!.groupAwards
        .filter((a) => a.id === 'most_consistent')
        .map((a) => a.memberId)
        .sort()
    ).toEqual(['c1', 'c2']);
  });

  it('renames Comeback Master, breaks 3+ ties by nth secondary comeback, and ditches when no secondary qualifies', () => {
    const members: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'm1', name: 'CBM1', timeZone: 'UTC' },
      { id: 'm2', name: 'CBM2', timeZone: 'UTC' },
      { id: 'm3', name: 'CBM3', timeZone: 'UTC' },
    ];
    const logs: GroupYearLog[] = [];
    // ace: works out every day Jan 1..May 30 (150 days -> wins Most Ripped)
    for (let i = 0; i < 150; i++) {
      logs.push({
        memberId: 'ace',
        logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }
    // m1, m2, m3 all share:
    // - Jan 1..5 (5w), then 20-day break (Jan 6..25), then Jan 26..Feb 2 (8w) + alternating days Feb 4..26 (max gap 1d < 5d)
    //   -> primary longestBreakDays = 20, Jan 26..Feb 8 window = 11 workouts for ALL THREE
    // Secondary comeback differences (>= 5-day break required):
    // - m1 & m2: 5-day break Feb 27..Mar 3, then 6 workouts Mar 4..9 -> 2nd comeback = 6w (2-way tie!)
    // - m3: 4-day break Feb 27..Mar 2, then 6 workouts Mar 3..8 -> only 4d break (< 5d), disqualified!
    for (const id of ['m1', 'm2', 'm3']) {
      for (let d = 1; d <= 5; d++) {
        logs.push({ memberId: id, logDate: `2026-01-${String(d).padStart(2, '0')}`, status: 'worked_out' });
      }
      for (let d = 26; d <= 31; d++) {
        logs.push({ memberId: id, logDate: `2026-01-${String(d).padStart(2, '0')}`, status: 'worked_out' });
      }
      logs.push({ memberId: id, logDate: '2026-02-01', status: 'worked_out' });
      logs.push({ memberId: id, logDate: '2026-02-02', status: 'worked_out' });
      for (let d = 4; d <= 26; d += 2) {
        logs.push({ memberId: id, logDate: `2026-02-${String(d).padStart(2, '0')}`, status: 'worked_out' });
      }
      if (id === 'm1' || id === 'm2') {
        for (let d = 4; d <= 9; d++) {
          logs.push({ memberId: id, logDate: `2026-03-${String(d).padStart(2, '0')}`, status: 'worked_out' });
        }
      } else {
        for (let d = 3; d <= 8; d++) {
          logs.push({ memberId: id, logDate: `2026-03-${String(d).padStart(2, '0')}`, status: 'worked_out' });
        }
      }
    }

    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm1',
      members,
      yearLogs: logs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-05-30',
    });
    const cbAwards = wrapped!.groupAwards.filter((a) => a.title === 'Comeback Master');
    expect(cbAwards.map((a) => a.memberId).sort()).toEqual(['m1', 'm2']);
    expect(cbAwards[0].reason).toBe(
      'Won a 3-way tie by co-winning the tiebreaker for second-best comeback.'
    );

    // If none have a 2nd comeback -> Comeback Master is ditched!
    const logsNoSecond = logs.filter((l) => !l.logDate.startsWith('2026-03'));
    const wrappedDitched = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm1',
      members,
      yearLogs: logsNoSecond,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-05-30',
    });
    expect(
      wrappedDitched!.groupAwards.some((a) => a.title === 'Comeback Master')
    ).toBe(false);
  });

  it('resolves 3+ Goal Crusher ties with TB1 (mid/late lowering below H1 longest) and TB2 (30pp drop -> ditch if still 3+)', () => {
    const members: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'g1', name: 'SteadyEarlyCalibrator', timeZone: 'UTC' },
      { id: 'g2', name: 'SeptDropperA', timeZone: 'UTC' },
      { id: 'g3', name: 'SeptDropperB', timeZone: 'UTC' },
    ];
    // 2026-01-01..2026-10-31 (304 days): ace trains 280 days (Most Ripped, no goal).
    // g1 has 50% final goal -> 183 days target; g1 works 275 days? Wait: use exact ratios:
    // Give g1 100% of a 150-day goal -> 150*2 = 300? Better: exact goalRatio = 2.0 (200%) for all three!
    // g1: 50% (183 target -> 366? too big); use 20% (73 target -> 146 workouts -> 2.00) vs 10% (37 target -> 74 -> 2.00):
    // g1: Jan 1 70%, Jan 3 50%, Sep 1 50% (never lowered in H2) -> final 20% or 40%?
    // Wait: let g1 end at 40% (146 target, 219 workouts = 150.0%), g2 end at 30% (110 target, 165 workouts = 150.0%), g3 end at 20% (73 target? 110/73 = 150.68%):
    // To get EXACT 1.500 goalRatio with days goals (or exact multiples of 10):
    // Use `days` goals OR `percent` where percent values yield exact multiples!
    // E.g. 20% (Math.round(365*0.2)=73 -> 146 = 2.0), 40% (Math.round(365*0.4)=146 -> 292 = 2.0)! Both EXACT 2.000!!
    // And 10% -> Math.round(36.5) = 37; 60% -> Math.round(219) = 219; 20% = 73; 40% = 146; 80% -> Math.round(292)=292!
    // Check 365 * 0.2 = 73 -> 146 / 73 = 2.0! 365 * 0.4 = 146 -> 292 / 146 = 2.0!
    // Let's also check 1.5 ratio: 40% (146) -> 219 / 146 = 1.500; 20% (73) -> 109.5 (not integer), so use 1.0 + 1.5? Wait: 2.0 works cleanly with 20% (146w) and 40% (292w), AND wait: 40% vs 10%? 30% (110 -> 220 = 2.0), 60% (219 -> 219*1.5 nope);
    // Actually: use days goals in multiples of 10 (e.g., 100 days -> 150w = 1.5, 80 days -> 120w = 1.5, 60 days -> 90w = 1.5) -> normalized % on 365 days is 100/365=27.4%, 80/365=21.9%, etc., OR use `days` goal 200 -> 300w (54.8%) vs `days` goal 70 -> 105w (19.2%): 54.8 - 19.2 = 35.6pp >= 30pp!
    // Or `percent`: 20% (73 -> 146w = 2.00), 40% (146 -> 292w = 2.00), 20% (73 -> 146w = 2.00) where g1 kept 40%, g2 dropped 40%->20% in Sep, g3 dropped 40%->20% in Sep!
    const logs: GroupYearLog[] = [];
    for (let i = 0; i < 365; i++) {
      const ds = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      logs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' }); // Most Ripped (365/365)
      // Give g1 292 workouts (uneven: skip weeks 1,3,.. or train 292 days leaving stdDev > 1.5? Let's just give ace 365, and keep g1/g2/g3 breaking > 10? No, keep breaks <= 9 days and big week-to-week swing):
      // Wait: 292 out of 365 skips 73 days: skip ALL 7 days for 10 weeks = stdDev ~ 2.9 > 1.5! Keep breaks max 7 days -> 1 week on, wait 292 = train every week except 10 alternating breaks of 7 days? Max break 7 < 10 -> no Comeback Master! And 7 workouts one week, 0 the next -> stdDev > 2.5!
      if (i < 292) {
        // Put skips in first 73 days? No, split into nine 7-day rest blocks spread out + 10 more
        const block = Math.floor(i / 14);
        const pos = i % 14;
        if (!(block < 10 && pos >= 7)) {
          // Only skips 70 days out of first 140? Need exact 292 workouts for g1:
        }
      }
    }
    // Simple exact helper for count workouts with weeklyStdDev > 1.5 and no >= 10d break:
    // Skip days in 6-day blocks separated by 14-day workout blocks (guaranteed break = 6 < 10, weekly swing between 1 and 7 -> stdDev > 1.5!)
    const addExactWorkouts = (memberId: string, count: number) => {
      // Reserve 73 skip candidates: 11 blocks of 6 days + 7 days? Easier: train Jan 1..count? Wait: Jan 1..count leaves 365-count break at end with NO workout after -> 0 comeback! And weeklyStdDev across whole year is high (all 7s then all 0s -> stdDev > 3.0)!
      // Even better: add 2 workouts in Dec 25..26 so end break ends cleanly? No, 100-day break triggers Best Comeback!
      // Instead, train count-1 days ending on Dec 31?Wait: if you train days `365 - count .. 364`, then Jan 1..`365-count` has NO workout before it (not a comeback!), and stdDev > 2.0!
      // Note: starts tracking from firstLogDate! So log a 'no_workout' on 2026-01-01, Wait — then `365-count` is a break? NO, breaks are only between WORKED_OUT dates!
      // So if first worked_out is day 0 (`Jan 1`), then 9-day break (`i=1..9`), then train `i=10..`? Break is 9 < 10!
      // Build alternating 7-day/0-day blocks where breaks never exceed 7 days, and trim remaining exact count:
      const picks: number[] = [];
      for (let i = 0; i < 365 && picks.length < count; i++) {
        // Skip 5 consecutive days (pos 7..11) every 18 days until we reach 365-count skips!
        const skipsAllowed = 365 - count;
        const cyclePos = i % 14;
        const skipsSoFar = i - picks.length;
        if (cyclePos >= 7 && cyclePos < 13 && skipsSoFar < skipsAllowed) {
          continue; // 6-day break (< 10), week alternates 7 vs 1 -> stdDev > 1.5!
        }
        picks.push(i);
      }
      expect(picks).toHaveLength(count);
      for (const idx of picks) {
        logs.push({
          memberId,
          logDate: new Date(Date.UTC(2026, 0, 1 + idx)).toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    };
    addExactWorkouts('g1', 292); // 40% goal (146 target) -> ratio 2.00
    addExactWorkouts('g2', 146); // 20% goal (73 target) -> ratio 2.00
    addExactWorkouts('g3', 146); // 20% goal (73 target) -> ratio 2.00

    // Case A (TB1): g1 adjusted in Jan (70% Jan 1 -> 40% Jan 3, never dropped late -> survives TB1);
    // g2 and g3 both held 50% in H1 and lowered to 20% in September -> disqualified by TB1 -> g1 wins!
    const wrappedTb1 = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'g1',
      members,
      yearLogs: logs,
      memberGoals: [
        { memberId: 'g1', goal: { type: 'percent', value: 40 }, changeCount: 1 },
        { memberId: 'g2', goal: { type: 'percent', value: 20 }, changeCount: 1 },
        { memberId: 'g3', goal: { type: 'percent', value: 20 }, changeCount: 1 },
      ],
      goalHistory: [
        { memberId: 'g1', oldGoal: null, newGoal: { type: 'percent', value: 70 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g1', oldGoal: { type: 'percent', value: 70 }, newGoal: { type: 'percent', value: 40 }, changedAt: '2026-01-03T00:00:00Z', effectiveDate: '2026-01-03' },
        { memberId: 'g2', oldGoal: null, newGoal: { type: 'percent', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g2', oldGoal: { type: 'percent', value: 50 }, newGoal: { type: 'percent', value: 20 }, changedAt: '2026-09-01T00:00:00Z', effectiveDate: '2026-09-01' },
        { memberId: 'g3', oldGoal: null, newGoal: { type: 'percent', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g3', oldGoal: { type: 'percent', value: 50 }, newGoal: { type: 'percent', value: 20 }, changedAt: '2026-09-01T00:00:00Z', effectiveDate: '2026-09-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    expect(
      wrappedTb1!.groupAwards
        .filter((a) => a.id === 'goal_crusher')
        .map((a) => a.memberId)
    ).toEqual(['g1']);

    // Case A2 (TB1 July 1 boundary): g1 lowering on Jun 15 (still inside H1) is NOT penalized as a second-half drop
    const wrappedTb1JuneCalibration = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'g1',
      members,
      yearLogs: logs,
      memberGoals: [
        { memberId: 'g1', goal: { type: 'percent', value: 40 }, changeCount: 1 },
        { memberId: 'g2', goal: { type: 'percent', value: 20 }, changeCount: 1 },
        { memberId: 'g3', goal: { type: 'percent', value: 20 }, changeCount: 1 },
      ],
      goalHistory: [
        { memberId: 'g1', oldGoal: null, newGoal: { type: 'percent', value: 70 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g1', oldGoal: { type: 'percent', value: 70 }, newGoal: { type: 'percent', value: 40 }, changedAt: '2026-06-15T00:00:00Z', effectiveDate: '2026-06-15' },
        { memberId: 'g2', oldGoal: null, newGoal: { type: 'percent', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g2', oldGoal: { type: 'percent', value: 50 }, newGoal: { type: 'percent', value: 20 }, changedAt: '2026-09-01T00:00:00Z', effectiveDate: '2026-09-01' },
        { memberId: 'g3', oldGoal: null, newGoal: { type: 'percent', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g3', oldGoal: { type: 'percent', value: 50 }, newGoal: { type: 'percent', value: 20 }, changedAt: '2026-09-01T00:00:00Z', effectiveDate: '2026-09-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    expect(
      wrappedTb1JuneCalibration!.groupAwards
        .filter((a) => a.id === 'goal_crusher')
        .map((a) => a.memberId)
    ).toEqual(['g1']);

    // Case B (TB1 disqualifies all -> skips straight to TB2; 40% vs 20% is < 30pp so all 3 stay -> ditches):
    const wrappedTb1AllDitched = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'g1',
      members,
      yearLogs: logs,
      memberGoals: [
        { memberId: 'g1', goal: { type: 'percent', value: 40 }, changeCount: 1 },
        { memberId: 'g2', goal: { type: 'percent', value: 20 }, changeCount: 1 },
        { memberId: 'g3', goal: { type: 'percent', value: 20 }, changeCount: 1 },
      ],
      goalHistory: [
        { memberId: 'g1', oldGoal: null, newGoal: { type: 'percent', value: 70 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g1', oldGoal: { type: 'percent', value: 70 }, newGoal: { type: 'percent', value: 40 }, changedAt: '2026-09-01T00:00:00Z', effectiveDate: '2026-09-01' },
        { memberId: 'g2', oldGoal: null, newGoal: { type: 'percent', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g2', oldGoal: { type: 'percent', value: 50 }, newGoal: { type: 'percent', value: 20 }, changedAt: '2026-09-01T00:00:00Z', effectiveDate: '2026-09-01' },
        { memberId: 'g3', oldGoal: null, newGoal: { type: 'percent', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g3', oldGoal: { type: 'percent', value: 50 }, newGoal: { type: 'percent', value: 20 }, changedAt: '2026-09-01T00:00:00Z', effectiveDate: '2026-09-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    expect(
      wrappedTb1AllDitched!.groupAwards.some((a) => a.id === 'goal_crusher')
    ).toBe(false);

    // Case C (TB2: all 3 steady, g1 at 50% (target 183, 275w = 150.27% -> wait make exact 1.500? Use 40% (146 -> 292w = 2.0) vs 10% (37? no, 10% = 37 -> 74/37=2.0! 40 - 10 = 30pp >= 30pp!)):
    const logsTb2: GroupYearLog[] = [];
    for (let i = 0; i < 365; i++) {
      logsTb2.push({
        memberId: 'ace',
        logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }
    const pushSkips = (memberId: string, count: number) => {
      const picks: number[] = [];
      for (let i = 0; i < 365 && picks.length < count; i++) {
        const skipsAllowed = 365 - count;
        const cyclePos = i % 14;
        const skipsSoFar = i - picks.length;
        if (cyclePos >= 7 && cyclePos < 13 && skipsSoFar < skipsAllowed) continue;
        picks.push(i);
      }
      for (const idx of picks) {
        logsTb2.push({
          memberId,
          logDate: new Date(Date.UTC(2026, 0, 1 + idx)).toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    };
    pushSkips('g1', 292); // 40% (146) -> 2.00
    pushSkips('g2', 74);  // 10% (37) -> 2.00 (40 - 10 = 30pp -> disqualified!)
    pushSkips('g3', 74);  // 10% (37) -> 2.00 (40 - 10 = 30pp -> disqualified!)
    const wrappedTb2 = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'g1',
      members,
      yearLogs: logsTb2,
      memberGoals: [
        { memberId: 'g1', goal: { type: 'percent', value: 40 }, changeCount: 0 },
        { memberId: 'g2', goal: { type: 'percent', value: 10 }, changeCount: 0 },
        { memberId: 'g3', goal: { type: 'percent', value: 10 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'g1', oldGoal: null, newGoal: { type: 'percent', value: 40 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g2', oldGoal: null, newGoal: { type: 'percent', value: 10 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'g3', oldGoal: null, newGoal: { type: 'percent', value: 10 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    expect(
      wrappedTb2!.groupAwards
        .filter((a) => a.id === 'goal_crusher')
        .map((a) => a.memberId)
    ).toEqual(['g1']);
    expect(
      wrappedTb2!.groupAwards.find((a) => a.memberId === 'g1')?.reason
    ).toBe('Won a tie by having the bigger goal.');
  });

  it('breaks 3+ Weekend Champion ties by most weekend sessions (with tie acknowledgment) and ditches if still 3+ tied', () => {
    const members: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'w1', name: 'W1', timeZone: 'UTC' },
      { id: 'w2', name: 'W2', timeZone: 'UTC' },
      { id: 'w3', name: 'W3', timeZone: 'UTC' },
    ];
    const logs: GroupYearLog[] = [];
    // ace: trains every Mon-Fri across Jan..Oct (~217 weekday workouts -> wins Most Ripped with 0% weekend)
    for (let i = 0; i < 304; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      if (dow >= 1 && dow <= 5) {
        logs.push({ memberId: 'ace', logDate: d.toISOString().slice(0, 10), status: 'worked_out' });
      }
    }
    // w1, w2, w3 all have 100% weekend share (only Saturdays & Sundays):
    // w1: 36 weekend sessions (Jan..May), w2: 36 weekend sessions (Jan..May), w3: 24 weekend sessions (Jan..Mar)
    const saturdaysAndSundays: string[] = [];
    for (let i = 0; i < 304; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      if (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
        saturdaysAndSundays.push(d.toISOString().slice(0, 10));
      }
    }
    // Also set uneven counts: skip pairs of weekends for w1/w2 so weeklyStdDev > 1.5 (cannot win Most Consistent)
    //Wait: if 100% Sat+Sun max 2 per week, weeklyStdDev of [2, 2, ..., 0, 0] over 43 weeks is ~0.95 <= 1.5!
    // To keep weeklyStdDev > 1.5 for 100%-weekend members? Impossible if week only has 2 weekend days (0..2 per week -> max stdDev <= 1.0!).
    // Wait!! Good insight: give w1, w2, w3 a steady 50% weekend share (2 Sat/Sun + 2 Tue/Wed some weeks, or train 4 workouts some weeks & 0 other weeks -> [4,0,4,0] stdDev=2.0 > 1.5, OR add 1 member m5 with steady weeklyStdDev = 0 to absorb Most Consistent)!
    const logsWithConsistent: GroupYearLog[] = [...logs];
    const extraMember: Member = { id: 'cons', name: 'Consistent', timeZone: 'UTC' };
    // cons: steady 2x/week Mon + Wed across Jan..Oct (~87 workouts, weeklyStdDev = 0 -> wins Most Consistent)
    for (let i = 0; i < 304; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      if (d.getUTCDay() === 1 || d.getUTCDay() === 3) {
        logsWithConsistent.push({ memberId: 'cons', logDate: d.toISOString().slice(0, 10), status: 'worked_out' });
      }
    }
    // w1 (36 weekend), w2 (36 weekend), w3 (24 weekend), all exact 100% weekend share, no 10d+ comeback after break:
    // Give w3 an early break? No, take first 24 consecutive weekends for w3 (max break 5d < 10d), first 36 for w1 & w2 (max break 5d < 10d)!
    for (let k = 0; k < 36; k++) {
      logsWithConsistent.push({ memberId: 'w1', logDate: saturdaysAndSundays[k], status: 'worked_out' });
      logsWithConsistent.push({ memberId: 'w2', logDate: saturdaysAndSundays[k], status: 'worked_out' });
      if (k < 24) {
        logsWithConsistent.push({ memberId: 'w3', logDate: saturdaysAndSundays[k], status: 'worked_out' });
      }
    }
    const wrappedWknd = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'w1',
      members: [...members, extraMember],
      yearLogs: logsWithConsistent,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-10-31',
    });
    const wkndWinners = wrappedWknd!.groupAwards.filter(
      (a) => a.id === 'weekend_champion'
    );
    expect(wkndWinners.map((a) => a.memberId).sort()).toEqual(['w1', 'w2']);
    expect(wkndWinners[0].reason).toBe(
      'Won a 3-way tie by co-winning the tiebreaker for most weekend workouts.'
    );

    // If all 3 also tie at 36 weekend sessions -> ditches Weekend Champion!
    const logsAll36 = [...logsWithConsistent];
    for (let k = 24; k < 36; k++) {
      logsAll36.push({ memberId: 'w3', logDate: saturdaysAndSundays[k], status: 'worked_out' });
    }
    const wrappedWkndDitch = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'w1',
      members: [...members, extraMember],
      yearLogs: logsAll36,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-10-31',
    });
    expect(
      wrappedWkndDitch!.groupAwards.some((a) => a.id === 'weekend_champion')
    ).toBe(false);
  });

  it('breaks 3+ ties on On the Rise (H2 rate), Solo Adventurer (solo share), Favorite Bestie (shared days), and Real-Time Regular (rest-day rate)', () => {
    // 1. On the Rise 3-way tie at exact delta (+20/181? Use exact equal day counts: H1 181d, H2 184d; with 4 paused days in H2? Even simpler: identical H1->H2 jump via pausing/firstLogDate:
    // Give o1, o2, o3 firstLogDate 2026-06-01 (H1 = 30 days, Jun 1..30; H2 = 184 days? No, to make H1 & H2 identical day counts (e.g. start Apr 1: Apr..Jun = 91d, Jul..Sep = 92d? Wait: Jul..Sep + Oct 1 = 93d; start May 2: May 2..Jun 30 = 60d, referenceDate 2026-08-29: Jul 1..Aug 29 = 60d!!):
    // H1 = 60 days, H2 = 60 days!
    // o1: 30/60 (50%) -> 45/60 (75%), delta = +25% exact! H2 = 75% (highest!)
    // o2: 12/60 (20%) -> 27/60 (45%), delta = +25% exact! H2 = 45%
    // o3: 6/60 (10%)  -> 21/60 (35%), delta = +25% exact! H2 = 35%
    const riseMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'o1', name: 'O1', timeZone: 'UTC' },
      { id: 'o2', name: 'O2', timeZone: 'UTC' },
      { id: 'o3', name: 'O3', timeZone: 'UTC' },
    ];
    const riseLogs: GroupYearLog[] = [];
    // ace: trains all 120 days from May 2..Aug 29 (120/120 -> wins Most Ripped)
    for (let i = 0; i < 120; i++) {
      const ds = new Date(Date.UTC(2026, 4, 2 + i)).toISOString().slice(0, 10);
      riseLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' });
    }
    const pushRiseWorkouts = (id: string, h1Count: number, h2Count: number) => {
      // Log rest on day 0 (May 2) so tracking starts on May 2 (60 H1 days, 60 H2 days)
      riseLogs.push({ memberId: id, logDate: '2026-05-02', status: 'no_workout' });
      // Pack H1 workouts toward end of Jun (May..Jun days 60-h1Count..59) and H2 workouts in alternating clusters so stdDev > 1.5 and break < 10?
      // Wait: if h1=6 & break > 10 -> triggers Comeback Master! Keep Comeback disabled by adding a separate 10d+ comeback champion OR avoid 10+ breaks by spacing every <=8 days, OR make stdDev irrelevant by keeping weeklyStdDev > 1.5 and max break <= 9 days!
      // With 6 workouts in 60 days spaced at [9, 18, 27, 36, 45, 54], max gap is 8 days (< 10)!
      // Actually space evenly across 60 days using Math.floor(k * 60 / count): for 6 in 60 -> step 10 -> break = 9 days (< 10!)! For >= 10 workouts -> step <= 6 -> break <= 5 (< 10)!
      // Wait: even spacing gives low weeklyStdDev <= 1.5 -> would win Most Consistent!
      // Add one 'cons' member with 2/week exact (stdDev = 0) so Most Consistent is already taken cleanly!
      for (let k = 0; k < h1Count; k++) {
        const idx = Math.floor((k * 59) / h1Count) + 1;
        const ds = new Date(Date.UTC(2026, 4, 2 + idx)).toISOString().slice(0, 10);
        riseLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
      }
      for (let k = 0; k < h2Count; k++) {
        const idx = 60 + Math.floor((k * 60) / h2Count);
        const ds = new Date(Date.UTC(2026, 4, 2 + idx)).toISOString().slice(0, 10);
        riseLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
      }
    };
    const consMember: Member = { id: 'cons', name: 'Cons', timeZone: 'UTC' };
    // cons: steady Mon + Wed across full May 3..Aug 29 (17 exact Sun-Sat weeks, stdDev = 0)
    for (let i = 0; i < 120; i++) {
      const d = new Date(Date.UTC(2026, 4, 2 + i));
      if (d.getUTCDay() === 1 || d.getUTCDay() === 3) {
        riseLogs.push({ memberId: 'cons', logDate: d.toISOString().slice(0, 10), status: 'worked_out' });
      }
    }
    pushRiseWorkouts('o1', 30, 45);
    pushRiseWorkouts('o2', 12, 27);
    pushRiseWorkouts('o3', 6, 21);
    const wrappedRise = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'o1',
      members: [...riseMembers, consMember],
      yearLogs: riseLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-08-29',
    });
    const riseWinner = wrappedRise!.groupAwards.find((a) => a.id === 'on_the_rise');
    expect(riseWinner?.memberId).toBe('o1');
    expect(riseWinner?.reason).toBe(
      'Won a tie by having the higher workout rate in the second half of the year.'
    );

    // 2. Solo Adventurer 3-way tie broken by highest solo share (soloMissions / totalWorkouts)
    const soloMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'cons', name: 'Cons', timeZone: 'UTC' },
      { id: 's1', name: 'HighShareSolo', timeZone: 'UTC' },
      { id: 's2', name: 'MidShareSolo', timeZone: 'UTC' },
      { id: 's3', name: 'LowShareSolo', timeZone: 'UTC' },
    ];
    const sLogsFinal: GroupYearLog[] = [];
    // Jan 4 (Sun) .. May 23 (Sat) = 20 exact Sun-Sat weeks (days 3..142)
    // ace: Mon-Thu (80w -> Most Ripped, 0 solo because overlaps cons Tue/Thu and s1/s2/s3 Mon/Wed)
    // cons: Tue + Thu exact across all 20 weeks (stdDev = 0.000 -> Most Consistent)
    for (let i = 3; i <= 142; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      const ds = d.toISOString().slice(0, 10);
      if (dow >= 1 && dow <= 4) sLogsFinal.push({ memberId: 'ace', logDate: ds, status: 'worked_out' });
      if (dow === 2 || dow === 4) sLogsFinal.push({ memberId: 'cons', logDate: ds, status: 'worked_out' });
    }
    const weeks20 = Array.from({ length: 20 }, (_, w) => w);
    for (const w of weeks20) {
      const mon = new Date(Date.UTC(2026, 0, 5 + w * 7)).toISOString().slice(0, 10);
      const tue = new Date(Date.UTC(2026, 0, 6 + w * 7)).toISOString().slice(0, 10);
      const wed = new Date(Date.UTC(2026, 0, 7 + w * 7)).toISOString().slice(0, 10);
      const fri = new Date(Date.UTC(2026, 0, 9 + w * 7)).toISOString().slice(0, 10);
      const sat = new Date(Date.UTC(2026, 0, 10 + w * 7)).toISOString().slice(0, 10);
      sLogsFinal.push({ memberId: 's1', logDate: mon, status: 'worked_out' });
      sLogsFinal.push({ memberId: 's2', logDate: mon, status: 'worked_out' });
      sLogsFinal.push({ memberId: 's2', logDate: tue, status: 'worked_out' });
      sLogsFinal.push({ memberId: 's3', logDate: mon, status: 'worked_out' });
      sLogsFinal.push({ memberId: 's3', logDate: tue, status: 'worked_out' });
      sLogsFinal.push({ memberId: 's3', logDate: wed, status: 'worked_out' });
      if (w < 16 && w % 2 === 0) sLogsFinal.push({ memberId: 's1', logDate: fri, status: 'worked_out' });
      if (w < 16 && w % 2 === 1) sLogsFinal.push({ memberId: 's2', logDate: fri, status: 'worked_out' });
      if (w < 8) sLogsFinal.push({ memberId: 's3', logDate: sat, status: 'worked_out' });
    }
    const wrappedSolo = computeYearWrapped({
      year: 2026,
      signedInMemberId: 's1',
      members: soloMembers,
      yearLogs: sLogsFinal,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-05-23',
    });
    const soloWinner = wrappedSolo!.groupAwards.find((a) => a.id === 'solo_adventurer');
    expect(soloWinner?.memberId).toBe('s1');
    expect(soloWinner?.reason).toBe(
      'Won a tie by having the highest share of solo workouts.'
    );

    // 3. Favorite Bestie 3-way tie broken by most shared workout days with pickers
    // 10 members: ace (Most Ripped), b1/b2/b3 tied at 3 bestie picks each:
    // Give each picker (p1..p3 -> b1, p4..p6 -> b2, p7..p9 -> b3) high schedule match with their chosen target,
    // where p1..p3 share 25 days each with b1 (75 total shared), while p4..p9 share 20 days each with b2/b3 (60 total shared)!
    const bestieMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'b1', name: 'TopSharedBestie', timeZone: 'UTC' },
      { id: 'b2', name: 'MidBestieA', timeZone: 'UTC' },
      { id: 'b3', name: 'MidBestieB', timeZone: 'UTC' },
      { id: 'p1', name: 'P1', timeZone: 'UTC' },
      { id: 'p2', name: 'P2', timeZone: 'UTC' },
      { id: 'p3', name: 'P3', timeZone: 'UTC' },
      { id: 'p4', name: 'P4', timeZone: 'UTC' },
      { id: 'p5', name: 'P5', timeZone: 'UTC' },
      { id: 'p6', name: 'P6', timeZone: 'UTC' },
      { id: 'p7', name: 'P7', timeZone: 'UTC' },
      { id: 'p8', name: 'P8', timeZone: 'UTC' },
      { id: 'p9', name: 'P9', timeZone: 'UTC' },
    ];
    const bestieLogs: GroupYearLog[] = [];
    // Reference 2026-06-30 (181 days):
    // ace trains days 0..179 (180w -> Most Ripped)
    for (let i = 0; i < 180; i++) {
      bestieLogs.push({ memberId: 'ace', logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), status: 'worked_out' });
    }
    // b1 + p1..p3 train identical days 0..24 (25 days -> phi = 1.0, 25 shared each = 75 total!)
    // b2 + p4..p6 train identical days 60..79 (20 days -> phi = 1.0, 20 shared each = 60 total!)
    // b3 + p7..p9 train identical days 120..139 (20 days -> phi = 1.0, 20 shared each = 60 total!)
    // Note: Keep b1..b3's workouts uneven / disjoint so neither wins Most Consistent nor steals Comeback Master (add 1 anchor workout near start/end? Only b1/b2/b3 in distinct blocks: days 0..24 has 0 break, days 60..79 has NO workout before day 60 so 0 comeback!)
    //Wait: p1..p3 would pick b1 (phi=1.0), while b1 might pick p1 (1 pick), p2/p3 pick b1 -> b1 gets 3 picks!
    // What about Most Consistent? All of b1/b2/b3 have big stdDev (> 1.5 since 3-4 weeks of 7d and 22 weeks of 0d -> stdDev > 2.2!).
    for (let i = 0; i < 25; i++) {
      const ds = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      for (const id of ['b1', 'p1', 'p2', 'p3']) bestieLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
    }
    for (let i = 60; i < 80; i++) {
      const ds = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      for (const id of ['b2', 'p4', 'p5', 'p6']) bestieLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
    }
    for (let i = 120; i < 140; i++) {
      const ds = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      for (const id of ['b3', 'p7', 'p8', 'p9']) bestieLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
    }
    const wrappedBestie = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'b1',
      members: bestieMembers,
      yearLogs: bestieLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-06-30',
    });
    const bestieWinner = wrappedBestie!.groupAwards.find((a) => a.id === 'favorite_bestie');
    expect(bestieWinner?.memberId).toBe('b1');
    expect(bestieWinner?.reason).toBe(
      'Won a tie by sharing more workout days with their matches.'
    );

    // 4. Real-Time Regular 3-way tie broken to top 2 by rest-day same-day logging rate
    const rtMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'cons', name: 'Cons', timeZone: 'UTC' },
      { id: 't1', name: 'RestLoggerHigh', timeZone: 'UTC' },
      { id: 't2', name: 'RestLoggerMid', timeZone: 'UTC' },
      { id: 't3', name: 'RestLoggerLow', timeZone: 'UTC' },
    ];
    const rtLogs: GroupYearLog[] = [];
    // ace: Mon..Fri across 140 days (100w -> Most Ripped, 0 same-day)
    // cons: Mon + Wed across Jan 4..May 20 (stdDev 0 -> Most Consistent, 0 same-day)
    for (let i = 0; i < 140; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      const ds = d.toISOString().slice(0, 10);
      if (dow >= 1 && dow <= 5) rtLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out', loggedSameDay: false });
      if (i >= 3 && i <= 136 && (dow === 1 || dow === 3)) rtLogs.push({ memberId: 'cons', logDate: ds, status: 'worked_out', loggedSameDay: false });
    }
    // t1, t2, t3 all train same 25 shared weekdays (`Mon`+`Tue` across 13 weeks, shared with ace -> 0 solo, 0% weekend)
    // plus 10 rest days (`no_workout`):
    // - Total sameDayLogs = 20 for ALL THREE (t1, t2, t3 tie at 20!):
    //   - t1: 10 same-day workouts + 10/10 same-day rest (100% rest rate)
    //   - t2: 12 same-day workouts + 8/10 same-day rest  (80% rest rate)
    //   - t3: 18 same-day workouts + 2/10 same-day rest  (20% rest rate)
    const trainDates: string[] = [];
    const restDates: string[] = [];
    for (let w = 0; w < 13 && trainDates.length < 25; w++) {
      trainDates.push(new Date(Date.UTC(2026, 0, 5 + w * 7)).toISOString().slice(0, 10));
      if (trainDates.length < 25) {
        trainDates.push(new Date(Date.UTC(2026, 0, 6 + w * 7)).toISOString().slice(0, 10));
      }
      if (w < 10) {
        restDates.push(new Date(Date.UTC(2026, 0, 8 + w * 7)).toISOString().slice(0, 10));
      }
    }
    const seedRt = (id: string, workoutSameCount: number, restSameCount: number) => {
      trainDates.forEach((ds, idx) =>
        rtLogs.push({ memberId: id, logDate: ds, status: 'worked_out', loggedSameDay: idx < workoutSameCount })
      );
      restDates.forEach((ds, idx) =>
        rtLogs.push({ memberId: id, logDate: ds, status: 'no_workout', loggedSameDay: idx < restSameCount })
      );
    };
    seedRt('t1', 10, 10);
    seedRt('t2', 12, 8);
    seedRt('t3', 18, 2);

    const wrappedRt = computeYearWrapped({
      year: 2026,
      signedInMemberId: 't1',
      members: rtMembers,
      yearLogs: rtLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-05-20',
    });
    const rtWinners = wrappedRt!.groupAwards.filter(
      (a) => a.id === 'real_time_regular'
    );
    // 100% vs 80% is outside the 5pp close band -> solo #1 wins cleanly
    expect(rtWinners.map((a) => a.memberId)).toEqual(['t1']);
    expect(rtWinners[0].reason).toBe(
      'Won a tie by being the more consistent logger specifically on rest-days.'
    );

    // Close-margin check on Real-Time Regular:
    // - #1 = 100% (25/25), #2 = 96% (24/25), #3 = 20% (5/25) -> t1 & t2 co-win (within 5pp & separated from t3)
    // - #1 = 100% (25/25), #2 = 96% (24/25), #3 = 92% (23/25) -> t2 is equidistant from t1 & t3 -> t1 wins alone
    const rtCloseLogs: GroupYearLog[] = [];
    for (let i = 0; i < 190; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      const ds = d.toISOString().slice(0, 10);
      if (dow >= 1 && dow <= 5) rtCloseLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out', loggedSameDay: false });
      if (i >= 3 && i <= 184 && (dow === 1 || dow === 3)) rtCloseLogs.push({ memberId: 'cons', logDate: ds, status: 'worked_out', loggedSameDay: false });
    }
    const train25: string[] = [];
    const rest25: string[] = [];
    for (let w = 0; w < 5; w++) {
      for (const dow of [1, 2, 3, 4, 5]) {
        train25.push(new Date(Date.UTC(2026, 0, 4 + w * 7 + dow)).toISOString().slice(0, 10));
      }
    }
    for (let w = 0; w < 25; w++) {
      rest25.push(new Date(Date.UTC(2026, 0, 4 + w * 7 + 6)).toISOString().slice(0, 10));
    }
    const seedCloseRt = (id: string, restSame: number, workoutSame: number, targetLogs: GroupYearLog[]) => {
      train25.forEach((ds, idx) =>
        targetLogs.push({ memberId: id, logDate: ds, status: 'worked_out', loggedSameDay: idx < workoutSame })
      );
      rest25.forEach((ds, idx) =>
        targetLogs.push({ memberId: id, logDate: ds, status: 'no_workout', loggedSameDay: idx < restSame })
      );
    };
    const logsCoWin = [...rtCloseLogs];
    seedCloseRt('t1', 25, 0, logsCoWin); // 25 total, 100% rest
    seedCloseRt('t2', 24, 1, logsCoWin); // 25 total, 96% rest
    seedCloseRt('t3', 5, 20, logsCoWin); // 25 total, 20% rest
    const wrappedRtCoWin = computeYearWrapped({
      year: 2026,
      signedInMemberId: 't1',
      members: rtMembers,
      yearLogs: logsCoWin,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-07-04',
    });
    expect(
      wrappedRtCoWin!.groupAwards
        .filter((a) => a.id === 'real_time_regular')
        .map((a) => a.memberId)
        .sort()
    ).toEqual(['t1', 't2']);

    const logsTightCluster = [...rtCloseLogs];
    seedCloseRt('t1', 25, 0, logsTightCluster); // 100%
    seedCloseRt('t2', 24, 1, logsTightCluster); // 96%
    seedCloseRt('t3', 23, 2, logsTightCluster); // 92% -> gap23 === gap12
    const wrappedRtCluster = computeYearWrapped({
      year: 2026,
      signedInMemberId: 't1',
      members: rtMembers,
      yearLogs: logsTightCluster,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-07-04',
    });
    expect(
      wrappedRtCluster!.groupAwards
        .filter((a) => a.id === 'real_time_regular')
        .map((a) => a.memberId)
    ).toEqual(['t1']);
  });

  it('breaks 3+ Master Plan Keeper ties by most kept planned days (allowing 2-way rate ties and ditching if 3+ tie on kept days)', () => {
    const members: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'cons', name: 'Cons', timeZone: 'UTC' },
      { id: 'p1', name: 'PlanHighVolume', timeZone: 'UTC' },
      { id: 'p2', name: 'PlanLowA', timeZone: 'UTC' },
      { id: 'p3', name: 'PlanLowB', timeZone: 'UTC' },
    ];
    const logs: GroupYearLog[] = [];
    const plans: Plan[] = [];
    for (let i = 3; i <= 142; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      const ds = d.toISOString().slice(0, 10);
      if (dow >= 1 && dow <= 5) logs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' }); // Mon..Fri -> 100w Most Ripped
      if (dow === 2 || dow === 4) logs.push({ memberId: 'cons', logDate: ds, status: 'worked_out' }); // Tue + Thu exact -> Most Consistent
    }
    // p1: [5,1,5,1,...] workouts/wk (stdDev = 2.0 > 1.5), plans 40 days and completes 40/40 (100%, 40 kept)
    // p2 & p3: log 20 Mon + 10 Tue (uneven: [2,2,...,1,1] stdDev = 0.5? Keep p2 & p3 stdDev > 1.5 too: 4w on [Mon..Fri]=5 in w<8 & [Mon]=1 in w>=8! Wait: stdDev([5,5..1,1])=1.96 > 1.5!):
    for (let w = 0; w < 20; w++) {
      const daysOfWeek = [1, 2, 3, 4, 5].map((dowOffset) =>
        new Date(Date.UTC(2026, 0, 4 + w * 7 + dowOffset)).toISOString().slice(0, 10)
      );
      if (w % 2 === 0) {
        for (const ds of daysOfWeek) {
          logs.push({ memberId: 'p1', logDate: ds, status: 'worked_out' });
          plans.push({ memberId: 'p1', date: ds, text: 'Lift', updatedAt: `${ds}T00:00:00Z` });
        }
      } else {
        logs.push({ memberId: 'p1', logDate: daysOfWeek[2], status: 'worked_out' });
      }

      if (w < 8) {
        for (const ds of daysOfWeek) {
          logs.push({ memberId: 'p2', logDate: ds, status: 'worked_out' });
          logs.push({ memberId: 'p3', logDate: ds, status: 'worked_out' });
        }
      } else {
        logs.push({ memberId: 'p2', logDate: daysOfWeek[0], status: 'worked_out' });
        logs.push({ memberId: 'p3', logDate: daysOfWeek[0], status: 'worked_out' });
      }
      // p2 & p3 plan 20 Mondays (1 per week across all 20 weeks, keeping 20/20 = 100%)
      plans.push({ memberId: 'p2', date: daysOfWeek[0], text: 'Lift', updatedAt: `${daysOfWeek[0]}T00:00:00Z` });
      plans.push({ memberId: 'p3', date: daysOfWeek[0], text: 'Lift', updatedAt: `${daysOfWeek[0]}T00:00:00Z` });
    }
    const wrappedPlanTb = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'p1',
      members,
      yearLogs: logs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      plans,
      referenceDate: '2026-05-23',
    });
    const planWinners = wrappedPlanTb!.groupAwards.filter(
      (a) => a.id === 'master_plan_keeper'
    );
    expect(planWinners.map((a) => a.memberId)).toEqual(['p1']);
    expect(planWinners[0].reason).toBe(
      'Won a tie by keeping the most planned workouts.'
    );
  });

  it('breaks 3+ Master Plan Keeper kept-days ties by distinct calendar weeks with a kept plan, and ditches if still 3+ tied', () => {
    const members: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'cons', name: 'Cons', timeZone: 'UTC' },
      { id: 'steady', name: 'SteadyPlanner', timeZone: 'UTC' },
      { id: 'burstA', name: 'BurstPlannerA', timeZone: 'UTC' },
      { id: 'burstB', name: 'BurstPlannerB', timeZone: 'UTC' },
    ];
    const logs: GroupYearLog[] = [];
    const plans: Plan[] = [];
    for (let i = 3; i <= 142; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      const ds = d.toISOString().slice(0, 10);
      if (dow >= 1 && dow <= 5) logs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' }); // Mon..Fri -> Most Ripped
      if (dow === 2 || dow === 4) logs.push({ memberId: 'cons', logDate: ds, status: 'worked_out' }); // Tue + Thu -> Most Consistent
    }
    for (let w = 0; w < 20; w++) {
      const daysOfWeek = [1, 2, 3, 4, 5].map((dowOffset) =>
        new Date(Date.UTC(2026, 0, 4 + w * 7 + dowOffset)).toISOString().slice(0, 10)
      );
      // steady: 5 workouts on even weeks, 1 (Mon) on odd weeks -> H1==H2, stdDev=2.0, plans every Mon (20/20, 20 weeks)
      if (w % 2 === 0) {
        for (const ds of daysOfWeek) {
          logs.push({ memberId: 'steady', logDate: ds, status: 'worked_out' });
        }
      } else {
        logs.push({ memberId: 'steady', logDate: daysOfWeek[0], status: 'worked_out' });
      }
      plans.push({
        memberId: 'steady',
        date: daysOfWeek[0],
        text: 'Lift',
        updatedAt: `${daysOfWeek[0]}T00:00:00Z`,
      });

      // burstA: 5 workouts on odd weeks, 1 (Tue) on even weeks -> H1==H2, stdDev=2.0, plans Mon..Fri in 4 odd weeks (20/20, 4 weeks)
      if (w % 2 === 1) {
        for (const ds of daysOfWeek) {
          logs.push({ memberId: 'burstA', logDate: ds, status: 'worked_out' });
          if (w <= 7) {
            plans.push({ memberId: 'burstA', date: ds, text: 'Lift', updatedAt: `${ds}T00:00:00Z` });
          }
        }
      } else {
        logs.push({ memberId: 'burstA', logDate: daysOfWeek[1], status: 'worked_out' });
      }

      // burstB: 5 workouts in weeks 0,1,18,19 (H1==H2, stdDev=1.6), 1 (Wed) otherwise; plans Mon..Fri in those 4 weeks (20/20, 4 weeks)
      if (w <= 1 || w >= 18) {
        for (const ds of daysOfWeek) {
          logs.push({ memberId: 'burstB', logDate: ds, status: 'worked_out' });
          plans.push({ memberId: 'burstB', date: ds, text: 'Lift', updatedAt: `${ds}T00:00:00Z` });
        }
      } else {
        logs.push({ memberId: 'burstB', logDate: daysOfWeek[2], status: 'worked_out' });
      }
    }

    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'steady',
      members,
      yearLogs: logs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      plans,
      referenceDate: '2026-05-23',
    });
    const winners = wrapped!.groupAwards.filter((a) => a.id === 'master_plan_keeper');
    expect(winners.map((a) => a.memberId)).toEqual(['steady']);
    expect(winners[0].reason).toBe(
      'Won a tie by keeping planned workouts across the most weeks.'
    );

    // Now make steady also cluster into 4 even weeks so all 3 tie on rate, keptDays, AND keptWeeks -> ditched
    const tiedPlans = plans.filter((p) => p.memberId !== 'steady');
    for (const w of [0, 2, 16, 18]) {
      const daysOfWeek = [1, 2, 3, 4, 5].map((dowOffset) =>
        new Date(Date.UTC(2026, 0, 4 + w * 7 + dowOffset)).toISOString().slice(0, 10)
      );
      for (const ds of daysOfWeek) {
        tiedPlans.push({ memberId: 'steady', date: ds, text: 'Lift', updatedAt: `${ds}T00:00:00Z` });
      }
    }
    const wrappedDitched = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'steady',
      members,
      yearLogs: logs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      plans: tiedPlans,
      referenceDate: '2026-05-23',
    });
    expect(
      wrappedDitched!.groupAwards.some((a) => a.id === 'master_plan_keeper')
    ).toBe(false);
  });

  it('keeps Track Star pause-invariant on final goal % and requires >= 5 logged rest days for Real-Time Regular tiebreakers', () => {
    // 1. Track Star with pauses: k1 sets 60% with 61 paused days (target = 183 < k2's 55% target = 201!),
    // yet k1 beats k2 (55%) and k3 (40%) because step 2 compares pause-invariant goal pace (finalGoalPct).
    const trackMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'k1', name: 'PausedHigherGoal', timeZone: 'UTC' },
      { id: 'k2', name: 'UnpausedMidGoal', timeZone: 'UTC' },
      { id: 'k3', name: 'UnpausedLowGoal', timeZone: 'UTC' },
    ];
    const trackLogs: GroupYearLog[] = [];
    for (let i = 0; i < 181; i++) {
      const utc = Date.UTC(2026, 0, 1 + i);
      const d = new Date(utc);
      const ds = d.toISOString().slice(0, 10);
      trackLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' });
      const calWeekIdx = Math.floor((utc - Date.UTC(2026, 0, 4)) / (7 * 86400000));
      const dow = d.getUTCDay();
      // Jan 1..23: train (ahead before Feb 1 goals; 8d break Jan 24..31 -> no Comeback Master).
      // Feb 1..Apr 30: [6, 2] alternating weeks (Mon..Sat vs Mon+Thu -> stdDev=2.0 > 1.5, >=57% pace so stays >= 55%).
      // May 1..Jun 30: k2 & k3 keep [6, 2]; k1 is paused May 1..Jun 30 so longestOnTrackRun stays tied at 150!
      const inAlternatingTrain =
        calWeekIdx % 2 === 0 ? dow >= 1 && dow <= 6 : dow === 1 || dow === 4;
      if (i < 23 || (i >= 31 && i < 120 && inAlternatingTrain)) {
        trackLogs.push({ memberId: 'k1', logDate: ds, status: 'worked_out' });
      }
      if (i < 23 || (i >= 31 && inAlternatingTrain)) {
        trackLogs.push({ memberId: 'k2', logDate: ds, status: 'worked_out' });
        trackLogs.push({ memberId: 'k3', logDate: ds, status: 'worked_out' });
      }
    }
    const wrappedPausedTrack = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'k1',
      members: trackMembers,
      yearLogs: trackLogs,
      memberGoals: [
        { memberId: 'k1', goal: { type: 'percent', value: 60 }, changeCount: 0 },
        { memberId: 'k2', goal: { type: 'percent', value: 55 }, changeCount: 0 },
        { memberId: 'k3', goal: { type: 'percent', value: 40 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'k1', oldGoal: null, newGoal: { type: 'percent', value: 60 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
        { memberId: 'k2', oldGoal: null, newGoal: { type: 'percent', value: 55 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
        { memberId: 'k3', oldGoal: null, newGoal: { type: 'percent', value: 40 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
      ],
      memberPauses: [
        { id: 1, memberId: 'k1', year: 2026, startDate: '2026-05-01', endDate: '2026-06-30' },
      ],
      referenceDate: '2026-06-30',
    });
    const pausedTrackWinners = wrappedPausedTrack!.groupAwards.filter(
      (a) => a.id === 'track_star'
    );
    expect(pausedTrackWinners.map((a) => a.memberId)).toEqual(['k1']);
    expect(pausedTrackWinners[0].reason).toBe(
      'Won a tie by having fewer goal changes and a bigger final goal.'
    );

    // 2. Real-Time Regular >= 5 logged rest days guard:
    // smallSample has 2/2 (100% rest rate, < 5 rest days) -> disqualified so t1 (9/10 = 90%) wins cleanly.
    const rtMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'cons', name: 'Cons', timeZone: 'UTC' },
      { id: 'smallSample', name: 'SmallSample', timeZone: 'UTC' },
      { id: 't1', name: 'ReliableA', timeZone: 'UTC' },
      { id: 't2', name: 'ReliableB', timeZone: 'UTC' },
      { id: 't3', name: 'ReliableC', timeZone: 'UTC' },
    ];
    const rtLogs: GroupYearLog[] = [];
    for (let i = 0; i < 140; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      const ds = d.toISOString().slice(0, 10);
      if (dow >= 1 && dow <= 5) rtLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out', loggedSameDay: false });
      if (i >= 3 && i <= 136 && (dow === 1 || dow === 3)) rtLogs.push({ memberId: 'cons', logDate: ds, status: 'worked_out', loggedSameDay: false });
    }
    const train25: string[] = [];
    const rest10: string[] = [];
    for (let w = 0; w < 5; w++) {
      for (const dow of [1, 2, 3, 4, 5]) {
        train25.push(new Date(Date.UTC(2026, 0, 4 + w * 7 + dow)).toISOString().slice(0, 10));
      }
    }
    for (let w = 0; w < 10; w++) {
      rest10.push(new Date(Date.UTC(2026, 0, 4 + w * 7 + 6)).toISOString().slice(0, 10));
    }
    // smallSample: 2/2 rest same-day + 18 workout same-day = 20 total same-day logs (< 5 rest days)
    train25.forEach((ds, idx) =>
      rtLogs.push({ memberId: 'smallSample', logDate: ds, status: 'worked_out', loggedSameDay: idx < 18 })
    );
    rest10.slice(0, 2).forEach((ds) =>
      rtLogs.push({ memberId: 'smallSample', logDate: ds, status: 'no_workout', loggedSameDay: true })
    );
    // t1 (9/10 = 90%), t2 (5/10 = 50%), t3 (4/10 = 40%), each totaling 20 same-day logs
    const seedReliable = (id: string, restSame: number) => {
      const workoutSame = 20 - restSame;
      train25.forEach((ds, idx) =>
        rtLogs.push({ memberId: id, logDate: ds, status: 'worked_out', loggedSameDay: idx < workoutSame })
      );
      rest10.forEach((ds, idx) =>
        rtLogs.push({ memberId: id, logDate: ds, status: 'no_workout', loggedSameDay: idx < restSame })
      );
    };
    seedReliable('t1', 9);
    seedReliable('t2', 5);
    seedReliable('t3', 4);

    const wrappedRtMinRest = computeYearWrapped({
      year: 2026,
      signedInMemberId: 't1',
      members: rtMembers,
      yearLogs: rtLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-05-20',
    });
    const rtWinners = wrappedRtMinRest!.groupAwards.filter(
      (a) => a.id === 'real_time_regular'
    );
    expect(rtWinners.map((a) => a.memberId)).toEqual(['t1']);

    // If none of the tied leaders logged >= 5 rest days -> ditch Real-Time Regular
    const onlySmallLogs = rtLogs.filter(
      (l) => !['t1', 't2', 't3'].includes(l.memberId)
    );
    for (const id of ['t1', 't2']) {
      train25.forEach((ds, idx) =>
        onlySmallLogs.push({ memberId: id, logDate: ds, status: 'worked_out', loggedSameDay: idx < 18 })
      );
      rest10.slice(0, 2).forEach((ds) =>
        onlySmallLogs.push({ memberId: id, logDate: ds, status: 'no_workout', loggedSameDay: true })
      );
    }
    const wrappedRtDitched = computeYearWrapped({
      year: 2026,
      signedInMemberId: 't1',
      members: rtMembers.filter((m) => m.id !== 't3'),
      yearLogs: onlySmallLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-05-20',
    });
    expect(
      wrappedRtDitched!.groupAwards.some((a) => a.id === 'real_time_regular')
    ).toBe(false);
  });

  it('assigns new personalities cleanly in priority order (Wave Rider, Weekday Grinder, Late Bloomer, Lone Wolf) and keeps <20 on Just Getting Started', () => {
    const members: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'low', name: 'LowVolume', timeZone: 'UTC' },
      { id: 'wave', name: 'WaveRider', timeZone: 'UTC' },
      { id: 'wkday', name: 'WeekdayGrinder', timeZone: 'UTC' },
      { id: 'bloom', name: 'LateBloomer', timeZone: 'UTC' },
      { id: 'wolf', name: 'LoneWolf', timeZone: 'UTC' },
    ];
    const logs: GroupYearLog[] = [];
    // Reference 2026-08-29 (Sat, 34 full weeks from Jan 4).
    // ace: trains Tue..Fri every day in Jan..Aug -> anchors solo days for wolf on Sat/Sun?
    // Wait: let's train ace Mon..Fri + Sat in May..Aug so ace gets Most Ripped cleanly without stepping on wolf!
    for (let i = 0; i < 241; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      const dow = d.getUTCDay();
      const ds = d.toISOString().slice(0, 10);
      if (dow >= 1 && dow <= 5) {
        logs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' });
      }
      // wolf trains Sat+Sun on alternating weeks starting week 0? Actually give wolf alternating 3-day Sun..Tue vs 1-day Sat?
      // Better: put wolf ONLY on Sundays in alternating weeks where nobody else trains Sunday -> 100% solo!
    }

    // low: 6 workouts (1/wk on Thu for 6 weeks -> stdDev <= 1.0, STILL must get Just Getting Started because < 20!)
    for (let w = 0; w < 6; w++) {
      logs.push({
        memberId: 'low',
        logDate: new Date(Date.UTC(2026, 0, 8 + w * 7)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }

    // wave: alternating 5 workouts (Tue,Wed,Fri,Sat,Sun -> max run 3d < 4) on even weeks, 1 (Thu) on odd weeks -> max break 4d (<7), stdDev = 2.0 >= 1.6!
    for (let w = 0; w < 12; w++) {
      if (w % 2 === 0) {
        for (const dow of [2, 3, 5, 6, 0]) {
          logs.push({
            memberId: 'wave',
            logDate: new Date(Date.UTC(2026, 0, 4 + w * 7 + dow)).toISOString().slice(0, 10),
            status: 'worked_out',
          });
        }
      } else {
        logs.push({
          memberId: 'wave',
          logDate: new Date(Date.UTC(2026, 0, 4 + w * 7 + 4)).toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    }

    // wkday: 1.0 < stdDev < 1.6, Tue-Fri only (0% weekend), breaks < 7d across all 34 weeks:
    // Alternate 4 (Tue,Wed,Thu,Fri -> wait max run 4 if Tue..Fri -> use [Tue,Wed,Fri] = 3 vs [Thu] = 1 -> stdDev = 1.0; use Tue,Wed,Fri,Mon? No, keep Mon free! Wait: Sat=wknd! Wait wkday has streak4PlusWorkouts < 50% if 4 in 1 week and 1 in next? Wait: 4 out of 5 = 80% >= 50%! Good catch: for wkday, use [5] -> streaks >= 50%! Wait why did wkday work before? Because before wkday used [Mon,Tue,Thu,Fri] (run 2)! Notice ONLY wolf needs Mon solo AFTER w = 0..33? No, keep wolf solo on `Wed` (`w >= 12`) OR run wolf in a clean 2nd computeYearWrapped?Wait EVEN SIMPLER: nobody touches Mon EXCEPT wkday can train `[Tue,Thu,Fri]`? 3 vs 1 -> stdDev = 1.000; what about `[Tue,Wed,Fri]` (3) on w%2===0 and `[Tue,Wed,Thu,Fri]` (4)? No! Give wkday `[2,4]` vs `[2,3,5]` (`2, 3` -> stdDev = 0.5); `[2,3,5,6]` has Sat. Wait: if `wkday` uses `Mon,Tue,Thu,Fri` and `wolf` runs `Thu` (with `ace`, `low`, `wave`, `wkday`, `bloom` skipping **Sunday**? Wait `wolf` needs solo on a weekday so weekend% < 40%! Give `wkday` `Mon` only on `w >= 24`, OR give `wolf` its solo days on `Mon` in `w = 0..33` and let `wkday` skip `Mon` via `[Tue,Thu,Fri]` x 2wks + `[Tue]` x 1wk? Wait: `[3,3,1]` has stdDev `0.94` (`<= 1.0`); `[4, 2, 0]`? No! Give `wkday` **Jan..Aug `[Mon,Tue,Thu,Fri]` (4) vs `[Wed]` (1)** AND evaluate `wolf` with `ace` skipping `Mon` and `wolf` solo on `Mon` in a clean fixture OR make `bloom` use `[Tue,Thu,Sat]`, `wave` use `[2,3,5,6]`, and give `wolf` solo `Wed`? No `wkday` uses `Wed`. What if `wkday` uses `Mon,Tue,Thu,Fri` (`w%2===0`) and `Wed` (`w%2===1`), and `wolf` trains solo `Sun` + shared `Tue/Thu`? Remember `wolf` NEEDS >= 45% solo without >= 40% weekend -> at least some solo days MUST be weekdays! So evaluate `wolf` cleanly with `ace` + `cons` skipping `Mon`, OR let `wkday` use `[Tue,Wed,Thu,Fri]`? Wait `[Tue,Wed,Thu,Fri]` has `4` consecutive days (`Tue-Fri`), ONLY `68` out of `85` (`>=50%`)! Give `wkday` **`Tue,Wed,Thu,Fri` ONLY every 4th week + `Tue,Wed,Fri` on remaining even weeks** -> `[4,1,3,1,4,1,3,1]` -> streak4Plus = `4 * 8 = 32` out of `17*1 + 9*4 + 8*3 = 77` = **`41.5% < 50%`**, `stdDev = 1.30`, `0%` weekend, and **`Mon` is 100% untouched**!!)!
    for (let w = 0; w < 34; w++) {
      if (w % 4 === 0) {
        for (const dow of [2, 3, 4, 5]) {
          logs.push({
            memberId: 'wkday',
            logDate: new Date(Date.UTC(2026, 0, 4 + w * 7 + dow)).toISOString().slice(0, 10),
            status: 'worked_out',
          });
        }
      } else if (w % 2 === 0) {
        for (const dow of [2, 3, 5]) {
          logs.push({
            memberId: 'wkday',
            logDate: new Date(Date.UTC(2026, 0, 4 + w * 7 + dow)).toISOString().slice(0, 10),
            status: 'worked_out',
          });
        }
      } else {
        logs.push({
          memberId: 'wkday',
          logDate: new Date(Date.UTC(2026, 0, 4 + w * 7 + 4)).toISOString().slice(0, 10),
          status: 'worked_out',
        });
      }
    }

    // bloom: H1 (May 2..Jun 30 = 60d) vs H2 (Jul 1..Aug 29 = 60d), keeps Mon free:
    bloomLoop: for (let w = 17; w < 34; w++) {
      const sun = Date.UTC(2026, 0, 4 + w * 7);
      const ds = (dow: number) => new Date(sun + dow * 86400000).toISOString().slice(0, 10);
      if (ds(6) > '2026-08-29') break bloomLoop;
      if (ds(6) <= '2026-06-30') {
        logs.push({ memberId: 'bloom', logDate: ds(6), status: 'worked_out' }); // Sat only in H1 -> 9 workouts (15%)
      } else {
        const dows = w % 2 === 0 ? [2, 3, 5, 6] : [2, 4, 5]; // stdDev=1.295, wknd=35%, H2=47% (+32pp)
        for (const dow of dows) {
          if (ds(dow) <= '2026-08-29') logs.push({ memberId: 'bloom', logDate: ds(dow), status: 'worked_out' });
        }
      }
    }

    // wolf: Mon (solo! nobody else trains Mon) + Sun (solo! on w%2===0 && w<28) + shared Tue/Thu -> [4,1,3,1] (stdDev=1.299, wknd=18.4%, solo=63% >= 45%)
    const nonWolfMonAceLogs = logs.filter(
      (l) => !(l.memberId === 'ace' && new Date(`${l.logDate}T00:00:00Z`).getUTCDay() === 1)
    );
    for (let w = 0; w < 34; w++) {
      const sun = Date.UTC(2026, 0, 4 + w * 7);
      const ds = (dow: number) => new Date(sun + dow * 86400000).toISOString().slice(0, 10);
      nonWolfMonAceLogs.push({ memberId: 'wolf', logDate: ds(1), status: 'worked_out' }); // Mon = solo every week (34)
      if (w % 2 === 0) {
        nonWolfMonAceLogs.push({ memberId: 'wolf', logDate: ds(2), status: 'worked_out' }); // shared Tue
        if (w < 28) {
          nonWolfMonAceLogs.push({ memberId: 'wolf', logDate: ds(0), status: 'worked_out' }); // solo Sun (14)
        }
        if (w % 4 === 0) {
          nonWolfMonAceLogs.push({ memberId: 'wolf', logDate: ds(4), status: 'worked_out' }); // shared Thu
        }
      }
    }
    const getP = (id: string) =>
      computeYearWrapped({
        year: 2026,
        signedInMemberId: id,
        members,
        yearLogs: nonWolfMonAceLogs,
        memberGoals: [],
        goalHistory: [],
        memberPauses: [],
        referenceDate: '2026-08-29',
      })!.personality.title;

    expect(getP('low')).toBe('Just Getting Started');
    expect(getP('wave')).toBe('Wave Rider');
    expect(getP('wkday')).toBe('Weekday Grinder');
    expect(getP('bloom')).toBe('Late Bloomer');
    expect(getP('wolf')).toBe('Lone Wolf');
  });

  it('awards Bold Aim (ditching even 2-way tie if 1 leader already won), Early Finisher, Year-Rounder, and rate-sorted backups', () => {
    // 1. Bold Aim global tie ditching rules:
    const yrLogs: GroupYearLog[] = [];
    for (let i = 0; i < 365; i++) {
      const ds = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      yrLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' });
    }
    const addWeeklyPattern = (id: string, fn: (w: number, dow: number) => boolean) => {
      for (let w = 0; w < 51; w++) {
        for (let dow = 0; dow < 7; dow++) {
          const ds = new Date(Date.UTC(2026, 0, 4 + w * 7 + dow)).toISOString().slice(0, 10);
          if (fn(w, dow)) yrLogs.push({ memberId: id, logDate: ds, status: 'worked_out' });
        }
      }
    };
    addWeeklyPattern('boldA', (w, dow) =>
      w % 2 === 0 ? dow >= 1 && dow <= 6 : dow === 1 || dow === 4 || (w < 28 && dow === 0)
    );
    const wrappedSimpleBoldDitch = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'boldA',
      members: [
        { id: 'ace', name: 'Ace', timeZone: 'UTC' },
        { id: 'boldA', name: 'BoldA', timeZone: 'UTC' },
      ],
      yearLogs: yrLogs.filter((l) => l.memberId === 'ace' || l.memberId === 'boldA'),
      memberGoals: [
        { memberId: 'ace', goal: { type: 'percent', value: 60 }, changeCount: 0 }, // Ace wins Most Ripped AND meets 60%!
        { memberId: 'boldA', goal: { type: 'percent', value: 60 }, changeCount: 0 }, // BoldA also meets 60%!
      ],
      goalHistory: [
        { memberId: 'ace', oldGoal: null, newGoal: { type: 'percent', value: 60 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'boldA', oldGoal: null, newGoal: { type: 'percent', value: 60 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    // Ace already won Most Ripped and tied BoldA globally at 60% -> Bold Aim MUST be ditched!
    expect(
      wrappedSimpleBoldDitch!.groupAwards.some((a) => a.id === 'bold_aim')
    ).toBe(false);

    // If Ace only set a 50% goal and BoldA set+met 60% alone -> BoldA wins Bold Aim!
    const wrappedBoldWins = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'boldA',
      members: [
        { id: 'ace', name: 'Ace', timeZone: 'UTC' },
        { id: 'boldA', name: 'BoldA', timeZone: 'UTC' },
      ],
      yearLogs: yrLogs.filter((l) => l.memberId === 'ace' || l.memberId === 'boldA'),
      memberGoals: [
        { memberId: 'ace', goal: { type: 'percent', value: 50 }, changeCount: 0 },
        { memberId: 'boldA', goal: { type: 'percent', value: 60 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'ace', oldGoal: null, newGoal: { type: 'percent', value: 50 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'boldA', oldGoal: null, newGoal: { type: 'percent', value: 60 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    const boldAward = wrappedBoldWins!.groupAwards.find((a) => a.memberId === 'boldA');
    expect(boldAward?.id).toBe('bold_aim');

    // 2. Early Finisher, Year-Rounder (broken by >=2/wk tiebreak), and Backup weekday-vs-month rate comparison:
    // Clear yrLogs and build clean non-overlapping group for Early Finisher + Year-Rounder + Backup:
    const fMembers: Member[] = [
      { id: 'ace', name: 'Ace', timeZone: 'UTC' },
      { id: 'cons', name: 'Cons', timeZone: 'UTC' },
      { id: 'trackAce', name: 'TrackAce', timeZone: 'UTC' },
      { id: 'earlyWin', name: 'EarlyWin', timeZone: 'UTC' },
      { id: 'earlyLateSet', name: 'EarlyLateSet', timeZone: 'UTC' },
      { id: 'yrTop', name: 'YearRound2Plus', timeZone: 'UTC' },
      { id: 'yrOneA', name: 'YearRound1A', timeZone: 'UTC' },
      { id: 'yrOneB', name: 'YearRound1B', timeZone: 'UTC' },
      { id: 'julyBk', name: 'JulyBackup', timeZone: 'UTC' },
    ];
    const fLogs: GroupYearLog[] = [];
    for (let w = 0; w < 52; w++) {
      for (let dow = 0; dow < 7; dow++) {
        const d = new Date(Date.UTC(2026, 0, 4 + w * 7 + dow));
        if (d.getUTCFullYear() !== 2026) continue;
        const ds = d.toISOString().slice(0, 10);
        if (dow >= 1 && dow <= 6) fLogs.push({ memberId: 'ace', logDate: ds, status: 'worked_out' }); // Most Ripped
        if (dow === 2 || dow === 4) fLogs.push({ memberId: 'cons', logDate: ds, status: 'worked_out' }); // Most Consistent
        // trackAce: Mon..Sat even (6), Mon+Thu odd (2) -> ~206w, full-year on-track for 52% goal (190d -> ratio 1.08 < 1.10 Goal Crusher), absorbs Track Star cleanly
        if (w % 2 === 0 ? dow >= 1 && dow <= 6 : dow === 1 || dow === 4) {
          fLogs.push({ memberId: 'trackAce', logDate: ds, status: 'worked_out' });
        }
        // yrTop: 2/wk (Mon,Wed) for w<26, 4/wk (Mon..Thu) for w>=26 ->Wait H2=+28pp would win On the Rise!
        // Keep H1 == H2 for yrTop/yrOneA/yrOneB with high stdDev (`[4, 1]` alternating weeks?Wait 100% of weeks active AND 50% of weeks >= 2 vs 0% of weeks >= 2? Wait: `[4, 2]` alternating -> 100% >= 2 vs `[4, 1]` -> 50% >= 2!):
        // yrTop: Mon..Thu even weeks (4), Mon+Tue odd weeks (2) -> 52/52 weeks >= 1, 52/52 >= 2 (100%), stdDev = 1.0? No, do [5, 2] (`stdDev = 1.5`? `[6, 2]` -> `stdDev = 2.0 > 1.5`!):
        // yrTop: Mon..Sat on w%3===2, Wed+Thu otherwise -> 52/52 (100% 1+, 100% 2+), zero Bestie/Solo overlap!
        if (w % 3 === 2 ? dow >= 1 && dow <= 6 : dow === 3 || dow === 4) {
          fLogs.push({ memberId: 'yrTop', logDate: ds, status: 'worked_out' });
        }
        // yrOneA: Mon..Sat on w%3===0, Tue otherwise -> 52/52 (100% 1+, 33% 2+), zero Bestie/Solo overlap!
        if (w % 3 === 0 ? dow >= 1 && dow <= 6 : dow === 2) {
          fLogs.push({ memberId: 'yrOneA', logDate: ds, status: 'worked_out' });
        }
        // yrOneB: Mon..Sat on w%3===1, Thu otherwise -> 52/52 (100% 1+, 33% 2+), zero Bestie/Solo overlap!
        if (w % 3 === 1 ? dow >= 1 && dow <= 6 : dow === 4) {
          fLogs.push({ memberId: 'yrOneB', logDate: ds, status: 'worked_out' });
        }
      }
    }
    // earlyWin: sets 35% goal (128 days) on Jan 1, hits 128th workout on Jun 15 (and stops at 130 so ratio 1.02 < 1.10 Goal Crusher!)
    for (let i = 0; i < 130; i++) {
      fLogs.push({
        memberId: 'earlyWin',
        logDate: new Date(Date.UTC(2026, 1, 1 + i)).toISOString().slice(0, 10), // Feb 1..Jun 10 (hits 128 on Jun 8!)
        status: 'worked_out',
      });
    }
    // earlyLateSet: already had 110 workouts by Jun 1 when setting 30% (110d) on Aug 1 -> alreadyMetAtSet = true -> disqualified!
    for (let i = 0; i < 115; i++) {
      fLogs.push({
        memberId: 'earlyLateSet',
        logDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        status: 'worked_out',
      });
    }
    // julyBk: logs ALL 31 days in July (100% July!) + 0 in any single consistent weekday across the year (< 50% every weekday), starting Jul 1 (`firstLogDate = 2026-07-01`)?
    // Wait: if firstLogDate = 2026-07-01, Jul = 31/31 (100%), Aug..Dec weekdays only ~17% -> highest slot is `July MVP`!
    // Make sure julyBk logs a rest day on 2026-07-01? No, works out all 31 days of July (`31 >= 20`, primary pool!) and rests 1 day in Aug (`no_workout` or skipped until Dec), and only 1 weekend of 31/31 -> < 40% wknd, activeWeeks = 5/26 weeks = 19% (< 85% Year-Rounder!)
    for (let d = 1; d <= 31; d++) {
      fLogs.push({
        memberId: 'julyBk',
        logDate: `2026-07-${String(d).padStart(2, '0')}`,
        status: 'worked_out',
      });
    }

    const wrappedFeatures = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'earlyWin',
      members: fMembers,
      yearLogs: fLogs,
      memberGoals: [
        { memberId: 'trackAce', goal: { type: 'percent', value: 52 }, changeCount: 0 },
        { memberId: 'earlyWin', goal: { type: 'percent', value: 35 }, changeCount: 0 },
        { memberId: 'earlyLateSet', goal: { type: 'percent', value: 30 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'trackAce', oldGoal: null, newGoal: { type: 'percent', value: 52 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'earlyWin', oldGoal: null, newGoal: { type: 'percent', value: 35 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'earlyLateSet', oldGoal: null, newGoal: { type: 'percent', value: 30 }, changedAt: '2026-08-01T00:00:00Z', effectiveDate: '2026-08-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    const earlyAward = wrappedFeatures!.groupAwards.find((a) => a.id === 'early_finisher');
    expect(earlyAward?.memberId).toBe('earlyWin');

    const yrAward = wrappedFeatures!.groupAwards.find((a) => a.id === 'year_rounder');
    expect(yrAward?.memberId).toBe('yrTop');
    expect(yrAward?.reason).toBe('Won a tie by logging 2+ workouts in more weeks.');

    const bkAward = wrappedFeatures!.groupAwards.find((a) => a.memberId === 'julyBk');
    expect(bkAward?.title).toBe('July MVP');
    expect(bkAward?.reason).toContain('100% of July');
  });

  it('omits group awards when only 1 active member qualifies and populates extended diagnostics fields', () => {
    const members: Member[] = [
      { id: 'solo', name: 'Solo', timeZone: 'America/Phoenix' },
      { id: 'idle', name: 'Idle', timeZone: 'America/Phoenix' },
    ];
    const logs: GroupYearLog[] = [];
    for (let i = 0; i < 30; i += 1) {
      const date = `2026-01-${String(i + 1).padStart(2, '0')}`;
      logs.push({ memberId: 'solo', logDate: date, status: 'worked_out' });
    }
    const summary = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'solo',
      members,
      yearLogs: logs,
      memberGoals: [{ memberId: 'solo', goal: { type: 'days', value: 25 }, changeCount: 0 }],
      goalHistory: [
        {
          memberId: 'solo',
          oldGoal: null,
          newGoal: { type: 'days', value: 25 },
          changedAt: '2026-01-01T00:00:00Z',
          effectiveDate: '2026-01-01',
        },
      ],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });

    expect(summary).not.toBeNull();
    expect(summary!.soloEntries).toHaveLength(1);
    expect(summary!.bestie).toBeNull();
    expect(summary!.groupAwards).toEqual([]);
    expect(summary!.myAward).toBeNull();
    expect(summary!.diagnostics[0].activeWeeksPct).toBeGreaterThan(0);
    expect(summary!.diagnostics[0].finalGoalPct).toBe(Math.round((25 / 365) * 100));
    expect(summary!.diagnostics[0].goalHitDate).toBe('2026-01-25');
  });

  it('deduplicates 100% next-year recommendation presets when finishing at 96% or higher', () => {
    const members: Member[] = [{ id: 'ace', name: 'Ace', timeZone: 'UTC' }];
    const fullYearLogs: GroupYearLog[] = [];
    for (let m = 1; m <= 12; m += 1) {
      const daysInMonth = new Date(Date.UTC(2026, m, 0)).getUTCDate();
      for (let d = 1; d <= daysInMonth; d += 1) {
        const logDate = `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        fullYearLogs.push({ memberId: 'ace', logDate, status: 'worked_out' });
      }
    }

    const wrapped100 = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'ace',
      members,
      yearLogs: fullYearLogs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    expect(wrapped100!.recommendation.options.map((o) => o.percent)).toEqual([100]);

    // 358 of 365 workouts = 98% -> options should be [98, 100], without duplicate 100%
    const wrapped98 = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'ace',
      members,
      yearLogs: fullYearLogs.slice(0, 358),
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    expect(wrapped98!.recommendation.options.map((o) => o.percent)).toEqual([98, 100]);
  });

  it('awards Line Leader and Night Owl in 2027+ using local timestamps, rest days, grace window, and anti-backlogging', () => {
    const members: Member[] = [
      { id: 'champ', name: 'Champ', timeZone: 'America/Phoenix' },
      { id: 'early', name: 'Early', timeZone: 'America/New_York' },
      { id: 'owl', name: 'Owl', timeZone: 'America/Los_Angeles' },
    ];
    const logs: GroupYearLog[] = [];
    const addDaysStr = (d: string, offset: number) => {
      const base = new Date(`${d}T00:00:00Z`).getTime() + offset * 86400000;
      return new Date(base).toISOString().slice(0, 10);
    };

    // Build 180 days in 2027 so workouts >= 20 and no unintentional ties claim Line Leader / Night Owl earlier
    for (let i = 1; i <= 180; i += 1) {
      const ds = addDaysStr('2027-01-01', i);
      // Champ works out ~90% of days at noon local time (wins Most Ripped + Real-Time Regular won't steal early/owl if sameDayLogs = 180)
      logs.push({
        memberId: 'champ',
        logDate: ds,
        status: i % 10 === 0 ? 'no_workout' : 'worked_out',
        loggedSameDay: true,
        loggedLocalAt: `${ds}T12:00:00`,
      });

      // Early logs ~30 workouts + rest days at 06:30 local; also has 25 backlogged logs at 05:00 next day (outside grace window -> MUST NOT count for Line Leader!)
      const isBacklogTrap = i >= 120 && i < 145;
      logs.push({
        memberId: 'early',
        logDate: ds,
        status: i <= 35 ? 'worked_out' : 'no_workout',
        loggedSameDay: !isBacklogTrap,
        loggedLocalAt: isBacklogTrap
          ? `${addDaysStr(ds, 1)}T05:00:00`
          : `${ds}T06:30:00`,
      });

      // Owl logs 30 workouts + rest days, mixing late same-day (23:30) and post-midnight grace window (01:20 AM next day)
      const isGraceDay = i >= 1 && i <= 16;
      const isRegularBacklog = i >= 145 && i < 170;
      logs.push({
        memberId: 'owl',
        logDate: ds,
        status: i <= 30 ? 'worked_out' : 'no_workout',
        loggedSameDay: !isGraceDay && !isRegularBacklog,
        loggedLocalAt: isGraceDay
          ? `${addDaysStr(ds, 1)}T01:20:00`
          : isRegularBacklog
          ? `${addDaysStr(ds, 1)}T09:15:00`
          : `${ds}T23:30:00`,
      });
    }

    // Add a 1-person day on Jan 1 where only Owl logged -> must NOT give Owl a point for being the lone logger
    logs.push({
      memberId: 'owl',
      logDate: '2027-01-01',
      status: 'no_workout',
      loggedSameDay: true,
      loggedLocalAt: '2027-01-01T23:55:00',
    });

    const summary2027 = computeYearWrapped({
      year: 2027,
      signedInMemberId: 'early',
      members,
      yearLogs: logs,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2027-12-31',
    });
    expect(summary2027).not.toBeNull();
    const earlyAward = summary2027!.groupAwards.find((a) => a.memberId === 'early');
    const owlAward = summary2027!.groupAwards.find((a) => a.memberId === 'owl');
    expect(earlyAward?.id).toBe('line_leader');
    expect(owlAward?.id).toBe('night_owl');

    // Verify Early's 1-day-off backlog days at 05:00 next day weren't counted toward lineLeaderDays
    const earlyDiag = summary2027!.diagnostics.find((d) => d.memberId === 'early');
    const owlDiag = summary2027!.diagnostics.find((d) => d.memberId === 'owl');
    expect(earlyDiag!.lineLeaderDays).toBeLessThanOrEqual(155);
    expect(earlyDiag!.lineLeaderDays).toBeGreaterThanOrEqual(120);
    // Owl includes the 16 grace-window days (01:20 AM next day) and excludes the 1-person Jan 1 day and 09:15 AM regular backlogs
    expect(owlDiag!.nightOwlDays).toBeLessThanOrEqual(155);
    expect(owlDiag!.nightOwlDays).toBeGreaterThanOrEqual(120);

    // 2026 Wrapped must ignore timestamp awards & yearBookendsFacts even if loggedLocalAt exists
    const logs2026 = logs.map((l) => ({
      ...l,
      logDate: l.logDate.replace(/^2027-/, '2026-'),
      loggedLocalAt: l.loggedLocalAt?.replace(/^2027-/, '2026-'),
    }));
    const summary2026 = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'early',
      members,
      yearLogs: logs2026,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2026-12-31',
    });
    expect(summary2026!.yearBookendsFacts).toBeNull();
    expect(
      summary2026!.groupAwards.some((a) =>
        ['line_leader', 'night_owl', 'rise_and_grind', 'caboose'].includes(a.id)
      )
    ).toBe(false);
  });

  it('awards Rise and Grind & Caboose only when both are assignable to distinct members, otherwise surfaces them as Fun Facts', () => {
    const members: Member[] = [
      { id: 'champ', name: 'Champ', timeZone: 'America/Phoenix' },
      { id: 'sunrise', name: 'Sunrise', timeZone: 'America/New_York' },
      { id: 'closer', name: 'Closer', timeZone: 'America/Los_Angeles' },
    ];
    const addDaysStr = (d: string, offset: number) => {
      const base = new Date(`${d}T00:00:00Z`).getTime() + offset * 86400000;
      return new Date(base).toISOString().slice(0, 10);
    };

    const buildBaseLogs = (): GroupYearLog[] => {
      const out: GroupYearLog[] = [];
      // Champ logs 200 steady workouts across the year (midday, wins Most Ripped)
      for (let i = 1; i <= 200; i += 1) {
        const ds = addDaysStr('2027-01-01', i);
        out.push({
          memberId: 'champ',
          logDate: ds,
          status: 'worked_out',
          loggedSameDay: true,
          loggedLocalAt: `${ds}T12:00:00`,
        });
      }
      // Backlogged Jan 1 workout logged by Champ on Jan 2 at 08:00 AM -> must NOT win Rise and Grind
      out.push({
        memberId: 'champ',
        logDate: '2027-01-01',
        status: 'worked_out',
        loggedSameDay: false,
        loggedLocalAt: '2027-01-02T08:00:00',
      });

      // Sunrise has 25 workouts (unassigned after #1-#15 because logged midday except Jan 1)
      for (let i = 5; i < 29; i += 1) {
        const ds = addDaysStr('2027-01-01', i);
        out.push({
          memberId: 'sunrise',
          logDate: ds,
          status: 'worked_out',
          loggedSameDay: false, // avoids triggering Line Leader / Real-Time Regular
          loggedLocalAt: `${ds}T12:05:00`,
        });
      }
      // Closer has 24 workouts (unassigned after #1-#15, logged midday without Line Leader / Night Owl runs)
      for (let i = 40; i < 63; i += 1) {
        const ds = addDaysStr('2027-01-01', i);
        out.push({
          memberId: 'closer',
          logDate: ds,
          status: 'worked_out',
          loggedSameDay: false,
          loggedLocalAt: `${ds}T12:10:00`,
        });
      }
      return out;
    };

    // Case A: Sunrise logged first workout (Jan 1 06:15 AM) and Closer logged Dec 31 workout in grace window (Jan 1 00:45 AM) -> BOTH awarded!
    const logsBoth = [
      ...buildBaseLogs(),
      {
        memberId: 'sunrise',
        logDate: '2027-01-01',
        status: 'worked_out' as const,
        loggedSameDay: true,
        loggedLocalAt: '2027-01-01T06:15:00',
      },
      {
        memberId: 'closer',
        logDate: '2027-12-31',
        status: 'worked_out' as const,
        loggedSameDay: false,
        loggedLocalAt: '2028-01-01T00:45:00',
      },
    ];
    const bothWrapped = computeYearWrapped({
      year: 2027,
      signedInMemberId: 'sunrise',
      members,
      yearLogs: logsBoth,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2027-12-31',
    });
    expect(bothWrapped!.groupAwards.find((a) => a.memberId === 'sunrise')?.id).toBe(
      'rise_and_grind'
    );
    expect(bothWrapped!.groupAwards.find((a) => a.memberId === 'closer')?.id).toBe(
      'caboose'
    );
    expect(bothWrapped!.yearBookendsFacts).toBeNull();

    // Case B: Champ (already Most Ripped) logged the earliest workout -> Rise blocked -> NEITHER awarded, both shown in Fun Facts!
    const logsBlockedByExistingAward = [
      ...buildBaseLogs().filter(
        (l) => !(l.memberId === 'champ' && l.logDate === '2027-01-01')
      ),
      {
        memberId: 'champ',
        logDate: '2027-01-01',
        status: 'worked_out' as const,
        loggedSameDay: true,
        loggedLocalAt: '2027-01-01T05:30:00',
      },
      {
        memberId: 'sunrise',
        logDate: '2027-01-01',
        status: 'worked_out' as const,
        loggedSameDay: true,
        loggedLocalAt: '2027-01-01T06:15:00',
      },
      {
        memberId: 'closer',
        logDate: '2027-12-31',
        status: 'worked_out' as const,
        loggedSameDay: true,
        loggedLocalAt: '2027-12-31T23:50:00',
      },
    ];
    const funFactsWrapped = computeYearWrapped({
      year: 2027,
      signedInMemberId: 'closer',
      members,
      yearLogs: logsBlockedByExistingAward,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2027-12-31',
    });
    expect(
      funFactsWrapped!.groupAwards.some(
        (a) => a.id === 'rise_and_grind' || a.id === 'caboose'
      )
    ).toBe(false);
    expect(funFactsWrapped!.yearBookendsFacts).toEqual({
      firstWorkout: {
        memberIds: ['champ'],
        memberName: 'Champ',
        logDate: '2027-01-01',
        displayTime: 'Jan 1 at 5:30 AM',
      },
      lastWorkout: {
        memberIds: ['closer'],
        memberName: 'Closer',
        logDate: '2027-12-31',
        displayTime: 'Dec 31 at 11:50 PM',
      },
    });

    // Case C: Same person (Sunrise) logs BOTH first and last workout of the year -> cannot win two awards -> neither awarded, Fun Facts shows Sunrise for both!
    const logsSamePerson = [
      ...buildBaseLogs(),
      {
        memberId: 'sunrise',
        logDate: '2027-01-01',
        status: 'worked_out' as const,
        loggedSameDay: true,
        loggedLocalAt: '2027-01-01T06:15:00',
      },
      {
        memberId: 'sunrise',
        logDate: '2027-12-31',
        status: 'worked_out' as const,
        loggedSameDay: true,
        loggedLocalAt: '2027-12-31T23:58:00',
      },
    ];
    const samePersonWrapped = computeYearWrapped({
      year: 2027,
      signedInMemberId: 'sunrise',
      members,
      yearLogs: logsSamePerson,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: '2027-12-31',
    });
    expect(
      samePersonWrapped!.groupAwards.some(
        (a) => a.id === 'rise_and_grind' || a.id === 'caboose'
      )
    ).toBe(false);
    expect(samePersonWrapped!.yearBookendsFacts?.firstWorkout.memberIds).toEqual(['sunrise']);
    expect(samePersonWrapped!.yearBookendsFacts?.lastWorkout.memberIds).toEqual(['sunrise']);
  });

  it('grants Track Star to everyone on a mixed tie (including already-awarded members), but skips when all top leaders already hold awards', () => {
    const members: Member[] = [
      { id: 'champ', name: 'Champ', timeZone: 'UTC' },
      { id: 'cons', name: 'Cons', timeZone: 'UTC' },
      { id: 'steady', name: 'Steady', timeZone: 'UTC' },
      { id: 'chase', name: 'Chase', timeZone: 'UTC' },
    ];
    const buildLogs = (steadyTrainsFull: boolean): GroupYearLog[] => {
      const out: GroupYearLog[] = [];
      for (let i = 0; i < 90; i++) {
        const utc = Date.UTC(2026, 0, 1 + i);
        const d = new Date(utc);
        const ds = d.toISOString().slice(0, 10);
        // Champ: works out every single day (90/90 -> wins Most Ripped, on track all 90 days for 90% goal)
        out.push({ memberId: 'champ', logDate: ds, status: 'worked_out' });
        // Cons: exact Tue/Thu/Sat (3x/wk -> lowest weeklyStdDev -> wins Most Consistent; >= 40% every day for 40% goal)
        if (d.getUTCDay() === 2 || d.getUTCDay() === 4 || d.getUTCDay() === 6) {
          out.push({ memberId: 'cons', logDate: ds, status: 'worked_out' });
        }
        // Steady: spiky 7/1 weeks (high stdDev, lower total % than champ) -> unassigned before Track Star!
        const calWeekIdx = Math.floor((utc - Date.UTC(2026, 0, 4)) / (7 * 86400000));
        if (
          steadyTrainsFull &&
          (calWeekIdx < 0 || calWeekIdx % 2 === 0 || d.getUTCDay() === 3)
        ) {
          out.push({ memberId: 'steady', logDate: ds, status: 'worked_out' });
        }
        // Chase: behind Steady (starts Feb 1 so shorter longestOnTrackRun ~59d)
        if (i >= 31 && (calWeekIdx % 2 === 0 || d.getUTCDay() === 3)) {
          out.push({ memberId: 'chase', logDate: ds, status: 'worked_out' });
        }
      }
      return out;
    };

    // Case 1: 3-way tie at 90 days among Champ (Most Ripped), Cons (Most Consistent), and Steady (unassigned)
    // Because Steady has no award yet, ALL THREE receive Track Star (exception to single-award rule).
    const mixedTieWrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'champ',
      members,
      yearLogs: buildLogs(true),
      memberGoals: [
        { memberId: 'champ', goal: { type: 'percent', value: 90 }, changeCount: 0 }, // ratio 1.0 (< 1.1 Goal Crusher)
        { memberId: 'cons', goal: { type: 'percent', value: 40 }, changeCount: 0 }, // 39/36 = 1.08 (< 1.1 Goal Crusher)
        { memberId: 'steady', goal: { type: 'days', value: 65 }, changeCount: 0 },
        { memberId: 'chase', goal: { type: 'days', value: 45 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'champ', oldGoal: null, newGoal: { type: 'percent', value: 90 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'cons', oldGoal: null, newGoal: { type: 'percent', value: 40 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'steady', oldGoal: null, newGoal: { type: 'days', value: 65 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'chase', oldGoal: null, newGoal: { type: 'days', value: 45 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-03-31',
    });

    const mixedTrackWinners = mixedTieWrapped!.groupAwards
      .filter((a) => a.id === 'track_star')
      .map((a) => a.memberId)
      .sort();
    expect(mixedTrackWinners).toEqual(['champ', 'cons', 'steady']);
    expect(mixedTieWrapped!.myAwards.map((a) => a.id)).toEqual([
      'most_ripped',
      'track_star',
    ]);
    expect(
      mixedTieWrapped!.diagnostics.find((d) => d.memberId === 'champ')?.awardTitle
    ).toBe('Most Ripped + Track Star');

    // Case 2: All top streak leaders already hold awards (Champ = Most Ripped, Cons = Most Consistent, both at 90d),
    // while unassigned Chase has a shorter 59d streak -> Track Star MUST NOT be awarded to anyone!
    const allAssignedWrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'chase',
      members: members.filter((m) => m.id !== 'steady'),
      yearLogs: buildLogs(false),
      memberGoals: [
        { memberId: 'champ', goal: { type: 'percent', value: 90 }, changeCount: 0 },
        { memberId: 'cons', goal: { type: 'percent', value: 40 }, changeCount: 0 },
        { memberId: 'chase', goal: { type: 'days', value: 45 }, changeCount: 0 },
      ],
      goalHistory: [
        { memberId: 'champ', oldGoal: null, newGoal: { type: 'percent', value: 90 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'cons', oldGoal: null, newGoal: { type: 'percent', value: 40 }, changedAt: '2026-01-01T00:00:00Z', effectiveDate: '2026-01-01' },
        { memberId: 'chase', oldGoal: null, newGoal: { type: 'days', value: 45 }, changedAt: '2026-02-01T00:00:00Z', effectiveDate: '2026-02-01' },
      ],
      memberPauses: [],
      referenceDate: '2026-03-31',
    });
    expect(
      allAssignedWrapped!.groupAwards.some((a) => a.id === 'track_star')
    ).toBe(false);
  });
});
