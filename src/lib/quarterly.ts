import type {
  DayStatus,
  Goal,
  MemberPause,
  Plan,
  PlanRoutine,
} from '../data/types';
import {
  daysInYear,
  getDateRangeAscending,
  parseDateParts,
} from './dates';
import {
  computeGoalStatus,
  computeRequiredWeeklyPace,
  describeGoalShort,
} from './goals';
import {
  computeMemberPauseSummary,
  computeMemberYearAccounting,
} from './pauses';
import {
  getSundayOfWeek,
  getWeekday,
  resolvePlanForDate,
} from './plans';
import type { QuarterPreviewParam } from './storage';
import type { GroupYearLog } from './wrapped';

export type QuarterNumber = 1 | 2 | 3;

export interface QuarterWindowInfo {
  year: number;
  quarter: QuarterNumber;
  label: 'Q1' | 'Q2' | 'Q3';
  nextQuarterLabel: 'Q2' | 'Q3' | 'Q4';
  rangeLabel: string;
  quarterStart: string;
  quarterEnd: string;
  evalEnd: string;
  isAutoOpenWindow: boolean;
  isBannerWindow: boolean;
  isPreview: boolean;
}

export interface QuarterWeeklyPoint {
  weekIndex: number;
  label: string;
  workouts: number;
  nonPausedDays: number;
  ratePct: number;
}

export type QuarterGoalPathStatus =
  | 'already_met'
  | 'on_pace'
  | 'behind_reachable'
  | 'unfeasible';

export interface QuarterGoalPathSummary {
  goal: Goal;
  goalLabel: string;
  goalTargetPct: number;
  status: QuarterGoalPathStatus;
  headline: string;
  detail: string;
  workoutsGoal: number;
  workoutsSoFar: number;
  workoutsNeeded: number;
  daysRemaining: number;
  paceRequired: number | null;
  maxFinishPct: number;
  canAdjustGoal: boolean;
}

export interface QuarterRhythmInsight {
  kind: 'weekly' | 'every_other_day' | 'cycle' | 'near_daily' | 'flexible';
  cycleLengthDays: number | null;
  eyebrow: string;
  label: string;
  displayLabel: string;
  detail: string;
  expectedWorkoutAdherencePct: number | null;
  expectedRestAdherencePct: number | null;
  balancedAccuracyPct: number | null;
}

export interface QuarterWeekdayBar {
  dow: number;
  letter: string;
  shortLabel: string;
  ratePct: number;
  role: 'strongest' | 'rested' | 'neutral';
}

export interface QuarterDayExtremesInsight {
  isBalanced: boolean;
  strongestLabel: string;
  strongestPct: number;
  mostRestedLabel: string;
  mostRestedPct: number;
  weekdayRates: QuarterWeekdayBar[];
  contextText: string;
  valueText: string;
  summaryText: string;
}

export interface QuarterRecoveryInsight {
  totalBreaks: number;
  quickBouncePct: number;
  longestBreakDays: number;
  contextText: string;
  valueText: string;
  summaryText: string;
}

export interface QuarterLoggingTimingInsight {
  totalActiveDays: number;
  loggedDays: number;
  unloggedDays: number;
  loggedPct: number;
  sameDayCount: number | null;
  sameDayPct: number | null;
  backloggedPct: number | null;
  contextText: string;
  valueText: string;
  summaryText: string;
}

export interface QuarterPlannerInsight {
  plannedDays: number;
  plannedKeptDays: number;
  keptPct: number;
  unplannedDays: number;
  unplannedWorkedPct: number | null;
  contextText: string;
  valueText: string;
  summaryText: string;
}

export interface QuarterMomentumInsight {
  contextText: string;
  valueText: string;
}

export interface QuarterClosingSummary {
  title: string;
  subtitle: string;
  headline: string;
  body: string;
}

export interface QuarterlyCheckInSummary {
  year: number;
  quarter: QuarterNumber;
  label: 'Q1' | 'Q2' | 'Q3';
  nextQuarterLabel: 'Q2' | 'Q3' | 'Q4';
  rangeLabel: string;
  quarterStart: string;
  evalEnd: string;
  isPreview: boolean;
  memberId: string;
  memberName: string;
  eligibility: 'none' | 'gentle' | 'full';
  quarterWorkouts: number;
  quarterNonPausedDays: number;
  quarterPausedDays: number;
  quarterPercent: number;
  avgWorkoutsPerWeek: number;
  prevQuarterComparison: {
    prevLabel: 'Q1' | 'Q2';
    prevWorkouts: number;
    prevPercent: number;
    workoutsDelta: number;
    percentDeltaPts: number;
  } | null;
  weeklySeries: QuarterWeeklyPoint[];
  snapshotSubtitle: string;
  trendNote: string;
  goalPath: QuarterGoalPathSummary | null;
  rhythm: QuarterRhythmInsight | null;
  dayExtremes: QuarterDayExtremesInsight | null;
  recovery: QuarterRecoveryInsight | null;
  momentumText: string | null;
  momentum: QuarterMomentumInsight | null;
  loggingTiming: QuarterLoggingTimingInsight | null;
  planner: QuarterPlannerInsight | null;
  closing: QuarterClosingSummary;
}

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const PLURAL_WEEKDAYS = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
] as const;
const FULL_MONTHS = [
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
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MIN_WORKOUTS_FOR_FULL_CHECKIN = 5;
const MIN_PLANNED_DAYS_FOR_PLANNER_INSIGHT = 6;

function getQuarterBounds(year: number, quarter: QuarterNumber) {
  if (quarter === 1) {
    return {
      quarterStart: `${year}-01-01`,
      quarterEnd: `${year}-03-31`,
      rangeLabel: 'Jan – Mar',
      label: 'Q1' as const,
      nextQuarterLabel: 'Q2' as const,
      openMonth: 4,
    };
  }
  if (quarter === 2) {
    return {
      quarterStart: `${year}-04-01`,
      quarterEnd: `${year}-06-30`,
      rangeLabel: 'Apr – Jun',
      label: 'Q2' as const,
      nextQuarterLabel: 'Q3' as const,
      openMonth: 7,
    };
  }
  return {
    quarterStart: `${year}-07-01`,
    quarterEnd: `${year}-09-30`,
    rangeLabel: 'Jul – Sep',
    label: 'Q3' as const,
    nextQuarterLabel: 'Q4' as const,
    openMonth: 10,
  };
}

/**
 * Resolves the currently active Quarterly Check-In window (`Apr 1–Jun 30` -> Q1,
 * `Jul 1–Sep 30` -> Q2, `Oct 1–Dec 31` -> Q3), or a requested preview window.
 * Q4 rolls straight into Year Wrapped on Jan 1.
 */
export function getActiveQuarterWindow(
  todayDate: string,
  previewParam: QuarterPreviewParam = null
): QuarterWindowInfo | null {
  const { year, month, day } = parseDateParts(todayDate);

  let naturalQuarter: QuarterNumber | null = null;
  if (month >= 4 && month <= 6) naturalQuarter = 1;
  else if (month >= 7 && month <= 9) naturalQuarter = 2;
  else if (month >= 10 && month <= 12) naturalQuarter = 3;

  if (previewParam === null && naturalQuarter === null) {
    return null;
  }

  const targetQuarter: QuarterNumber =
    previewParam === 1 || previewParam === 2 || previewParam === 3
      ? previewParam
      : naturalQuarter ?? 1;

  const bounds = getQuarterBounds(year, targetQuarter);
  const evalEnd = todayDate < bounds.quarterEnd ? todayDate : bounds.quarterEnd;
  const isNaturalOpenMonth = naturalQuarter === targetQuarter && month === bounds.openMonth;

  return {
    year,
    quarter: targetQuarter,
    label: bounds.label,
    nextQuarterLabel: bounds.nextQuarterLabel,
    rangeLabel: bounds.rangeLabel,
    quarterStart: bounds.quarterStart,
    quarterEnd: bounds.quarterEnd,
    evalEnd,
    isAutoOpenWindow: isNaturalOpenMonth && day >= 1 && day <= 14,
    isBannerWindow: isNaturalOpenMonth && day >= 1 && day <= 30,
    isPreview: previewParam !== null || evalEnd < bounds.quarterEnd,
  };
}

function formatDayJoin(labels: ReadonlyArray<string>): string {
  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} & ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}`;
}

interface QuarterDayItem {
  date: string;
  workedOut: boolean;
  paused: boolean;
}

function scoreCycleSlots(
  items: ReadonlyArray<QuarterDayItem>,
  period: number,
  getSlotIndex: (item: QuarterDayItem, activeIdx: number) => number
): {
  balancedAccuracy: number;
  overallAccuracy: number;
  workoutAdherence: number;
  restAdherence: number;
  pattern: boolean[];
} | null {
  const workedCounts = new Array<number>(period).fill(0);
  const totalCounts = new Array<number>(period).fill(0);

  let activeIdx = 0;
  for (const item of items) {
    if (item.paused) continue;
    const slot = getSlotIndex(item, activeIdx);
    totalCounts[slot] += 1;
    if (item.workedOut) workedCounts[slot] += 1;
    activeIdx += 1;
  }

  const totalDays = activeIdx;
  if (totalDays < Math.max(24, period * 3)) return null;

  const pattern: boolean[] = [];
  for (let s = 0; s < period; s += 1) {
    if (totalCounts[s] < 2) return null;
    pattern.push(workedCounts[s] / totalCounts[s] >= 0.5);
  }

  const workoutSlotsCount = pattern.filter(Boolean).length;
  const restSlotsCount = period - workoutSlotsCount;
  if (workoutSlotsCount === 0 || restSlotsCount === 0) return null;

  let workoutSlotTotal = 0;
  let workoutSlotHits = 0;
  let restSlotTotal = 0;
  let restSlotHits = 0;

  for (let s = 0; s < period; s += 1) {
    const t = totalCounts[s];
    const w = workedCounts[s];
    if (pattern[s]) {
      workoutSlotTotal += t;
      workoutSlotHits += w;
    } else {
      restSlotTotal += t;
      restSlotHits += t - w;
    }
  }

  if (workoutSlotTotal === 0 || restSlotTotal === 0) return null;

  const workoutAdherence = workoutSlotHits / workoutSlotTotal;
  const restAdherence = restSlotHits / restSlotTotal;
  const balancedAccuracy = (workoutAdherence + restAdherence) / 2;
  const overallAccuracy = (workoutSlotHits + restSlotHits) / totalDays;

  return {
    balancedAccuracy,
    overallAccuracy,
    workoutAdherence,
    restAdherence,
    pattern,
  };
}

function isSingleContiguousBlock(pattern: ReadonlyArray<boolean>, target: boolean): boolean {
  const count = pattern.filter((v) => v === target).length;
  if (count === 0 || count === pattern.length) return false;
  let transitions = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    if (pattern[i] !== pattern[(i + 1) % pattern.length]) {
      transitions += 1;
    }
  }
  return transitions === 2;
}

/**
 * Detects weekly (P=7) and multi-day repeating cycles (P=2..21, including 10-day cycles)
 * using Balanced Accuracy across non-paused days so random volume never triggers a false rhythm.
 */
export function detectQuarterRhythm(
  days: ReadonlyArray<QuarterDayItem>,
  quarterPercentExact: number,
  avgWorkoutsPerWeek: number
): QuarterRhythmInsight {
  const nonPausedCount = days.filter((d) => !d.paused).length;
  if (nonPausedCount >= 21 && quarterPercentExact >= 0.93) {
    return {
      kind: 'near_daily',
      cycleLengthDays: null,
      eyebrow: 'Consistency',
      label: 'Near-daily routine',
      displayLabel: 'Near-daily routine',
      detail: `You showed up on ${Math.round(quarterPercentExact * 100)}% of days with an effortless daily groove.`,
      expectedWorkoutAdherencePct: Math.round(quarterPercentExact * 100),
      expectedRestAdherencePct: null,
      balancedAccuracyPct: null,
    };
  }

  interface CandidateMatch {
    period: number;
    balancedAccuracy: number;
    overallAccuracy: number;
    workoutAdherence: number;
    restAdherence: number;
    pattern: boolean[];
  }

  const dayIndexByDate = new Map<string, number>(
    days.map((d, idx) => [d.date, idx])
  );
  const qualifying: CandidateMatch[] = [];

  for (let period = 2; period <= 21; period += 1) {
    let bestForPeriod: ReturnType<typeof scoreCycleSlots> = null;

    if (period === 7) {
      bestForPeriod = scoreCycleSlots(days, 7, (item) => getWeekday(item.date));
    } else {
      const seqFit = scoreCycleSlots(days, period, (_item, activeIdx) => activeIdx % period);
      const calFit = scoreCycleSlots(
        days,
        period,
        (item) => (dayIndexByDate.get(item.date) ?? 0) % period
      );
      if (seqFit && calFit) {
        bestForPeriod =
          seqFit.balancedAccuracy >= calFit.balancedAccuracy ? seqFit : calFit;
      } else {
        bestForPeriod = seqFit ?? calFit;
      }
    }

    if (
      bestForPeriod &&
      bestForPeriod.balancedAccuracy >= 0.78 &&
      bestForPeriod.overallAccuracy >= 0.78 &&
      bestForPeriod.workoutAdherence >= 0.7 &&
      bestForPeriod.restAdherence >= 0.65
    ) {
      qualifying.push({ period, ...bestForPeriod });
    }
  }

  if (qualifying.length === 0) {
    return {
      kind: 'flexible',
      cycleLengthDays: null,
      eyebrow: 'Schedule',
      label: 'Flexible rhythm',
      displayLabel: 'Flexible rhythm',
      detail: `You naturally mix up your days (${avgWorkoutsPerWeek.toFixed(1)} workouts/wk) rather than landing on one set pattern.`,
      expectedWorkoutAdherencePct: null,
      expectedRestAdherencePct: null,
      balancedAccuracyPct: null,
    };
  }

  // Filter out redundant multiples (e.g. 14-day duplicate of 7-day, or 4/6/10-day duplicate of 2-day)
  // when the smaller divisor already explains the pattern nearly as well (within 3pp).
  const nonRedundant = qualifying.filter((cand) => {
    return !qualifying.some(
      (div) =>
        div.period < cand.period &&
        cand.period % div.period === 0 &&
        cand.balancedAccuracy - div.balancedAccuracy <= 0.03
    );
  });

  nonRedundant.sort((a, b) => {
    const scoreDiff = b.balancedAccuracy - a.balancedAccuracy;
    if (Math.abs(scoreDiff) > 0.025) return scoreDiff;
    if (a.period === 7 && b.period !== 7) return -1;
    if (b.period === 7 && a.period !== 7) return 1;
    return a.period - b.period;
  });

  const best = nonRedundant[0];
  const workoutPct = Math.round(best.workoutAdherence * 100);
  const restPct = Math.round(best.restAdherence * 100);
  const balPct = Math.round(best.balancedAccuracy * 100);

  if (best.period === 7) {
    const workoutDays = best.pattern
      .map((isW, idx) => (isW ? SHORT_WEEKDAYS[idx] : null))
      .filter((x): x is (typeof SHORT_WEEKDAYS)[number] => Boolean(x));
    const restDays = best.pattern
      .map((isW, idx) => (!isW ? SHORT_WEEKDAYS[idx] : null))
      .filter((x): x is (typeof SHORT_WEEKDAYS)[number] => Boolean(x));

    const daysPhrase =
      workoutDays.length <= 4
        ? formatDayJoin(workoutDays)
        : `${workoutDays.length}/wk · rest ${formatDayJoin(restDays)}`;
    const label = `Weekly rhythm (${daysPhrase})`;

    return {
      kind: 'weekly',
      cycleLengthDays: 7,
      eyebrow: 'Weekly rhythm',
      label,
      displayLabel: daysPhrase,
      detail: formatRhythmTakeaway(workoutPct, restPct, 'weekly'),
      expectedWorkoutAdherencePct: workoutPct,
      expectedRestAdherencePct: restPct,
      balancedAccuracyPct: balPct,
    };
  }

  if (best.period === 2) {
    return {
      kind: 'every_other_day',
      cycleLengthDays: 2,
      eyebrow: 'Repeating cycle',
      label: 'Every-other-day rhythm',
      displayLabel: 'Every other day',
      detail: formatRhythmTakeaway(workoutPct, restPct, 'every_other_day'),
      expectedWorkoutAdherencePct: workoutPct,
      expectedRestAdherencePct: restPct,
      balancedAccuracyPct: balPct,
    };
  }

  const onCount = best.pattern.filter(Boolean).length;
  const offCount = best.period - onCount;
  const label = isSingleContiguousBlock(best.pattern, true)
    ? `${best.period}-day cycle (${onCount} on, ${offCount} off)`
    : `${best.period}-day repeating cycle`;
  const displayLabel = isSingleContiguousBlock(best.pattern, true)
    ? `${onCount} on, ${offCount} off`
    : `${best.period}-day cycle`;

  return {
    kind: 'cycle',
    cycleLengthDays: best.period,
    eyebrow: `${best.period}-day cycle`,
    label,
    displayLabel,
    detail: formatRhythmTakeaway(workoutPct, restPct, 'cycle'),
    expectedWorkoutAdherencePct: workoutPct,
    expectedRestAdherencePct: restPct,
    balancedAccuracyPct: balPct,
  };
}

function formatRhythmTakeaway(
  workoutPct: number,
  restPct: number,
  mode: 'weekly' | 'every_other_day' | 'cycle'
): string {
  if (mode === 'weekly') {
    if (workoutPct >= 98 && restPct >= 98) {
      return 'You showed up on those days every week, with steady rest days in between.';
    }
    if (workoutPct >= 98) {
      return `You showed up on all of those days, with rest on ${restPct}% of the days in between.`;
    }
    if (restPct >= 98) {
      return `You showed up on ${workoutPct}% of those days, with steady rest days in between.`;
    }
    return `You showed up on ${workoutPct}% of those days and rested on ${restPct}% of the days in between.`;
  }

  if (workoutPct >= 98 && restPct >= 98) {
    return 'That rhythm stayed steady all quarter, balancing workout days and rest in between.';
  }
  if (workoutPct >= 98) {
    return `You showed up for every workout day in this pattern, with rest on ${restPct}% of the off-days.`;
  }
  if (restPct >= 98) {
    return `You showed up for ${workoutPct}% of the workout days in this pattern, with steady rest in between.`;
  }
  return `You showed up for ${workoutPct}% of the workout days in this pattern and rested on ${restPct}% of the days in between.`;
}

function buildSnapshotSubtitle(
  workouts: number,
  percent: number,
  avgWorkoutsPerWeek: number,
  trendDiff: number
): string {
  const countWord = workouts === 1 ? 'workout' : 'workouts';
  if (workouts < 5) {
    return `${workouts} ${countWord} in the books, and every start builds your foundation.`;
  }
  if (percent >= 80) {
    return `${workouts} workouts in the books. An incredible rhythm of showing up for yourself!`;
  }
  if (trendDiff >= 8) {
    return `${workouts} workouts in the books, finishing even stronger than you started.`;
  }
  if (percent >= 45) {
    return `${workouts} workouts in the books. Consistent!`;
  }
  if (avgWorkoutsPerWeek >= 2.0) {
    return `${workouts} workouts logged, keeping steady momentum alive week after week.`;
  }
  return `${workouts} workouts in the books, and every session counts.`;
}

function buildClosingSummary(
  year: number,
  quarter: QuarterNumber,
  label: 'Q1' | 'Q2' | 'Q3',
  nextQuarterLabel: 'Q2' | 'Q3' | 'Q4',
  quarterWorkouts: number,
  totalWorkoutsSoFar: number,
  goalPath: QuarterGoalPathSummary | null
): QuarterClosingSummary {
  const subtitle =
    quarter === 1
      ? `Spring brings a fresh stretch of days to build on what you started.`
      : quarter === 2
      ? `Halfway through the year, with plenty of room to keep at it.`
      : `Heading into the final stretch of ${year} jacked.`;

  let headline: string;
  let body: string;

  if (goalPath?.status === 'already_met') {
    headline = `Enjoy the victory lap in ${nextQuarterLabel}`;
    body = `You already reached your ${year} goal with ${totalWorkoutsSoFar} workouts logged. Everything ahead is a celebration of the consistency you built.`;
  } else if (goalPath?.status === 'on_pace') {
    headline = `Carry this groove into ${nextQuarterLabel}`;
    body = `With ${quarterWorkouts} ${label} workouts behind you, you are right where you want to be. Keep going GOAT.`;
  } else if (goalPath?.status === 'behind_reachable') {
    headline = `Fresh runway ahead in ${nextQuarterLabel}`;
    body = `You showed up ${quarterWorkouts} times in ${label}, and ${nextQuarterLabel} gives you a brand new stretch to keep your momentum rolling.`;
  } else if (goalPath?.status === 'unfeasible') {
    headline = `Every workout counts in ${nextQuarterLabel}`;
    body = `You logged ${quarterWorkouts} workouts in ${label}. Show up when you can, celebrate every day you move, and see how strong you finish ${year}.`;
  } else {
    headline = `Keep moving your way in ${nextQuarterLabel}`;
    body = `You logged ${quarterWorkouts} workouts in ${label}. Bring that same energy into ${nextQuarterLabel}, one day at a time.`;
  }

  return {
    title: `On to ${nextQuarterLabel}`,
    subtitle,
    headline,
    body,
  };
}

function computeQuarterCounts(
  dates: ReadonlyArray<string>,
  workedOutSet: ReadonlySet<string>,
  excludedPausedSet: ReadonlySet<string>
): { workouts: number; nonPausedDays: number; pausedDays: number; percentExact: number; percent: number } {
  let workouts = 0;
  let nonPausedDays = 0;
  let pausedDays = 0;
  for (const d of dates) {
    if (excludedPausedSet.has(d)) {
      pausedDays += 1;
      continue;
    }
    nonPausedDays += 1;
    if (workedOutSet.has(d)) {
      workouts += 1;
    }
  }
  const percentExact = nonPausedDays > 0 ? workouts / nonPausedDays : 0;
  return {
    workouts,
    nonPausedDays,
    pausedDays,
    percentExact,
    percent: Math.round(percentExact * 100),
  };
}

export function computeQuarterlyCheckIn({
  year,
  quarter,
  todayDate,
  isPreview = false,
  memberId,
  memberName,
  yearLogs,
  memberGoal,
  memberPauses = [],
  plans = [],
  planRoutines = [],
  todayStatus = null,
}: {
  year: number;
  quarter: QuarterNumber;
  todayDate: string;
  isPreview?: boolean;
  memberId: string;
  memberName: string;
  yearLogs: ReadonlyArray<GroupYearLog>;
  memberGoal: Goal | null;
  memberPauses?: ReadonlyArray<MemberPause>;
  plans?: ReadonlyArray<Plan>;
  planRoutines?: ReadonlyArray<PlanRoutine>;
  todayStatus?: DayStatus | null;
}): QuarterlyCheckInSummary {
  const bounds = getQuarterBounds(year, quarter);
  const rawEvalEnd = todayDate < bounds.quarterEnd ? todayDate : bounds.quarterEnd;
  const memberLogs = yearLogs.filter((l) => l.memberId === memberId);

  const workedOutSet = new Set<string>();
  const logByDate = new Map<string, GroupYearLog>();
  for (const log of memberLogs) {
    logByDate.set(log.logDate, log);
    if (log.status === 'worked_out') {
      workedOutSet.add(log.logDate);
    }
  }

  // Respect unfinished `todayDate` if previewing mid-quarter without a workout today
  let effectiveEvalEnd = rawEvalEnd;
  if (rawEvalEnd === todayDate && todayStatus !== 'worked_out' && !workedOutSet.has(todayDate)) {
    const p = parseDateParts(todayDate);
    const yesterday = new Date(Date.UTC(p.year, p.month - 1, p.day) - 86400000)
      .toISOString()
      .slice(0, 10);
    effectiveEvalEnd = yesterday;
  }

  const dates =
    effectiveEvalEnd >= bounds.quarterStart
      ? getDateRangeAscending(bounds.quarterStart, effectiveEvalEnd)
      : [];

  const fullYearAccounting = computeMemberYearAccounting({
    year,
    memberId,
    memberToday: todayDate,
    todayStatus,
    workedOutDates: workedOutSet,
    memberPauses: [...memberPauses],
  });
  const excludedPausedSet = new Set(fullYearAccounting.excludedPausedDates);

  const quarterCounts = computeQuarterCounts(dates, workedOutSet, excludedPausedSet);
  const avgWorkoutsPerWeek =
    quarterCounts.nonPausedDays > 0
      ? Math.round((quarterCounts.workouts / quarterCounts.nonPausedDays) * 7 * 10) / 10
      : 0;

  // Previous quarter comparison (in Q2 / Q3 when prior quarter had >= 14 active days)
  let prevQuarterComparison: QuarterlyCheckInSummary['prevQuarterComparison'] = null;
  if (quarter >= 2 && quarterCounts.nonPausedDays > 0) {
    const prevQ = (quarter - 1) as 1 | 2;
    const prevBounds = getQuarterBounds(year, prevQ);
    const prevDates = getDateRangeAscending(prevBounds.quarterStart, prevBounds.quarterEnd);
    const prevPauseSummary = computeMemberPauseSummary(
      memberId,
      [...memberPauses],
      year,
      prevBounds.quarterEnd
    );
    const prevPaused = new Set(
      prevPauseSummary.pausedDates.filter((d) => !workedOutSet.has(d))
    );
    const prevCounts = computeQuarterCounts(prevDates, workedOutSet, prevPaused);
    if (prevCounts.nonPausedDays >= 14) {
      prevQuarterComparison = {
        prevLabel: prevQ === 1 ? 'Q1' : 'Q2',
        prevWorkouts: prevCounts.workouts,
        prevPercent: prevCounts.percent,
        workoutsDelta: quarterCounts.workouts - prevCounts.workouts,
        percentDeltaPts: quarterCounts.percent - prevCounts.percent,
      };
    }
  }

  const eligibility: QuarterlyCheckInSummary['eligibility'] =
    quarterCounts.workouts === 0
      ? 'none'
      : quarterCounts.workouts < MIN_WORKOUTS_FOR_FULL_CHECKIN
      ? 'gentle'
      : 'full';

  // Weekly pace series for SVG line graph
  const weekBuckets = new Map<
    string,
    { firstDate: string; workouts: number; nonPausedDays: number }
  >();
  for (const d of dates) {
    const weekStart = getSundayOfWeek(d);
    let bucket = weekBuckets.get(weekStart);
    if (!bucket) {
      bucket = { firstDate: d, workouts: 0, nonPausedDays: 0 };
      weekBuckets.set(weekStart, bucket);
    }
    if (!excludedPausedSet.has(d)) {
      bucket.nonPausedDays += 1;
      if (workedOutSet.has(d)) bucket.workouts += 1;
    }
  }

  const weeklySeries: QuarterWeeklyPoint[] = [];
  let wIdx = 1;
  for (const bucket of weekBuckets.values()) {
    if (bucket.nonPausedDays === 0) continue;
    const parts = parseDateParts(bucket.firstDate);
    weeklySeries.push({
      weekIndex: wIdx,
      label: `${SHORT_MONTHS[parts.month - 1]} ${parts.day}`,
      workouts: bucket.workouts,
      nonPausedDays: bucket.nonPausedDays,
      ratePct: Math.round((bucket.workouts / bucket.nonPausedDays) * 100),
    });
    wIdx += 1;
  }

  let trendNote = 'Pace across the quarter';
  let trendDiff = 0;
  if (weeklySeries.length >= 4) {
    const mid = Math.floor(weeklySeries.length / 2);
    const firstHalfAvg =
      weeklySeries.slice(0, mid).reduce((acc, p) => acc + p.ratePct, 0) / mid;
    const secondHalf = weeklySeries.slice(mid);
    const secondHalfAvg =
      secondHalf.reduce((acc, p) => acc + p.ratePct, 0) / secondHalf.length;
    trendDiff = secondHalfAvg - firstHalfAvg;
    if (trendDiff >= 8) {
      trendNote = 'Building steam across the quarter';
    } else if (trendDiff <= -8) {
      trendNote = 'Strong start, lighter finish';
    } else {
      trendNote = 'Steady rhythm week to week';
    }
  }
  const snapshotSubtitle = buildSnapshotSubtitle(
    quarterCounts.workouts,
    quarterCounts.percent,
    avgWorkoutsPerWeek,
    trendDiff
  );

  // Goal forward path math
  let goalPath: QuarterGoalPathSummary | null = null;
  if (memberGoal) {
    const pace = computeRequiredWeeklyPace(memberGoal, year, fullYearAccounting);
    const goalStatus = computeGoalStatus(
      memberGoal,
      year,
      fullYearAccounting.workoutDays,
      fullYearAccounting.daysCounted
    );
    const goalLabel = describeGoalShort(memberGoal);
    const goalTargetPct =
      memberGoal.type === 'percent'
        ? memberGoal.value
        : fullYearAccounting.effectiveTotalDays > 0
        ? Math.min(
            100,
            Math.round((memberGoal.value / fullYearAccounting.effectiveTotalDays) * 100)
          )
        : Math.min(100, Math.round((memberGoal.value / daysInYear(year)) * 100));

    const maxFinishWorkouts = fullYearAccounting.workoutDays + pace.daysRemaining;
    const maxFinishPct =
      fullYearAccounting.effectiveTotalDays > 0
        ? Math.round((maxFinishWorkouts / fullYearAccounting.effectiveTotalDays) * 100)
        : 0;

    if (pace.workoutsNeeded === 0) {
      goalPath = {
        goal: memberGoal,
        goalLabel,
        goalTargetPct,
        status: 'already_met',
        headline: `${year} goal complete!`,
        detail: 'You crossed the finish line early, so everything from here is pure bonus.',
        workoutsGoal: pace.workoutsGoal,
        workoutsSoFar: fullYearAccounting.workoutDays,
        workoutsNeeded: 0,
        daysRemaining: pace.daysRemaining,
        paceRequired: 0,
        maxFinishPct,
        canAdjustGoal: false,
      };
    } else if (pace.isUnfeasible) {
      goalPath = {
        goal: memberGoal,
        goalLabel,
        goalTargetPct,
        status: 'unfeasible',
        headline: 'Every workout still lifts your finish',
        detail:
          memberGoal.type === 'percent'
            ? `${goalLabel} is out of reach this year. Staying in your groove can still take you up to ~${maxFinishPct}% for ${year}.`
            : `${goalLabel} workouts is out of reach this year. Staying in your groove can still bring you up to ${maxFinishWorkouts} workouts (~${maxFinishPct}%) for ${year}.`,
        workoutsGoal: pace.workoutsGoal,
        workoutsSoFar: fullYearAccounting.workoutDays,
        workoutsNeeded: pace.workoutsNeeded,
        daysRemaining: pace.daysRemaining,
        paceRequired: pace.paceRequired,
        maxFinishPct,
        canAdjustGoal: true,
      };
    } else if (goalStatus.state === 'on_track' || goalStatus.state === 'not_started') {
      goalPath = {
        goal: memberGoal,
        goalLabel,
        goalTargetPct,
        status: 'on_pace',
        headline: `Right on pace for ${goalLabel}`,
        detail: `You're right on schedule to hit your ${goalLabel} goal by year-end, with no need to speed up.`,
        workoutsGoal: pace.workoutsGoal,
        workoutsSoFar: fullYearAccounting.workoutDays,
        workoutsNeeded: pace.workoutsNeeded,
        daysRemaining: pace.daysRemaining,
        paceRequired: pace.paceRequired,
        maxFinishPct,
        canAdjustGoal: false,
      };
    } else {
      const effectiveTotal =
        fullYearAccounting.effectiveTotalDays > 0
          ? fullYearAccounting.effectiveTotalDays
          : daysInYear(year);
      const workoutsForOnTrackNow = Math.ceil(
        (pace.workoutsGoal / effectiveTotal) * fullYearAccounting.daysCounted
      );
      const deficitWorkouts = Math.max(
        0,
        workoutsForOnTrackNow - fullYearAccounting.workoutDays
      );

      let headline: string;
      let detail: string;
      if (deficitWorkouts <= 3) {
        headline = `Right on the doorstep of ${goalLabel}`;
        detail = `You are just ${
          deficitWorkouts <= 1 ? 'one workout' : `${deficitWorkouts} workouts`
        } shy of ${goalLabel} pace. Keeping this rhythm will put you right back on track.`;
      } else if (
        pace.paceRequired !== null &&
        avgWorkoutsPerWeek >= pace.paceRequired
      ) {
        headline = `Your ${bounds.label} pace already leads the way`;
        detail = `You averaged ${avgWorkoutsPerWeek.toFixed(
          1
        )} workouts a week in ${bounds.label}, which tops what you need from here to hit ${goalLabel}.`;
      } else {
        headline = `${goalLabel} is still within reach`;
        detail = `A few steady weeks from here will put your ${goalLabel} goal comfortably back within reach.`;
      }

      goalPath = {
        goal: memberGoal,
        goalLabel,
        goalTargetPct,
        status: 'behind_reachable',
        headline,
        detail,
        workoutsGoal: pace.workoutsGoal,
        workoutsSoFar: fullYearAccounting.workoutDays,
        workoutsNeeded: pace.workoutsNeeded,
        daysRemaining: pace.daysRemaining,
        paceRequired: pace.paceRequired,
        maxFinishPct,
        canAdjustGoal: false,
      };
    }
  }

  const closing = buildClosingSummary(
    year,
    quarter,
    bounds.label,
    bounds.nextQuarterLabel,
    quarterCounts.workouts,
    fullYearAccounting.workoutDays,
    goalPath
  );

  // Gentle check-in stops before pattern analytics to avoid over-analyzing tiny sample sizes
  if (eligibility !== 'full') {
    return {
      year,
      quarter,
      label: bounds.label,
      nextQuarterLabel: bounds.nextQuarterLabel,
      rangeLabel: bounds.rangeLabel,
      quarterStart: bounds.quarterStart,
      evalEnd: effectiveEvalEnd,
      isPreview,
      memberId,
      memberName,
      eligibility,
      quarterWorkouts: quarterCounts.workouts,
      quarterNonPausedDays: quarterCounts.nonPausedDays,
      quarterPausedDays: quarterCounts.pausedDays,
      quarterPercent: quarterCounts.percent,
      avgWorkoutsPerWeek,
      prevQuarterComparison,
      weeklySeries,
      snapshotSubtitle,
      trendNote,
      goalPath,
      rhythm: null,
      dayExtremes: null,
      recovery: null,
      momentumText: null,
      momentum: null,
      loggingTiming: null,
      planner: null,
      closing,
    };
  }

  const dayItems: QuarterDayItem[] = dates.map((d) => ({
    date: d,
    workedOut: workedOutSet.has(d),
    paused: excludedPausedSet.has(d),
  }));

  // 1. Dynamic Rhythm Detection
  const rhythm = detectQuarterRhythm(
    dayItems,
    quarterCounts.percentExact,
    avgWorkoutsPerWeek
  );

  // 2. Neutral Strongest & Most Rested Days
  const dowStats = Array.from({ length: 7 }, (_, dow) => ({
    dow,
    worked: 0,
    total: 0,
  }));
  for (const item of dayItems) {
    if (item.paused) continue;
    const dow = getWeekday(item.date);
    dowStats[dow].total += 1;
    if (item.workedOut) dowStats[dow].worked += 1;
  }
  const eligibleDows = dowStats.filter((d) => d.total >= 4);
  let dayExtremes: QuarterDayExtremesInsight | null = null;
  if (eligibleDows.length >= 2) {
    let maxRate = -1;
    let minRate = 2;
    for (const d of eligibleDows) {
      const r = d.worked / d.total;
      if (r > maxRate) maxRate = r;
      if (r < minRate) minRate = r;
    }
    const EPS = 1e-6;
    const strongest = eligibleDows.filter((d) => Math.abs(d.worked / d.total - maxRate) <= EPS);
    const rested = eligibleDows.filter((d) => Math.abs(d.worked / d.total - minRate) <= EPS);
    const strongestPct = Math.round(maxRate * 100);
    const mostRestedPct = Math.round((1 - minRate) * 100);
    const spreadPts = Math.round((maxRate - minRate) * 100);
    const isBalanced = spreadPts < 12;

    const strongestLabel = formatDayJoin(strongest.map((d) => PLURAL_WEEKDAYS[d.dow]));
    const mostRestedLabel = formatDayJoin(rested.map((d) => PLURAL_WEEKDAYS[d.dow]));
    const strongestShort = strongest.map((d) => SHORT_WEEKDAYS[d.dow]).join(', ');
    const restedShort = rested.map((d) => SHORT_WEEKDAYS[d.dow]).join(', ');
    const strongestDowSet = new Set(strongest.map((d) => d.dow));
    const restedDowSet = new Set(rested.map((d) => d.dow));
    const weekdayRates: QuarterWeekdayBar[] = dowStats.map((d) => {
      const ratePct = d.total > 0 ? Math.round((d.worked / d.total) * 100) : 0;
      const role: QuarterWeekdayBar['role'] = isBalanced
        ? 'neutral'
        : strongestDowSet.has(d.dow)
        ? 'strongest'
        : restedDowSet.has(d.dow)
        ? 'rested'
        : 'neutral';
      return {
        dow: d.dow,
        letter: WEEKDAY_LETTERS[d.dow],
        shortLabel: SHORT_WEEKDAYS[d.dow],
        ratePct,
        role,
      };
    });
    dayExtremes = {
      isBalanced,
      strongestLabel,
      strongestPct,
      mostRestedLabel,
      mostRestedPct,
      weekdayRates,
      contextText: isBalanced
        ? `Even across all 7 days (${Math.round(minRate * 100)}–${strongestPct}%)`
        : `Strongest: ${strongestShort} · Most rested: ${restedShort}`,
      valueText: isBalanced
        ? `${Math.round(minRate * 100)}–${strongestPct}%`
        : `${strongestPct}% / ${mostRestedPct}%`,
      summaryText: isBalanced
        ? `Even spread across the week (${Math.round(minRate * 100)}%–${strongestPct}% on every weekday).`
        : `Strongest: ${strongestLabel} (${strongestPct}%) · Most rested: ${mostRestedLabel} (${mostRestedPct}% rest).`,
    };
  }

  // 3. Recovery / Bounce-Back Tendency
  const breakLengths: number[] = [];
  let seenFirstWorkoutInQuarter = false;
  let currentBreak = 0;
  for (const item of dayItems) {
    if (item.paused) continue;
    if (item.workedOut) {
      if (seenFirstWorkoutInQuarter && currentBreak > 0) {
        breakLengths.push(currentBreak);
      }
      seenFirstWorkoutInQuarter = true;
      currentBreak = 0;
    } else if (seenFirstWorkoutInQuarter) {
      currentBreak += 1;
    }
  }
  let recovery: QuarterRecoveryInsight | null = null;
  if (breakLengths.length >= 2) {
    const quickBounces = breakLengths.filter((len) => len <= 2).length;
    const quickBouncePct = Math.round((quickBounces / breakLengths.length) * 100);
    const longestBreakDays = Math.max(...breakLengths);
    recovery = {
      totalBreaks: breakLengths.length,
      quickBouncePct,
      longestBreakDays,
      contextText:
        longestBreakDays <= 2
          ? 'Longest break, right back at it'
          : quickBouncePct >= 60
          ? 'Longest break, always came back'
          : 'Longest break, and you kept going',
      valueText: `${longestBreakDays} ${longestBreakDays === 1 ? 'day' : 'days'}`,
      summaryText: `After resting, you jumped back in within 1–2 days ${quickBouncePct}% of the time (longest gap: ${longestBreakDays} ${longestBreakDays === 1 ? 'day' : 'days'}).`,
    };
  }

  // 4. Quarter Monthly Momentum
  const monthBuckets = new Map<number, { worked: number; nonPaused: number }>();
  for (const item of dayItems) {
    if (item.paused) continue;
    const mIdx = parseDateParts(item.date).month - 1;
    const b = monthBuckets.get(mIdx) ?? { worked: 0, nonPaused: 0 };
    b.nonPaused += 1;
    if (item.workedOut) b.worked += 1;
    monthBuckets.set(mIdx, b);
  }
  const monthStats = Array.from(monthBuckets.entries())
    .filter(([, b]) => b.nonPaused >= 7)
    .map(([mIdx, b]) => ({
      mIdx,
      name: FULL_MONTHS[mIdx],
      worked: b.worked,
      rate: b.worked / b.nonPaused,
    }));
  let momentumText: string | null = null;
  let momentum: QuarterMomentumInsight | null = null;
  if (monthStats.length >= 2) {
    const topMonth = [...monthStats].sort((a, b) => b.worked - a.worked || b.rate - a.rate)[0];
    if (
      monthStats.length === 3 &&
      monthStats[0].rate < monthStats[1].rate - 0.03 &&
      monthStats[1].rate < monthStats[2].rate - 0.03
    ) {
      momentumText = `Each month gained momentum (${monthStats[0].worked} → ${monthStats[1].worked} → ${monthStats[2].worked} workouts).`;
    } else {
      momentumText = `Peak month: ${topMonth.name} with ${topMonth.worked} workouts (${Math.round(topMonth.rate * 100)}%).`;
    }
    momentum = {
      contextText: `Your strongest month (${topMonth.worked} ${topMonth.worked === 1 ? 'workout' : 'workouts'})`,
      valueText: topMonth.name,
    };
  }

  // 5. Logging Consistency Habit (celebrates daily/timely logging or gently nudges gaps/backlogs)
  let loggingTiming: QuarterLoggingTimingInsight | null = null;
  const nonPausedQuarterDays = dayItems.filter((d) => !d.paused);
  if (nonPausedQuarterDays.length >= 10) {
    const loggedNonPaused = nonPausedQuarterDays
      .map((d) => logByDate.get(d.date))
      .filter((l): l is GroupYearLog => Boolean(l));
    const totalActiveDays = nonPausedQuarterDays.length;
    const loggedDays = loggedNonPaused.length;
    const unloggedDays = totalActiveDays - loggedDays;
    const loggedPct = Math.round((loggedDays / totalActiveDays) * 100);

    const flaggedLogs = loggedNonPaused.filter(
      (l) => typeof l.loggedSameDay === 'boolean'
    );
    const hasFlags = flaggedLogs.length >= 10;
    const sameDayCount = hasFlags
      ? flaggedLogs.filter((l) => l.loggedSameDay).length
      : null;
    const sameDayPct =
      hasFlags && sameDayCount !== null
        ? Math.round((sameDayCount / flaggedLogs.length) * 100)
        : null;
    const backloggedPct = sameDayPct !== null ? 100 - sameDayPct : null;

    let contextText: string;
    let valueText: string;
    let summaryText: string;

    if (loggedPct < 80) {
      contextText = `${unloggedDays}d unlogged · daily check-ins help`;
      valueText = `${loggedPct}%`;
      summaryText = `Logged ${loggedDays} of ${totalActiveDays} days (${unloggedDays} unlogged).`;
    } else if (hasFlags && sameDayPct !== null && sameDayPct < 75) {
      contextText = `Logged live (${backloggedPct}% late)`;
      valueText = `${sameDayPct}%`;
      summaryText = `Logged ${loggedDays} of ${totalActiveDays} days, with ${sameDayPct}% on time and ${backloggedPct}% backlogged.`;
    } else if (hasFlags && sameDayCount !== null) {
      contextText =
        sameDayCount === totalActiveDays
          ? 'Showed up to check in every day'
          : 'Consistently checked in same day';
      valueText = `${sameDayCount} / ${totalActiveDays}`;
      summaryText = `Consistent check-ins: ${loggedDays} of ${totalActiveDays} days logged (${sameDayPct}% same-day).`;
    } else {
      contextText =
        loggedDays === totalActiveDays
          ? 'Showed up to check in every day'
          : 'Consistently checked in';
      valueText = `${loggedDays} / ${totalActiveDays}`;
      summaryText = `Consistent check-ins: ${loggedDays} of ${totalActiveDays} days logged.`;
    }

    loggingTiming = {
      totalActiveDays,
      loggedDays,
      unloggedDays,
      loggedPct,
      sameDayCount,
      sameDayPct,
      backloggedPct,
      contextText,
      valueText,
      summaryText,
    };
  }

  // 6. Optional Planner Reality Check (only when member meaningfully used Planner)
  let planner: QuarterPlannerInsight | null = null;
  const memberPlansMap = new Map<string, Plan>();
  for (const p of plans) {
    if (p.memberId === memberId && p.date >= bounds.quarterStart && p.date <= effectiveEvalEnd) {
      memberPlansMap.set(p.date, p);
    }
  }
  const memberRoutines = planRoutines.filter((r) => r.memberId === memberId);

  let plannedDays = 0;
  let plannedKeptDays = 0;
  let unplannedDays = 0;
  let unplannedWorked = 0;
  for (const item of dayItems) {
    if (item.paused) continue;
    const resolved = resolvePlanForDate(item.date, memberPlansMap, memberRoutines);
    if (resolved.text !== null) {
      plannedDays += 1;
      if (item.workedOut) plannedKeptDays += 1;
    } else {
      unplannedDays += 1;
      if (item.workedOut) unplannedWorked += 1;
    }
  }

  if (plannedDays >= MIN_PLANNED_DAYS_FOR_PLANNER_INSIGHT) {
    const keptPct = Math.round((plannedKeptDays / plannedDays) * 100);
    const unplannedWorkedPct =
      unplannedDays >= 6 ? Math.round((unplannedWorked / unplannedDays) * 100) : null;
    const summaryText =
      unplannedWorkedPct !== null && keptPct - unplannedWorkedPct >= 10
        ? `Followed through on ${plannedKeptDays} of ${plannedDays} planned days (${keptPct}% vs. ${unplannedWorkedPct}% on unplanned days).`
        : `Followed through on ${plannedKeptDays} of ${plannedDays} planned workouts (${keptPct}%).`;
    planner = {
      plannedDays,
      plannedKeptDays,
      keptPct,
      unplannedDays,
      unplannedWorkedPct,
      contextText:
        keptPct >= 90
          ? 'Followed through on your plan'
          : keptPct >= 65
          ? 'Kept most planned workouts'
          : 'Planned days completed',
      valueText: `${plannedKeptDays} / ${plannedDays}`,
      summaryText,
    };
  }

  return {
    year,
    quarter,
    label: bounds.label,
    nextQuarterLabel: bounds.nextQuarterLabel,
    rangeLabel: bounds.rangeLabel,
    quarterStart: bounds.quarterStart,
    evalEnd: effectiveEvalEnd,
    isPreview,
    memberId,
    memberName,
    eligibility,
    quarterWorkouts: quarterCounts.workouts,
    quarterNonPausedDays: quarterCounts.nonPausedDays,
    quarterPausedDays: quarterCounts.pausedDays,
    quarterPercent: quarterCounts.percent,
    avgWorkoutsPerWeek,
    prevQuarterComparison,
    weeklySeries,
    snapshotSubtitle,
    trendNote,
    goalPath,
    rhythm,
    dayExtremes,
    recovery,
    momentumText,
    momentum,
    loggingTiming,
    planner,
    closing,
  };
}

export type QuarterSampleScenarioId =
  | 'flex_50_q1'
  | 'weekdays_70_q2'
  | 'catchup_75_q2'
  | 'high_90_q3'
  | 'mwf_q1'
  | 'ten_day_q2'
  | 'eod_q3'
  | 'gentle';

function createSeededRand(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

/**
 * Generates deterministic sample Quarterly Check-In summaries for interactive previewing
 * (especially before Apr 1 when real-year Q1 logs don't exist yet).
 */
export function buildSampleQuarterlySummary(
  scenarioId: QuarterSampleScenarioId,
  year: number,
  memberName = 'Preview'
): QuarterlyCheckInSummary {
  const memberId = 'preview-member';

  if (scenarioId === 'flex_50_q1') {
    const rand = createSeededRand(104729);
    const q1Dates = getDateRangeAscending(`${year}-01-01`, `${year}-03-31`);
    const yearLogs: GroupYearLog[] = [];
    for (let i = 0; i < q1Dates.length; i += 1) {
      const d = q1Dates[i];
      const progress = i / q1Dates.length;
      const targetProb = 0.46 + progress * 0.16; // warms up slightly across Q1 -> ~54% workouts
      const workedOut = rand() < targetProb;
      // Realistic: logs every workout, skips logging ~30% of rest days -> ~87% days logged
      if (!workedOut && rand() < 0.3) continue;
      yearLogs.push({
        memberId,
        logDate: d,
        status: workedOut ? 'worked_out' : 'no_workout',
        loggedSameDay: rand() < 0.68,
        loggedLocalAt: `${d}T20:15:00`,
      });
    }
    return computeQuarterlyCheckIn({
      year,
      quarter: 1,
      todayDate: `${year}-04-02`,
      isPreview: true,
      memberId,
      memberName,
      yearLogs,
      memberGoal: { type: 'percent', value: 50 },
    });
  }

  if (scenarioId === 'weekdays_70_q2') {
    const rand = createSeededRand(19307);
    const q1Dates = getDateRangeAscending(`${year}-01-01`, `${year}-03-31`);
    const q2Dates = getDateRangeAscending(`${year}-04-01`, `${year}-06-30`);
    const pauses: MemberPause[] = [
      {
        id: 902,
        memberId,
        year,
        startDate: `${year}-05-14`,
        endDate: `${year}-05-17`,
      },
    ];
    const plans: Plan[] = [];
    const yearLogs: GroupYearLog[] = [
      ...q1Dates.slice(0, 61).map((d) => ({
        memberId,
        logDate: d,
        status: 'worked_out' as const,
        loggedSameDay: true,
      })),
    ];

    for (const d of q2Dates) {
      if (d >= `${year}-05-14` && d <= `${year}-05-17`) continue;
      const dow = getWeekday(d);
      const isWeekday = dow >= 1 && dow <= 5;
      const prob = isWeekday ? 0.93 : dow === 6 ? 0.18 : 0.08;
      const workedOut = rand() < prob;
      if (isWeekday && rand() < 0.68) {
        plans.push({
          memberId,
          date: d,
          text: dow === 1 || dow === 3 ? 'Strength' : 'Run or bike',
          isSkip: false,
          updatedAt: `${d}T07:00:00Z`,
        });
      }
      yearLogs.push({
        memberId,
        logDate: d,
        status: workedOut ? 'worked_out' : 'no_workout',
        loggedSameDay: rand() < 0.94,
        loggedLocalAt: `${d}T17:40:00`,
      });
    }

    return computeQuarterlyCheckIn({
      year,
      quarter: 2,
      todayDate: `${year}-07-02`,
      isPreview: true,
      memberId,
      memberName,
      yearLogs,
      memberGoal: { type: 'percent', value: 70 },
      memberPauses: pauses,
      plans,
    });
  }

  if (scenarioId === 'catchup_75_q2') {
    const rand = createSeededRand(88317);
    const q1Dates = getDateRangeAscending(`${year}-01-01`, `${year}-03-31`);
    const q2Dates = getDateRangeAscending(`${year}-04-01`, `${year}-06-30`);
    const yearLogs: GroupYearLog[] = [
      ...q1Dates.slice(0, 50).map((d) => ({
        memberId,
        logDate: d,
        status: 'worked_out' as const,
      })),
    ];

    for (const d of q2Dates) {
      const dow = getWeekday(d);
      const prob = dow === 0 ? 0.45 : 0.72;
      const workedOut = rand() < prob;
      // Realistic: logs workouts consistently, skips logging most rest days (~73% total logged)
      if (!workedOut && rand() < 0.88) continue;
      yearLogs.push({
        memberId,
        logDate: d,
        status: workedOut ? 'worked_out' : 'no_workout',
        loggedSameDay: rand() < 0.85,
      });
    }

    return computeQuarterlyCheckIn({
      year,
      quarter: 2,
      todayDate: `${year}-07-02`,
      isPreview: true,
      memberId,
      memberName,
      yearLogs,
      memberGoal: { type: 'percent', value: 75 },
    });
  }

  if (scenarioId === 'high_90_q3') {
    const q1Dates = getDateRangeAscending(`${year}-01-01`, `${year}-03-31`);
    const q2Dates = getDateRangeAscending(`${year}-04-01`, `${year}-06-30`);
    const q3Dates = getDateRangeAscending(`${year}-07-01`, `${year}-09-30`);
    const restIndices = new Set([12, 27, 41, 56, 70, 84]); // 86/92 = 93.5% -> near_daily
    const plans: Plan[] = [];
    const yearLogs: GroupYearLog[] = [
      ...q1Dates.slice(0, 82).map((d) => ({
        memberId,
        logDate: d,
        status: 'worked_out' as const,
      })),
      ...q2Dates.slice(0, 83).map((d) => ({
        memberId,
        logDate: d,
        status: 'worked_out' as const,
      })),
    ];

    for (let idx = 0; idx < q3Dates.length; idx += 1) {
      const d = q3Dates[idx];
      const dow = getWeekday(d);
      const workedOut = !restIndices.has(idx);
      if (dow >= 1 && dow <= 5) {
        plans.push({
          memberId,
          date: d,
          text: dow % 2 === 0 ? 'Cardio' : 'Lift',
          isSkip: false,
          updatedAt: `${d}T06:30:00Z`,
        });
      }
      yearLogs.push({
        memberId,
        logDate: d,
        status: workedOut ? 'worked_out' : 'no_workout',
        loggedSameDay: idx !== 19 && idx !== 61,
        loggedLocalAt: `${d}T08:15:00`,
      });
    }

    return computeQuarterlyCheckIn({
      year,
      quarter: 3,
      todayDate: `${year}-10-02`,
      isPreview: true,
      memberId,
      memberName,
      yearLogs,
      memberGoal: { type: 'percent', value: 90 },
      plans,
    });
  }

  if (scenarioId === 'gentle') {
    return computeQuarterlyCheckIn({
      year,
      quarter: 1,
      todayDate: `${year}-04-02`,
      isPreview: true,
      memberId,
      memberName,
      yearLogs: [
        { memberId, logDate: `${year}-01-09`, status: 'worked_out' },
        { memberId, logDate: `${year}-02-18`, status: 'worked_out' },
        { memberId, logDate: `${year}-03-22`, status: 'worked_out' },
      ],
      memberGoal: { type: 'percent', value: 45 },
    });
  }

  if (scenarioId === 'ten_day_q2') {
    const q1Dates = getDateRangeAscending(`${year}-01-01`, `${year}-03-31`);
    const q2Dates = getDateRangeAscending(`${year}-04-01`, `${year}-06-30`);
    const yearLogs: GroupYearLog[] = [
      ...q1Dates.slice(0, 62).map((d) => ({
        memberId,
        logDate: d,
        status: 'worked_out' as const,
        loggedSameDay: true,
        loggedLocalAt: `${d}T18:10:00`,
      })),
      ...q2Dates.map((d, idx) => ({
        memberId,
        logDate: d,
        status: (idx % 10 === 9 ? 'no_workout' : 'worked_out') as 'worked_out' | 'no_workout',
        loggedSameDay: idx % 7 !== 0,
        loggedLocalAt: idx % 7 === 0 ? `${d}T12:00:00` : `${d}T07:50:00`,
      })),
    ];
    return computeQuarterlyCheckIn({
      year,
      quarter: 2,
      todayDate: `${year}-07-02`,
      isPreview: true,
      memberId,
      memberName,
      yearLogs,
      memberGoal: { type: 'percent', value: 80 },
    });
  }

  if (scenarioId === 'eod_q3') {
    const q2Dates = getDateRangeAscending(`${year}-04-01`, `${year}-06-30`);
    const q3Dates = getDateRangeAscending(`${year}-07-01`, `${year}-09-30`);
    const yearLogs: GroupYearLog[] = [
      ...q2Dates.slice(0, 52).map((d) => ({
        memberId,
        logDate: d,
        status: 'worked_out' as const,
      })),
      ...q3Dates.map((d, idx) => ({
        memberId,
        logDate: d,
        status: (idx % 2 === 0 ? 'worked_out' : 'no_workout') as 'worked_out' | 'no_workout',
        loggedSameDay: true,
        loggedLocalAt: `${d}T19:20:00`,
      })),
    ];
    return computeQuarterlyCheckIn({
      year,
      quarter: 3,
      todayDate: `${year}-10-02`,
      isPreview: true,
      memberId,
      memberName,
      yearLogs,
      memberGoal: { type: 'percent', value: 90 },
    });
  }

  // Default: 'mwf_q1' (Mon/Wed/Fri weekly pattern + Feb pause + morning timing + Planner)
  const q1Dates = getDateRangeAscending(`${year}-01-01`, `${year}-03-31`);
  const pauses: MemberPause[] = [
    {
      id: 901,
      memberId,
      year,
      startDate: `${year}-02-01`,
      endDate: `${year}-02-07`,
    },
  ];
  const plans: Plan[] = [];
  const yearLogs: GroupYearLog[] = [];
  for (const d of q1Dates) {
    if (d >= `${year}-02-01` && d <= `${year}-02-07`) continue;
    const dow = getWeekday(d);
    const isMWF = dow === 1 || dow === 3 || dow === 5;
    if (isMWF) {
      plans.push({
        memberId,
        date: d,
        text: 'Strength + mobility',
        isSkip: false,
        updatedAt: `${d}T07:00:00Z`,
      });
    }
    yearLogs.push({
      memberId,
      logDate: d,
      status: isMWF ? 'worked_out' : 'no_workout',
      loggedSameDay: true,
      loggedLocalAt: `${d}T07:35:00`,
    });
  }

  return computeQuarterlyCheckIn({
    year,
    quarter: 1,
    todayDate: `${year}-04-02`,
    isPreview: true,
    memberId,
    memberName,
    yearLogs,
    memberGoal: { type: 'percent', value: 40 },
    memberPauses: pauses,
    plans,
  });
}
