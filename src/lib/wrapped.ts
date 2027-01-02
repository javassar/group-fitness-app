import type {
  DayStatus,
  Goal,
  GoalHistoryEntry,
  Member,
  MemberGoal,
  MemberPause,
  Plan,
  PlanRoutine,
} from '../data/types';
import { addDays, daysInYear, parseDateParts } from './dates';
import { computeWorkoutsTarget, describeGoal } from './goals';
import {
  collapseGoalHistoryWithin24h,
  computeMemberStatusHistory,
} from './goalStatus';
export { collapseGoalHistoryWithin24h };
import { computeMemberYearAccounting } from './pauses';
import { resolvePlanForDate } from './plans';

export interface GroupYearLog {
  memberId: string;
  logDate: string; // YYYY-MM-DD
  status: DayStatus;
  loggedSameDay?: boolean;
  loggedLocalAt?: string | null;
}

export type PersonalityId =
  | 'weekend_warrior'
  | 'weekday_grinder'
  | 'metronome'
  | 'streaker'
  | 'comeback_kid'
  | 'wave_rider'
  | 'late_bloomer'
  | 'lone_wolf'
  | 'just_getting_started'
  | 'all_rounder';

export interface WrappedPersonality {
  id: PersonalityId;
  title: string;
  description: string;
  reasonStat: string;
}

export interface WrappedGoalSummary {
  finalGoal: Goal;
  finalGoalTarget: number;
  finalGoalPct: number;
  finalLabel: string;
  hitDate: string | null;
  alreadyMetAtSet: boolean;
  shortBy: number | null;
  headline: string;
  changeLine: string | null;
  longestOnTrackRun: number;
  isFullYearOnTrackStreak: boolean;
  loweredLateBelowH1Longest: boolean;
  metFinalGoal: boolean;
  goalRatio: number;
  collapsedChangeCount: number;
}

export interface NextYearGoalOption {
  id: 'keep_pace' | 'up_5' | 'up_10';
  label: string;
  percent: number;
  targetDays: number;
}

export interface WrappedNextYearRecommendation {
  nextYear: number;
  basePercent: number;
  options: NextYearGoalOption[];
  customOnly: boolean;
  existingNextYearGoal: Goal | null;
}

export interface WrappedBestieSummary {
  bestieMemberId: string;
  bestieName: string;
  matchType: 'schedule' | 'total';
  sharedWorkoutDays: number;
  bestieWorkoutPercent: number;
  isMutual: boolean;
  message: string;
}

export interface WrappedAward {
  id: string;
  title: string;
  memberId: string;
  memberName: string;
  reason: string;
  isBackup: boolean;
}

export interface WrappedSoloEntry {
  memberId: string;
  memberName: string;
  soloDays: number;
  hasCrown: boolean;
}

export interface WrappedYearBookendEntry {
  memberIds: string[];
  memberName: string;
  logDate: string;
  displayTime: string;
}

export interface WrappedYearBookendsFacts {
  firstWorkout: WrappedYearBookendEntry;
  lastWorkout: WrappedYearBookendEntry;
}

export interface YearDotCell {
  date: string;
  monthIndex: number; // 0..11
  dayOfMonth: number; // 1..31
  dayOfWeek: number; // 0..6
  state: 'worked_out' | 'paused' | 'rest';
}

export interface WrappedDiagnosticsMember {
  memberId: string;
  memberName: string;
  firstLogDate: string | null;
  totalWorkouts: number;
  nonPausedDays: number;
  workoutPct: number;
  avgPerWeek: number;
  weekendShare: number;
  weeklyStdDev: number;
  streak4PlusWorkouts: number;
  comebacks7Plus5In14: number;
  longestBreakDays: number;
  bestComebackWorkouts: number;
  soloMissions: number;
  goalMet: boolean;
  goalRatio: number | null;
  h1Pct: number | null;
  h2Pct: number | null;
  h1ToH2Delta: number | null;
  bestiePickedCount: number;
  sameDayLogs: number;
  lineLeaderDays: number;
  nightOwlDays: number;
  plannedDays: number;
  plannedKeptDays: number;
  planFollowThroughPct: number | null;
  collapsedGoalChanges: number;
  activeWeeksPct: number | null;
  finalGoalPct: number | null;
  goalHitDate: string | null;
  personalityTitle: string;
  awardTitle: string;
  awardReason: string;
}

export interface MemberWrappedSummary {
  year: number;
  memberId: string;
  memberName: string;
  eligible: boolean;
  totalWorkouts: number;
  nonPausedDays: number;
  workoutPercent: number; // 0..100 rounded whole number
  workoutPercentExact: number; // 0..1
  avgDaysPerWeek: number;
  bestMonths: string[];
  bestMonthWorkouts: number;
  quietestMonths: string[];
  quietestMonthWorkouts: number;
  isMonthSteady: boolean;
  powerDays: string[];
  powerDayPercent: number;
  weakestDays: string[];
  weakestDayPercent: number;
  isWeekdaySteady: boolean;
  personality: WrappedPersonality;
  goalSummary: WrappedGoalSummary | null;
  recommendation: WrappedNextYearRecommendation;
  bestie: WrappedBestieSummary | null;
  combinedWorkouts: number;
  combinedYearsEquivalent: string;
  soloEntries: WrappedSoloEntry[];
  yearBookendsFacts: WrappedYearBookendsFacts | null;
  groupAwards: WrappedAward[];
  myAward: WrappedAward | null;
  myAwards: WrappedAward[];
  yearDots: YearDotCell[];
  diagnostics: WrappedDiagnosticsMember[];
}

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

const SHORT_MONTH_NAMES = [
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

const TIMED_AWARDS_START_YEAR = 2027;
const NIGHT_OWL_GRACE_SECONDS = 3 * 3600; // 00:00:00..02:59:59.999 local next day

interface ParsedLocalTimestamp {
  localDate: string;
  hour: number;
  minute: number;
  secondsIntoDay: number;
  wallEpochSeconds: number;
}

function parseLocalTimestamp(
  loggedLocalAt: string | null | undefined
): ParsedLocalTimestamp | null {
  if (!loggedLocalAt) return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/.exec(
    loggedLocalAt.trim()
  );
  if (!match) return null;
  const localDate = match[1];
  const { year, month, day } = parseDateParts(localDate);
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  const fracRaw = match[5] ?? '';
  const fracSec =
    fracRaw.length > 0
      ? Number(`0.${fracRaw.slice(0, 6)}`)
      : 0;
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }
  const secondsIntoDay = hour * 3600 + minute * 60 + second + fracSec;
  const wallEpochSeconds =
    Date.UTC(year, month - 1, day, hour, minute, second) / 1000 + fracSec;
  return {
    localDate,
    hour,
    minute,
    secondsIntoDay,
    wallEpochSeconds,
  };
}

interface ClassifiedLogTiming {
  isSameDay: boolean;
  isGraceWindow: boolean;
  dayOffsetSeconds: number;
  wallEpochSeconds: number;
  parsed: ParsedLocalTimestamp;
}

function classifyLogTiming(log: GroupYearLog): ClassifiedLogTiming | null {
  const parsed = parseLocalTimestamp(log.loggedLocalAt);
  if (!parsed) return null;
  if (parsed.localDate === log.logDate && log.loggedSameDay !== false) {
    return {
      isSameDay: true,
      isGraceWindow: false,
      dayOffsetSeconds: parsed.secondsIntoDay,
      wallEpochSeconds: parsed.wallEpochSeconds,
      parsed,
    };
  }
  const nextDate = formatUtcDate(utcMs(log.logDate) + ONE_DAY_MS);
  if (
    parsed.localDate === nextDate &&
    parsed.secondsIntoDay < NIGHT_OWL_GRACE_SECONDS
  ) {
    return {
      isSameDay: false,
      isGraceWindow: true,
      dayOffsetSeconds: 86400 + parsed.secondsIntoDay,
      wallEpochSeconds: parsed.wallEpochSeconds,
      parsed,
    };
  }
  return null;
}

function formatLocalBookendTime(
  logDate: string,
  parsed: ParsedLocalTimestamp
): string {
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  const ampm = parsed.hour >= 12 ? 'PM' : 'AM';
  const timeStr = `${hour12}:${String(parsed.minute).padStart(2, '0')} ${ampm}`;
  const orig = parseDateParts(logDate);
  const origMonthDay = `${SHORT_MONTH_NAMES[orig.month - 1]} ${orig.day}`;
  if (parsed.localDate === logDate) {
    return `${origMonthDay} at ${timeStr}`;
  }
  const logged = parseDateParts(parsed.localDate);
  const loggedMonthDay = `${SHORT_MONTH_NAMES[logged.month - 1]} ${logged.day}`;
  return `${origMonthDay} (logged ${loggedMonthDay}, ${timeStr})`;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const ONE_DAY_MS = 86400000;

function utcMs(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return Date.UTC(year, month - 1, day);
}

function formatUtcDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatMonthDay(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  });
}

function enumerateDates(startDate: string, endDate: string): string[] {
  if (startDate > endDate) return [];
  const dates: string[] = [];
  let cur = utcMs(startDate);
  const end = utcMs(endDate);
  while (cur <= end) {
    dates.push(formatUtcDate(cur));
    cur += ONE_DAY_MS;
  }
  return dates;
}

function getWeekSunday(dateStr: string): string {
  const ms = utcMs(dateStr);
  const dow = new Date(ms).getUTCDay();
  return formatUtcDate(ms - dow * ONE_DAY_MS);
}

function stdDevPopulation(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

export interface ComebackEvent {
  breakDays: number;
  workouts: number;
  startDate: string;
  endDate: string;
}

interface InternalMemberMetrics {
  memberId: string;
  memberName: string;
  firstLogDate: string | null;
  allDatesCount: number;
  nonPausedDays: number;
  excludedPausedSet: Set<string>;
  workedOutDatesSorted: string[];
  workedOutSet: Set<string>;
  totalWorkouts: number;
  workoutPctExact: number;
  workoutPctRounded: number;
  avgPerWeek: number;
  bestMonths: string[];
  bestMonthWorkouts: number;
  quietestMonths: string[];
  quietestMonthWorkouts: number;
  isMonthSteady: boolean;
  powerDays: string[];
  powerDayPercent: number;
  weakestDays: string[];
  weakestDayPercent: number;
  isWeekdaySteady: boolean;
  weekendWorkouts: number;
  weekendShare: number;
  weeklyStdDev: number;
  trackedWeeksCount: number;
  activeWeeks1Plus: number;
  activeWeeks2Plus: number;
  activeWeeks3Plus: number;
  streak4PlusWorkouts: number;
  comebacks7Plus5In14: number;
  longestBreakDays: number;
  bestComebackWorkouts: number;
  secondaryComebacks: ComebackEvent[];
  h1Pct: number | null;
  h2Pct: number | null;
  h1ToH2Delta: number | null;
  personality: WrappedPersonality;
  goalSummary: WrappedGoalSummary | null;
  soloMissions: number;
  bestie: WrappedBestieSummary | null;
  bestiePickedCount: number;
  bestiePickedSharedDays: number;
  sameDayLogs: number;
  loggedRestDays: number;
  sameDayRestRate: number;
  timelyLogsCount: number;
  lineLeaderDays: number;
  nightOwlDays: number;
  plannedDays: number;
  plannedKeptDays: number;
  plannedKeptWeeks: number;
  planFollowThroughRate: number | null;
  collapsedGoalChanges: number;
}

function findGoalHitDate(
  workedOutDatesSorted: ReadonlyArray<string>,
  target: number
): string | null {
  if (target <= 0) return workedOutDatesSorted[0] ?? null;
  if (workedOutDatesSorted.length < target) return null;
  return workedOutDatesSorted[target - 1] ?? null;
}

function describeGoalPhrase(
  goal: Goal,
  year: number,
  effectiveTotalDays: number
): string {
  if (goal.type === 'days') {
    return `${goal.value}-day goal`;
  }
  const days = computeWorkoutsTarget(goal, year, effectiveTotalDays);
  return `${goal.value}% goal (~${days} ${days === 1 ? 'day' : 'days'})`;
}

function describeGoalShort(goal: Goal): string {
  if (goal.type === 'days') {
    return `${goal.value} ${goal.value === 1 ? 'day' : 'days'}`;
  }
  return `${goal.value}%`;
}

function computeMemberGoalSummary({
  year,
  effectiveEndDate,
  effectiveTotalDays,
  nonPausedDays,
  workedOutDatesSorted,
  memberGoal,
  memberGoalHistory,
  memberPauses,
  memberId,
}: {
  year: number;
  effectiveEndDate: string;
  effectiveTotalDays: number;
  nonPausedDays: number;
  workedOutDatesSorted: ReadonlyArray<string>;
  memberGoal: MemberGoal | undefined;
  memberGoalHistory: ReadonlyArray<GoalHistoryEntry>;
  memberPauses: ReadonlyArray<MemberPause>;
  memberId: string;
}): WrappedGoalSummary | null {
  if (!memberGoal && memberGoalHistory.length === 0) return null;

  const collapsed = collapseGoalHistoryWithin24h(memberGoalHistory);
  const yearStart = `${year}-01-01`;

  const finalGoal: Goal = memberGoal
    ? memberGoal.goal
    : collapsed[collapsed.length - 1].newGoal;
  const finalEffectiveDateRaw =
    collapsed.length > 0
      ? collapsed[collapsed.length - 1].effectiveDate
      : yearStart;
  const finalSetDate =
    finalEffectiveDateRaw < yearStart
      ? yearStart
      : finalEffectiveDateRaw > effectiveEndDate
      ? effectiveEndDate
      : finalEffectiveDateRaw;

  const totalWorkouts = workedOutDatesSorted.length;
  const finalGoalTarget = computeWorkoutsTarget(finalGoal, year, effectiveTotalDays);
  const finalLabel = describeGoal(finalGoal, year, effectiveTotalDays);

  let workoutsAtFinalSet = 0;
  for (const d of workedOutDatesSorted) {
    if (d <= finalSetDate) workoutsAtFinalSet += 1;
  }

  const metFinalGoal = totalWorkouts >= finalGoalTarget;
  const hitDate = metFinalGoal
    ? findGoalHitDate(workedOutDatesSorted, finalGoalTarget)
    : null;
  const alreadyMetAtSet = metFinalGoal && workoutsAtFinalSet >= finalGoalTarget;
  const shortBy = metFinalGoal ? null : Math.max(1, finalGoalTarget - totalWorkouts);

  let headline: string;
  if (metFinalGoal) {
    if (alreadyMetAtSet) {
      headline = `You'd already done enough for your goal of ${finalLabel} when you set it.`;
    } else if (hitDate) {
      headline = `You hit your goal of ${finalLabel} on ${formatMonthDay(hitDate)}.`;
    } else {
      headline = `You hit your goal of ${finalLabel}.`;
    }
  } else {
    headline = `You finished at ${totalWorkouts} ${
      totalWorkouts === 1 ? 'day' : 'days'
    }, ${shortBy ?? 1} short of your goal of ${finalLabel}.`;
  }

  const collapsedChangeCount = Math.max(0, collapsed.length - 1);
  let changeLine: string | null = null;

  if (collapsedChangeCount >= 1) {
    const startingEntry = collapsed[0];
    const startingGoal = startingEntry.newGoal;
    const startingTarget = computeWorkoutsTarget(
      startingGoal,
      year,
      effectiveTotalDays
    );
    const startingPhrase = describeGoalPhrase(
      startingGoal,
      year,
      effectiveTotalDays
    );

    // Check earlier collapsed goals (excluding the final goal entry)
    const earlierEntries = collapsed.slice(0, -1);
    let earlierMetPhrase: string | null = null;
    let earlierMetDate: string | null = null;
    let earlierMetTarget = 0;
    let raisedAfterClearingEarlier = false;

    for (let i = 0; i < earlierEntries.length; i++) {
      const entry = earlierEntries[i];
      const target = computeWorkoutsTarget(entry.newGoal, year, effectiveTotalDays);
      if (totalWorkouts >= target) {
        const hit = findGoalHitDate(workedOutDatesSorted, target);
        // "Hit an earlier goal" means workouts reached that target before the year ended (or before raising)
        const nextEntry = collapsed[i + 1];
        const nextTarget = nextEntry
          ? computeWorkoutsTarget(nextEntry.newGoal, year, effectiveTotalDays)
          : finalGoalTarget;
        if (hit && hit <= nextEntry.effectiveDate) {
          earlierMetPhrase = describeGoalPhrase(
            entry.newGoal,
            year,
            effectiveTotalDays
          );
          earlierMetDate = hit;
          earlierMetTarget = target;
          if (finalGoalTarget > earlierMetTarget || nextTarget > target) {
            raisedAfterClearingEarlier = true;
          }
          break;
        }
        // Fallback: if they reached the earlier target at any point and missed the higher final goal
        if (!earlierMetPhrase && hit) {
          earlierMetPhrase = describeGoalPhrase(
            entry.newGoal,
            year,
            effectiveTotalDays
          );
          earlierMetDate = hit;
          earlierMetTarget = target;
        }
      }
    }

    const finalShort = describeGoalShort(finalGoal);

    if (!metFinalGoal && earlierMetPhrase && earlierMetDate) {
      changeLine = `Along the way, you hit your ${earlierMetPhrase} on ${formatMonthDay(
        earlierMetDate
      )} before aiming for ${finalShort}.`;
    } else if (
      metFinalGoal &&
      earlierMetPhrase &&
      raisedAfterClearingEarlier &&
      finalGoalTarget > earlierMetTarget
    ) {
      changeLine = `You cleared your ${earlierMetPhrase}, raised the bar to ${finalShort}, and cleared that too.`;
    } else if (!metFinalGoal && totalWorkouts > startingTarget) {
      changeLine = `You started with a ${startingPhrase}, raised it to ${finalShort}, and still beat your starting pace.`;
    } else if (finalGoalTarget > startingTarget) {
      changeLine = `You started with a ${startingPhrase} and raised it to ${finalShort}.`;
    } else if (finalGoalTarget < startingTarget) {
      changeLine = `You started with a ${startingPhrase} and adjusted to ${finalShort} along the way.`;
    } else {
      changeLine = `Your goal took a detour and settled at ${finalShort}.`;
    }
  }

  const history = computeMemberStatusHistory({
    year,
    memberId,
    memberToday: effectiveEndDate,
    todayStatus: workedOutDatesSorted.includes(effectiveEndDate)
      ? 'worked_out'
      : 'no_workout',
    workedOutDates: workedOutDatesSorted,
    goalHistory: [...memberGoalHistory],
    memberPauses: [...memberPauses],
  });

  const longestOnTrackRun = history ? history.longestOnTrackRun : 0;

  const D = daysInYear(year);
  const finalGoalPct =
    finalGoal.type === 'percent'
      ? finalGoal.value
      : D > 0
      ? (finalGoal.value / D) * 100
      : 0;

  // Goal Crusher TB1: check if user lowered their goal in H2 (>= Jul 1) and ended below their longest-active H1 goal
  let h1LongestTarget: number | null = null;
  let hasMidOrLateLowering = false;
  if (collapsed.length > 0) {
    const h1Start = `${year}-01-01`;
    const h1Cap = `${year}-06-30` < effectiveEndDate ? `${year}-06-30` : effectiveEndDate;
    if (h1Cap >= h1Start) {
      const h1EndExcl = addDays(h1Cap, 1);
      const daysByTarget = new Map<number, number>();
      for (let idx = 0; idx < collapsed.length; idx++) {
        const entry = collapsed[idx];
        const segStart = entry.effectiveDate < h1Start ? h1Start : entry.effectiveDate;
        const nextDate = collapsed[idx + 1]?.effectiveDate;
        const segEndExcl =
          nextDate && nextDate < h1EndExcl ? nextDate : h1EndExcl;
        if (segStart < segEndExcl) {
          const target = computeWorkoutsTarget(entry.newGoal, year, effectiveTotalDays);
          const spanDays = Math.round(
            (utcMs(segEndExcl) - utcMs(segStart)) / ONE_DAY_MS
          );
          daysByTarget.set(target, (daysByTarget.get(target) ?? 0) + spanDays);
        }
        if (idx > 0 && entry.effectiveDate >= `${year}-07-01`) {
          const prevTarget = computeWorkoutsTarget(
            collapsed[idx - 1].newGoal,
            year,
            effectiveTotalDays
          );
          const curTarget = computeWorkoutsTarget(
            entry.newGoal,
            year,
            effectiveTotalDays
          );
          if (curTarget < prevTarget) {
            hasMidOrLateLowering = true;
          }
        }
      }
      let bestDuration = -1;
      for (const [target, dur] of daysByTarget.entries()) {
        if (dur > bestDuration) {
          bestDuration = dur;
          h1LongestTarget = target;
        }
      }
    }
  }
  const loweredLateBelowH1Longest =
    hasMidOrLateLowering && h1LongestTarget !== null && finalGoalTarget < h1LongestTarget;

  return {
    finalGoal,
    finalGoalTarget,
    finalGoalPct,
    finalLabel,
    hitDate,
    alreadyMetAtSet,
    shortBy,
    headline,
    changeLine,
    longestOnTrackRun,
    isFullYearOnTrackStreak:
      longestOnTrackRun > 0 && nonPausedDays > 0 && longestOnTrackRun >= nonPausedDays,
    loweredLateBelowH1Longest,
    metFinalGoal,
    goalRatio: finalGoalTarget > 0 ? totalWorkouts / finalGoalTarget : 0,
    collapsedChangeCount,
  };
}

function determinePersonality({
  totalWorkouts,
  weekendShare,
  weeklyStdDev,
  hasTwoTrackedWeeks,
  streak4PlusWorkouts,
  comebacks7Plus5In14,
  h1ToH2Delta,
  soloMissions,
}: {
  totalWorkouts: number;
  weekendShare: number;
  weeklyStdDev: number;
  hasTwoTrackedWeeks: boolean;
  streak4PlusWorkouts: number;
  comebacks7Plus5In14: number;
  h1ToH2Delta: number | null;
  soloMissions: number;
}): WrappedPersonality {
  if (totalWorkouts < 20) {
    return {
      id: 'just_getting_started',
      title: 'Just Getting Started',
      description: 'You put workouts on the board and built a foothold.',
      reasonStat: `${totalWorkouts} workout${totalWorkouts === 1 ? '' : 's'} logged this year.`,
    };
  }
  if (hasTwoTrackedWeeks && weeklyStdDev <= 1.0) {
    return {
      id: 'metronome',
      title: 'Metronome',
      description: 'Week in and week out, your rhythm barely flinched.',
      reasonStat: `Weekly variation was just ${weeklyStdDev.toFixed(2)} workouts per week.`,
    };
  }
  if (totalWorkouts > 0 && streak4PlusWorkouts / totalWorkouts >= 0.5) {
    return {
      id: 'streaker',
      title: 'Streaker',
      description: 'Once you got moving, you stacked days back to back.',
      reasonStat: `${Math.round(
        (streak4PlusWorkouts / totalWorkouts) * 100
      )}% of your workouts came in runs of 4+ straight days.`,
    };
  }
  if (comebacks7Plus5In14 >= 2) {
    return {
      id: 'comeback_kid',
      title: 'Comeback Kid',
      description: 'Time off never stopped you from roaring right back.',
      reasonStat: `You bounced back from ${comebacks7Plus5In14} week-long breaks with 5+ workouts in two weeks.`,
    };
  }
  if (hasTwoTrackedWeeks && weeklyStdDev >= 1.6) {
    return {
      id: 'wave_rider',
      title: 'Wave Rider',
      description: 'You moved in high-energy bursts, riding big waves of momentum.',
      reasonStat: `Weekly pace swung by ${weeklyStdDev.toFixed(2)} workouts across the calendar.`,
    };
  }
  if (weekendShare <= 0.15) {
    return {
      id: 'weekday_grinder',
      title: 'Weekday Grinder',
      description: 'Monday through Friday is your arena, and weekends stay off-duty.',
      reasonStat: `${Math.round((1 - weekendShare) * 100)}% of your workouts landed on weekdays.`,
    };
  }
  if (weekendShare >= 0.4) {
    return {
      id: 'weekend_warrior',
      title: 'Weekend Warrior',
      description: 'You saved your biggest pushes for Saturday and Sunday.',
      reasonStat: `${Math.round(weekendShare * 100)}% of your workouts fell on weekends.`,
    };
  }
  if (h1ToH2Delta !== null && h1ToH2Delta >= 0.2) {
    return {
      id: 'late_bloomer',
      title: 'Late Bloomer',
      description: 'You built quietly early on, then caught fire in the second half.',
      reasonStat: `Jumped +${Math.round(h1ToH2Delta * 100)} percentage points from H1 to H2.`,
    };
  }
  if (soloMissions >= 12 && soloMissions / totalWorkouts >= 0.45) {
    return {
      id: 'lone_wolf',
      title: 'Lone Wolf',
      description: "You don't wait around for company to get your sessions in.",
      reasonStat: `${Math.round(
        (soloMissions / totalWorkouts) * 100
      )}% of your workouts were solo missions (${soloMissions} days).`,
    };
  }
  return {
    id: 'all_rounder',
    title: 'All-Rounder',
    description: 'Balanced, adaptable, and steady without fitting a single mold.',
    reasonStat: `${totalWorkouts} workouts spread flexibly across the calendar.`,
  };
}

function buildNextYearRecommendation({
  nextYear,
  totalWorkouts,
  workoutPctRounded,
  existingNextYearGoal,
}: {
  nextYear: number;
  totalWorkouts: number;
  workoutPctRounded: number;
  existingNextYearGoal: Goal | null;
}): WrappedNextYearRecommendation {
  const nextYearDays = daysInYear(nextYear);
  const clampedBase = Math.max(0, Math.min(100, workoutPctRounded));

  if (totalWorkouts <= 0) {
    return {
      nextYear,
      basePercent: 0,
      options: [],
      customOnly: true,
      existingNextYearGoal,
    };
  }

  const pKeep = Math.max(1, clampedBase);
  const pUp5 = Math.min(100, pKeep + 5);
  const pUp10 = Math.min(100, pKeep + 10);

  const candidates: Array<{
    id: NextYearGoalOption['id'];
    label: string;
    percent: number;
  }> = [
    { id: 'keep_pace', label: 'I like where I am', percent: pKeep },
    { id: 'up_5', label: "Let's kick it up a notch", percent: pUp5 },
    { id: 'up_10', label: "Let's kill it", percent: pUp10 },
  ];

  const seenPercents = new Set<number>();
  const options: NextYearGoalOption[] = [];
  for (const item of candidates) {
    if (seenPercents.has(item.percent)) continue;
    seenPercents.add(item.percent);
    options.push({
      id: item.id,
      label: item.label,
      percent: item.percent,
      targetDays: computeWorkoutsTarget(
        { type: 'percent', value: item.percent },
        nextYear,
        nextYearDays
      ),
    });
  }

  return {
    nextYear,
    basePercent: pKeep,
    customOnly: false,
    existingNextYearGoal,
    options,
  };
}

/**
 * Computes full Wrapped metrics, Besties, Solo Missions, Awards, Year in Dots,
 * and diagnostic breakdown for a target year.
 */
export function computeYearWrapped({
  year,
  signedInMemberId,
  members,
  yearLogs,
  memberGoals,
  goalHistory,
  memberPauses,
  plans = [],
  planRoutines = [],
  referenceDate,
  existingNextYearGoal = null,
}: {
  year: number;
  signedInMemberId: string;
  members: ReadonlyArray<Member>;
  yearLogs: ReadonlyArray<GroupYearLog>;
  memberGoals: ReadonlyArray<MemberGoal>;
  goalHistory: ReadonlyArray<GoalHistoryEntry>;
  memberPauses: ReadonlyArray<MemberPause>;
  plans?: ReadonlyArray<Plan>;
  planRoutines?: ReadonlyArray<PlanRoutine>;
  referenceDate?: string;
  existingNextYearGoal?: Goal | null;
}): MemberWrappedSummary | null {
  const signedInMember = members.find((m) => m.id === signedInMemberId);
  if (!signedInMember) return null;

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const effectiveEndDate =
    referenceDate && referenceDate >= yearStart && referenceDate < yearEnd
      ? referenceDate
      : yearEnd;
  const allDates = enumerateDates(yearStart, effectiveEndDate);
  const totalCalendarDays = allDates.length;
  const endMonthIndex = parseDateParts(effectiveEndDate).month - 1;

  // Group logs by member inside [yearStart, effectiveEndDate]
  const logsByMember = new Map<string, GroupYearLog[]>();
  const workedOutDatesByMember = new Map<string, Set<string>>();
  for (const log of yearLogs) {
    if (log.logDate < yearStart || log.logDate > effectiveEndDate) continue;
    let list = logsByMember.get(log.memberId);
    if (!list) {
      list = [];
      logsByMember.set(log.memberId, list);
    }
    list.push(log);

    if (log.status === 'worked_out') {
      let set = workedOutDatesByMember.get(log.memberId);
      if (!set) {
        set = new Set<string>();
        workedOutDatesByMember.set(log.memberId, set);
      }
      set.add(log.logDate);
    }
  }

  const memberGoalMap = new Map(memberGoals.map((g) => [g.memberId, g]));
  const goalHistoryByMember = new Map<string, GoalHistoryEntry[]>();
  for (const entry of goalHistory) {
    let list = goalHistoryByMember.get(entry.memberId);
    if (!list) {
      list = [];
      goalHistoryByMember.set(entry.memberId, list);
    }
    list.push(entry);
  }
  const plansByMember = new Map<string, Map<string, Plan>>();
  for (const plan of plans) {
    let map = plansByMember.get(plan.memberId);
    if (!map) {
      map = new Map<string, Plan>();
      plansByMember.set(plan.memberId, map);
    }
    map.set(plan.date, plan);
  }
  const routinesByMember = new Map<string, PlanRoutine[]>();
  for (const routine of planRoutines) {
    let list = routinesByMember.get(routine.memberId);
    if (!list) {
      list = [];
      routinesByMember.set(routine.memberId, list);
    }
    list.push(routine);
  }

  // Active members = logged at least 1 workout in the year
  const activeMembers = members.filter(
    (m) => (workedOutDatesByMember.get(m.id)?.size ?? 0) > 0
  );

  // Per-member base calculations
  const metricsMap = new Map<string, InternalMemberMetrics>();
  const halfBoundary = `${year}-06-30`;

  for (const member of activeMembers) {
    const memberAllLogs = logsByMember.get(member.id) ?? [];
    const sortedLogDates = memberAllLogs.map((l) => l.logDate).sort();
    const firstLogDate = sortedLogDates[0] ?? null;
    const sameDayDateSet = new Set<string>();
    const restDateSet = new Set<string>();
    const sameDayRestDateSet = new Set<string>();
    for (const l of memberAllLogs) {
      if (l.loggedSameDay) sameDayDateSet.add(l.logDate);
      if (l.status === 'no_workout') {
        restDateSet.add(l.logDate);
        if (l.loggedSameDay) sameDayRestDateSet.add(l.logDate);
      }
    }
    const sameDayRestRate =
      restDateSet.size > 0 ? sameDayRestDateSet.size / restDateSet.size : 0;
    const workedOutSet = workedOutDatesByMember.get(member.id) ?? new Set<string>();
    const workedOutDatesSorted = Array.from(workedOutSet).sort();

    const accounting = computeMemberYearAccounting({
      year,
      memberId: member.id,
      memberToday: effectiveEndDate,
      todayStatus: workedOutSet.has(effectiveEndDate) ? 'worked_out' : 'no_workout',
      workedOutDates: workedOutSet,
      memberPauses: [...memberPauses],
    });
    const excludedPausedSet = new Set(accounting.excludedPausedDates);
    const nonPausedDays = Math.max(0, totalCalendarDays - excludedPausedSet.size);
    const totalWorkouts = workedOutDatesSorted.length;
    const workoutPctExact = nonPausedDays > 0 ? totalWorkouts / nonPausedDays : 0;
    const workoutPctRounded = Math.round(workoutPctExact * 100);
    const avgPerWeek =
      nonPausedDays > 0 ? totalWorkouts / (nonPausedDays / 7) : 0;

    // Month tallies
    const monthCounts = new Array<number>(12).fill(0);
    for (const d of workedOutDatesSorted) {
      const mIdx = parseDateParts(d).month - 1;
      monthCounts[mIdx] += 1;
    }
    const startMonthIdx = firstLogDate ? parseDateParts(firstLogDate).month - 1 : 0;
    let maxMonthVal = -1;
    let minMonthVal = Infinity;
    for (let m = 0; m <= endMonthIndex; m++) {
      if (monthCounts[m] > maxMonthVal) maxMonthVal = monthCounts[m];
      if (m >= startMonthIdx && monthCounts[m] < minMonthVal) {
        minMonthVal = monthCounts[m];
      }
    }
    const bestMonths: string[] = [];
    const quietestMonths: string[] = [];
    for (let m = 0; m <= endMonthIndex; m++) {
      if (monthCounts[m] === maxMonthVal) bestMonths.push(MONTH_NAMES[m]);
      if (m >= startMonthIdx && monthCounts[m] === minMonthVal) {
        quietestMonths.push(MONTH_NAMES[m]);
      }
    }

    // Weekday percentages & H1/H2 percentages & weekly counts (evaluated from firstLogDate)
    const dowWorked = new Array<number>(7).fill(0);
    const dowTotal = new Array<number>(7).fill(0);
    const weeklyMap = new Map<string, number>();
    let weekendWorkouts = 0;
    let h1Workouts = 0;
    let h1Days = 0;
    let h2Workouts = 0;
    let h2Days = 0;
    let plannedDays = 0;
    let plannedKeptDays = 0;
    const plannedKeptWeekSet = new Set<string>();
    const emptyPlanMap = new Map<string, Plan>();
    const memberPlanMap = plansByMember.get(member.id) ?? emptyPlanMap;
    const memberRoutineEntries = routinesByMember.get(member.id) ?? [];

    const trackingStart = firstLogDate ?? yearStart;
    for (const d of allDates) {
      if (d < trackingStart) continue;
      if (excludedPausedSet.has(d)) continue;

      const ms = utcMs(d);
      const dow = new Date(ms).getUTCDay();
      const isWorkedOut = workedOutSet.has(d);
      dowTotal[dow] += 1;
      if (isWorkedOut) {
        dowWorked[dow] += 1;
        if (dow === 0 || dow === 6) weekendWorkouts += 1;
      }

      const weekKey = getWeekSunday(d);
      if (
        (memberPlanMap.size > 0 || memberRoutineEntries.length > 0) &&
        resolvePlanForDate(d, memberPlanMap, memberRoutineEntries).text !== null
      ) {
        plannedDays += 1;
        if (isWorkedOut) {
          plannedKeptDays += 1;
          plannedKeptWeekSet.add(weekKey);
        }
      }

      weeklyMap.set(weekKey, (weeklyMap.get(weekKey) ?? 0) + (isWorkedOut ? 1 : 0));

      if (d <= halfBoundary) {
        h1Days += 1;
        if (isWorkedOut) h1Workouts += 1;
      } else {
        h2Days += 1;
        if (isWorkedOut) h2Workouts += 1;
      }
    }

    const dowRates: Array<{ dow: number; rate: number }> = [];
    for (let dow = 0; dow < 7; dow++) {
      if (dowTotal[dow] > 0) {
        dowRates.push({ dow, rate: dowWorked[dow] / dowTotal[dow] });
      }
    }
    let maxDowRate = -1;
    let minDowRate = 2;
    for (const item of dowRates) {
      if (item.rate > maxDowRate) maxDowRate = item.rate;
      if (item.rate < minDowRate) minDowRate = item.rate;
    }
    const EPS = 1e-9;
    const powerDays = dowRates
      .filter((item) => Math.abs(item.rate - maxDowRate) <= EPS)
      .map((item) => WEEKDAY_NAMES[item.dow]);
    const weakestDays = dowRates
      .filter((item) => Math.abs(item.rate - minDowRate) <= EPS)
      .map((item) => WEEKDAY_NAMES[item.dow]);

    const weeklyValues = Array.from(weeklyMap.values());
    const weeklyStdDev = stdDevPopulation(weeklyValues);
    const trackedWeeksCount = weeklyValues.length;
    const activeWeeks1Plus = weeklyValues.filter((v) => v >= 1).length;
    const activeWeeks2Plus = weeklyValues.filter((v) => v >= 2).length;
    const activeWeeks3Plus = weeklyValues.filter((v) => v >= 3).length;

    // Runs >= 4 consecutive worked_out days
    let streak4PlusWorkouts = 0;
    let runLen = 0;
    for (let i = 0; i < workedOutDatesSorted.length; i++) {
      if (i === 0) {
        runLen = 1;
      } else {
        const diff = Math.round(
          (utcMs(workedOutDatesSorted[i]) - utcMs(workedOutDatesSorted[i - 1])) /
            ONE_DAY_MS
        );
        if (diff === 1) {
          runLen += 1;
        } else {
          if (runLen >= 4) streak4PlusWorkouts += runLen;
          runLen = 1;
        }
      }
    }
    if (runLen >= 4) streak4PlusWorkouts += runLen;

    // Breaks & Comeback metrics
    // Break = consecutive non-workout calendar days between two workouts (diffDays - 1)
    let comebacks7Plus5In14 = 0;
    let longestBreakDays = 0;
    let bestComebackWorkouts = 0;
    let primaryComebackStart = '';
    let primaryComebackEnd = '';
    let lastComebackEnd = '';
    const rawComebacks: ComebackEvent[] = [];

    for (let i = 1; i < workedOutDatesSorted.length; i++) {
      const prevW = workedOutDatesSorted[i - 1];
      const nextW = workedOutDatesSorted[i];
      const breakDays =
        Math.round((utcMs(nextW) - utcMs(prevW)) / ONE_DAY_MS) - 1;
      if (breakDays <= 0) continue;

      const windowEnd = addDays(nextW, 13);
      let windowCount = 0;
      for (const d of workedOutDatesSorted) {
        if (d >= nextW && d <= windowEnd) windowCount += 1;
      }

      if (breakDays >= 5 && windowCount >= 3) {
        rawComebacks.push({
          breakDays,
          workouts: windowCount,
          startDate: nextW,
          endDate: windowEnd,
        });
      }

      if (
        breakDays > longestBreakDays ||
        (breakDays === longestBreakDays && windowCount > bestComebackWorkouts)
      ) {
        longestBreakDays = breakDays;
        bestComebackWorkouts = windowCount;
        primaryComebackStart = nextW;
        primaryComebackEnd = windowEnd;
      }

      if (breakDays >= 7 && windowCount >= 5 && nextW > lastComebackEnd) {
        comebacks7Plus5In14 += 1;
        lastComebackEnd = windowEnd;
      }
    }

    // Build ordered non-overlapping secondary comebacks (>= 5d break, >= 3w in 14d) for Comeback Master tiebreakers
    const secondaryComebacks: ComebackEvent[] = [];
    const sortedSecondaryCandidates = rawComebacks
      .filter((cb) => {
        if (!primaryComebackStart) return true;
        return cb.endDate < primaryComebackStart || cb.startDate > primaryComebackEnd;
      })
      .sort((a, b) => {
        if (b.workouts !== a.workouts) return b.workouts - a.workouts;
        if (b.breakDays !== a.breakDays) return b.breakDays - a.breakDays;
        return a.startDate.localeCompare(b.startDate);
      });
    for (const cb of sortedSecondaryCandidates) {
      const overlapsChosen = secondaryComebacks.some(
        (chosen) => !(cb.endDate < chosen.startDate || cb.startDate > chosen.endDate)
      );
      if (!overlapsChosen) {
        secondaryComebacks.push(cb);
      }
    }

    const weekendShare = totalWorkouts > 0 ? weekendWorkouts / totalWorkouts : 0;
    const h1Pct = h1Days > 0 ? h1Workouts / h1Days : null;
    const h2Pct = h2Days > 0 ? h2Workouts / h2Days : null;
    const h1ToH2Delta =
      h1Pct !== null && h2Pct !== null ? h2Pct - h1Pct : null;

    const effectiveTotalDays = Math.max(
      0,
      daysInYear(year) - accounting.excludedPausedDaysCount
    );
    const memberGoalHistory = goalHistoryByMember.get(member.id) ?? [];
    const goalSummary = computeMemberGoalSummary({
      year,
      effectiveEndDate,
      effectiveTotalDays,
      nonPausedDays,
      workedOutDatesSorted,
      memberGoal: memberGoalMap.get(member.id),
      memberGoalHistory,
      memberPauses,
      memberId: member.id,
    });

    const placeholderPersonality: WrappedPersonality = {
      id: 'all_rounder',
      title: 'All-Rounder',
      description: '',
      reasonStat: '',
    };

    metricsMap.set(member.id, {
      memberId: member.id,
      memberName: member.name,
      firstLogDate,
      allDatesCount: totalCalendarDays,
      nonPausedDays,
      excludedPausedSet,
      workedOutDatesSorted,
      workedOutSet,
      totalWorkouts,
      workoutPctExact,
      workoutPctRounded,
      avgPerWeek,
      bestMonths,
      bestMonthWorkouts: Math.max(0, maxMonthVal),
      quietestMonths,
      quietestMonthWorkouts: Number.isFinite(minMonthVal) ? minMonthVal : 0,
      isMonthSteady:
        Number.isFinite(minMonthVal) && maxMonthVal >= 0
          ? maxMonthVal - minMonthVal <= 3
          : true,
      powerDays,
      powerDayPercent: maxDowRate >= 0 ? Math.round(maxDowRate * 100) : 0,
      weakestDays,
      weakestDayPercent: minDowRate <= 1 ? Math.round(minDowRate * 100) : 0,
      isWeekdaySteady:
        dowRates.length >= 2 ? maxDowRate - minDowRate <= 0.08 + EPS : true,
      weekendWorkouts,
      weekendShare,
      weeklyStdDev,
      trackedWeeksCount,
      activeWeeks1Plus,
      activeWeeks2Plus,
      activeWeeks3Plus,
      streak4PlusWorkouts,
      comebacks7Plus5In14,
      longestBreakDays,
      bestComebackWorkouts,
      secondaryComebacks,
      h1Pct,
      h2Pct,
      h1ToH2Delta,
      personality: placeholderPersonality,
      goalSummary,
      soloMissions: 0,
      bestie: null,
      bestiePickedCount: 0,
      bestiePickedSharedDays: 0,
      sameDayLogs: sameDayDateSet.size,
      loggedRestDays: restDateSet.size,
      sameDayRestRate,
      timelyLogsCount: 0,
      lineLeaderDays: 0,
      nightOwlDays: 0,
      plannedDays,
      plannedKeptDays,
      plannedKeptWeeks: plannedKeptWeekSet.size,
      planFollowThroughRate:
        plannedDays > 0 ? plannedKeptDays / plannedDays : null,
      collapsedGoalChanges: goalSummary?.collapsedChangeCount ?? 0,
    });
  }

  const signedInMetrics = metricsMap.get(signedInMemberId);
  if (!signedInMetrics) {
    // Signed-in user logged 0 workouts -> no Wrapped
    return null;
  }

  // Time-of-day metrics for 2027+ (Line Leader, Night Owl, Rise & Grind, Caboose)
  interface TimedWorkoutCandidate {
    member: InternalMemberMetrics;
    logDate: string;
    timing: ClassifiedLogTiming;
  }
  let earliestWorkoutCandidates: TimedWorkoutCandidate[] = [];
  let earliestWorkoutEpoch = Infinity;
  let latestWorkoutCandidates: TimedWorkoutCandidate[] = [];
  let latestWorkoutEpoch = -Infinity;

  if (year >= TIMED_AWARDS_START_YEAR) {
    interface DayTimedLogEntry {
      member: InternalMemberMetrics;
      timing: ClassifiedLogTiming;
    }
    const dayTimedLogsMap = new Map<string, DayTimedLogEntry[]>();

    for (const m of metricsMap.values()) {
      const memberAllLogs = logsByMember.get(m.memberId) ?? [];
      for (const log of memberAllLogs) {
        const timing = classifyLogTiming(log);
        if (!timing) continue;

        m.timelyLogsCount += 1;

        let list = dayTimedLogsMap.get(log.logDate);
        if (!list) {
          list = [];
          dayTimedLogsMap.set(log.logDate, list);
        }
        list.push({ member: m, timing });

        if (log.status === 'worked_out') {
          if (timing.isSameDay) {
            if (timing.wallEpochSeconds < earliestWorkoutEpoch) {
              earliestWorkoutEpoch = timing.wallEpochSeconds;
              earliestWorkoutCandidates = [{ member: m, logDate: log.logDate, timing }];
            } else if (timing.wallEpochSeconds === earliestWorkoutEpoch) {
              earliestWorkoutCandidates.push({ member: m, logDate: log.logDate, timing });
            }
          }
          if (timing.wallEpochSeconds > latestWorkoutEpoch) {
            latestWorkoutEpoch = timing.wallEpochSeconds;
            latestWorkoutCandidates = [{ member: m, logDate: log.logDate, timing }];
          } else if (timing.wallEpochSeconds === latestWorkoutEpoch) {
            latestWorkoutCandidates.push({ member: m, logDate: log.logDate, timing });
          }
        }
      }
    }

    for (const entries of dayTimedLogsMap.values()) {
      if (entries.length < 2) continue;

      const sameDayEntries = entries.filter((e) => e.timing.isSameDay);
      if (sameDayEntries.length > 0) {
        let minSec = Infinity;
        let firstWinners: InternalMemberMetrics[] = [];
        for (const entry of sameDayEntries) {
          if (entry.timing.dayOffsetSeconds < minSec) {
            minSec = entry.timing.dayOffsetSeconds;
            firstWinners = [entry.member];
          } else if (entry.timing.dayOffsetSeconds === minSec) {
            firstWinners.push(entry.member);
          }
        }
        if (firstWinners.length === 1) {
          firstWinners[0].lineLeaderDays += 1;
        }
      }

      let maxSec = -Infinity;
      let lastWinners: InternalMemberMetrics[] = [];
      for (const entry of entries) {
        if (entry.timing.dayOffsetSeconds > maxSec) {
          maxSec = entry.timing.dayOffsetSeconds;
          lastWinners = [entry.member];
        } else if (entry.timing.dayOffsetSeconds === maxSec) {
          lastWinners.push(entry.member);
        }
      }
      if (lastWinners.length === 1) {
        lastWinners[0].nightOwlDays += 1;
      }
    }
  }

  // Solo missions & Combined total across active members
  let combinedWorkouts = 0;
  for (const m of metricsMap.values()) {
    combinedWorkouts += m.totalWorkouts;
  }
  for (const d of allDates) {
    let whoWorkedOut: InternalMemberMetrics | null = null;
    let count = 0;
    for (const m of metricsMap.values()) {
      if (m.workedOutSet.has(d)) {
        whoWorkedOut = m;
        count += 1;
        if (count > 1) break;
      }
    }
    if (count === 1 && whoWorkedOut) {
      whoWorkedOut.soloMissions += 1;
    }
  }

  for (const m of metricsMap.values()) {
    m.personality = determinePersonality({
      totalWorkouts: m.totalWorkouts,
      weekendShare: m.weekendShare,
      weeklyStdDev: m.weeklyStdDev,
      hasTwoTrackedWeeks: m.trackedWeeksCount >= 2,
      streak4PlusWorkouts: m.streak4PlusWorkouts,
      comebacks7Plus5In14: m.comebacks7Plus5In14,
      h1ToH2Delta: m.h1ToH2Delta,
      soloMissions: m.soloMissions,
    });
  }

  // Bestie computation for every member with >= 20 workouts
  const bestieCandidates = Array.from(metricsMap.values()).filter(
    (m) => m.totalWorkouts >= 20
  );
  const rawBestieChoices = new Map<
    string,
    {
      targetId: string;
      matchType: 'schedule' | 'total';
      sharedWorkoutDays: number;
      actualSharedWorkoutDays: number;
    }
  >();

  if (bestieCandidates.length >= 2) {
    for (const a of bestieCandidates) {
      let bestPhi = -Infinity;
      let bestPhiPartner: InternalMemberMetrics | null = null;
      let bestPhiSharedWorkouts = 0;

      let closestPctDiff = Infinity;
      let closestPctPartner: InternalMemberMetrics | null = null;
      let closestPctSharedWorkouts = 0;

      for (const b of bestieCandidates) {
        if (b.memberId === a.memberId) continue;

        const startA = a.firstLogDate ?? yearStart;
        const startB = b.firstLogDate ?? yearStart;
        const pairStart = startA > startB ? startA : startB;

        let n = 0;
        let sumX = 0;
        let sumY = 0;
        let sumXY = 0;
        for (const d of allDates) {
          if (d < pairStart) continue;
          if (a.excludedPausedSet.has(d) || b.excludedPausedSet.has(d)) continue;
          const x = a.workedOutSet.has(d) ? 1 : 0;
          const y = b.workedOutSet.has(d) ? 1 : 0;
          n += 1;
          sumX += x;
          sumY += y;
          sumXY += x * y;
        }

        let phi = 0;
        if (n > 0) {
          const num = n * sumXY - sumX * sumY;
          const denSq = (n * sumX - sumX * sumX) * (n * sumY - sumY * sumY);
          phi = denSq > 0 ? num / Math.sqrt(denSq) : 0;
        }

        if (
          phi > bestPhi + 1e-9 ||
          (Math.abs(phi - bestPhi) <= 1e-9 && sumXY > bestPhiSharedWorkouts)
        ) {
          bestPhi = phi;
          bestPhiPartner = b;
          bestPhiSharedWorkouts = sumXY;
        }

        const pctDiff = Math.abs(b.workoutPctExact - a.workoutPctExact);
        if (
          pctDiff < closestPctDiff - 1e-9 ||
          (Math.abs(pctDiff - closestPctDiff) <= 1e-9 &&
            (!closestPctPartner ||
              b.memberName.localeCompare(closestPctPartner.memberName) < 0))
        ) {
          closestPctDiff = pctDiff;
          closestPctPartner = b;
          closestPctSharedWorkouts = sumXY;
        }
      }

      if (bestPhiPartner && bestPhi >= 0.1) {
        rawBestieChoices.set(a.memberId, {
          targetId: bestPhiPartner.memberId,
          matchType: 'schedule',
          sharedWorkoutDays: bestPhiSharedWorkouts,
          actualSharedWorkoutDays: bestPhiSharedWorkouts,
        });
      } else if (closestPctPartner) {
        rawBestieChoices.set(a.memberId, {
          targetId: closestPctPartner.memberId,
          matchType: 'total',
          sharedWorkoutDays: 0,
          actualSharedWorkoutDays: closestPctSharedWorkouts,
        });
      }
    }

    for (const [pickerId, choice] of rawBestieChoices.entries()) {
      const a = metricsMap.get(pickerId);
      const b = metricsMap.get(choice.targetId);
      if (!a || !b) continue;
      b.bestiePickedCount += 1;
      b.bestiePickedSharedDays += choice.actualSharedWorkoutDays;

      const reverse = rawBestieChoices.get(b.memberId);
      const isMutual = reverse?.targetId === a.memberId;
      a.bestie = {
        bestieMemberId: b.memberId,
        bestieName: b.memberName,
        matchType: choice.matchType,
        sharedWorkoutDays: choice.sharedWorkoutDays,
        bestieWorkoutPercent: b.workoutPctRounded,
        isMutual,
        message:
          choice.matchType === 'schedule'
            ? `You and ${b.memberName} tend to work out on the same days. You both worked out on ${choice.sharedWorkoutDays} days.`
            : `You and ${b.memberName} put in almost the same amount this year.`,
      };
    }
  }

  // Solo missions list & crowns
  const soloEntriesBase = Array.from(metricsMap.values()).sort((a, b) => {
    if (b.soloMissions !== a.soloMissions) return b.soloMissions - a.soloMissions;
    return a.memberName.localeCompare(b.memberName);
  });
  const maxSoloDays = soloEntriesBase[0]?.soloMissions ?? 0;
  const soloEntries: WrappedSoloEntry[] = soloEntriesBase.map((m) => ({
    memberId: m.memberId,
    memberName: m.memberName,
    soloDays: m.soloMissions,
    hasCrown: maxSoloDays > 0 && m.soloMissions === maxSoloDays,
  }));

  // Awards allocation across active members (only when 2+ members are active so a 1-person log doesn't receive a group award)
  const awardsByMember = new Map<string, WrappedAward[]>();
  const hasMemberAward = (memberId: string): boolean =>
    (awardsByMember.get(memberId)?.length ?? 0) > 0;
  const addMemberAward = (memberId: string, award: WrappedAward): void => {
    const existing = awardsByMember.get(memberId);
    if (existing) {
      existing.push(award);
    } else {
      awardsByMember.set(memberId, [award]);
    }
  };
  const allActive = Array.from(metricsMap.values());
  let yearBookendsFacts: WrappedYearBookendsFacts | null = null;

  if (allActive.length >= 2) {
    // Step 1: Special Guest Appearance (1-19 workouts; allowed for multiple members)
  for (const m of allActive) {
    if (m.totalWorkouts >= 1 && m.totalWorkouts <= 19) {
      addMemberAward(m.memberId, {
        id: 'special_guest',
        title: 'Special Guest Appearance',
        memberId: m.memberId,
        memberName: m.memberName,
        reason: `Popped in for ${m.totalWorkouts} workout${
          m.totalWorkouts === 1 ? '' : 's'
        } this year and left a mark.`,
        isBackup: false,
      });
    }
  }

  const getUnassignedCategoryLeaders = ({
    candidates,
    getScore,
    higherIsBetter = true,
    passesMinimum,
  }: {
    candidates: InternalMemberMetrics[];
    getScore: (m: InternalMemberMetrics) => number;
    higherIsBetter?: boolean;
    passesMinimum: (m: InternalMemberMetrics, score: number) => boolean;
  }): InternalMemberMetrics[] => {
    if (candidates.length === 0) return [];
    let bestScore = higherIsBetter ? -Infinity : Infinity;
    for (const c of candidates) {
      const s = getScore(c);
      if (higherIsBetter ? s > bestScore : s < bestScore) {
        bestScore = s;
      }
    }
    const EPS = 1e-9;
    const leaders = candidates.filter(
      (c) => Math.abs(getScore(c) - bestScore) <= EPS
    );
    if (leaders.length === 0 || !passesMinimum(leaders[0], bestScore)) {
      return [];
    }
    return leaders.filter((c) => !hasMemberAward(c.memberId));
  };

  /**
   * Resolves a 3+-winner tiebreak chain.
   * For each step:
   * - If 2 tie for #1 on the tiebreaker metric, both co-win.
   * - If 1 leads #1 and 1 sits alone at #2 (with #3+ trailing), both #1 and #2 co-win ONLY when:
   *   1) |#1 - #2| <= closeLimit (preset closeness standard for the metric),
   *   2) |#1 - #3| > closeLimit (#3 isn't also clustered inside the close band), and
   *   3) |#2 - #3| > |#1 - #2| (#2 is strictly closer to #1 than to #3).
   *   Otherwise solo #1 wins cleanly.
   * - If 3+ tie for #1 on this metric, passes that tied group to the next step (or ditches / keeps all).
   */
  const resolveCloseTopTwo = (
    pool: InternalMemberMetrics[],
    steps: ReadonlyArray<{
      getValue: (m: InternalMemberMetrics) => number;
      higherIsBetter: boolean;
      getCloseLimit: (bestValue: number) => number;
    }>,
    onAllTiedAtEnd: 'ditch' | 'keep_all' = 'ditch'
  ): { winners: InternalMemberMetrics[]; stepIndex: number } => {
    let remaining = [...pool];
    const EPS = 1e-9;
    for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
      const step = steps[stepIndex];
      if (remaining.length <= 2) return { winners: remaining, stepIndex };
      const sorted = [...remaining].sort((a, b) =>
        step.higherIsBetter
          ? step.getValue(b) - step.getValue(a)
          : step.getValue(a) - step.getValue(b)
      );
      const groups: InternalMemberMetrics[][] = [];
      for (const item of sorted) {
        const val = step.getValue(item);
        const lastGroup = groups[groups.length - 1];
        if (lastGroup && Math.abs(step.getValue(lastGroup[0]) - val) <= EPS) {
          lastGroup.push(item);
        } else {
          groups.push([item]);
        }
      }
      const firstGroup = groups[0] ?? [];
      if (firstGroup.length === 2) return { winners: firstGroup, stepIndex };
      if (firstGroup.length === 1) {
        const secondGroup = groups[1] ?? [];
        const thirdGroup = groups[2] ?? [];
        if (secondGroup.length === 1 && thirdGroup.length > 0) {
          const v1 = step.getValue(firstGroup[0]);
          const v2 = step.getValue(secondGroup[0]);
          const v3 = step.getValue(thirdGroup[0]);
          const gap12 = Math.abs(v1 - v2);
          const gap23 = Math.abs(v2 - v3);
          const gap13 = Math.abs(v1 - v3);
          const closeLimit = step.getCloseLimit(v1);
          if (
            gap12 <= closeLimit + EPS &&
            gap13 > closeLimit + EPS &&
            gap23 > gap12 + EPS
          ) {
            return { winners: [firstGroup[0], secondGroup[0]], stepIndex };
          }
        }
        return { winners: firstGroup, stepIndex };
      }
      // 3+ tied for #1 on this tiebreak metric
      remaining = firstGroup;
    }
    const lastStep = Math.max(0, steps.length - 1);
    if (remaining.length <= 2) return { winners: remaining, stepIndex: lastStep };
    return {
      winners: onAllTiedAtEnd === 'keep_all' ? remaining : [],
      stepIndex: lastStep,
    };
  };

  const formatOrdinalWord = (n: number): string => {
    if (n === 2) return 'second';
    if (n === 3) return 'third';
    if (n === 4) return 'fourth';
    if (n === 5) return 'fifth';
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    const mod10 = n % 10;
    if (mod10 === 1) return `${n}st`;
    if (mod10 === 2) return `${n}nd`;
    if (mod10 === 3) return `${n}rd`;
    return `${n}th`;
  };

  const formatTiebreakReason = ({
    tieCount,
    winnerCount,
    soloPhrase,
    coWinPhrase,
  }: {
    tieCount: number;
    winnerCount: number;
    soloPhrase: string;
    coWinPhrase: string;
  }): string =>
    winnerCount > 1
      ? `Won a ${tieCount}-way tie by co-winning the tiebreaker for ${coWinPhrase}.`
      : `Won a tie by ${soloPhrase}.`;

  // Step 2 & 3: Primary awards in spec order
  const primaryPool = allActive.filter((m) => m.totalWorkouts >= 20);

  // 1. Most Ripped (allows ties of any size, including 3+ way ties)
  {
    const winners = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => m.workoutPctExact,
      passesMinimum: () => true,
    });
    for (const winner of winners) {
      addMemberAward(winner.memberId, {
        id: 'most_ripped',
        title: 'Most Ripped',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason:
          winners.length > 1
            ? `Tied for top group rate at ${winner.workoutPctRounded}% of active days (${winner.totalWorkouts} days).`
            : `Worked out ${winner.workoutPctRounded}% of active days (${winner.totalWorkouts} days), topping the group.`,
        isBackup: false,
      });
    }
  }

  // 2. Most Consistent (3-decimal precision; 3+ ties break by totalWorkouts with close-margin top-2 check, or keep remaining ties)
  {
    const round3 = (v: number) => Math.round(v * 1000) / 1000;
    const leaders = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => round3(m.weeklyStdDev),
      higherIsBetter: false,
      passesMinimum: (_m, s) => s <= 1.5,
    });
    const usedTiebreaker = leaders.length >= 3;
    const winners = usedTiebreaker
      ? resolveCloseTopTwo(
          leaders,
          [
            {
              getValue: (m) => m.totalWorkouts,
              higherIsBetter: true,
              getCloseLimit: (best) => Math.max(2, best * 0.05),
            },
          ],
          'keep_all'
        ).winners
      : leaders;
    for (const winner of winners) {
      const sd3 = round3(winner.weeklyStdDev).toFixed(3);
      addMemberAward(winner.memberId, {
        id: 'most_consistent',
        title: 'Most Consistent',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? winners.length >= 3
            ? `Shared a ${winners.length}-way tie at ${sd3} weekly variation across ${winner.totalWorkouts} workout days.`
            : formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'logging the most workout days',
                coWinPhrase: 'most workout days',
              })
          : winners.length > 1
          ? `Tied at ${sd3} weekly variation across ${winner.totalWorkouts} workout days.`
          : `Held weekly variation to just ${sd3} workouts, steadier than anyone else.`,
        isBackup: false,
      });
    }
  }

  // 3. Comeback Master (2-way tie OK; 3+ ties iterate through 2nd..nth non-overlapping comebacks >=3d break & >=3w)
  {
    const comebackPool = primaryPool.filter((m) => m.longestBreakDays >= 10);
    const leaders = getUnassignedCategoryLeaders({
      candidates: comebackPool,
      getScore: (m) => m.bestComebackWorkouts,
      passesMinimum: (m, s) => m.longestBreakDays >= 10 && s >= 5,
    });

    let winners = leaders;
    let tieRoundUsed: number | null = null; // 0 => 2nd comeback, 1 => 3rd, etc.

    if (leaders.length >= 3) {
      let remaining = leaders;
      let k = 0;
      while (remaining.length >= 3) {
        const eligible = remaining.filter((m) => m.secondaryComebacks.length > k);
        if (eligible.length === 0) {
          remaining = [];
          break;
        }
        let bestK = -1;
        for (const m of eligible) {
          if (m.secondaryComebacks[k].workouts > bestK) {
            bestK = m.secondaryComebacks[k].workouts;
          }
        }
        remaining = eligible.filter(
          (m) => m.secondaryComebacks[k].workouts === bestK
        );
        tieRoundUsed = k;
        if (remaining.length <= 2) break;
        k += 1;
      }
      winners = remaining;
    }

    const tieOrdinal =
      tieRoundUsed !== null ? formatOrdinalWord(tieRoundUsed + 2) : null;
    for (const winner of winners) {
      addMemberAward(winner.memberId, {
        id: 'best_comeback',
        title: 'Comeback Master',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: tieOrdinal
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: `having the better ${tieOrdinal} comeback`,
              coWinPhrase: `${tieOrdinal}-best comeback`,
            })
          : winners.length > 1
          ? `Tied for top comeback after a ${winner.longestBreakDays}-day break (${winner.bestComebackWorkouts} workouts in two weeks).`
          : `Came back from a ${winner.longestBreakDays}-day break with ${winner.bestComebackWorkouts} workouts in two weeks.`,
        isBackup: false,
      });
    }
  }

  // 4. Goal Crusher (2-way tie OK; 3+ ties run TB1 -> TB2 -> ditch)
  {
    const EPS = 1e-9;
    const goalPool = primaryPool.filter(
      (m) => m.goalSummary !== null && m.goalSummary.finalGoalTarget > 0
    );
    const leaders = getUnassignedCategoryLeaders({
      candidates: goalPool,
      getScore: (m) => m.goalSummary!.goalRatio,
      passesMinimum: (_m, s) => s >= 1.1,
    });

    let winners = leaders;
    let usedTb1 = false;
    let usedTb2 = false;
    if (leaders.length >= 3) {
      const afterTb1 = leaders.filter(
        (m) => !m.goalSummary!.loweredLateBelowH1Longest
      );
      usedTb1 = afterTb1.length > 0 && afterTb1.length < leaders.length;
      const pool = afterTb1.length > 0 ? afterTb1 : leaders;

      if (pool.length >= 3) {
        // Tiebreaker 2: disqualify users whose final goal is 30+ percentage points below max in remaining pool
        let maxPoolPct = -1;
        for (const m of pool) {
          if (m.goalSummary!.finalGoalPct > maxPoolPct) {
            maxPoolPct = m.goalSummary!.finalGoalPct;
          }
        }
        const afterTb2 = pool.filter(
          (m) => maxPoolPct - m.goalSummary!.finalGoalPct < 30 - EPS
        );
        usedTb2 = afterTb2.length < pool.length;
        winners = afterTb2.length <= 2 ? afterTb2 : [];
      } else {
        winners = pool;
      }
    }

    for (const winner of winners) {
      if (!winner.goalSummary) continue;
      const pct = Math.round(winner.goalSummary.goalRatio * 100);
      const tieReason =
        usedTb1 && usedTb2
          ? winners.length > 1
            ? "Co-won a tie because they didn't lower their goal in the latter half of the year (or if they did, they raised it back up by the end of the year), and because they had the bigger goal."
            : "Won two tiebreakers because they didn't lower their goal in the latter half of the year (or if they did, they raised it back up by the end of the year) and because they had the bigger final goal."
          : usedTb1
          ? winners.length > 1
            ? "Co-won a tie because they didn't lower their goal in the latter half of the year (or if they did, they raised it back up by the end of the year)."
            : "Won a tie because they didn't lower their goal in the latter half of the year (or if they did, they raised it back up by the end of the year)."
          : usedTb2
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'having the bigger goal',
              coWinPhrase: 'the bigger goal',
            })
          : null;
      addMemberAward(winner.memberId, {
        id: 'goal_crusher',
        title: 'Goal Crusher',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason:
          tieReason ??
          (winners.length > 1
            ? `Tied at ${pct}% of their goal (${winner.goalSummary.finalLabel}).`
            : `Hit ${pct}% of their goal, surpassing their target by the widest margin.`),
        isBackup: false,
      });
    }
  }

  // 5. Track Star (longest uninterrupted on-track goal streak)
  // Exception to the single-award rule: if top-streak leaders tie and at least one tied leader
  // is unassigned while at least one already holds an award, award Track Star to ALL tied leaders.
  // If all top-streak leaders already hold awards, skip Track Star.
  {
    const trackPool = primaryPool.filter(
      (m) => m.goalSummary !== null && m.goalSummary.finalGoalTarget > 0
    );
    let globalLeaders: InternalMemberMetrics[] = [];
    if (trackPool.length > 0) {
      let bestStreak = -1;
      for (const c of trackPool) {
        const s = c.goalSummary!.longestOnTrackRun;
        if (s > bestStreak) bestStreak = s;
      }
      if (bestStreak >= 14) {
        globalLeaders = trackPool.filter(
          (c) => c.goalSummary!.longestOnTrackRun === bestStreak
        );
      }
    }

    const unassignedLeaders = globalLeaders.filter(
      (m) => !hasMemberAward(m.memberId)
    );
    const hasUnassigned = unassignedLeaders.length > 0;
    const hasAssigned = unassignedLeaders.length < globalLeaders.length;
    const isMixedTie =
      globalLeaders.length >= 2 && hasUnassigned && hasAssigned;

    const leaders = hasUnassigned ? globalLeaders : [];
    const isAllFullYear =
      leaders.length > 0 &&
      leaders.every((m) => m.goalSummary?.isFullYearOnTrackStreak);
    const usedTrackTb = leaders.length >= 3 && !isAllFullYear && !isMixedTie;
    let usedGoalSizeTb = false;
    let winners = leaders;
    if (usedTrackTb) {
      const resolved = resolveCloseTopTwo(
        leaders,
        [
          {
            getValue: (m) => m.collapsedGoalChanges,
            higherIsBetter: false,
            getCloseLimit: () => 1,
          },
          {
            getValue: (m) => m.goalSummary!.finalGoalPct,
            higherIsBetter: true,
            getCloseLimit: (best) => Math.max(2, best * 0.05),
          },
        ],
        'keep_all'
      );
      winners = resolved.winners;
      usedGoalSizeTb = resolved.stepIndex === 1;
    }
    for (const winner of winners) {
      if (!winner.goalSummary) continue;
      const streak = winner.goalSummary.longestOnTrackRun;
      addMemberAward(winner.memberId, {
        id: 'track_star',
        title: 'Track Star',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTrackTb
          ? winners.length >= 3
            ? `Shared a ${winners.length}-way tie for longest on-track streak at ${streak} consecutive days.`
            : usedGoalSizeTb
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'having fewer goal changes and a bigger final goal',
                coWinPhrase: 'fewest goal changes and highest final goal',
              })
            : formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'having fewer goal changes',
                coWinPhrase: 'fewest goal changes',
              })
          : winners.length > 1
          ? isAllFullYear
            ? winners.length >= 3
              ? `Shared a ${winners.length}-way tie by staying on track for the entire year (${streak} consecutive days).`
              : `Tied by staying on track for the entire year (${streak} consecutive days).`
            : winners.length >= 3
            ? `Shared a ${winners.length}-way tie for longest on-track streak at ${streak} consecutive days.`
            : `Tied for the longest on-track streak at ${streak} consecutive days.`
          : `Held an on-track goal streak for ${streak} consecutive days, the group's longest run.`,
        isBackup: false,
      });
    }
  }

  // 6. On the Rise (2-way tie OK; 3+ ties break by highest H2 rate with close-margin top-2 check, else ditch)
  {
    const risePool = primaryPool.filter((m) => m.h1ToH2Delta !== null);
    const leaders = getUnassignedCategoryLeaders({
      candidates: risePool,
      getScore: (m) => m.h1ToH2Delta!,
      passesMinimum: (_m, s) => s >= 0.1,
    });
    const usedTiebreaker = leaders.length >= 3;
    const winners = usedTiebreaker
      ? resolveCloseTopTwo(
          leaders,
          [
            {
              getValue: (m) => m.h2Pct ?? 0,
              higherIsBetter: true,
              getCloseLimit: () => 0.05,
            },
          ],
          'ditch'
        ).winners
      : leaders;
    for (const winner of winners) {
      if (winner.h1ToH2Delta === null) continue;
      const jumpPct = Math.round(winner.h1ToH2Delta * 100);
      addMemberAward(winner.memberId, {
        id: 'on_the_rise',
        title: 'On the Rise',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'having the higher workout rate in the second half of the year',
              coWinPhrase: 'higher workout rate in the second half of the year',
            })
          : winners.length > 1
          ? `Tied for a +${jumpPct} percentage-point jump from the first half of the year to the second.`
          : `Jumped +${jumpPct} percentage points from the first half of the year to the second.`,
        isBackup: false,
      });
    }
  }

  // 7. Bold Aim (highest finalGoalPct >= 40% among metFinalGoal; ditches on 3+ global tie or if any global leader already won an award)
  {
    const EPS = 1e-9;
    const boldPool = primaryPool.filter(
      (m) =>
        m.goalSummary !== null &&
        m.goalSummary.metFinalGoal &&
        m.goalSummary.finalGoalTarget > 0 &&
        m.goalSummary.finalGoalPct >= 40
    );
    if (boldPool.length > 0) {
      let maxGoalPct = -1;
      for (const m of boldPool) {
        if (m.goalSummary!.finalGoalPct > maxGoalPct) {
          maxGoalPct = m.goalSummary!.finalGoalPct;
        }
      }
      const globalLeaders = boldPool.filter(
        (m) => Math.abs(m.goalSummary!.finalGoalPct - maxGoalPct) <= EPS
      );
      const canAward =
        globalLeaders.length >= 1 &&
        globalLeaders.length <= 2 &&
        globalLeaders.every((m) => !hasMemberAward(m.memberId));
      if (canAward) {
        for (const winner of globalLeaders) {
          const shortGoal = describeGoalShort(winner.goalSummary!.finalGoal);
          addMemberAward(winner.memberId, {
            id: 'bold_aim',
            title: 'Bold Aim',
            memberId: winner.memberId,
            memberName: winner.memberName,
            reason:
              globalLeaders.length > 1
                ? `Tied for the group's boldest achieved goal at ${shortGoal}.`
                : `Set and crushed a ${shortGoal} goal, the boldest target met in the group.`,
            isBackup: false,
          });
        }
      }
    }
  }

  // 8. Weekend Champion (2-way tie OK; 3+ ties break by most weekend sessions with close-margin top-2 check, else ditch)
  {
    const leaders = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => m.weekendShare,
      passesMinimum: (_m, s) => s >= 0.4,
    });
    const usedTiebreaker = leaders.length >= 3;
    const winners = usedTiebreaker
      ? resolveCloseTopTwo(
          leaders,
          [
            {
              getValue: (m) => m.weekendWorkouts,
              higherIsBetter: true,
              getCloseLimit: (best) => Math.max(2, best * 0.05),
            },
          ],
          'ditch'
        ).winners
      : leaders;
    for (const winner of winners) {
      const sharePct = Math.round(winner.weekendShare * 100);
      addMemberAward(winner.memberId, {
        id: 'weekend_champion',
        title: 'Weekend Champion',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'logging the most weekend workouts',
              coWinPhrase: 'most weekend workouts',
            })
          : winners.length > 1
          ? `Tied at ${sharePct}% weekend workout share (${winner.weekendWorkouts} weekend sessions).`
          : `Put ${sharePct}% of their workouts on Saturdays and Sundays (${winner.weekendWorkouts} weekend sessions).`,
        isBackup: false,
      });
    }
  }

  // 9. Early Finisher (earliest hitDate on final goal >= 30% and !alreadyMetAtSet; 3+ ties break by finalGoalPct then totalWorkouts, else ditch)
  {
    const earlyPool = primaryPool.filter(
      (m) =>
        m.goalSummary !== null &&
        m.goalSummary.metFinalGoal &&
        !m.goalSummary.alreadyMetAtSet &&
        m.goalSummary.hitDate !== null &&
        m.goalSummary.finalGoalPct >= 30
    );
    const leaders = getUnassignedCategoryLeaders({
      candidates: earlyPool,
      getScore: (m) => -utcMs(m.goalSummary!.hitDate!),
      passesMinimum: () => true,
    });
    let winners = leaders;
    let tieStepIdx: number | null = null;
    if (leaders.length >= 3) {
      const resolved = resolveCloseTopTwo(
        leaders,
        [
          {
            getValue: (m) => m.goalSummary!.finalGoalPct,
            higherIsBetter: true,
            getCloseLimit: (best) => Math.max(2, best * 0.05),
          },
          {
            getValue: (m) => m.totalWorkouts,
            higherIsBetter: true,
            getCloseLimit: (best) => Math.max(2, best * 0.05),
          },
        ],
        'ditch'
      );
      winners = resolved.winners;
      tieStepIdx = resolved.stepIndex;
    }
    for (const winner of winners) {
      if (!winner.goalSummary?.hitDate) continue;
      const hitLabel = formatMonthDay(winner.goalSummary.hitDate);
      const shortGoal = describeGoalShort(winner.goalSummary.finalGoal);
      addMemberAward(winner.memberId, {
        id: 'early_finisher',
        title: 'Early Finisher',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason:
          tieStepIdx === 0
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'finishing a bigger goal on the same day',
                coWinPhrase: 'a bigger goal finished on the same day',
              })
            : tieStepIdx === 1
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'logging more total workouts after finishing',
                coWinPhrase: 'most total workouts after finishing',
              })
            : winners.length > 1
            ? `Tied for earliest goal finish on ${hitLabel} (${shortGoal} goal).`
            : `Crossed the finish line on ${hitLabel}, earliest in the group (${shortGoal} goal).`,
        isBackup: false,
      });
    }
  }

  // 10. Solo Adventurer (2-way tie OK; 3+ ties break by highest solo share with close-margin top-2 check, else ditch)
  {
    const leaders = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => m.soloMissions,
      passesMinimum: (_m, s) => s >= 5,
    });
    const getSoloShare = (m: InternalMemberMetrics) =>
      m.totalWorkouts > 0 ? m.soloMissions / m.totalWorkouts : 0;
    const usedTiebreaker = leaders.length >= 3;
    const winners = usedTiebreaker
      ? resolveCloseTopTwo(
          leaders,
          [
            {
              getValue: getSoloShare,
              higherIsBetter: true,
              getCloseLimit: () => 0.05,
            },
          ],
          'ditch'
        ).winners
      : leaders;

    if (winners.length === 2) {
      const [first, second] = winners;
      for (const [winner, coWinner] of [
        [first, second],
        [second, first],
      ] as const) {
        addMemberAward(winner.memberId, {
          id: 'solo_adventurer',
          title: 'Solo Adventurer',
          memberId: winner.memberId,
          memberName: winner.memberName,
          reason: usedTiebreaker
            ? `Won a ${leaders.length}-way tie with ${coWinner.memberName} by co-winning the solo-share tiebreaker. Going solo together.`
            : `Tied with ${coWinner.memberName} at ${winner.soloMissions} solo days, somehow going solo together.`,
          isBackup: false,
        });
      }
    } else if (winners.length === 1) {
      const winner = winners[0];
      addMemberAward(winner.memberId, {
        id: 'solo_adventurer',
        title: 'Solo Adventurer',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'having the highest share of solo workouts',
              coWinPhrase: 'highest solo workout share',
            })
          : `Logged ${winner.soloMissions} solo workout days when nobody else trained.`,
        isBackup: false,
      });
    }
  }

  // 9. Favorite Bestie (2-way tie OK; 3+ ties break by most shared workout days with close-margin top-2 check, else ditch)
  {
    const leaders = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => m.bestiePickedCount,
      passesMinimum: (_m, s) => s >= 3,
    });
    const usedTiebreaker = leaders.length >= 3;
    const winners = usedTiebreaker
      ? resolveCloseTopTwo(
          leaders,
          [
            {
              getValue: (m) => m.bestiePickedSharedDays,
              higherIsBetter: true,
              getCloseLimit: (best) => Math.max(2, best * 0.05),
            },
          ],
          'ditch'
        ).winners
      : leaders;
    for (const winner of winners) {
      addMemberAward(winner.memberId, {
        id: 'favorite_bestie',
        title: 'Favorite Bestie',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'sharing more workout days with their matches',
              coWinPhrase: 'most shared workout days with their matches',
            })
          : winners.length > 1
          ? `Tied as workout bestie pick for ${winner.bestiePickedCount} group members.`
          : `Matched as workout bestie by ${winner.bestiePickedCount} group members.`,
        isBackup: false,
      });
    }
  }

  // 10. Master Plan Keeper (2-way tie OK; 3+ ties break by plannedKeptDays then plannedKeptWeeks with close-margin top-2 check, else ditch)
  {
    const planPool = primaryPool.filter(
      (m) => m.plannedDays >= 20 && m.planFollowThroughRate !== null
    );
    const leaders = getUnassignedCategoryLeaders({
      candidates: planPool,
      getScore: (m) => m.planFollowThroughRate!,
      passesMinimum: (_m, s) => s >= 0.7,
    });
    let winners = leaders;
    let tiebreakKind: 'kept_days' | 'kept_weeks' | null = null;
    if (leaders.length >= 3) {
      const resolved = resolveCloseTopTwo(
        leaders,
        [
          {
            getValue: (m) => m.plannedKeptDays,
            higherIsBetter: true,
            getCloseLimit: (best) => Math.max(2, best * 0.05),
          },
          {
            getValue: (m) => m.plannedKeptWeeks,
            higherIsBetter: true,
            getCloseLimit: (best) => Math.max(2, best * 0.05),
          },
        ],
        'ditch'
      );
      winners = resolved.winners;
      tiebreakKind = resolved.stepIndex === 0 ? 'kept_days' : 'kept_weeks';
    }
    for (const winner of winners) {
      if (winner.planFollowThroughRate === null) continue;
      const pct = Math.round(winner.planFollowThroughRate * 100);
      addMemberAward(winner.memberId, {
        id: 'master_plan_keeper',
        title: 'Master Plan Keeper',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason:
          tiebreakKind === 'kept_weeks'
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'keeping planned workouts across the most weeks',
                coWinPhrase: 'keeping plans across the most weeks',
              })
            : tiebreakKind === 'kept_days'
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'keeping the most planned workouts',
                coWinPhrase: 'most kept planned workouts',
              })
            : winners.length > 1
            ? `Tied at ${pct}% of planned days (${winner.plannedKeptDays} of ${winner.plannedDays}).`
            : `Worked out on ${pct}% of planned days (${winner.plannedKeptDays} of ${winner.plannedDays}).`,
        isBackup: false,
      });
    }
  }

  // 11. Real-Time Regular (2-way tie OK; 3+ ties break by rest-day rate for members with >= 5 logged rest days, else ditch)
  {
    const MIN_REST_DAYS_FOR_TIEBREAK = 5;
    const leaders = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => m.sameDayLogs,
      passesMinimum: (_m, s) => s >= 10,
    });
    const usedTiebreaker = leaders.length >= 3;
    let winners = leaders;
    if (usedTiebreaker) {
      const eligible = leaders.filter(
        (m) => m.loggedRestDays >= MIN_REST_DAYS_FOR_TIEBREAK
      );
      if (eligible.length === 0) {
        winners = [];
      } else if (eligible.length <= 2) {
        winners = eligible;
      } else {
        winners = resolveCloseTopTwo(
          eligible,
          [
            {
              getValue: (m) => m.sameDayRestRate,
              higherIsBetter: true,
              getCloseLimit: () => 0.05,
            },
          ],
          'ditch'
        ).winners;
      }
    }
    for (const winner of winners) {
      addMemberAward(winner.memberId, {
        id: 'real_time_regular',
        title: 'Real-Time Regular',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'being the more consistent logger specifically on rest-days',
              coWinPhrase: 'on-time logging specifically on rest-days',
            })
          : winners.length > 1
          ? `Tied at ${winner.sameDayLogs} days logged on the very day they happened.`
          : `Logged ${winner.sameDayLogs} days on the very day they happened.`,
        isBackup: false,
      });
    }
  }

  // 14. Line Leader (2027+; 2-way tie OK; 3+ ties break by timely logs count, else ditch)
  if (year >= TIMED_AWARDS_START_YEAR) {
    const leaders = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => m.lineLeaderDays,
      passesMinimum: (_m, s) => s >= 10,
    });
    const usedTiebreaker = leaders.length >= 3;
    const winners = usedTiebreaker
      ? resolveCloseTopTwo(
          leaders,
          [
            {
              getValue: (m) => m.timelyLogsCount,
              higherIsBetter: true,
              getCloseLimit: (best) => Math.max(2, best * 0.05),
            },
          ],
          'ditch'
        ).winners
      : leaders;
    for (const winner of winners) {
      addMemberAward(winner.memberId, {
        id: 'line_leader',
        title: 'Line Leader',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'logging on time more consistently overall',
              coWinPhrase: 'on-time logs overall',
            })
          : winners.length > 1
          ? `Tied as the first in the group to log the day ${winner.lineLeaderDays} times.`
          : `First in the group to log the day ${winner.lineLeaderDays} times.`,
        isBackup: false,
      });
    }
  }

  // 15. Night Owl (2027+; 2-way tie OK; 3+ ties break by timely logs count, else ditch)
  if (year >= TIMED_AWARDS_START_YEAR) {
    const leaders = getUnassignedCategoryLeaders({
      candidates: primaryPool,
      getScore: (m) => m.nightOwlDays,
      passesMinimum: (_m, s) => s >= 10,
    });
    const usedTiebreaker = leaders.length >= 3;
    const winners = usedTiebreaker
      ? resolveCloseTopTwo(
          leaders,
          [
            {
              getValue: (m) => m.timelyLogsCount,
              higherIsBetter: true,
              getCloseLimit: (best) => Math.max(2, best * 0.05),
            },
          ],
          'ditch'
        ).winners
      : leaders;
    for (const winner of winners) {
      addMemberAward(winner.memberId, {
        id: 'night_owl',
        title: 'Night Owl',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: usedTiebreaker
          ? formatTiebreakReason({
              tieCount: leaders.length,
              winnerCount: winners.length,
              soloPhrase: 'logging on time more consistently overall',
              coWinPhrase: 'on-time logs overall',
            })
          : winners.length > 1
          ? `Tied as the last in the group to log the day ${winner.nightOwlDays} times.`
          : `Last in the group to log the day ${winner.nightOwlDays} times.`,
        isBackup: false,
      });
    }
  }

  // 16. Rise and Grind & Caboose (2027+; awarded ONLY when BOTH can be awarded to distinct unassigned members; otherwise surfaced as Fun Facts)
  if (
    year >= TIMED_AWARDS_START_YEAR &&
    earliestWorkoutCandidates.length > 0 &&
    latestWorkoutCandidates.length > 0
  ) {
    const primaryPoolIds = new Set(primaryPool.map((m) => m.memberId));
    const riseIds = new Set(earliestWorkoutCandidates.map((c) => c.member.memberId));
    const cabooseIds = new Set(latestWorkoutCandidates.map((c) => c.member.memberId));
    const hasOverlap = Array.from(riseIds).some((id) => cabooseIds.has(id));
    const allRiseEligible =
      riseIds.size >= 1 &&
      riseIds.size <= 2 &&
      Array.from(riseIds).every((id) => primaryPoolIds.has(id) && !hasMemberAward(id));
    const allCabooseEligible =
      cabooseIds.size >= 1 &&
      cabooseIds.size <= 2 &&
      Array.from(cabooseIds).every((id) => primaryPoolIds.has(id) && !hasMemberAward(id));

    const firstSample = earliestWorkoutCandidates[0];
    const lastSample = latestWorkoutCandidates[0];
    const firstTimeText = formatLocalBookendTime(
      firstSample.logDate,
      firstSample.timing.parsed
    );
    const lastTimeText = formatLocalBookendTime(
      lastSample.logDate,
      lastSample.timing.parsed
    );

    if (allRiseEligible && allCabooseEligible && !hasOverlap) {
      for (const candidate of earliestWorkoutCandidates) {
        if (hasMemberAward(candidate.member.memberId)) continue;
        addMemberAward(candidate.member.memberId, {
          id: 'rise_and_grind',
          title: 'Rise and Grind',
          memberId: candidate.member.memberId,
          memberName: candidate.member.memberName,
          reason:
            riseIds.size > 1
              ? `Tied for the first workout logged in ${year} (${firstTimeText}).`
              : `Logged the very first workout of ${year} (${firstTimeText}).`,
          isBackup: false,
        });
      }
      for (const candidate of latestWorkoutCandidates) {
        if (hasMemberAward(candidate.member.memberId)) continue;
        addMemberAward(candidate.member.memberId, {
          id: 'caboose',
          title: 'Caboose',
          memberId: candidate.member.memberId,
          memberName: candidate.member.memberName,
          reason:
            cabooseIds.size > 1
              ? `Tied for the last workout logged in ${year} (${lastTimeText}).`
              : `Logged the very last workout of ${year} (${lastTimeText}).`,
          isBackup: false,
        });
      }
    } else {
      const uniqueRiseMembers = Array.from(
        new Map(
          earliestWorkoutCandidates.map((c) => [c.member.memberId, c.member])
        ).values()
      ).sort((a, b) => a.memberName.localeCompare(b.memberName));
      const uniqueCabooseMembers = Array.from(
        new Map(
          latestWorkoutCandidates.map((c) => [c.member.memberId, c.member])
        ).values()
      ).sort((a, b) => a.memberName.localeCompare(b.memberName));
      yearBookendsFacts = {
        firstWorkout: {
          memberIds: uniqueRiseMembers.map((m) => m.memberId),
          memberName: uniqueRiseMembers.map((m) => m.memberName).join(' & '),
          logDate: firstSample.logDate,
          displayTime: firstTimeText,
        },
        lastWorkout: {
          memberIds: uniqueCabooseMembers.map((m) => m.memberId),
          memberName: uniqueCabooseMembers.map((m) => m.memberName).join(' & '),
          logDate: lastSample.logDate,
          displayTime: lastTimeText,
        },
      };
    }
  }

  // 17. Year-Rounder (highest % of tracked weeks with >=1 workout, min >=12 tracked weeks & >=85%; 3+ ties break by >=2/wk, >=3/wk, then total active weeks)
  {
    const yearRoundPool = primaryPool.filter((m) => m.trackedWeeksCount >= 12);
    const getWeek1Pct = (m: InternalMemberMetrics) =>
      m.trackedWeeksCount > 0 ? m.activeWeeks1Plus / m.trackedWeeksCount : 0;
    const leaders = getUnassignedCategoryLeaders({
      candidates: yearRoundPool,
      getScore: getWeek1Pct,
      passesMinimum: (_m, s) => s >= 0.85,
    });
    let winners = leaders;
    let tieStepIdx: number | null = null;
    if (leaders.length >= 3) {
      const resolved = resolveCloseTopTwo(
        leaders,
        [
          {
            getValue: (m) =>
              m.trackedWeeksCount > 0 ? m.activeWeeks2Plus / m.trackedWeeksCount : 0,
            higherIsBetter: true,
            getCloseLimit: () => 0.05,
          },
          {
            getValue: (m) =>
              m.trackedWeeksCount > 0 ? m.activeWeeks3Plus / m.trackedWeeksCount : 0,
            higherIsBetter: true,
            getCloseLimit: () => 0.05,
          },
          {
            getValue: (m) => m.activeWeeks1Plus,
            higherIsBetter: true,
            getCloseLimit: (best) => Math.max(2, best * 0.05),
          },
        ],
        'ditch'
      );
      winners = resolved.winners;
      tieStepIdx = resolved.stepIndex;
    }
    for (const winner of winners) {
      const activePct = Math.round(getWeek1Pct(winner) * 100);
      addMemberAward(winner.memberId, {
        id: 'year_rounder',
        title: 'Year-Rounder',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason:
          tieStepIdx === 0
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'logging 2+ workouts in more weeks',
                coWinPhrase: 'more weeks with 2+ workouts',
              })
            : tieStepIdx === 1
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'logging 3+ workouts in more weeks',
                coWinPhrase: 'more weeks with 3+ workouts',
              })
            : tieStepIdx === 2
            ? formatTiebreakReason({
                tieCount: leaders.length,
                winnerCount: winners.length,
                soloPhrase: 'staying active across more total weeks',
                coWinPhrase: 'more total active weeks',
              })
            : winners.length > 1
            ? `Tied by staying active across ${winner.activeWeeks1Plus} of ${winner.trackedWeeksCount} tracked weeks (${activePct}%).`
            : `Showed up in ${winner.activeWeeks1Plus} of ${winner.trackedWeeksCount} tracked weeks (${activePct}%).`,
        isBackup: false,
      });
    }
  }

  // Step 4: Personal backup awards for anyone remaining (ensuring unique titles across group)
  const usedBackupTitles = new Set(
    Array.from(awardsByMember.values())
      .flat()
      .map((a) => a.title)
  );
  const assignBackupAward = (m: InternalMemberMetrics): WrappedAward => {
    // Compare tracked weekday rates vs tracked month rates together so each member gets their strongest unused slot
    const dowBuckets = new Map<number, { worked: number; total: number }>();
    const monthBuckets = new Map<number, { worked: number; total: number }>();
    const startTrack = m.firstLogDate ?? yearStart;
    for (const d of allDates) {
      if (d < startTrack || m.excludedPausedSet.has(d)) continue;
      const dow = new Date(utcMs(d)).getUTCDay();
      const dowEntry = dowBuckets.get(dow) ?? { worked: 0, total: 0 };
      dowEntry.total += 1;
      if (m.workedOutSet.has(d)) dowEntry.worked += 1;
      dowBuckets.set(dow, dowEntry);

      const monthIdx = parseDateParts(d).month - 1;
      const monthEntry = monthBuckets.get(monthIdx) ?? { worked: 0, total: 0 };
      monthEntry.total += 1;
      if (m.workedOutSet.has(d)) monthEntry.worked += 1;
      monthBuckets.set(monthIdx, monthEntry);
    }

    const candidates: Array<{
      id: 'weekday_specialist' | 'month_mvp';
      title: string;
      rate: number;
      worked: number;
      reason: string;
    }> = [];

    for (const [dow, v] of dowBuckets.entries()) {
      if (v.total <= 0) continue;
      const name = WEEKDAY_NAMES[dow];
      const rate = v.worked / v.total;
      const pct = Math.round(rate * 100);
      candidates.push({
        id: 'weekday_specialist',
        title: `${name} Specialist`,
        rate,
        worked: v.worked,
        reason: `Showed up ${pct}% of ${name}s, a standout day in their routine.`,
      });
    }

    for (const [monthIdx, v] of monthBuckets.entries()) {
      if (v.total <= 0 || monthIdx > endMonthIndex) continue;
      const name = MONTH_NAMES[monthIdx];
      const rate = v.worked / v.total;
      const pct = Math.round(rate * 100);
      candidates.push({
        id: 'month_mvp',
        title: `${name} MVP`,
        rate,
        worked: v.worked,
        reason: `Showed up ${pct}% of ${name} (${v.worked} workout${v.worked === 1 ? '' : 's'}).`,
      });
    }

    candidates.sort((a, b) => {
      if (Math.abs(b.rate - a.rate) > 1e-9) return b.rate - a.rate;
      if (b.worked !== a.worked) return b.worked - a.worked;
      return a.title.localeCompare(b.title);
    });

    for (const candidate of candidates) {
      if (!usedBackupTitles.has(candidate.title)) {
        usedBackupTitles.add(candidate.title);
        return {
          id: candidate.id,
          title: candidate.title,
          memberId: m.memberId,
          memberName: m.memberName,
          reason: candidate.reason,
          isBackup: true,
        };
      }
    }

    // Final safety fallback
    const fallbackTitle = `${m.powerDays[0] ?? 'Year'} Champion`;
    return {
      id: 'month_mvp',
      title: fallbackTitle,
      memberId: m.memberId,
      memberName: m.memberName,
      reason: `Logged ${m.totalWorkouts} workouts across ${year}.`,
      isBackup: true,
    };
  };

  for (const m of primaryPool) {
    if (hasMemberAward(m.memberId)) continue;
    addMemberAward(m.memberId, assignBackupAward(m));
  }
  }

  const groupAwards = allActive
    .flatMap((m) => awardsByMember.get(m.memberId) ?? [])
    .sort((a, b) => {
      if (a.memberId === signedInMemberId && b.memberId !== signedInMemberId) return -1;
      if (b.memberId === signedInMemberId && a.memberId !== signedInMemberId) return 1;
      return a.memberName.localeCompare(b.memberName);
    });

  // Year in dots (all calendar days in `year`)
  const fullYearDates = enumerateDates(yearStart, yearEnd);
  const fullAccounting = computeMemberYearAccounting({
    year,
    memberId: signedInMemberId,
    memberToday: yearEnd,
    todayStatus: signedInMetrics.workedOutSet.has(yearEnd)
      ? 'worked_out'
      : 'no_workout',
    workedOutDates: signedInMetrics.workedOutSet,
    memberPauses: [...memberPauses],
  });
  const fullExcludedPaused = new Set(fullAccounting.excludedPausedDates);
  const yearDots: YearDotCell[] = fullYearDates.map((d) => {
    const parts = parseDateParts(d);
    const dow = new Date(utcMs(d)).getUTCDay();
    const state: YearDotCell['state'] = signedInMetrics.workedOutSet.has(d)
      ? 'worked_out'
      : fullExcludedPaused.has(d)
      ? 'paused'
      : 'rest';
    return {
      date: d,
      monthIndex: parts.month - 1,
      dayOfMonth: parts.day,
      dayOfWeek: dow,
      state,
    };
  });

  const diagnostics: WrappedDiagnosticsMember[] = allActive
    .map((m) => {
      const memberAwards = awardsByMember.get(m.memberId) ?? [];
      return {
        memberId: m.memberId,
        memberName: m.memberName,
        firstLogDate: m.firstLogDate,
        totalWorkouts: m.totalWorkouts,
        nonPausedDays: m.nonPausedDays,
        workoutPct: m.workoutPctRounded,
        avgPerWeek: Math.round(m.avgPerWeek * 10) / 10,
        weekendShare: Math.round(m.weekendShare * 100),
        weeklyStdDev: Math.round(m.weeklyStdDev * 1000) / 1000,
        streak4PlusWorkouts: m.streak4PlusWorkouts,
        comebacks7Plus5In14: m.comebacks7Plus5In14,
        longestBreakDays: m.longestBreakDays,
        bestComebackWorkouts: m.bestComebackWorkouts,
        soloMissions: m.soloMissions,
        goalMet: m.goalSummary?.metFinalGoal ?? false,
        goalRatio: m.goalSummary ? Math.round(m.goalSummary.goalRatio * 100) : null,
        h1Pct: m.h1Pct !== null ? Math.round(m.h1Pct * 100) : null,
        h2Pct: m.h2Pct !== null ? Math.round(m.h2Pct * 100) : null,
        h1ToH2Delta:
          m.h1ToH2Delta !== null ? Math.round(m.h1ToH2Delta * 100) : null,
        bestiePickedCount: m.bestiePickedCount,
        sameDayLogs: m.sameDayLogs,
        lineLeaderDays: m.lineLeaderDays,
        nightOwlDays: m.nightOwlDays,
        plannedDays: m.plannedDays,
        plannedKeptDays: m.plannedKeptDays,
        planFollowThroughPct:
          m.planFollowThroughRate !== null
            ? Math.round(m.planFollowThroughRate * 100)
            : null,
        collapsedGoalChanges: m.collapsedGoalChanges,
        activeWeeksPct:
          m.trackedWeeksCount > 0
            ? Math.round((m.activeWeeks1Plus / m.trackedWeeksCount) * 100)
            : null,
        finalGoalPct:
          m.goalSummary && m.goalSummary.finalGoalTarget > 0
            ? Math.round(m.goalSummary.finalGoalPct)
            : null,
        goalHitDate: m.goalSummary?.hitDate ?? null,
        personalityTitle: m.personality.title,
        awardTitle:
          memberAwards.length > 0
            ? memberAwards.map((a) => a.title).join(' + ')
            : '—',
        awardReason: memberAwards.map((a) => a.reason).join(' / '),
      };
    })
    .sort((a, b) => b.totalWorkouts - a.totalWorkouts);

  const recommendation = buildNextYearRecommendation({
    nextYear: year + 1,
    totalWorkouts: signedInMetrics.totalWorkouts,
    workoutPctRounded: signedInMetrics.workoutPctRounded,
    existingNextYearGoal,
  });

  return {
    year,
    memberId: signedInMember.id,
    memberName: signedInMember.name,
    eligible: true,
    totalWorkouts: signedInMetrics.totalWorkouts,
    nonPausedDays: signedInMetrics.nonPausedDays,
    workoutPercent: signedInMetrics.workoutPctRounded,
    workoutPercentExact: signedInMetrics.workoutPctExact,
    avgDaysPerWeek: Math.round(signedInMetrics.avgPerWeek * 10) / 10,
    bestMonths: signedInMetrics.bestMonths,
    bestMonthWorkouts: signedInMetrics.bestMonthWorkouts,
    quietestMonths: signedInMetrics.quietestMonths,
    quietestMonthWorkouts: signedInMetrics.quietestMonthWorkouts,
    isMonthSteady: signedInMetrics.isMonthSteady,
    powerDays: signedInMetrics.powerDays,
    powerDayPercent: signedInMetrics.powerDayPercent,
    weakestDays: signedInMetrics.weakestDays,
    weakestDayPercent: signedInMetrics.weakestDayPercent,
    isWeekdaySteady: signedInMetrics.isWeekdaySteady,
    personality: signedInMetrics.personality,
    goalSummary: signedInMetrics.goalSummary,
    recommendation,
    bestie: signedInMetrics.bestie,
    combinedWorkouts,
    combinedYearsEquivalent: (combinedWorkouts / daysInYear(year)).toFixed(1),
    soloEntries,
    yearBookendsFacts,
    groupAwards,
    myAward: (awardsByMember.get(signedInMemberId) ?? [])[0] ?? null,
    myAwards: awardsByMember.get(signedInMemberId) ?? [],
    yearDots,
    diagnostics,
  };
}
