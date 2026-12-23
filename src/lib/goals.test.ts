import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import { dayOfYear, daysInYear } from './dates';
import {
  computeGoalStatus,
  computeRequiredWeeklyPace,
  computeWorkoutLogCelebration,
  computeWorkoutsTarget,
  describeGoal,
  describeGoalShort,
  formatGoalHelperText,
  formatRequiredWeeklyPace,
  formatWeeklyDays,
  formatWeeklyPace,
  getGoalCardHeadline,
  getWorkoutCelebrationInfo,
  getWorkoutCelebrationMessage,
  goalStatusText,
  isGoalMet,
  isLastTwoWeeksOfYear,
  validateGoalAttainability,
  validateGoalInput,
  type GoalPaceAccounting,
} from './goals';

function makeAccounting(
  year: number,
  workoutDays: number,
  todayDateStr: string,
  pausedDays = 0,
  todayLogged = true
): GoalPaceAccounting {
  const effectiveTotalDays = Math.max(0, daysInYear(year) - pausedDays);
  const calendarElapsed = todayLogged
    ? dayOfYear(todayDateStr)
    : Math.max(0, dayOfYear(todayDateStr) - 1);
  const daysCounted = Math.max(0, calendarElapsed - pausedDays);
  return {
    workoutDays,
    daysCounted,
    effectiveTotalDays,
  };
}

describe('validateGoalInput', () => {
  const year = 2027;

  it('validates days goal input', () => {
    expect(validateGoalInput('days', 0, year)).toBe('Days must be between 1 and 365.');
    expect(validateGoalInput('days', 366, year)).toBe('Days must be between 1 and 365.');
    expect(validateGoalInput('days', 1.5, year)).toBe('Enter a whole number.');
    expect(validateGoalInput('days', NaN, year)).toBe('Enter a whole number.');
    expect(validateGoalInput('days', 1, year)).toBeNull();
    expect(validateGoalInput('days', 365, year)).toBeNull();
  });

  it('validates percent goal input', () => {
    expect(validateGoalInput('percent', 0, year)).toBe('Percent must be between 1 and 100.');
    expect(validateGoalInput('percent', 101, year)).toBe('Percent must be between 1 and 100.');
    expect(validateGoalInput('percent', 1, year)).toBeNull();
    expect(validateGoalInput('percent', 100, year)).toBeNull();
  });

  it('allows days 366 for leap year 2028', () => {
    expect(validateGoalInput('days', 366, 2028)).toBeNull();
  });
});

describe('validateGoalAttainability', () => {
  const year = 2026;

  it('passes when goal is attainable', () => {
    // 75% on 2026-11-02 (day 306, logged) with 220 completed workouts: requires ~6.4 days/wk
    const res = validateGoalAttainability(
      { type: 'percent', value: 75 },
      year,
      makeAccounting(year, 220, '2026-11-02')
    );
    expect(res).toBeNull();
  });

  it('rejects unattainable percent goal (exceeds 7 days/wk)', () => {
    // 90% in mid-June (day 166, logged) with only 10 workouts: requires ~11.2 days/wk
    const res = validateGoalAttainability(
      { type: 'percent', value: 90 },
      year,
      makeAccounting(year, 10, '2026-06-15')
    );
    expect(res).toBe('This goal is no longer attainable this year (requires ~11.2 days/week).');
  });

  it('rejects unattainable days goal (workouts needed > days remaining)', () => {
    // 300 days goal on day 200 (logged) with 10 completed: requires 290 more with only 165 days left
    const res = validateGoalAttainability(
      { type: 'days', value: 300 },
      year,
      makeAccounting(year, 10, '2026-07-19')
    );
    expect(res).toBe('This goal is no longer attainable this year (requires ~12.3 days/week).');
  });

  it('passes when goal has already been achieved', () => {
    const res = validateGoalAttainability(
      { type: 'days', value: 100 },
      year,
      makeAccounting(year, 105, '2026-07-19')
    );
    expect(res).toBeNull();
  });

  it('takes paused days into account', () => {
    // 60% goal with 30 paused days
    // Effective total days = 335 -> W_goal = ceil(335 * 60 / 100) = 201
    // Day 250 (logged) with 30 paused days elapsed -> active elapsed = 220 -> remaining = 335 - 220 = 115
    // Completed 50 workouts -> needed = 151
    // 151 > 115 -> pace = (151 / 115) * 7 = 9.19...
    const res = validateGoalAttainability(
      { type: 'percent', value: 60 },
      year,
      makeAccounting(year, 50, '2026-09-07', 30)
    );
    expect(res).toBe('This goal is no longer attainable this year (requires ~9.2 days/week).');
  });
});

describe('computeGoalStatus', () => {
  const year = 2027;

  it('returns not_started when daysCounted is 0', () => {
    expect(computeGoalStatus({ type: 'days', value: 200 }, year, 0, 0)).toEqual({
      state: 'not_started',
    });
  });

  it('handles days goal pace: 55 of 100 is on track with 0 days ahead', () => {
    expect(computeGoalStatus({ type: 'days', value: 200 }, year, 55, 100)).toEqual({
      state: 'on_track',
      daysAhead: 0,
    });
  });

  it('handles days goal pace: 54 of 100 is behind with 1 day behind', () => {
    expect(computeGoalStatus({ type: 'days', value: 200 }, year, 54, 100)).toEqual({
      state: 'behind',
      daysBehind: 1,
    });
  });

  it('handles percent goal pace: 5 of 10 for 50% is on track with 0 days ahead', () => {
    expect(computeGoalStatus({ type: 'percent', value: 50 }, year, 5, 10)).toEqual({
      state: 'on_track',
      daysAhead: 0,
    });
  });

  it('handles percent goal pace: 4 of 10 for 50% is behind with 1 day behind', () => {
    expect(computeGoalStatus({ type: 'percent', value: 50 }, year, 4, 10)).toEqual({
      state: 'behind',
      daysBehind: 1,
    });
  });

  it('handles percent goal pace: 20 of 30 for 50% is on track with 5 days ahead', () => {
    expect(computeGoalStatus({ type: 'percent', value: 50 }, year, 20, 30)).toEqual({
      state: 'on_track',
      daysAhead: 5,
    });
  });
});

describe('describeGoal', () => {
  const year = 2027;

  it('describes days goal', () => {
    expect(describeGoal({ type: 'days', value: 200 }, year)).toBe(
      '200 days (about 55% of the year)'
    );
  });

  it('describes percent goal', () => {
    expect(describeGoal({ type: 'percent', value: 60 }, year)).toBe(
      '60% of days (about 219 days)'
    );
  });
});

describe('describeGoalShort and goalStatusText', () => {
  it('formats describeGoalShort singular and plural forms for days', () => {
    expect(describeGoalShort({ type: 'days', value: 1 })).toBe('1 day');
    expect(describeGoalShort({ type: 'days', value: 2 })).toBe('2 days');
    expect(describeGoalShort({ type: 'percent', value: 50 })).toBe('50%');
  });

  it('formats goalStatusText for not_started', () => {
    expect(goalStatusText({ state: 'not_started' })).toBe(
      'Log today to start tracking your goal.'
    );
  });

  it('formats goalStatusText for on_track (0 days ahead)', () => {
    expect(goalStatusText({ state: 'on_track', daysAhead: 0 })).toBe('On track.');
  });

  it('formats goalStatusText for on_track with singular (1 day ahead) and plural (2 days ahead)', () => {
    expect(goalStatusText({ state: 'on_track', daysAhead: 1 })).toBe(
      'On track, 1 day ahead of pace.'
    );
    expect(goalStatusText({ state: 'on_track', daysAhead: 2 })).toBe(
      'On track, 2 days ahead of pace.'
    );
  });

  it('formats goalStatusText for behind', () => {
    expect(goalStatusText({ state: 'behind', daysBehind: 1 })).toBe('Behind pace.');
    expect(goalStatusText({ state: 'behind', daysBehind: 30 })).toBe('Behind pace.');
  });
});

describe('formatWeeklyPace', () => {
  const year = 2027; // 365 days

  it('calculates weekly pace for percentage goals', () => {
    expect(formatWeeklyPace({ type: 'percent', value: 75 }, year)).toBe('~5.3 days / wk');
    expect(formatWeeklyPace({ type: 'percent', value: 50 }, year)).toBe('~3.5 days / wk');
    expect(formatWeeklyPace({ type: 'percent', value: 100 }, year)).toBe('~7 days / wk');
    expect(formatWeeklyPace({ type: 'percent', value: 14 }, year)).toBe('~1 day / wk');
  });

  it('calculates weekly pace for days goals', () => {
    // 200 / 365 * 7 = 3.8356... -> 3.8
    expect(formatWeeklyPace({ type: 'days', value: 200 }, year)).toBe('~3.8 days / wk');
    // 52 / 365 * 7 = 0.997... -> 1
    expect(formatWeeklyPace({ type: 'days', value: 52 }, year)).toBe('~1 day / wk');
    // 365 / 365 * 7 = 7
    expect(formatWeeklyPace({ type: 'days', value: 365 }, year)).toBe('~7 days / wk');
  });
});

describe('formatWeeklyDays', () => {
  const year = 2027; // 365 days

  it('formats weekly days for percentage goals', () => {
    expect(formatWeeklyDays({ type: 'percent', value: 75 }, year)).toBe('~5.3 days/week');
    expect(formatWeeklyDays({ type: 'percent', value: 50 }, year)).toBe('~3.5 days/week');
    expect(formatWeeklyDays({ type: 'percent', value: 100 }, year)).toBe('~7 days/week');
    expect(formatWeeklyDays({ type: 'percent', value: 14 }, year)).toBe('~1 day/week');
  });

  it('formats weekly days for days goals', () => {
    expect(formatWeeklyDays({ type: 'days', value: 200 }, year)).toBe('~3.8 days/week');
    expect(formatWeeklyDays({ type: 'days', value: 52 }, year)).toBe('~1 day/week');
    expect(formatWeeklyDays({ type: 'days', value: 365 }, year)).toBe('~7 days/week');
  });
});

describe('computeRequiredWeeklyPace and formatRequiredWeeklyPace', () => {
  const year = 2026; // 365 days

  it('computes dynamic required pace accurately when feasible', () => {
    // 75% of 365 = ceil(273.75) = 274
    // 2026-11-02 (day 306, logged): D_remaining = 365 - 306 = 59
    // workoutsCompleted = 220 -> W_needed = 274 - 220 = 54
    // Pace_required = (54 / 59) * 7 = 6.406779...
    const res = computeRequiredWeeklyPace(
      { type: 'percent', value: 75 },
      year,
      makeAccounting(year, 220, '2026-11-02')
    );
    expect(res.workoutsGoal).toBe(274);
    expect(res.workoutsNeeded).toBe(54);
    expect(res.daysRemaining).toBe(59);
    expect(res.isUnfeasible).toBe(false);
    expect(formatRequiredWeeklyPace(res.paceRequired)).toBe('~6.4 days / wk');
  });

  it('detects unfeasible goals when required pace exceeds 7 days/wk', () => {
    // 75% of 365 = 274
    // On 2026-11-02 (day 306, logged), D_remaining = 59
    // workoutsCompleted = 100 -> W_needed = 174
    // Pace_required = (174 / 59) * 7 = 20.64... > 7.0
    const res = computeRequiredWeeklyPace(
      { type: 'percent', value: 75 },
      year,
      makeAccounting(year, 100, '2026-11-02')
    );
    expect(res.isUnfeasible).toBe(true);
    expect(res.workoutsNeeded).toBe(174);
    expect(formatRequiredWeeklyPace(res.paceRequired)).toBe('~20.6 days / wk');
  });

  it('handles days goals and returns 0.0 when goal is already reached', () => {
    // Goal 200 days. Completed 210.
    const res = computeRequiredWeeklyPace(
      { type: 'days', value: 200 },
      year,
      makeAccounting(year, 210, '2026-11-02')
    );
    expect(res.workoutsNeeded).toBe(0);
    expect(res.isUnfeasible).toBe(false);
    expect(res.paceRequired).toBe(0);
    expect(formatRequiredWeeklyPace(res.paceRequired)).toBe('~0.0 days / wk');
  });

  it('handles the last day of the year (unlogged vs logged no_workout) without division by zero', () => {
    // Dec 31 unlogged: 1 day left (today), 1 workout needed -> pace 7.0, feasible
    const unlogged = computeRequiredWeeklyPace(
      { type: 'days', value: 200 },
      year,
      makeAccounting(year, 199, '2026-12-31', 0, false)
    );
    expect(unlogged.daysRemaining).toBe(1);
    expect(unlogged.workoutsNeeded).toBe(1);
    expect(unlogged.paceRequired).toBe(7);
    expect(unlogged.isUnfeasible).toBe(false);
    expect(formatRequiredWeeklyPace(unlogged.paceRequired)).toBe('~7.0 days / wk');

    // Dec 31 logged no_workout: 0 days left, 1 workout needed -> unfeasible, "No days left"
    const loggedRest = computeRequiredWeeklyPace(
      { type: 'days', value: 200 },
      year,
      makeAccounting(year, 199, '2026-12-31', 0, true)
    );
    expect(loggedRest.daysRemaining).toBe(0);
    expect(loggedRest.workoutsNeeded).toBe(1);
    expect(loggedRest.paceRequired).toBeNull();
    expect(loggedRest.isUnfeasible).toBe(true);
    expect(formatRequiredWeeklyPace(loggedRest.paceRequired)).toBe('No days left');
  });

  it('adjusts required pace when user has been on pause', () => {
    // 50% goal in 365-day year
    // With 14 days pause: Effective Total Days = 351 -> W_goal = ceil(351 * 50 / 100) = 176
    // On 2026-07-02 (day 183, logged) with 14 paused days -> active elapsed = 169
    // daysRemaining = 351 - 169 = 182
    // If completed 90 workouts: W_needed = 176 - 90 = 86
    // Pace_required = (86 / 182) * 7 = 3.307...
    const res = computeRequiredWeeklyPace(
      { type: 'percent', value: 50 },
      year,
      makeAccounting(year, 90, '2026-07-02', 14)
    );
    expect(res.workoutsGoal).toBe(176);
    expect(res.workoutsNeeded).toBe(86);
    expect(res.daysRemaining).toBe(182);
    expect(formatRequiredWeeklyPace(res.paceRequired)).toBe('~3.3 days / wk');
  });
});

describe('formatGoalHelperText, computeWorkoutsTarget, and getGoalCardHeadline', () => {
  const year = 2026;

  it('shows dynamic remaining workouts and weekly pace for percent and days goals', () => {
    // 30% of 365 = 110; 93 completed -> 17 more workouts; Nov 28 (day 332, logged) -> 33 days left -> (17 / 33) * 7 = 3.606...
    expect(
      formatGoalHelperText(
        { type: 'percent', value: 30 },
        year,
        makeAccounting(year, 93, '2026-11-28')
      )
    ).toBe(
      'That is 110 days this year (17 more workouts, ~3.6 days / wk for the rest of 2026).'
    );

    // 100 days goal with 93 completed -> 7 more workouts -> (7 / 33) * 7 = 1.4848...
    expect(
      formatGoalHelperText(
        { type: 'days', value: 100 },
        year,
        makeAccounting(year, 93, '2026-11-28')
      )
    ).toBe(
      'That is about 27% of the year (7 more workouts, ~1.5 days / wk for the rest of 2026).'
    );
  });

  it('shows already reached when workoutsNeeded is 0 and omits pace when unfeasible', () => {
    expect(
      formatGoalHelperText(
        { type: 'days', value: 80 },
        year,
        makeAccounting(year, 93, '2026-11-28')
      )
    ).toBe('That is about 22% of the year (already reached — ~0.0 days / wk remaining).');

    expect(
      formatGoalHelperText(
        { type: 'percent', value: 90 },
        year,
        makeAccounting(year, 10, '2026-11-28')
      )
    ).toBe('That is 329 days this year.');
  });

  it('uses integer ceiling consistently for computeWorkoutsTarget and getGoalCardHeadline', () => {
    expect(computeWorkoutsTarget({ type: 'percent', value: 33 }, 2026, 365)).toBe(121);
    expect(
      getGoalCardHeadline({ goalMet: true, status: { state: 'not_started' } })
    ).toBe('Goal met.');
    expect(
      getGoalCardHeadline({ goalMet: false, status: { state: 'behind', daysBehind: 2 } })
    ).toBe('Behind pace.');
  });
});

describe('MockDataClient goal storage and behavior', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('manages goals, change tracking, and change logs correctly', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));
    const client = new MockDataClient('test');
    const year = 2027;

    // 1. Initial state has no goals for 2027
    const initialGoals = await client.getGoals(year);
    expect(initialGoals).toEqual([]);

    // Switch clock into 2027 so setting and changing a 2027 goal follows mid-year rules
    vi.setSystemTime(new Date('2027-06-15T12:00:00Z'));

    // 2. Setting first goal creates no change log entry
    await client.setGoal('m-jackie', year, { type: 'days', value: 200 });
    const afterFirst = await client.getGoals(year);
    expect(afterFirst).toHaveLength(1);
    expect(afterFirst[0]).toEqual({
      memberId: 'm-jackie',
      goal: { type: 'days', value: 200 },
      changeCount: 0,
    });

    const initialChanges = await client.getGoalChanges(year);
    expect(initialChanges).toEqual([]);

    // 3. Setting identical goal is a no-op
    await client.setGoal('m-jackie', year, { type: 'days', value: 200 });
    const afterSame = await client.getGoals(year);
    expect(afterSame[0].changeCount).toBe(0);
    const sameChanges = await client.getGoalChanges(year);
    expect(sameChanges).toEqual([]);

    // 4. Changing goal increments changeCount and creates a change log entry
    await client.setGoal('m-jackie', year, { type: 'percent', value: 60 });
    const afterChange = await client.getGoals(year);
    expect(afterChange[0]).toEqual({
      memberId: 'm-jackie',
      goal: { type: 'percent', value: 60 },
      changeCount: 1,
    });

    const changes = await client.getGoalChanges(year);
    expect(changes).toHaveLength(1);
    expect(changes[0].memberId).toBe('m-jackie');
    expect(changes[0].memberName).toBe('Jackie');
    expect(changes[0].oldGoal).toEqual({ type: 'days', value: 200 });
    expect(changes[0].newGoal).toEqual({ type: 'percent', value: 60 });
  });

  it('initializes Jeannie with 222 workouts in 2026 and no initial goals', async () => {
    const client = new MockDataClient('test');
    const stats = await client.getGroupStats(2026);
    const jeannie = stats.find((s) => s.name === 'Jeannie');
    expect(jeannie).toBeDefined();
    expect(jeannie?.workedOutBeforeToday).toBe(222);

    const goals = await client.getGoals(2026);
    expect(goals.find((g) => g.memberId === 'm-jeannie')).toBeUndefined();
  });

  it('initializes Joie as a new member with 0 workouts and no initial goals', async () => {
    const client = new MockDataClient('test');
    const members = await client.listMembers();
    const joieMember = members.find((m) => m.name === 'Joie');
    expect(joieMember).toBeDefined();
    expect(joieMember?.id).toBe('m-joie');

    const stats = await client.getGroupStats(2026);
    const joie = stats.find((s) => s.name === 'Joie');
    expect(joie).toBeDefined();
    expect(joie?.workedOutBeforeToday).toBe(0);

    const goals = await client.getGoals(2026);
    expect(goals.find((g) => g.memberId === 'm-joie')).toBeUndefined();
  });

  it('allows setting and updating next year goal in Dec 18-31 and confirming/changing penalty-free on Jan 1', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-17T12:00:00Z'));
    const client = new MockDataClient('test');

    // Before Dec 18, setting 2027 goal is blocked
    await expect(
      client.setGoal('m-jackie', 2027, { type: 'days', value: 180 })
    ).rejects.toThrow('goals can only be set for the current year');

    // On Dec 20 (last two weeks of 2026), setting 2027 goal succeeds
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));
    await client.setGoal('m-jackie', 2027, { type: 'days', value: 180 });
    expect(
      (await client.getGoals(2027)).find((g) => g.memberId === 'm-jackie')
    ).toEqual({
      memberId: 'm-jackie',
      goal: { type: 'days', value: 180 },
      changeCount: 0,
    });

    // Editing 2027 goal again in Dec before Jan 1 keeps changeCount at 0
    vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
    await client.setGoal('m-jackie', 2027, { type: 'percent', value: 50 });
    expect(
      (await client.getGoals(2027)).find((g) => g.memberId === 'm-jackie')
    ).toEqual({
      memberId: 'm-jackie',
      goal: { type: 'percent', value: 50 },
      changeCount: 0,
    });
    expect(await client.getGoalChanges(2027)).toEqual([]);

    // On Jan 1, adjusting the pre-set goal once is penalty-free and confirms it for 2027
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    await client.setGoal('m-jackie', 2027, { type: 'days', value: 150 });
    expect(
      (await client.getGoals(2027)).find((g) => g.memberId === 'm-jackie')
    ).toEqual({
      memberId: 'm-jackie',
      goal: { type: 'days', value: 150 },
      changeCount: 0,
    });
    expect(await client.getGoalChanges(2027)).toEqual([]);
    const historyAfterConfirm = (await client.getGoalHistory(2027)).filter(
      (h) => h.memberId === 'm-jackie'
    );
    expect(historyAfterConfirm).toHaveLength(1);
    expect(historyAfterConfirm[0].effectiveDate).toBe('2027-01-01');

    // Another change later on Jan 1 is still penalty-free until 12:00am Jan 2
    vi.setSystemTime(new Date('2027-01-01T23:30:00Z'));
    await client.setGoal('m-jackie', 2027, { type: 'days', value: 160 });
    expect(
      (await client.getGoals(2027)).find((g) => g.memberId === 'm-jackie')?.changeCount
    ).toBe(0);
    expect(await client.getGoalChanges(2027)).toEqual([]);

    // A later change on Jan 2 or onward DOES count as a goal change
    vi.setSystemTime(new Date('2027-01-02T12:00:00Z'));
    await client.setGoal('m-jackie', 2027, { type: 'days', value: 140 });
    expect(
      (await client.getGoals(2027)).find((g) => g.memberId === 'm-jackie')?.changeCount
    ).toBe(1);
    expect(await client.getGoalChanges(2027)).toHaveLength(1);
  });
});

describe('isLastTwoWeeksOfYear and getWorkoutCelebrationMessage', () => {
  it('identifies Dec 18 through Dec 31 as the last two weeks of the year', () => {
    expect(isLastTwoWeeksOfYear('2026-12-17', 2026)).toBe(false);
    expect(isLastTwoWeeksOfYear('2026-12-18', 2026)).toBe(true);
    expect(isLastTwoWeeksOfYear('2026-12-31', 2026)).toBe(true);
    expect(isLastTwoWeeksOfYear('2027-01-01', 2026)).toBe(false);
  });

  it('celebrates goal completion at any time of the year on the completing workout', () => {
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-06-15',
        year: 2026,
        beforePace: { workoutsNeeded: 1 },
        afterPace: { workoutsNeeded: 0, isUnfeasible: false },
      })
    ).toBe('2026 Goal Complete!');

    expect(
      getWorkoutCelebrationInfo({
        todayDate: '2026-06-15',
        year: 2026,
        beforePace: { workoutsNeeded: 1 },
        afterPace: { workoutsNeeded: 0, workoutsGoal: 109, isUnfeasible: false },
      })
    ).toEqual({
      message: '2026 Goal Complete!',
      subtitle: '109 / 109 workouts',
      goalTargetCount: 109,
      goalUnitWord: 'workouts',
      isGoalCompletion: true,
      isFinalCountdown: false,
    });
  });

  it('skips both messages when the goal was already met before this workout', () => {
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-12-20',
        year: 2026,
        beforePace: { workoutsNeeded: 0 },
        afterPace: { workoutsNeeded: 0, isUnfeasible: false },
      })
    ).toBeNull();
  });

  it('shows remaining workouts countdown during Dec 18-31 when reachable', () => {
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-12-18',
        year: 2026,
        beforePace: { workoutsNeeded: 4 },
        afterPace: { workoutsNeeded: 3, isUnfeasible: false },
      })
    ).toBe('3 workouts left for 2026');

    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-12-30',
        year: 2026,
        beforePace: { workoutsNeeded: 2 },
        afterPace: { workoutsNeeded: 1, isUnfeasible: false },
      })
    ).toBe('1 workout left for 2026');

    expect(
      getWorkoutCelebrationInfo({
        todayDate: '2026-12-30',
        year: 2026,
        beforePace: { workoutsNeeded: 2 },
        afterPace: { workoutsNeeded: 1, workoutsGoal: 109, isUnfeasible: false },
      })
    ).toEqual({
      message: '1 workout left for 2026',
      subtitle: null,
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: true,
    });
  });

  it('skips countdown before Dec 18 or when goal is unreachable', () => {
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-12-17',
        year: 2026,
        beforePace: { workoutsNeeded: 4 },
        afterPace: { workoutsNeeded: 3, isUnfeasible: false },
      })
    ).toBeNull();

    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-12-28',
        year: 2026,
        beforePace: { workoutsNeeded: 10 },
        afterPace: { workoutsNeeded: 9, isUnfeasible: true },
      })
    ).toBeNull();
  });

  it('celebrates 50th, 100th, 200th, and 300th workouts of the year with proper priority', () => {
    for (const milestone of [50, 100, 200, 300]) {
      expect(
        getWorkoutCelebrationInfo({
          todayDate: '2026-07-10',
          year: 2026,
          beforePace: { workoutsNeeded: 20 },
          afterPace: { workoutsNeeded: 19, workoutsGoal: 250, isUnfeasible: false },
          beforeWorkoutDays: milestone - 1,
          afterWorkoutDays: milestone,
        })
      ).toEqual({
        message: `${milestone}th workout of the year`,
        subtitle: null,
        goalTargetCount: null,
        goalUnitWord: null,
        isGoalCompletion: false,
        isFinalCountdown: false,
      });
    }

    // Still celebrates a 200th/300th milestone even if goal was already met earlier
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-10-12',
        year: 2026,
        beforePace: { workoutsNeeded: 0 },
        afterPace: { workoutsNeeded: 0, isUnfeasible: false },
        beforeWorkoutDays: 199,
        afterWorkoutDays: 200,
      })
    ).toBe('200th workout of the year');

    // Beats the Dec 18-31 countdown on that milestone day
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-12-22',
        year: 2026,
        beforePace: { workoutsNeeded: 5 },
        afterPace: { workoutsNeeded: 4, isUnfeasible: false },
        beforeWorkoutDays: 99,
        afterWorkoutDays: 100,
      })
    ).toBe('100th workout of the year');

    // Goal completion still wins if the milestone is also the goal-completing workout
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-08-01',
        year: 2026,
        beforePace: { workoutsNeeded: 1 },
        afterPace: { workoutsNeeded: 0, isUnfeasible: false },
        beforeWorkoutDays: 99,
        afterWorkoutDays: 100,
      })
    ).toBe('2026 Goal Complete!');

    // Does not repeat if already logged at the milestone
    expect(
      getWorkoutCelebrationMessage({
        todayDate: '2026-07-10',
        year: 2026,
        beforePace: { workoutsNeeded: 20 },
        afterPace: { workoutsNeeded: 20, isUnfeasible: false },
        beforeWorkoutDays: 50,
        afterWorkoutDays: 50,
      })
    ).toBeNull();
  });

  it('never marks a goal met when effectiveTotalDays is 0 or workoutDays is 0', () => {
    expect(
      isGoalMet({ type: 'percent', value: 50 }, 2026, {
        workoutDays: 0,
        daysCounted: 0,
        effectiveTotalDays: 0,
      })
    ).toBe(false);
    expect(
      isGoalMet({ type: 'days', value: 1 }, 2026, {
        workoutDays: 0,
        daysCounted: 1,
        effectiveTotalDays: 1,
      })
    ).toBe(false);
  });

  it('computeWorkoutLogCelebration triggers milestones and goal completion on History backfills', () => {
    const prior99 = Array.from({ length: 99 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      return d.toISOString().slice(0, 10);
    });
    // Backfilling 2026-06-01 when today is 2026-06-05 hits the 100th workout
    const milestoneInfo = computeWorkoutLogCelebration({
      year: 2026,
      targetDate: '2026-06-01',
      memberId: 'm1',
      memberToday: '2026-06-05',
      todayStatus: null,
      workedOutDates: prior99,
      goal: { type: 'days', value: 150 },
    });
    expect(milestoneInfo.message).toBe('100th workout of the year');

    // Backfilling 2026-06-02 completes a 100-day goal
    const goalInfo = computeWorkoutLogCelebration({
      year: 2026,
      targetDate: '2026-06-02',
      memberId: 'm1',
      memberToday: '2026-06-05',
      todayStatus: null,
      workedOutDates: prior99,
      goal: { type: 'days', value: 100 },
    });
    expect(goalInfo.message).toBe('2026 Goal Complete!');
    expect(goalInfo.isGoalCompletion).toBe(true);
  });
});
