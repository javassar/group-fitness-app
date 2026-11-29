import { describe, expect, it, vi } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import type { DayStatus, Goal, MemberPause } from '../data/types';
import {
  dayOfYear as dateDayOfYear,
  daysInYear as dateDaysInYear,
  getDateRangeDescending,
  getUnloggedDates,
} from './dates';
import {
  computeGoalStatus,
  computeRequiredWeeklyPace,
  computeWorkoutsTarget,
  describeGoal,
  formatGoalHelperText,
  formatRequiredWeeklyPace,
  getGoalCardHeadline,
  goalStatusText,
  isGoalMet,
  validateGoalAttainability,
} from './goals';
import { computeMemberStatusHistory, countGoalDirections } from './goalStatus';
import {
  computeMemberPauseSummary,
  computeMemberYearAccounting,
  enumerateDateRange as enumRange,
  getUnloggedPastDates,
} from './pauses';
import { computeStats } from './stats';

describe('Audit regression tests (a to j)', () => {
  it('a) B2: active pause on unlogged today does not double-subtract today', () => {
    const year = 2026;
    const memberToday = '2026-11-28';
    const pauses: MemberPause[] = [
      { memberId: 'm1', year, startDate: '2026-11-20', endDate: null },
    ];
    // 100 workouts before Nov 20 (none on paused days)
    const workedOutDates = getDateRangeDescending('2026-01-01', '2026-04-10').reverse();
    expect(workedOutDates).toHaveLength(100);

    const accountingUnlogged = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday,
      todayStatus: null,
      workedOutDates,
      memberPauses: pauses,
    });
    expect(accountingUnlogged.daysCounted).toBe(323); // 331 - 8 paused days through Nov 27
    expect(accountingUnlogged.workoutDays).toBe(100);

    const statsUnlogged = computeStats(
      year,
      {
        memberId: 'm1',
        name: 'Test',
        timeZone: 'America/Phoenix',
        memberToday,
        workedOutBeforeToday: 100,
        todayStatus: null,
      },
      accountingUnlogged
    );
    expect(statsUnlogged.daysCounted).toBe(323);
    expect(statsUnlogged.percent).toBeCloseTo(100 / 323, 12);

    // Logging today as no_workout keeps daysCounted at 323 (Nov 28 is paused with no workout)
    const accountingRest = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday,
      todayStatus: 'no_workout',
      workedOutDates,
      memberPauses: pauses,
    });
    expect(accountingRest.daysCounted).toBe(323);

    // With 50% goal and 162 workouts: 162 - 0.5 * 323 = +0.5 -> "On track." (0 days ahead, not 1)
    const status50 = computeGoalStatus({ type: 'percent', value: 50 }, year, 162, 323);
    expect(status50).toEqual({ state: 'on_track', daysAhead: 0 });
    expect(goalStatusText(status50)).toBe('On track.');
  });

  it('b) B1: Jan 1, Dec 30, and Dec 31 daysRemaining and attainability', () => {
    // Jan 1, 2027 unlogged, goal 365 days or 100%, 0 workouts
    const jan1 = computeMemberYearAccounting({
      year: 2027,
      memberId: 'm1',
      memberToday: '2027-01-01',
      todayStatus: null,
      workedOutDates: [],
    });
    const pace365 = computeRequiredWeeklyPace({ type: 'days', value: 365 }, 2027, jan1);
    const pace100 = computeRequiredWeeklyPace({ type: 'percent', value: 100 }, 2027, jan1);
    expect(pace365.daysRemaining).toBe(365);
    expect(pace365.isUnfeasible).toBe(false);
    expect(pace100.daysRemaining).toBe(365);
    expect(pace100.isUnfeasible).toBe(false);
    expect(validateGoalAttainability({ type: 'days', value: 365 }, 2027, jan1)).toBeNull();
    expect(validateGoalAttainability({ type: 'percent', value: 100 }, 2027, jan1)).toBeNull();

    // Dec 30, 2026 unlogged, goal 200 days, 198 workouts -> 2 days left (Dec 30 & 31)
    const dec30Workouts = getDateRangeDescending('2026-01-01', '2026-07-17').reverse(); // 198 days
    expect(dec30Workouts).toHaveLength(198);
    const dec30 = computeMemberYearAccounting({
      year: 2026,
      memberId: 'm1',
      memberToday: '2026-12-30',
      todayStatus: null,
      workedOutDates: dec30Workouts,
    });
    const paceDec30 = computeRequiredWeeklyPace({ type: 'days', value: 200 }, 2026, dec30);
    expect(paceDec30.daysRemaining).toBe(2);
    expect(paceDec30.workoutsNeeded).toBe(2);
    expect(paceDec30.isUnfeasible).toBe(false);
    expect(paceDec30.paceRequired).toBe(7);

    // Dec 31, 2026 unlogged, goal 200 days, 199 workouts -> 1 day left
    const dec31Workouts = getDateRangeDescending('2026-01-01', '2026-07-18').reverse(); // 199 days
    expect(dec31Workouts).toHaveLength(199);
    const dec31Unlogged = computeMemberYearAccounting({
      year: 2026,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: null,
      workedOutDates: dec31Workouts,
    });
    const paceDec31Unlogged = computeRequiredWeeklyPace(
      { type: 'days', value: 200 },
      2026,
      dec31Unlogged
    );
    expect(paceDec31Unlogged.daysRemaining).toBe(1);
    expect(paceDec31Unlogged.isUnfeasible).toBe(false);

    // Dec 31, 2026 logged no_workout, goal 200 days, 199 workouts -> 0 days left, unfeasible, no NaN/Infinity
    const dec31Rest = computeMemberYearAccounting({
      year: 2026,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'no_workout',
      workedOutDates: dec31Workouts,
    });
    const paceDec31Rest = computeRequiredWeeklyPace(
      { type: 'days', value: 200 },
      2026,
      dec31Rest
    );
    expect(paceDec31Rest.daysRemaining).toBe(0);
    expect(paceDec31Rest.isUnfeasible).toBe(true);
    expect(paceDec31Rest.paceRequired).toBeNull();
    expect(formatRequiredWeeklyPace(paceDec31Rest.paceRequired)).toBe('No days left');
    expect(validateGoalAttainability({ type: 'days', value: 200 }, 2026, dec31Rest)).toContain(
      'no longer attainable'
    );
  });

  it('c) B4: year 2026 with memberToday 2027-01-01 gives daysRemaining 0 and unfeasible', () => {
    const workouts190 = getDateRangeDescending('2026-01-01', '2026-07-09').reverse();
    expect(workouts190).toHaveLength(190);
    const accounting = computeMemberYearAccounting({
      year: 2026,
      memberId: 'm1',
      memberToday: '2027-01-01',
      todayStatus: null,
      workedOutDates: workouts190,
    });
    const pace = computeRequiredWeeklyPace({ type: 'days', value: 200 }, 2026, accounting);
    expect(pace.daysRemaining).toBe(0);
    expect(pace.isUnfeasible).toBe(true);
    expect(pace.paceRequired).toBeNull();
  });

  it('d) I1: 33% goal in 2026 targets 121; Goal met implies on_track and Today card shows "Goal met."', () => {
    const year = 2026;
    const goal: Goal = { type: 'percent', value: 33 };
    // Start workouts late so member goes behind before recovering to 121 by Dec 31
    const dates120 = getDateRangeDescending('2026-09-03', '2026-12-31').reverse();
    const dates121 = getDateRangeDescending('2026-09-02', '2026-12-31').reverse();
    expect(dates120).toHaveLength(120);
    expect(dates121).toHaveLength(121);

    const acc120 = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'worked_out',
      workedOutDates: dates120,
    });
    expect(isGoalMet(goal, year, acc120)).toBe(false);

    const acc121 = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'worked_out',
      workedOutDates: dates121,
    });
    expect(isGoalMet(goal, year, acc121)).toBe(true);

    const hist121 = computeMemberStatusHistory({
      year,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'worked_out',
      workedOutDates: dates121,
      goalHistory: [
        {
          memberId: 'm1',
          oldGoal: null,
          newGoal: goal,
          changedAt: '2026-01-01T12:00:00Z',
          effectiveDate: '2026-01-01',
        },
      ],
    });
    expect(hist121?.state).toBe('on_track');

    // Member who set a goal today with enough earlier workouts and has not logged today
    const goalMetToday = isGoalMet(goal, year, {
      workoutDays: 121,
      daysCounted: 331,
      effectiveTotalDays: 365,
    });
    expect(goalMetToday).toBe(true);
    expect(
      getGoalCardHeadline({ goalMet: goalMetToday, status: { state: 'not_started' } })
    ).toBe('Goal met.');
  });

  it('e) I2: unified integer ceiling target across describeGoal, formatGoalHelperText, computeRequiredWeeklyPace, countGoalDirections', () => {
    const year = 2026; // 365 days
    // Hand calculations:
    // 33%: ceil(365 * 33 / 100) = ceil(120.45) = 121
    // 1%:  ceil(365 * 1 / 100)  = ceil(3.65)   = 4
    // 34%: ceil(365 * 34 / 100) = ceil(124.10) = 125
    // 100%: ceil(365 * 100 / 100) = 365
    // 200 days: ceil(365 * 200 / 365) = 200
    expect(computeWorkoutsTarget({ type: 'percent', value: 33 }, year, 365)).toBe(121);
    expect(computeWorkoutsTarget({ type: 'percent', value: 1 }, year, 365)).toBe(4);
    expect(computeWorkoutsTarget({ type: 'percent', value: 34 }, year, 365)).toBe(125);
    expect(computeWorkoutsTarget({ type: 'percent', value: 100 }, year, 365)).toBe(365);
    expect(computeWorkoutsTarget({ type: 'days', value: 200 }, year, 365)).toBe(200);

    const g33: Goal = { type: 'percent', value: 33 };
    expect(describeGoal(g33, year)).toBe('33% of days (about 121 days)');
    expect(formatGoalHelperText(g33, year)).toContain('121 days');
    expect(
      formatGoalHelperText(g33, year, {
        workoutDays: 100,
        daysCounted: 332,
        effectiveTotalDays: 365,
      })
    ).toContain('121 days');
    expect(
      computeRequiredWeeklyPace(g33, year, {
        workoutDays: 100,
        daysCounted: 332,
        effectiveTotalDays: 365,
      }).workoutsGoal
    ).toBe(121);

    // 120 days -> 33% (121) is raised; 121 days -> 33% (121) is equal (neither)
    expect(
      countGoalDirections(
        [
          { oldGoal: { type: 'days', value: 120 }, newGoal: g33 },
          { oldGoal: { type: 'days', value: 121 }, newGoal: g33 },
        ],
        year
      )
    ).toEqual({ raised: 1, lowered: 0 });
  });

  it('f) D1: days goal 200 in 2026 with 30 excluded paused days has target 184', () => {
    const year = 2026;
    const goal: Goal = { type: 'days', value: 200 };
    const octPauses: MemberPause[] = [
      { memberId: 'm1', year, startDate: '2026-10-01', endDate: '2026-10-30' },
    ];
    const workouts183 = getDateRangeDescending('2026-01-01', '2026-07-02').reverse();
    const workouts184 = getDateRangeDescending('2026-01-01', '2026-07-03').reverse();
    const workouts190 = getDateRangeDescending('2026-01-01', '2026-07-09').reverse();

    const acc183 = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'no_workout',
      workedOutDates: workouts183,
      memberPauses: octPauses,
    });
    expect(acc183.effectiveTotalDays).toBe(335);
    expect(isGoalMet(goal, year, acc183)).toBe(false);

    const acc184 = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'no_workout',
      workedOutDates: workouts184,
      memberPauses: octPauses,
    });
    expect(
      computeRequiredWeeklyPace(goal, year, acc184).workoutsGoal
    ).toBe(184);
    expect(isGoalMet(goal, year, acc184)).toBe(true);

    const acc190 = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'no_workout',
      workedOutDates: workouts190,
      memberPauses: octPauses,
    });
    const pace190 = computeRequiredWeeklyPace(goal, year, acc190);
    expect(pace190.isUnfeasible).toBe(false);
    const hist190 = computeMemberStatusHistory({
      year,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'no_workout',
      workedOutDates: workouts190,
      memberPauses: octPauses,
      goalHistory: [
        {
          memberId: 'm1',
          oldGoal: null,
          newGoal: goal,
          changedAt: '2026-01-01T12:00:00Z',
          effectiveDate: '2026-01-01',
        },
      ],
    });
    expect(hist190?.state).toBe('on_track');
  });

  it('g) D2: workout on a paused day makes that day counted (100%, not 200%)', () => {
    const year = 2026;
    const memberToday = '2026-01-02';
    const pauses: MemberPause[] = [
      { memberId: 'm1', year, startDate: '2026-01-02', endDate: '2026-01-02' },
    ];

    const workedAcc = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday,
      todayStatus: 'worked_out',
      workedOutDates: ['2026-01-01', '2026-01-02'],
      memberPauses: pauses,
    });
    expect(workedAcc.daysCounted).toBe(2);
    expect(workedAcc.workoutDays).toBe(2);
    const workedStats = computeStats(
      year,
      {
        memberId: 'm1',
        name: 'Test',
        timeZone: 'UTC',
        memberToday,
        workedOutBeforeToday: 1,
        todayStatus: 'worked_out',
      },
      workedAcc
    );
    expect(workedStats.percent).toBe(1);

    const restAcc = computeMemberYearAccounting({
      year,
      memberId: 'm1',
      memberToday,
      todayStatus: 'no_workout',
      workedOutDates: ['2026-01-01'],
      memberPauses: pauses,
    });
    expect(restAcc.daysCounted).toBe(1);
    expect(restAcc.workoutDays).toBe(1);
  });

  it('h) I4: unlogged banner and History Only-unlogged filter use the exact same list', () => {
    const logged = getDateRangeDescending('2026-01-01', '2026-11-26');
    const unlogged = getUnloggedPastDates(2026, '2026-11-28', logged, 'm1', []);
    expect(unlogged).toEqual(['2026-11-27']);
    expect(getUnloggedDates(2026, '2026-11-28', logged)).toEqual(unlogged);

    const pausedNov27 = getUnloggedPastDates(2026, '2026-11-28', logged, 'm1', [
      { memberId: 'm1', year: 2026, startDate: '2026-11-27', endDate: '2026-11-27' },
    ]);
    expect(pausedNov27).toEqual([]);
  });

  it('i) I7: goal change effectiveDate shifted to 2027-01-01 clamps to 2026-12-31', () => {
    const hist = computeMemberStatusHistory({
      year: 2026,
      memberId: 'm1',
      memberToday: '2026-12-31',
      todayStatus: 'worked_out',
      workedOutDates: ['2026-12-31'],
      goalHistory: [
        {
          memberId: 'm1',
          oldGoal: null,
          newGoal: { type: 'days', value: 1 },
          changedAt: '2027-01-01T06:30:00Z',
          effectiveDate: '2027-01-01',
        },
      ],
    });
    expect(hist).not.toBeNull();
    expect(hist?.lastEvaluatedDate).toBe('2026-12-31');
    expect(hist?.state).toBe('on_track');
  });

  it('j) D3: MockDataClient deletes same-day pause/resume and keeps Nov 27 endDate on next-day resume', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-27T18:00:00Z'));
      const client = new MockDataClient('test');
      const year = 2026;

      // Same-day pause & resume leaves no pause row for m-jan
      await client.setMemberPause('m-jan', year, true);
      expect((await client.getMemberPauses(year)).filter((p) => p.memberId === 'm-jan')).toHaveLength(1);
      await client.setMemberPause('m-jan', year, false);
      expect((await client.getMemberPauses(year)).filter((p) => p.memberId === 'm-jan')).toHaveLength(0);

      // Pause on Nov 27, resume on Nov 28 -> keeps endDate = 2026-11-27
      await client.setMemberPause('m-jan', year, true);
      vi.setSystemTime(new Date('2026-11-28T18:00:00Z'));
      await client.setMemberPause('m-jan', year, false);
      const janPauses = (await client.getMemberPauses(year)).filter((p) => p.memberId === 'm-jan');
      expect(janPauses).toHaveLength(1);
      expect(janPauses[0].startDate).toBe('2026-11-27');
      expect(janPauses[0].endDate).toBe('2026-11-27');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('k) Deterministic consistency grid across goals, years, pauses, dates, and workout counts', () => {
  const goals: Goal[] = [
    { type: 'days', value: 1 },
    { type: 'days', value: 50 },
    { type: 'days', value: 100 },
    { type: 'days', value: 200 },
    { type: 'days', value: 365 },
    { type: 'percent', value: 1 },
    { type: 'percent', value: 10 },
    { type: 'percent', value: 33 },
    { type: 'percent', value: 34 },
    { type: 'percent', value: 50 },
    { type: 'percent', value: 75 },
    { type: 'percent', value: 100 },
  ];

  const years = [2026, 2028];
  const pauseModes = ['none', 'oct30', 'active_today'] as const;
  const todayModes = [
    'jan1_unlogged',
    'midyear_logged',
    'midyear_unlogged',
    'dec31_logged',
  ] as const;

  it('satisfies all 6 invariants across every valid combination in the grid', () => {
    let combinationsRun = 0;

    for (const year of years) {
      const yearDays = dateDaysInYear(year);
      const allYearDates = enumRange(`${year}-01-01`, `${year}-12-31`);

      for (const todayMode of todayModes) {
        const memberToday =
          todayMode === 'jan1_unlogged'
            ? `${year}-01-01`
            : todayMode === 'dec31_logged'
            ? `${year}-12-31`
            : `${year}-07-01`;
        const todayStatus: DayStatus | null =
          todayMode === 'jan1_unlogged' || todayMode === 'midyear_unlogged'
            ? null
            : 'no_workout';

        for (const pauseMode of pauseModes) {
          const memberPauses: MemberPause[] = [];
          if (pauseMode === 'oct30') {
            memberPauses.push({
              memberId: 'm1',
              year,
              startDate: `${year}-10-01`,
              endDate: `${year}-10-30`,
            });
          } else if (pauseMode === 'active_today') {
            memberPauses.push({
              memberId: 'm1',
              year,
              startDate: memberToday,
              endDate: null,
            });
          }

          const pauseSummary = computeMemberPauseSummary(
            'm1',
            memberPauses,
            year,
            memberToday
          );
          const pausedSet = new Set(pauseSummary.pausedDates);

          const lastCompletedDay =
            todayStatus !== null
              ? memberToday
              : memberToday === `${year}-01-01`
              ? null
              : `${year}-06-30`;

          const availableNonPausedDates =
            lastCompletedDay === null
              ? []
              : allYearDates.filter((d) => d <= lastCompletedDay && !pausedSet.has(d));

          const effectiveDaysIfNoPauseWorkouts = Math.max(
            0,
            yearDays - pauseSummary.pausedDates.length
          );

          for (const goal of goals) {
            const target = computeWorkoutsTarget(
              goal,
              year,
              effectiveDaysIfNoPauseWorkouts
            );
            const rawCounts = [
              0,
              Math.max(0, target - 1),
              target,
              target + 1,
              availableNonPausedDates.length,
            ];
            const uniqueCounts = Array.from(
              new Set(
                rawCounts.filter((c) => c >= 0 && c <= availableNonPausedDates.length)
              )
            );

            for (const workoutCount of uniqueCounts) {
              combinationsRun += 1;
              const workedOutDates = availableNonPausedDates.slice(0, workoutCount);

              const accounting = computeMemberYearAccounting({
                year,
                memberId: 'm1',
                memberToday,
                todayStatus,
                workedOutDates,
                memberPauses,
              });

              const stats = computeStats(
                year,
                {
                  memberId: 'm1',
                  name: 'Test',
                  timeZone: 'UTC',
                  memberToday,
                  workedOutBeforeToday: workedOutDates.filter((d) => d < memberToday)
                    .length,
                  todayStatus,
                },
                accounting
              );

              const pace = computeRequiredWeeklyPace(goal, year, accounting);
              const met = isGoalMet(goal, year, accounting);
              const statusHist = computeMemberStatusHistory({
                year,
                memberId: 'm1',
                memberToday,
                todayStatus,
                workedOutDates,
                memberPauses,
                goalHistory: [
                  {
                    memberId: 'm1',
                    oldGoal: null,
                    newGoal: goal,
                    changedAt: `${year}-01-01T00:00:00Z`,
                    effectiveDate: `${year}-01-01`,
                  },
                ],
              });

              // TodayCard & StatsList shared status derivation
              const baseGoalStatus = computeGoalStatus(
                goal,
                year,
                stats.workoutDays,
                stats.daysCounted
              );
              const alignedStatus =
                statusHist === null
                  ? ({ state: 'not_started' } as const)
                  : statusHist.state === 'on_track'
                  ? ({
                      state: 'on_track',
                      daysAhead:
                        baseGoalStatus.state === 'on_track'
                          ? (baseGoalStatus.daysAhead ?? 0)
                          : 0,
                    } as const)
                  : ({
                      state: 'behind',
                      daysBehind: baseGoalStatus.daysBehind,
                    } as const);
              const todayHeadline = getGoalCardHeadline({
                goalMet: met,
                status: alignedStatus,
              });

              // Invariant 1: Goal met implies state is on_track (when evaluated days exist)
              if (met && statusHist !== null) {
                expect(statusHist.state).toBe('on_track');
              }

              // Invariant 2: Once the year is fully completed, Goal met === (final gap >= 0)
              if (todayMode === 'dec31_logged' && statusHist !== null) {
                const finalGap = statusHist.gaps[statusHist.gaps.length - 1].gap;
                expect(met).toBe(finalGap >= 0);
              }

              // Invariant 3: isUnfeasible === (workoutsNeeded > daysRemaining)
              expect(pace.isUnfeasible).toBe(pace.workoutsNeeded > pace.daysRemaining);

              // Invariant 4: daysRemaining >= 0 and no NaN or Infinity anywhere
              expect(pace.daysRemaining).toBeGreaterThanOrEqual(0);
              expect(Number.isFinite(accounting.daysCounted)).toBe(true);
              expect(Number.isFinite(accounting.workoutDays)).toBe(true);
              expect(Number.isFinite(pace.workoutsGoal)).toBe(true);
              expect(Number.isFinite(pace.workoutsNeeded)).toBe(true);
              expect(Number.isFinite(pace.daysRemaining)).toBe(true);
              if (pace.paceRequired !== null) {
                expect(Number.isFinite(pace.paceRequired)).toBe(true);
              }
              if (stats.percent !== null) {
                expect(Number.isFinite(stats.percent)).toBe(true);
              }
              if (statusHist !== null) {
                for (const g of statusHist.gaps) {
                  expect(Number.isFinite(g.gap)).toBe(true);
                }
              }

              // Invariant 5: Today card status and group-list status agree
              if (met) {
                expect(todayHeadline).toBe('Goal met.');
              } else if (statusHist === null) {
                expect(todayHeadline).toBe('Log today to start tracking your goal.');
              } else if (statusHist.state === 'on_track') {
                expect(todayHeadline.startsWith('On track')).toBe(true);
              } else {
                expect(todayHeadline).toBe('Behind pace.');
              }

              // Invariant 6: daysCounted never exceeds calendar days elapsed
              const calendarElapsed =
                lastCompletedDay === null ? 0 : dateDayOfYear(lastCompletedDay);
              expect(stats.daysCounted).toBeLessThanOrEqual(calendarElapsed);
            }
          }
        }
      }
    }

    // Verify a meaningful number of combinations actually executed
    expect(combinationsRun).toBeGreaterThan(500);
  });
});
