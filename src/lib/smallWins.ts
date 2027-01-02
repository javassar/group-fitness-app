import type {
  DayStatus,
  Goal,
  GoalHistoryEntry,
  MemberPause,
  Plan,
  PlanRoutine,
} from '../data/types';
import { addDays, daysInYear, getCurrentWeekDates, parseDateParts } from './dates';
import { computeWorkoutLogCelebration, type WorkoutCelebrationInfo } from './goals';
import { computeMemberStatusHistory } from './goalStatus';
import { computeMemberPauseSummary, computeMemberYearAccounting } from './pauses';
import { diffDatesDays, resolvePlanForDate } from './plans';
import type { SmallWinsMode } from './storage';

const LESS_MID_MILESTONES = [10, 25, 75, 150, 250] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface ConsecutiveWorkoutRun {
  startDate: string;
  endDate: string;
  length: number;
}

function smallWinResult(
  id: string,
  message: string,
  subtitle: string | null = null
): WorkoutCelebrationInfo {
  return {
    message,
    subtitle,
    goalTargetCount: null,
    goalUnitWord: null,
    isGoalCompletion: false,
    isFinalCountdown: false,
    smallWinId: id,
  };
}

function extractConsecutiveWorkoutRuns(
  dates: Iterable<string>,
  yearStart: string,
  maxDate: string
): ConsecutiveWorkoutRun[] {
  const sorted = Array.from(
    new Set(Array.from(dates).filter((d) => d >= yearStart && d <= maxDate))
  ).sort();
  if (sorted.length === 0) return [];

  const runs: ConsecutiveWorkoutRun[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  let len = 1;

  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (diffDatesDays(prev, cur) === 1) {
      len += 1;
    } else {
      runs.push({ startDate: start, endDate: prev, length: len });
      start = cur;
      len = 1;
    }
    prev = cur;
  }
  runs.push({ startDate: start, endDate: prev, length: len });
  return runs;
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pickFirstUnseen(
  candidates: Array<WorkoutCelebrationInfo | null>,
  seenWinIds: ReadonlySet<string>
): WorkoutCelebrationInfo | null {
  for (const candidate of candidates) {
    if (
      candidate &&
      candidate.message &&
      (!candidate.smallWinId || !seenWinIds.has(candidate.smallWinId))
    ) {
      return candidate;
    }
  }
  return null;
}

export interface ComputeTodayCelebrationParams {
  mode: SmallWinsMode;
  year: number;
  targetDate: string;
  memberId: string;
  memberToday: string;
  todayStatus: DayStatus | null;
  workedOutDates: Iterable<string>;
  goal: Goal | null | undefined;
  goalHistory?: GoalHistoryEntry[];
  memberPauses?: MemberPause[];
  memberPlanMap?: Map<string, Plan>;
  memberRoutines?: PlanRoutine[];
  seenWinIds?: ReadonlySet<string>;
}

/**
 * Computes celebration overlay info when logging `targetDate` as `'worked_out'` on Today.
 * Big built-in celebrations (goal completion, 50/100/200/300, Dec countdown) always take
 * priority over opt-in Small Wins (`'less'` / `'more'`).
 */
export function computeTodayCelebration({
  mode,
  year,
  targetDate,
  memberId,
  memberToday,
  todayStatus,
  workedOutDates,
  goal,
  goalHistory = [],
  memberPauses = [],
  memberPlanMap = new Map(),
  memberRoutines = [],
  seenWinIds = new Set(),
}: ComputeTodayCelebrationParams): WorkoutCelebrationInfo {
  const baseCelebration = computeWorkoutLogCelebration({
    year,
    targetDate,
    memberId,
    memberToday,
    todayStatus,
    workedOutDates,
    goal,
    memberPauses,
  });

  if (baseCelebration.message !== null || mode === 'off') {
    return baseCelebration;
  }

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  if (targetDate < yearStart || targetDate > yearEnd) {
    return baseCelebration;
  }

  const beforeSet = new Set(workedOutDates);
  if (beforeSet.has(targetDate)) {
    return baseCelebration;
  }
  const afterSet = new Set(beforeSet);
  afterSet.add(targetDate);

  const afterTodayStatus: DayStatus | null =
    targetDate === memberToday ? 'worked_out' : todayStatus;

  const beforeAccounting = computeMemberYearAccounting({
    year,
    memberId,
    memberToday,
    todayStatus,
    workedOutDates: beforeSet,
    memberPauses,
  });
  const afterAccounting = computeMemberYearAccounting({
    year,
    memberId,
    memberToday,
    todayStatus: afterTodayStatus,
    workedOutDates: afterSet,
    memberPauses,
  });

  const runsThroughTarget = extractConsecutiveWorkoutRuns(afterSet, yearStart, targetDate);
  const currentRun = runsThroughTarget.find(
    (r) => r.startDate <= targetDate && r.endDate >= targetDate
  );
  const targetStreakLen = currentRun
    ? diffDatesDays(currentRun.startDate, targetDate) + 1
    : 1;
  const targetStreakStart = currentRun ? currentRun.startDate : targetDate;
  const priorClosedRuns = runsThroughTarget.filter((r) => r.endDate < targetStreakStart);
  const prevBestStreak = priorClosedRuns.reduce((max, r) => Math.max(max, r.length), 0);

  // --- Tier 1: "Less" wins ---

  // 1. New longest workout streak (after prior record >= 5 days, fires once on record-breaking day)
  const newBestStreakWin =
    prevBestStreak >= 5 && targetStreakLen === prevBestStreak + 1
      ? smallWinResult(
          `best_streak:${targetStreakStart}`,
          'New best streak!',
          `${targetStreakLen} days in a row — your longest this year`
        )
      : null;

  // 2. Reclaimed On track after being Behind for >= 5 evaluated days
  let backOnTrackWin: WorkoutCelebrationInfo | null = null;
  if (goalHistory.length > 0) {
    const beforeHistory = computeMemberStatusHistory({
      year,
      memberId,
      memberToday: targetDate,
      todayStatus: null,
      workedOutDates: beforeSet,
      goalHistory,
      memberPauses,
    });
    const afterHistory = computeMemberStatusHistory({
      year,
      memberId,
      memberToday: targetDate,
      todayStatus: 'worked_out',
      workedOutDates: afterSet,
      goalHistory,
      memberPauses,
    });
    if (
      beforeHistory?.state === 'behind' &&
      beforeHistory.runDays >= 5 &&
      afterHistory?.state === 'on_track'
    ) {
      backOnTrackWin = smallWinResult(
        `back_on_track:${targetDate}`,
        'Back on track!',
        'Back ahead of your pace'
      );
    }
  }

  // 3. Strong comeback: 3rd workout in a 5-day window after >= 7 non-paused days without a workout
  let comebackWin: WorkoutCelebrationInfo | null = null;
  const win5Start = addDays(targetDate, -4);
  const workoutsInWin5 = Array.from(afterSet)
    .filter((d) => d >= yearStart && d >= win5Start && d <= targetDate)
    .sort();
  if (workoutsInWin5.length === 3) {
    const firstWinWorkout = workoutsInWin5[0];
    const earlierWorkouts = Array.from(afterSet)
      .filter((d) => d >= yearStart && d < firstWinWorkout)
      .sort();
    if (earlierWorkouts.length > 0) {
      const lastPreBreakWorkout = earlierWorkouts[earlierWorkouts.length - 1];
      const gapStart = addDays(lastPreBreakWorkout, 1);
      const gapEnd = addDays(firstWinWorkout, -1);
      if (gapStart <= gapEnd) {
        const totalGapDays = diffDatesDays(gapStart, gapEnd) + 1;
        const pauseSummary = computeMemberPauseSummary(
          memberId,
          memberPauses,
          year,
          memberToday
        );
        const pausedInGap = pauseSummary.pausedDates.filter(
          (d) => d >= gapStart && d <= gapEnd
        ).length;
        if (totalGapDays - pausedInGap >= 7) {
          comebackWin = smallWinResult(
            `comeback:${gapEnd}`,
            'Strong comeback!',
            '3 workouts in 5 days after time off'
          );
        }
      }
    }
  }

  // 4. First workout logged after ending a Vacation / Ill Pause (>= 2 days)
  let pauseReturnWin: WorkoutCelebrationInfo | null = null;
  const completedMultiDayPauses = memberPauses
    .filter(
      (p) =>
        p.memberId === memberId &&
        p.year === year &&
        p.endDate !== null &&
        p.endDate < targetDate
    )
    .map((p) => {
      const clampedStart = p.startDate < yearStart ? yearStart : p.startDate;
      const pauseLen = diffDatesDays(clampedStart, p.endDate!) + 1;
      return { ...p, clampedStart, pauseLen };
    })
    .filter((p) => p.pauseLen >= 2 && diffDatesDays(p.endDate!, targetDate) <= 14)
    .sort((a, b) => b.endDate!.localeCompare(a.endDate!));

  if (completedMultiDayPauses.length > 0) {
    const latestPause = completedMultiDayPauses[0];
    const hasEarlierWorkoutSincePause = Array.from(beforeSet).some(
      (d) => d > latestPause.endDate! && d <= targetDate
    );
    if (!hasEarlierWorkoutSincePause) {
      pauseReturnWin = smallWinResult(
        `pause_return:${latestPause.clampedStart}:${latestPause.endDate}`,
        'Welcome back!',
        'First workout back from pause'
      );
    }
  }

  // 5. Mid-milestones: 10, 25, 75, 150, 250
  let midMilestoneWin: WorkoutCelebrationInfo | null = null;
  for (const milestone of LESS_MID_MILESTONES) {
    if (
      beforeAccounting.workoutDays < milestone &&
      afterAccounting.workoutDays >= milestone
    ) {
      midMilestoneWin = smallWinResult(
        `milestone:${milestone}`,
        `${milestone}th workout of the year`
      );
      break;
    }
  }

  // 6. Perfect 7-day rolling streak (only when unusual: year workout rate < 75%)
  const yearRate =
    afterAccounting.daysCounted > 0
      ? afterAccounting.workoutDays / afterAccounting.daysCounted
      : 0;
  const perfectWeekWin =
    targetStreakLen === 7 && afterAccounting.daysCounted >= 14 && yearRate < 0.75
      ? smallWinResult(
          `perfect_week:${targetStreakStart}`,
          'Perfect week!',
          '7 days in a row'
        )
      : null;

  const lessMatch = pickFirstUnseen(
    [
      newBestStreakWin,
      backOnTrackWin,
      comebackWin,
      pauseReturnWin,
      midMilestoneWin,
      perfectWeekWin,
    ],
    seenWinIds
  );

  if (lessMatch || mode === 'less') {
    return lessMatch ?? baseCelebration;
  }

  // --- Tier 2: "More" wins ---

  // 7. Personalized Unusual Streak (~1.75x member's typical median closed streak, min 3 days)
  let unusualStreakWin: WorkoutCelebrationInfo | null = null;
  if (priorClosedRuns.length >= 3) {
    const typical = medianOf(priorClosedRuns.map((r) => r.length));
    const stretchTarget = Math.max(3, Math.round(typical * 1.75));
    if (targetStreakLen === stretchTarget) {
      const typicalDisplay = Math.max(1, Math.round(typical));
      unusualStreakWin = smallWinResult(
        `unusual_streak:${targetStreakStart}`,
        `${stretchTarget} days in a row!`,
        `Longer than your usual ${typicalDisplay}-day streak`
      );
    }
  }

  // 8. Dynamic Plan Follow-Through Streak: consecutive non-skip planned workout days kept
  // (zero missed planned days in between), scaled to >= max(3, round(1.75 * typical median run)).
  let planStreakWin: WorkoutCelebrationInfo | null = null;
  const targetPlan = resolvePlanForDate(targetDate, memberPlanMap, memberRoutines);
  if (targetPlan.text) {
    const pauseSummary = computeMemberPauseSummary(
      memberId,
      memberPauses,
      year,
      memberToday
    );
    const pausedSet = new Set(pauseSummary.pausedDates);
    const scanStart = addDays(targetDate, -90);
    const minScanDate = scanStart < yearStart ? yearStart : scanStart;

    const closedPlannedLengths: number[] = [];
    let curLen = 0;
    let curStart = targetDate;
    let cursor = minScanDate;

    while (cursor <= targetDate) {
      const resolved = resolvePlanForDate(cursor, memberPlanMap, memberRoutines);
      if (resolved.text) {
        if (afterSet.has(cursor)) {
          if (curLen === 0) {
            curStart = cursor;
          }
          curLen += 1;
        } else if (!pausedSet.has(cursor)) {
          if (curLen > 0) {
            closedPlannedLengths.push(curLen);
            curLen = 0;
          }
        }
      }
      cursor = addDays(cursor, 1);
    }

    const planTarget =
      closedPlannedLengths.length >= 3
        ? Math.max(3, Math.round(medianOf(closedPlannedLengths) * 1.75))
        : 3;

    if (curLen === planTarget) {
      planStreakWin = smallWinResult(
        `plan_streak:${curStart}`,
        'Stuck to the plan!',
        `${planTarget} planned workouts in a row`
      );
    }
  }

  // 9. First workout of a new calendar month (Feb-Dec)
  let monthFirstWin: WorkoutCelebrationInfo | null = null;
  const monthNum = parseDateParts(targetDate).month;
  if (monthNum >= 2) {
    const monthPrefix = targetDate.slice(0, 7);
    const hasEarlierInMonth = Array.from(beforeSet).some((d) =>
      d.startsWith(monthPrefix)
    );
    if (!hasEarlierInMonth) {
      monthFirstWin = smallWinResult(
        `month_first:${monthPrefix}`,
        `First workout of ${MONTH_NAMES[monthNum - 1]}!`,
        'Strong start to the month'
      );
    }
  }

  // 10. Strong Week (Sun-Sat): 4 workouts (<70%/unset) or 5 workouts (70-84%)
  let strongWeekWin: WorkoutCelebrationInfo | null = null;
  const yearDays = daysInYear(year);
  const goalPctEquivalent = goal
    ? goal.type === 'percent'
      ? goal.value
      : (goal.value / yearDays) * 100
    : null;
  const strongWeekTarget =
    goalPctEquivalent === null || goalPctEquivalent < 70
      ? 4
      : goalPctEquivalent < 85
      ? 5
      : null;

  if (strongWeekTarget !== null) {
    const weekDates = getCurrentWeekDates(targetDate).map((w) => w.date);
    const weekSet = new Set(weekDates);
    const beforeWeekCount = Array.from(beforeSet).filter((d) => weekSet.has(d)).length;
    const afterWeekCount = Array.from(afterSet).filter((d) => weekSet.has(d)).length;
    if (beforeWeekCount < strongWeekTarget && afterWeekCount >= strongWeekTarget) {
      strongWeekWin = smallWinResult(
        `strong_week:${weekDates[0]}`,
        'Big week!',
        `${afterWeekCount} workouts this week`
      );
    }
  }

  const moreMatch = pickFirstUnseen(
    [unusualStreakWin, planStreakWin, monthFirstWin, strongWeekWin],
    seenWinIds
  );

  return moreMatch ?? baseCelebration;
}
