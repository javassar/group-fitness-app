import type { DayStatus, Goal, GoalType, MemberPause } from '../data/types';
import { daysInYear } from './dates';
import { computeMemberYearAccounting, type MemberYearAccounting } from './pauses';

export const GOALS_START_YEAR = Number(import.meta.env.VITE_GOALS_START_YEAR ?? 2026);

export type GoalStatusState = 'not_started' | 'on_track' | 'behind';

export interface GoalStatus {
  state: GoalStatusState;
  daysAhead?: number;
  daysBehind?: number;
}

export type GoalPaceAccounting = Pick<
  MemberYearAccounting,
  'workoutDays' | 'daysCounted' | 'effectiveTotalDays'
>;

export function validateGoalInput(type: GoalType, value: number, year: number): string | null {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isInteger(value)) {
    return 'Enter a whole number.';
  }

  if (type === 'days') {
    const D = daysInYear(year);
    if (value < 1 || value > D) {
      return `Days must be between 1 and ${D}.`;
    }
  } else if (type === 'percent') {
    if (value < 1 || value > 100) {
      return 'Percent must be between 1 and 100.';
    }
  }

  return null;
}

/**
 * Full-year workout target using exact integer ceiling math:
 * ceil(effectiveTotalDays * goal.value / den), where den = daysInYear(year) or 100.
 */
export function computeWorkoutsTarget(
  goal: Goal,
  year: number,
  effectiveTotalDays = daysInYear(year)
): number {
  if (
    !Number.isFinite(effectiveTotalDays) ||
    !Number.isFinite(goal.value) ||
    effectiveTotalDays <= 0 ||
    goal.value <= 0
  ) {
    return 0;
  }

  const D = daysInYear(year);
  const den = goal.type === 'days' ? D : 100;
  const safeDays = Math.floor(effectiveTotalDays);
  const safeValue = Math.floor(goal.value);
  return Math.floor((safeDays * safeValue + den - 1) / den);
}

export function validateGoalAttainability(
  goal: Goal,
  year: number,
  accounting: GoalPaceAccounting
): string | null {
  const pace = computeRequiredWeeklyPace(goal, year, accounting);
  if (pace.isUnfeasible) {
    if (pace.paceRequired === null) {
      return 'This goal is no longer attainable this year (no days left).';
    }
    return `This goal is no longer attainable this year (requires ~${pace.paceRequired.toFixed(1)} days/week).`;
  }
  return null;
}

export function computeGoalStatus(
  goal: Goal,
  year: number,
  workoutDays: number,
  daysCounted: number
): GoalStatus {
  if (daysCounted === 0) {
    return { state: 'not_started' };
  }

  const D = daysInYear(year);
  const den = goal.type === 'days' ? D : 100;
  const surplus = workoutDays * den - goal.value * daysCounted;

  if (surplus >= 0) {
    return {
      state: 'on_track',
      daysAhead: Math.floor(surplus / den),
    };
  }

  return {
    state: 'behind',
    daysBehind: Math.ceil(-surplus / den),
  };
}

export function describeGoal(
  goal: Goal,
  year: number,
  effectiveTotalDays = daysInYear(year)
): string {
  const D = daysInYear(year);
  if (goal.type === 'days') {
    const pct = Math.round((goal.value / D) * 100);
    return `${goal.value} days (about ${pct}% of the year)`;
  }
  const days = computeWorkoutsTarget(goal, year, effectiveTotalDays);
  return `${goal.value}% of days (about ${days} ${days === 1 ? 'day' : 'days'})`;
}

export function describeGoalShort(goal: Goal): string {
  if (goal.type === 'days') {
    return `${goal.value} ${goal.value === 1 ? 'day' : 'days'}`;
  }
  return `${goal.value}%`;
}

export function computeWeeklyPace(goal: Goal, year: number): number {
  if (goal.type === 'percent') {
    return (goal.value * 7) / 100;
  }
  return (goal.value / daysInYear(year)) * 7;
}

export function formatWeeklyPace(goal: Goal, year: number): string {
  const weekly = computeWeeklyPace(goal, year);
  const rounded = Math.round(weekly * 10) / 10;
  const numStr = Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1);
  const unit = rounded === 1 ? 'day / wk' : 'days / wk';
  return `~${numStr} ${unit}`;
}

export function formatWeeklyDays(goal: Goal, year: number): string {
  const weekly = computeWeeklyPace(goal, year);
  const rounded = Math.round(weekly * 10) / 10;
  const numStr = Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1);
  const unit = rounded === 1 ? 'day/week' : 'days/week';
  return `~${numStr} ${unit}`;
}

export interface DynamicPaceResult {
  workoutsGoal: number;
  workoutsNeeded: number;
  daysRemaining: number;
  paceRequired: number | null;
  isUnfeasible: boolean;
}

export function computeRequiredWeeklyPace(
  goal: Goal,
  year: number,
  accounting: GoalPaceAccounting
): DynamicPaceResult {
  const safeEffective = Number.isFinite(accounting.effectiveTotalDays)
    ? Math.max(0, accounting.effectiveTotalDays)
    : 0;
  const safeCounted = Number.isFinite(accounting.daysCounted)
    ? Math.max(0, accounting.daysCounted)
    : 0;
  const safeWorkouts = Number.isFinite(accounting.workoutDays)
    ? Math.max(0, accounting.workoutDays)
    : 0;

  const workoutsGoal = computeWorkoutsTarget(goal, year, safeEffective);
  const workoutsNeeded = Math.max(0, workoutsGoal - safeWorkouts);
  const daysRemaining = Math.max(0, safeEffective - safeCounted);
  const isUnfeasible = workoutsNeeded > daysRemaining;

  let paceRequired: number | null;
  if (workoutsNeeded === 0) {
    paceRequired = 0;
  } else if (daysRemaining === 0) {
    paceRequired = null;
  } else {
    paceRequired = (workoutsNeeded / daysRemaining) * 7;
  }

  return {
    workoutsGoal,
    workoutsNeeded,
    daysRemaining,
    paceRequired,
    isUnfeasible,
  };
}

export function isGoalMet(
  goal: Goal,
  year: number,
  accounting: GoalPaceAccounting
): boolean {
  if (accounting.workoutDays <= 0 || accounting.effectiveTotalDays <= 0) {
    return false;
  }
  return computeRequiredWeeklyPace(goal, year, accounting).workoutsNeeded === 0;
}

export function formatRequiredWeeklyPace(paceRequired: number | null): string {
  if (paceRequired === null || !Number.isFinite(paceRequired)) {
    return 'No days left';
  }
  return `~${Math.max(0, paceRequired).toFixed(1)} days / wk`;
}

export function formatGoalHelperText(
  goal: Goal,
  year: number,
  accounting?: GoalPaceAccounting
): string {
  const D = daysInYear(year);

  if (!accounting) {
    const weeklyText = formatWeeklyDays(goal, year);
    if (goal.type === 'days') {
      const pct = Math.round((goal.value / D) * 100);
      return `That is about ${pct}% of the year (${weeklyText}).`;
    }
    const days = computeWorkoutsTarget(goal, year, D);
    return `That is ${days} ${days === 1 ? 'day' : 'days'} this year (${weeklyText}).`;
  }

  const pace = computeRequiredWeeklyPace(goal, year, accounting);
  const base =
    goal.type === 'days'
      ? `That is about ${Math.round((goal.value / D) * 100)}% of the year`
      : `That is ${pace.workoutsGoal} ${pace.workoutsGoal === 1 ? 'day' : 'days'} this year`;

  if (pace.isUnfeasible) {
    return `${base}.`;
  }

  if (pace.workoutsNeeded === 0) {
    return `${base} (already reached — ${formatRequiredWeeklyPace(0)} remaining).`;
  }

  const workoutWord = pace.workoutsNeeded === 1 ? 'workout' : 'workouts';
  return `${base} (${pace.workoutsNeeded} more ${workoutWord}, ${formatRequiredWeeklyPace(pace.paceRequired)} for the rest of ${year}).`;
}

export function goalStatusText(status: GoalStatus): string {
  if (status.state === 'not_started') {
    return 'Log today to start tracking your goal.';
  }
  if (status.state === 'on_track') {
    const ahead = status.daysAhead ?? 0;
    if (ahead >= 1) {
      return `On track, ${ahead} ${ahead === 1 ? 'day' : 'days'} ahead of pace.`;
    }
    return 'On track.';
  }
  if (status.state === 'behind') {
    return 'Behind pace.';
  }
  return '';
}

export function getGoalCardHeadline({
  goalMet,
  status,
  daysCounted,
}: {
  goalMet: boolean;
  status: GoalStatus;
  daysCounted?: number;
}): string {
  if (goalMet) {
    return 'Goal met.';
  }
  if (
    status.state === 'not_started' &&
    daysCounted !== undefined &&
    daysCounted > 0 &&
    daysCounted < 7
  ) {
    return 'Streak tracking starts on day 7.';
  }
  return goalStatusText(status);
}

export function isLastTwoWeeksOfYear(todayDate: string, year: number): boolean {
  return todayDate >= `${year}-12-18` && todayDate <= `${year}-12-31`;
}

export interface WorkoutCelebrationInfo {
  message: string | null;
  subtitle: string | null;
  goalTargetCount: number | null;
  goalUnitWord: string | null;
  isGoalCompletion: boolean;
  isFinalCountdown: boolean;
  smallWinId?: string | null;
}

export const WORKOUT_MILESTONES = [50, 100, 200, 300] as const;

function getCrossedWorkoutMilestone(
  beforeWorkoutDays?: number,
  afterWorkoutDays?: number
): number | null {
  if (
    beforeWorkoutDays === undefined ||
    afterWorkoutDays === undefined ||
    afterWorkoutDays <= beforeWorkoutDays
  ) {
    return null;
  }
  for (const milestone of WORKOUT_MILESTONES) {
    if (beforeWorkoutDays < milestone && afterWorkoutDays >= milestone) {
      return milestone;
    }
  }
  return null;
}

/**
 * Returns celebratory overlay details when logging a workout:
 * - "{year} Goal Complete!" + "{goal} / {goal} workouts" when finishing the goal
 * - "50th / 100th / 200th / 300th workout of the year" on reaching a workout milestone
 * - "{N} workout(s) left for {year}" during Dec 18-31 when reachable and not yet met
 * - empty info otherwise
 */
export function getWorkoutCelebrationInfo({
  todayDate,
  year,
  beforePace,
  afterPace,
  beforeWorkoutDays,
  afterWorkoutDays,
}: {
  todayDate: string;
  year: number;
  beforePace: Pick<DynamicPaceResult, 'workoutsNeeded'> | null;
  afterPace: Pick<DynamicPaceResult, 'workoutsNeeded' | 'workoutsGoal' | 'isUnfeasible'> | null;
  beforeWorkoutDays?: number;
  afterWorkoutDays?: number;
}): WorkoutCelebrationInfo {
  if (
    year >= GOALS_START_YEAR &&
    beforePace &&
    afterPace &&
    beforePace.workoutsNeeded > 0 &&
    afterPace.workoutsNeeded === 0
  ) {
    const goalCount = afterPace.workoutsGoal;
    const goalWord = goalCount === 1 ? 'workout' : 'workouts';
    return {
      message: `${year} Goal Complete!`,
      subtitle: `${goalCount} / ${goalCount} ${goalWord}`,
      goalTargetCount: goalCount,
      goalUnitWord: goalWord,
      isGoalCompletion: true,
      isFinalCountdown: false,
    };
  }

  const milestone = getCrossedWorkoutMilestone(beforeWorkoutDays, afterWorkoutDays);
  if (milestone !== null) {
    return {
      message: `${milestone}th workout of the year`,
      subtitle: null,
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
    };
  }

  if (
    year < GOALS_START_YEAR ||
    !beforePace ||
    !afterPace ||
    beforePace.workoutsNeeded === 0 ||
    afterPace.isUnfeasible ||
    !isLastTwoWeeksOfYear(todayDate, year)
  ) {
    return {
      message: null,
      subtitle: null,
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
    };
  }

  const remaining = afterPace.workoutsNeeded;
  const word = remaining === 1 ? 'workout' : 'workouts';
  return {
    message: `${remaining} ${word} left for ${year}`,
    subtitle: null,
    goalTargetCount: null,
    goalUnitWord: null,
    isGoalCompletion: false,
    isFinalCountdown: remaining === 1,
  };
}

/**
 * Returns celebratory overlay text when logging a workout.
 */
export function getWorkoutCelebrationMessage({
  todayDate,
  year,
  beforePace,
  afterPace,
  beforeWorkoutDays,
  afterWorkoutDays,
}: {
  todayDate: string;
  year: number;
  beforePace: Pick<DynamicPaceResult, 'workoutsNeeded'> | null;
  afterPace: Pick<DynamicPaceResult, 'workoutsNeeded' | 'isUnfeasible'> | null;
  beforeWorkoutDays?: number;
  afterWorkoutDays?: number;
}): string | null {
  return getWorkoutCelebrationInfo({
    todayDate,
    year,
    beforePace,
    afterPace: afterPace ? { ...afterPace, workoutsGoal: 0 } : null,
    beforeWorkoutDays,
    afterWorkoutDays,
  }).message;
}

/**
 * Computes celebration details for logging `targetDate` as `'worked_out'`
 * (shared between TodayScreen and HistoryScreen backfills).
 */
export function computeWorkoutLogCelebration({
  year,
  targetDate,
  memberId,
  memberToday,
  todayStatus,
  workedOutDates,
  goal,
  memberPauses = [],
}: {
  year: number;
  targetDate: string;
  memberId: string;
  memberToday: string;
  todayStatus: DayStatus | null;
  workedOutDates: Iterable<string>;
  goal: Goal | null | undefined;
  memberPauses?: MemberPause[];
}): WorkoutCelebrationInfo {
  const beforeAccounting = computeMemberYearAccounting({
    year,
    memberId,
    memberToday,
    todayStatus,
    workedOutDates,
    memberPauses,
  });
  const postSet = new Set(workedOutDates);
  postSet.add(targetDate);
  const afterAccounting = computeMemberYearAccounting({
    year,
    memberId,
    memberToday,
    todayStatus: targetDate === memberToday ? 'worked_out' : todayStatus,
    workedOutDates: postSet,
    memberPauses,
  });

  const beforePace = goal
    ? computeRequiredWeeklyPace(goal, year, beforeAccounting)
    : null;
  const afterPace = goal
    ? computeRequiredWeeklyPace(goal, year, afterAccounting)
    : null;

  return getWorkoutCelebrationInfo({
    todayDate: memberToday,
    year,
    beforePace,
    afterPace,
    beforeWorkoutDays: beforeAccounting.workoutDays,
    afterWorkoutDays: afterAccounting.workoutDays,
  });
}
