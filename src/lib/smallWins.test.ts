import { describe, expect, it } from 'vitest';
import type { GoalHistoryEntry, MemberPause, Plan, PlanRoutine } from '../data/types';
import { computeTodayCelebration } from './smallWins';

function isoSpan(startDate: string, count: number): string[] {
  const [y, m, d] = startDate.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  });
}

const YEAR = 2027;
const MEMBER_ID = 'm1';

describe('computeTodayCelebration (Small Wins)', () => {
  it('stays silent when Small Wins mode is off and preserves built-in big milestones', () => {
    // 10th workout is silent when mode === 'off'
    const off10 = computeTodayCelebration({
      mode: 'off',
      year: YEAR,
      targetDate: '2027-01-20',
      memberId: MEMBER_ID,
      memberToday: '2027-01-20',
      todayStatus: null,
      workedOutDates: isoSpan('2027-01-01', 9),
      goal: { type: 'percent', value: 50 },
    });
    expect(off10.message).toBeNull();

    // 50th workout still fires even when mode === 'off'
    const off50 = computeTodayCelebration({
      mode: 'off',
      year: YEAR,
      targetDate: '2027-03-01',
      memberId: MEMBER_ID,
      memberToday: '2027-03-01',
      todayStatus: null,
      workedOutDates: isoSpan('2027-01-01', 49),
      goal: { type: 'percent', value: 50 },
    });
    expect(off50.message).toBe('50th workout of the year');

    // Goal completion beats any Small Win even when mode === 'more'
    const goalComplete = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-01-20',
      memberId: MEMBER_ID,
      memberToday: '2027-01-20',
      todayStatus: null,
      workedOutDates: isoSpan('2027-01-01', 9),
      goal: { type: 'days', value: 10 },
    });
    expect(goalComplete.isGoalCompletion).toBe(true);
    expect(goalComplete.message).toBe('2027 Goal Complete!');
  });

  it('celebrates New best streak once on record-breaking day in Less without repeating next day', () => {
    const priorRuns = [
      ...isoSpan('2027-01-01', 5), // 5-day best closed streak
    ];
    // New streak starting Jan 10 -> reaches 6 days on Jan 15 (beats 5-day record)
    const day6 = computeTodayCelebration({
      mode: 'less',
      year: YEAR,
      targetDate: '2027-01-15',
      memberId: MEMBER_ID,
      memberToday: '2027-01-15',
      todayStatus: null,
      workedOutDates: [...priorRuns, ...isoSpan('2027-01-10', 5)],
      goal: null,
    });
    expect(day6.message).toBe('New best streak!');
    expect(day6.subtitle).toContain('6 days in a row');
    expect(day6.smallWinId).toBe('best_streak:2027-01-10');

    // Day 7 of the exact same streak does NOT repeat New best streak!
    const day7 = computeTodayCelebration({
      mode: 'less',
      year: YEAR,
      targetDate: '2027-01-16',
      memberId: MEMBER_ID,
      memberToday: '2027-01-16',
      todayStatus: null,
      workedOutDates: [...priorRuns, ...isoSpan('2027-01-10', 6)],
      goal: null,
      seenWinIds: new Set([day6.smallWinId!]),
    });
    expect(day7.message).not.toBe('New best streak!');
  });

  it('celebrates Back on track, Strong comeback, Welcome back from pause, Mid-milestones, and Perfect week in Less', () => {
    const goalHistory: GoalHistoryEntry[] = [
      {
        memberId: MEMBER_ID,
        oldGoal: null,
        newGoal: { type: 'percent', value: 50 },
        changedAt: '2027-01-01T08:00:00Z',
        effectiveDate: '2027-01-01',
      },
    ];

    // Behind Jan 7..13 (4/13, 3/7..5/13) -> Jan 14 log gives 7/14 = 50% (On track after >= 5 behind days)
    const backOnTrack = computeTodayCelebration({
      mode: 'less',
      year: YEAR,
      targetDate: '2027-01-14',
      memberId: MEMBER_ID,
      memberToday: '2027-01-14',
      todayStatus: null,
      workedOutDates: [
        '2027-01-01',
        '2027-01-02',
        '2027-01-10',
        '2027-01-11',
        '2027-01-12',
        '2027-01-13',
      ],
      goal: { type: 'percent', value: 50 },
      goalHistory,
    });
    expect(backOnTrack.message).toBe('Back on track!');

    // Strong comeback: workout Jan 1-2, break Jan 3-15 (>= 7 unpaused days), then Jan 16, Jan 18, Jan 19
    const comeback = computeTodayCelebration({
      mode: 'less',
      year: YEAR,
      targetDate: '2027-01-19',
      memberId: MEMBER_ID,
      memberToday: '2027-01-19',
      todayStatus: null,
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-16', '2027-01-18'],
      goal: null,
    });
    expect(comeback.message).toBe('Strong comeback!');

    // Welcome back from pause (>= 2 paused days)
    const pauses: MemberPause[] = [
      { memberId: MEMBER_ID, year: YEAR, startDate: '2027-01-05', endDate: '2027-01-10' },
    ];
    const pauseReturn = computeTodayCelebration({
      mode: 'less',
      year: YEAR,
      targetDate: '2027-01-12',
      memberId: MEMBER_ID,
      memberToday: '2027-01-12',
      todayStatus: null,
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goal: null,
      memberPauses: pauses,
    });
    expect(pauseReturn.message).toBe('Welcome back!');

    // 25th workout mid-milestone
    const w25Dates = [
      ...isoSpan('2027-01-01', 4),
      ...isoSpan('2027-01-10', 4),
      ...isoSpan('2027-01-20', 4),
      ...isoSpan('2027-02-01', 4),
      ...isoSpan('2027-02-10', 4),
      ...isoSpan('2027-02-20', 4),
    ]; // 24 non-overlapping days (longest streak 4 so no best-streak conflict)
    const milestone25 = computeTodayCelebration({
      mode: 'less',
      year: YEAR,
      targetDate: '2027-03-01',
      memberId: MEMBER_ID,
      memberToday: '2027-03-01',
      todayStatus: null,
      workedOutDates: w25Dates,
      goal: null,
    });
    expect(milestone25.message).toBe('25th workout of the year');

    // Perfect week (7 in a row) only fires when overall year rate < 75%
    const priorLow = ['2027-01-01', '2027-01-10', '2027-01-15', '2027-01-20'];
    const perfectWeekLow = computeTodayCelebration({
      mode: 'less',
      year: YEAR,
      targetDate: '2027-02-16',
      memberId: MEMBER_ID,
      memberToday: '2027-02-16',
      todayStatus: null,
      workedOutDates: [...priorLow, ...isoSpan('2027-02-10', 6)],
      goal: null,
    });
    expect(perfectWeekLow.message).toBe('Perfect week!');
  });

  it('triggers personalized Unusual Streak for high-goal 90% members without needing all-time record', () => {
    // Earlier 32-day record in Jan-Feb, then 3 closed typical ~14-day streaks separated by 1 rest day
    const workouts = [
      ...isoSpan('2027-01-01', 32), // closed run 32
      ...isoSpan('2027-02-04', 14), // closed run 14
      ...isoSpan('2027-02-19', 14), // closed run 14
      ...isoSpan('2027-03-06', 14), // closed run 14 -> median of [32, 14, 14, 14] = 14 -> stretchTarget = round(14*1.75) = 25!
      ...isoSpan('2027-03-22', 24), // 25th consecutive day is Apr 15
    ];
    const april15 = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-04-15',
      memberId: MEMBER_ID,
      memberToday: '2027-04-15',
      todayStatus: null,
      workedOutDates: workouts,
      goal: { type: 'percent', value: 90 },
    });
    expect(april15.message).toBe('25 days in a row!');
    expect(april15.subtitle).toBe('Longer than your usual 14-day streak');
  });

  it('strictly resets Plan Follow-Through streak if a planned workout day was missed/rested in between', () => {
    const planMap = new Map<string, Plan>([
      ['2027-02-01', { memberId: MEMBER_ID, date: '2027-02-01', text: 'run', updatedAt: '' }],
      ['2027-02-02', { memberId: MEMBER_ID, date: '2027-02-02', text: 'run', updatedAt: '' }],
      ['2027-02-03', { memberId: MEMBER_ID, date: '2027-02-03', text: 'run', updatedAt: '' }],
      ['2027-02-04', { memberId: MEMBER_ID, date: '2027-02-04', text: 'run', updatedAt: '' }],
    ]);

    // Planned Mon-Thu, worked out Mon (Feb 1), RESTED Tue (Feb 2), worked out Wed (Feb 3) -> logging Thu (Feb 4) is only 2 in a row!
    const brokenPlan = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-02-04',
      memberId: MEMBER_ID,
      memberToday: '2027-02-04',
      todayStatus: null,
      workedOutDates: ['2027-01-10', '2027-01-20', '2027-02-01', '2027-02-03'],
      goal: null,
      memberPlanMap: planMap,
    });
    expect(brokenPlan.message).not.toBe('Stuck to the plan!');

    // Planned Mon (Feb 8), Wed (Feb 10), Thu (Feb 11) with Tue unscheduled -> all 3 consecutive planned days kept!
    const routines: PlanRoutine[] = [];
    const strictMap = new Map<string, Plan>([
      ['2027-02-08', { memberId: MEMBER_ID, date: '2027-02-08', text: 'run', updatedAt: '' }],
      ['2027-02-10', { memberId: MEMBER_ID, date: '2027-02-10', text: 'lift', updatedAt: '' }],
      ['2027-02-11', { memberId: MEMBER_ID, date: '2027-02-11', text: 'yoga', updatedAt: '' }],
    ]);
    const keptPlan = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-02-11',
      memberId: MEMBER_ID,
      memberToday: '2027-02-11',
      todayStatus: null,
      workedOutDates: ['2027-01-15', '2027-02-02', '2027-02-08', '2027-02-10'],
      goal: null,
      memberPlanMap: strictMap,
      memberRoutines: routines,
    });
    expect(keptPlan.message).toBe('Stuck to the plan!');
    expect(keptPlan.subtitle).toBe('3 planned workouts in a row');

    // Dynamic plan norm: routine user with typical 3-day planned streaks (3 closed runs of 3)
    // stays quiet at 3 and celebrates at round(3 * 1.75) = 5 planned days in a row.
    const mwRoutine: PlanRoutine[] = [
      {
        id: 'r1',
        memberId: MEMBER_ID,
        text: 'lift',
        frequency: 'weekly',
        weekdays: [1, 3, 5], // Mon, Wed, Fri planned
        monthlyOrdinal: null,
        startDate: '2027-02-01',
        endDate: null,
        isActive: true,
        isDeleted: false,
        createdAt: '2027-02-01T00:00:00Z',
        updatedAt: '2027-02-01T00:00:00Z',
      },
    ];
    // 3 closed planned runs of 3 (missing Sat/Fri gap breaks each run cleanly):
    // Run 1: Feb 1, 3, 5 (missed Feb 8)
    // Run 2: Feb 10, 12, 15 (missed Feb 17)
    // Run 3: Feb 19, 22, 24 (missed Feb 26)
    // Active run: Mar 1, 3, 5, 8, and logging Mar 10 (5th planned workout in a row)
    const routineWorkouts = [
      '2027-01-05',
      '2027-02-01',
      '2027-02-03',
      '2027-02-05',
      '2027-02-10',
      '2027-02-12',
      '2027-02-15',
      '2027-02-19',
      '2027-02-22',
      '2027-02-24',
      '2027-03-01',
      '2027-03-03',
      '2027-03-05',
      '2027-03-08',
    ];
    // On Mar 5 (3rd planned workout of active run), stays quiet because 3 is typical!
    const routineAt3 = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-03-05',
      memberId: MEMBER_ID,
      memberToday: '2027-03-05',
      todayStatus: null,
      workedOutDates: routineWorkouts.slice(0, 12), // Mar 1, Mar 3 before Mar 5
      goal: null,
      memberRoutines: mwRoutine,
    });
    expect(routineAt3.message).not.toBe('Stuck to the plan!');

    // On Mar 10 (5th planned workout in a row, and Mar 8 was prior workout — note Mar 1 is first of March, Mar 10 is clean), fires 5!
    const routineAt5 = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-03-10',
      memberId: MEMBER_ID,
      memberToday: '2027-03-10',
      todayStatus: null,
      workedOutDates: routineWorkouts,
      goal: null,
      memberRoutines: mwRoutine,
    });
    expect(routineAt5.message).toBe('Stuck to the plan!');
    expect(routineAt5.subtitle).toBe('5 planned workouts in a row');
  });

  it('triggers First workout of month and Strong week without "already" in More mode', () => {
    const firstFeb = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-02-02',
      memberId: MEMBER_ID,
      memberToday: '2027-02-02',
      todayStatus: null,
      workedOutDates: ['2027-01-10', '2027-01-25'],
      goal: null,
    });
    expect(firstFeb.message).toBe('First workout of February!');

    // End of week (Saturday Feb 13) hitting 4th workout of Sun Feb 7..Sat Feb 13 (50% goal -> target 4)
    const strongWeekSat = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-02-13',
      memberId: MEMBER_ID,
      memberToday: '2027-02-13',
      todayStatus: null,
      workedOutDates: ['2027-02-01', '2027-02-07', '2027-02-09', '2027-02-11'],
      goal: { type: 'percent', value: 50 },
    });
    expect(strongWeekSat.message).toBe('Big week!');
    expect(strongWeekSat.subtitle).toBe('4 workouts this week');
    expect(strongWeekSat.subtitle).not.toContain('already');
  });

  it('suppresses unseen wins once recorded in seenWinIds', () => {
    const seen = new Set<string>(['month_first:2027-02']);
    const repeated = computeTodayCelebration({
      mode: 'more',
      year: YEAR,
      targetDate: '2027-02-02',
      memberId: MEMBER_ID,
      memberToday: '2027-02-02',
      todayStatus: null,
      workedOutDates: ['2027-01-10', '2027-01-25'],
      goal: null,
      seenWinIds: seen,
    });
    expect(repeated.message).toBeNull();
  });
});
