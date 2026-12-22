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
import { computeMemberStatusHistory, type DailyGapEntry } from './goalStatus';
import { computeMemberYearAccounting } from './pauses';
import { resolvePlanForDate } from './plans';

export interface GroupYearLog {
  memberId: string;
  logDate: string; // YYYY-MM-DD
  status: DayStatus;
  loggedSameDay?: boolean;
}

export type PersonalityId =
  | 'weekend_warrior'
  | 'metronome'
  | 'streaker'
  | 'comeback_kid'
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
  finalLabel: string;
  hitDate: string | null;
  alreadyMetAtSet: boolean;
  shortBy: number | null;
  headline: string;
  changeLine: string | null;
  longestOnTrackRun: number;
  isFullYearOnTrackStreak: boolean;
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
  plannedDays: number;
  plannedKeptDays: number;
  planFollowThroughPct: number | null;
  collapsedGoalChanges: number;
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
  groupAwards: WrappedAward[];
  myAward: WrappedAward | null;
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
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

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

/**
 * Collapses rapid goal changes within 24 hours so only the last change in each
 * 24-hour burst counts, preserving the prior committed baseline as `oldGoal`.
 */
export function collapseGoalHistoryWithin24h(
  entries: ReadonlyArray<GoalHistoryEntry>
): GoalHistoryEntry[] {
  if (entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => a.changedAt.localeCompare(b.changedAt));

  const clusters: GoalHistoryEntry[][] = [];
  for (const entry of sorted) {
    const t = Date.parse(entry.changedAt);
    const currentCluster = clusters[clusters.length - 1];
    if (!currentCluster) {
      clusters.push([entry]);
      continue;
    }
    const clusterStartMs = Date.parse(currentCluster[0].changedAt);
    if (
      Number.isFinite(t) &&
      Number.isFinite(clusterStartMs) &&
      t - clusterStartMs <= TWENTY_FOUR_HOURS_MS
    ) {
      currentCluster.push(entry);
    } else {
      clusters.push([entry]);
    }
  }

  const collapsed: GoalHistoryEntry[] = [];
  let previousCommittedGoal: Goal | null = null;
  for (const cluster of clusters) {
    const last = cluster[cluster.length - 1];
    const nextGoal = { ...last.newGoal };
    if (
      previousCommittedGoal &&
      previousCommittedGoal.type === nextGoal.type &&
      previousCommittedGoal.value === nextGoal.value
    ) {
      // Returned to the immediately preceding committed goal inside 24h: skip redundant change
      continue;
    }
    collapsed.push({
      ...last,
      oldGoal: previousCommittedGoal ? { ...previousCommittedGoal } : null,
      newGoal: nextGoal,
    });
    previousCommittedGoal = nextGoal;
  }

  return collapsed;
}

function computeLongestOnTrackRunFromGaps(
  gaps: ReadonlyArray<DailyGapEntry>,
  year: number
): number {
  if (gaps.length === 0) return 0;
  const D = daysInYear(year);
  let state: 'on_track' | 'behind' | null = null;
  let currentRun = 0;
  let maxRun = 0;

  for (const entry of gaps) {
    const den = entry.goal.type === 'days' ? D : 100;
    const surplus = entry.workouts * den - entry.goal.value * entry.counted;

    if (state === null) {
      state = surplus < -2 * den ? 'behind' : 'on_track';
      currentRun = state === 'on_track' ? 1 : 0;
    } else if (state === 'on_track') {
      if (surplus < -2 * den) {
        state = 'behind';
        currentRun = 0;
      } else {
        currentRun += 1;
      }
    } else {
      if (surplus >= 0) {
        state = 'on_track';
        currentRun = 1;
      }
    }
    if (currentRun > maxRun) {
      maxRun = currentRun;
    }
  }
  return maxRun;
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
  streak4PlusWorkouts: number;
  comebacks7Plus5In14: number;
  longestBreakDays: number;
  bestComebackWorkouts: number;
  h1Pct: number | null;
  h2Pct: number | null;
  h1ToH2Delta: number | null;
  personality: WrappedPersonality;
  goalSummary: WrappedGoalSummary | null;
  soloMissions: number;
  bestie: WrappedBestieSummary | null;
  bestiePickedCount: number;
  sameDayLogs: number;
  plannedDays: number;
  plannedKeptDays: number;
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

  const longestOnTrackRun = history
    ? computeLongestOnTrackRunFromGaps(history.gaps, year)
    : 0;

  return {
    finalGoal,
    finalGoalTarget,
    finalLabel,
    hitDate,
    alreadyMetAtSet,
    shortBy,
    headline,
    changeLine,
    longestOnTrackRun,
    isFullYearOnTrackStreak:
      longestOnTrackRun > 0 && nonPausedDays > 0 && longestOnTrackRun >= nonPausedDays,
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
}: {
  totalWorkouts: number;
  weekendShare: number;
  weeklyStdDev: number;
  hasTwoTrackedWeeks: boolean;
  streak4PlusWorkouts: number;
  comebacks7Plus5In14: number;
}): WrappedPersonality {
  if (totalWorkouts > 0 && weekendShare >= 0.4) {
    return {
      id: 'weekend_warrior',
      title: 'Weekend Warrior',
      description: 'You saved your biggest pushes for Saturday and Sunday.',
      reasonStat: `${Math.round(weekendShare * 100)}% of your workouts fell on weekends.`,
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
  if (totalWorkouts < 20) {
    return {
      id: 'just_getting_started',
      title: 'Just Getting Started',
      description: 'You put workouts on the board and built a foothold.',
      reasonStat: `${totalWorkouts} workout${totalWorkouts === 1 ? '' : 's'} logged this year.`,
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

  return {
    nextYear,
    basePercent: pKeep,
    customOnly: false,
    existingNextYearGoal,
    options: [
      {
        id: 'keep_pace',
        label: 'I like where I am',
        percent: pKeep,
        targetDays: computeWorkoutsTarget({ type: 'percent', value: pKeep }, nextYear, nextYearDays),
      },
      {
        id: 'up_5',
        label: "Let's kick it up a notch",
        percent: pUp5,
        targetDays: computeWorkoutsTarget({ type: 'percent', value: pUp5 }, nextYear, nextYearDays),
      },
      {
        id: 'up_10',
        label: "Let's kill it",
        percent: pUp10,
        targetDays: computeWorkoutsTarget({ type: 'percent', value: pUp10 }, nextYear, nextYearDays),
      },
    ],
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
    for (const l of memberAllLogs) {
      if (l.loggedSameDay) sameDayDateSet.add(l.logDate);
    }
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

      if (
        (memberPlanMap.size > 0 || memberRoutineEntries.length > 0) &&
        resolvePlanForDate(d, memberPlanMap, memberRoutineEntries).text !== null
      ) {
        plannedDays += 1;
        if (isWorkedOut) plannedKeptDays += 1;
      }

      const weekKey = getWeekSunday(d);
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
    const hasTwoTrackedWeeks = weeklyValues.length >= 2;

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
    let lastComebackEnd = '';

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

      if (breakDays > longestBreakDays) {
        longestBreakDays = breakDays;
        bestComebackWorkouts = windowCount;
      } else if (breakDays === longestBreakDays && windowCount > bestComebackWorkouts) {
        bestComebackWorkouts = windowCount;
      }

      if (breakDays >= 7 && windowCount >= 5 && nextW > lastComebackEnd) {
        comebacks7Plus5In14 += 1;
        lastComebackEnd = windowEnd;
      }
    }

    const weekendShare = totalWorkouts > 0 ? weekendWorkouts / totalWorkouts : 0;
    const h1Pct = h1Days > 0 ? h1Workouts / h1Days : null;
    const h2Pct = h2Days > 0 ? h2Workouts / h2Days : null;
    const h1ToH2Delta =
      h1Pct !== null && h2Pct !== null ? h2Pct - h1Pct : null;

    const personality = determinePersonality({
      totalWorkouts,
      weekendShare,
      weeklyStdDev,
      hasTwoTrackedWeeks,
      streak4PlusWorkouts,
      comebacks7Plus5In14,
    });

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
      streak4PlusWorkouts,
      comebacks7Plus5In14,
      longestBreakDays,
      bestComebackWorkouts,
      h1Pct,
      h2Pct,
      h1ToH2Delta,
      personality,
      goalSummary,
      soloMissions: 0,
      bestie: null,
      bestiePickedCount: 0,
      sameDayLogs: sameDayDateSet.size,
      plannedDays,
      plannedKeptDays,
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

  // Bestie computation for every member with >= 20 workouts
  const bestieCandidates = Array.from(metricsMap.values()).filter(
    (m) => m.totalWorkouts >= 20
  );
  const rawBestieChoices = new Map<
    string,
    { targetId: string; matchType: 'schedule' | 'total'; sharedWorkoutDays: number }
  >();

  if (bestieCandidates.length >= 2) {
    for (const a of bestieCandidates) {
      let bestPhi = -Infinity;
      let bestPhiPartner: InternalMemberMetrics | null = null;
      let bestPhiSharedWorkouts = 0;

      let closestPctDiff = Infinity;
      let closestPctPartner: InternalMemberMetrics | null = null;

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
        }
      }

      if (bestPhiPartner && bestPhi >= 0.1) {
        rawBestieChoices.set(a.memberId, {
          targetId: bestPhiPartner.memberId,
          matchType: 'schedule',
          sharedWorkoutDays: bestPhiSharedWorkouts,
        });
      } else if (closestPctPartner) {
        rawBestieChoices.set(a.memberId, {
          targetId: closestPctPartner.memberId,
          matchType: 'total',
          sharedWorkoutDays: 0,
        });
      }
    }

    for (const [pickerId, choice] of rawBestieChoices.entries()) {
      const a = metricsMap.get(pickerId);
      const b = metricsMap.get(choice.targetId);
      if (!a || !b) continue;
      b.bestiePickedCount += 1;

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

  // Awards allocation across active members
  const awardsByMember = new Map<string, WrappedAward>();
  const allActive = Array.from(metricsMap.values());

  // Step 1: Special Guest Appearance (1-19 workouts; allowed for multiple members)
  for (const m of allActive) {
    if (m.totalWorkouts >= 1 && m.totalWorkouts <= 19) {
      awardsByMember.set(m.memberId, {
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

  const pickCategoryWinner = ({
    candidates,
    getScore,
    higherIsBetter = true,
    passesMinimum,
    tieBreakScore,
  }: {
    candidates: InternalMemberMetrics[];
    getScore: (m: InternalMemberMetrics) => number;
    higherIsBetter?: boolean;
    passesMinimum: (m: InternalMemberMetrics, score: number) => boolean;
    tieBreakScore?: (m: InternalMemberMetrics) => number;
  }): InternalMemberMetrics | null => {
    if (candidates.length === 0) return null;
    let bestScore = higherIsBetter ? -Infinity : Infinity;
    for (const c of candidates) {
      const s = getScore(c);
      if (higherIsBetter ? s > bestScore : s < bestScore) {
        bestScore = s;
      }
    }
    const EPS = 1e-9;
    let leaders = candidates.filter(
      (c) => Math.abs(getScore(c) - bestScore) <= EPS
    );
    if (leaders.length === 0 || !passesMinimum(leaders[0], bestScore)) {
      return null;
    }
    if (tieBreakScore && leaders.length > 1) {
      let bestTie = -Infinity;
      for (const l of leaders) {
        const ts = tieBreakScore(l);
        if (ts > bestTie) bestTie = ts;
      }
      leaders = leaders.filter((l) => Math.abs(tieBreakScore(l) - bestTie) <= EPS);
    }
    const unassignedLeaders = leaders.filter((c) => !awardsByMember.has(c.memberId));
    if (unassignedLeaders.length === 0) {
      return null;
    }
    unassignedLeaders.sort((a, b) => {
      if (Math.abs(a.workoutPctExact - b.workoutPctExact) > EPS) {
        return a.workoutPctExact - b.workoutPctExact;
      }
      return a.memberName.localeCompare(b.memberName);
    });
    return unassignedLeaders[0];
  };

  // Step 2 & 3: Primary awards in spec order
  const primaryPool = allActive.filter((m) => m.totalWorkouts >= 20);

  // 1. Most Ripped
  {
    const winner = pickCategoryWinner({
      candidates: primaryPool,
      getScore: (m) => m.workoutPctExact,
      passesMinimum: () => true,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'most_ripped',
        title: 'Most Ripped',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Worked out ${winner.workoutPctRounded}% of active days (${winner.totalWorkouts} days), topping the group.`,
        isBackup: false,
      });
    }
  }

  // 2. Most Consistent
  {
    const winner = pickCategoryWinner({
      candidates: primaryPool,
      getScore: (m) => m.weeklyStdDev,
      higherIsBetter: false,
      passesMinimum: (_m, s) => s <= 1.5,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'most_consistent',
        title: 'Most Consistent',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Held weekly variation to just ${winner.weeklyStdDev.toFixed(
          2
        )} workouts, steadier than anyone else.`,
        isBackup: false,
      });
    }
  }

  // 3. Best Comeback
  {
    const comebackPool = primaryPool.filter((m) => m.longestBreakDays >= 10);
    const winner = pickCategoryWinner({
      candidates: comebackPool,
      getScore: (m) => m.bestComebackWorkouts,
      passesMinimum: (m, s) => m.longestBreakDays >= 10 && s >= 5,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'best_comeback',
        title: 'Best Comeback',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Came back from a ${winner.longestBreakDays}-day break with ${winner.bestComebackWorkouts} workouts in two weeks.`,
        isBackup: false,
      });
    }
  }

  // 4. Solo Adventurer
  {
    const winner = pickCategoryWinner({
      candidates: primaryPool,
      getScore: (m) => m.soloMissions,
      passesMinimum: (_m, s) => s >= 5,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'solo_adventurer',
        title: 'Solo Adventurer',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Logged ${winner.soloMissions} solo workout days when nobody else trained.`,
        isBackup: false,
      });
    }
  }

  // 5. Goal Crusher
  {
    const goalPool = primaryPool.filter(
      (m) => m.goalSummary !== null && m.goalSummary.finalGoalTarget > 0
    );
    const winner = pickCategoryWinner({
      candidates: goalPool,
      getScore: (m) => m.goalSummary!.goalRatio,
      passesMinimum: (_m, s) => s >= 1.1,
    });
    if (winner && winner.goalSummary) {
      awardsByMember.set(winner.memberId, {
        id: 'goal_crusher',
        title: 'Goal Crusher',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Hit ${Math.round(
          winner.goalSummary.goalRatio * 100
        )}% of their goal, surpassing their target by the widest margin.`,
        isBackup: false,
      });
    }
  }

  // 6. Track Star (longest uninterrupted on-track goal streak)
  {
    const trackPool = primaryPool.filter(
      (m) => m.goalSummary !== null && m.goalSummary.finalGoalTarget > 0
    );
    const winner = pickCategoryWinner({
      candidates: trackPool,
      getScore: (m) => m.goalSummary!.longestOnTrackRun,
      passesMinimum: (_m, s) => s >= 14,
    });
    if (winner && winner.goalSummary) {
      const streak = winner.goalSummary.longestOnTrackRun;
      awardsByMember.set(winner.memberId, {
        id: 'track_star',
        title: 'Track Star',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Held an on-track goal streak for ${streak} consecutive days, the group's longest run.`,
        isBackup: false,
      });
    }
  }

  // 7. On the Rise
  {
    const risePool = primaryPool.filter((m) => m.h1ToH2Delta !== null);
    const winner = pickCategoryWinner({
      candidates: risePool,
      getScore: (m) => m.h1ToH2Delta!,
      passesMinimum: (_m, s) => s >= 0.1,
    });
    if (winner && winner.h1ToH2Delta !== null) {
      awardsByMember.set(winner.memberId, {
        id: 'on_the_rise',
        title: 'On the Rise',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Jumped +${Math.round(
          winner.h1ToH2Delta * 100
        )} percentage points from the first half of the year to the second.`,
        isBackup: false,
      });
    }
  }

  // 7. Weekend Champion
  {
    const winner = pickCategoryWinner({
      candidates: primaryPool,
      getScore: (m) => m.weekendShare,
      passesMinimum: (_m, s) => s >= 0.4,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'weekend_champion',
        title: 'Weekend Champion',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Put ${Math.round(
          winner.weekendShare * 100
        )}% of their workouts on Saturdays and Sundays (${winner.weekendWorkouts} weekend sessions).`,
        isBackup: false,
      });
    }
  }

  // 8. Favorite Bestie
  {
    const winner = pickCategoryWinner({
      candidates: primaryPool,
      getScore: (m) => m.bestiePickedCount,
      passesMinimum: (_m, s) => s >= 3,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'favorite_bestie',
        title: 'Favorite Bestie',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Matched as workout bestie by ${winner.bestiePickedCount} group members.`,
        isBackup: false,
      });
    }
  }

  // 9. Master Plan Keeper
  {
    const planPool = primaryPool.filter(
      (m) => m.plannedDays >= 20 && m.planFollowThroughRate !== null
    );
    const winner = pickCategoryWinner({
      candidates: planPool,
      getScore: (m) => m.planFollowThroughRate!,
      passesMinimum: (_m, s) => s >= 0.7,
      tieBreakScore: (m) => m.plannedKeptDays,
    });
    if (winner && winner.planFollowThroughRate !== null) {
      awardsByMember.set(winner.memberId, {
        id: 'master_plan_keeper',
        title: 'Master Plan Keeper',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Worked out on ${Math.round(
          winner.planFollowThroughRate * 100
        )}% of planned days (${winner.plannedKeptDays} of ${winner.plannedDays}).`,
        isBackup: false,
      });
    }
  }

  // 10. Real-Time Regular (most timely same-day logs)
  {
    const winner = pickCategoryWinner({
      candidates: primaryPool,
      getScore: (m) => m.sameDayLogs,
      passesMinimum: (_m, s) => s >= 10,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'real_time_regular',
        title: 'Real-Time Regular',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Logged ${winner.sameDayLogs} days on the very day they happened.`,
        isBackup: false,
      });
    }
  }

  // 11. Goal Shapeshifter
  {
    const winner = pickCategoryWinner({
      candidates: primaryPool,
      getScore: (m) => m.collapsedGoalChanges,
      passesMinimum: (_m, s) => s >= 3,
    });
    if (winner) {
      awardsByMember.set(winner.memberId, {
        id: 'goal_shapeshifter',
        title: 'Goal Shapeshifter',
        memberId: winner.memberId,
        memberName: winner.memberName,
        reason: `Recalibrated their goal ${winner.collapsedGoalChanges} times over the year.`,
        isBackup: false,
      });
    }
  }

  // Step 4: Personal backup awards for anyone remaining (ensuring unique titles across group)
  const usedBackupTitles = new Set(
    Array.from(awardsByMember.values()).map((a) => a.title)
  );
  const assignBackupAward = (m: InternalMemberMetrics): WrappedAward => {
    // Try weekdays ordered by workout % (using tracked weekdays for this member)
    const dowBuckets = new Map<number, { worked: number; total: number }>();
    const startTrack = m.firstLogDate ?? yearStart;
    for (const d of allDates) {
      if (d < startTrack || m.excludedPausedSet.has(d)) continue;
      const dow = new Date(utcMs(d)).getUTCDay();
      const entry = dowBuckets.get(dow) ?? { worked: 0, total: 0 };
      entry.total += 1;
      if (m.workedOutSet.has(d)) entry.worked += 1;
      dowBuckets.set(dow, entry);
    }
    const rankedWeekdays = Array.from(dowBuckets.entries())
      .filter(([, v]) => v.total > 0)
      .map(([dow, v]) => ({
        name: WEEKDAY_NAMES[dow],
        pct: Math.round((v.worked / v.total) * 100),
        rate: v.worked / v.total,
      }))
      .sort((a, b) => b.rate - a.rate);

    for (const wd of rankedWeekdays) {
      const candidate = `${wd.name} Specialist`;
      if (!usedBackupTitles.has(candidate)) {
        usedBackupTitles.add(candidate);
        return {
          id: 'weekday_specialist',
          title: candidate,
          memberId: m.memberId,
          memberName: m.memberName,
          reason: `Showed up ${wd.pct}% of ${wd.name}s, a standout day in their routine.`,
          isBackup: true,
        };
      }
    }

    // Try months ordered by workout days
    const monthBuckets = new Array<number>(12).fill(0);
    for (const d of m.workedOutDatesSorted) {
      monthBuckets[parseDateParts(d).month - 1] += 1;
    }
    const rankedMonths = monthBuckets
      .map((count, idx) => ({ name: MONTH_NAMES[idx], count }))
      .filter((_, idx) => idx <= endMonthIndex)
      .sort((a, b) => b.count - a.count);

    for (const mo of rankedMonths) {
      const candidate = `${mo.name} MVP`;
      if (!usedBackupTitles.has(candidate)) {
        usedBackupTitles.add(candidate);
        return {
          id: 'month_mvp',
          title: candidate,
          memberId: m.memberId,
          memberName: m.memberName,
          reason: `Logged ${mo.count} workouts in ${mo.name}.`,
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
    if (awardsByMember.has(m.memberId)) continue;
    awardsByMember.set(m.memberId, assignBackupAward(m));
  }

  const groupAwards = allActive
    .map((m) => awardsByMember.get(m.memberId))
    .filter((a): a is WrappedAward => Boolean(a))
    .sort((a, b) => {
      if (a.memberId === signedInMemberId) return -1;
      if (b.memberId === signedInMemberId) return 1;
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
      const award = awardsByMember.get(m.memberId);
      return {
        memberId: m.memberId,
        memberName: m.memberName,
        firstLogDate: m.firstLogDate,
        totalWorkouts: m.totalWorkouts,
        nonPausedDays: m.nonPausedDays,
        workoutPct: m.workoutPctRounded,
        avgPerWeek: Math.round(m.avgPerWeek * 10) / 10,
        weekendShare: Math.round(m.weekendShare * 100),
        weeklyStdDev: Math.round(m.weeklyStdDev * 100) / 100,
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
        plannedDays: m.plannedDays,
        plannedKeptDays: m.plannedKeptDays,
        planFollowThroughPct:
          m.planFollowThroughRate !== null
            ? Math.round(m.planFollowThroughRate * 100)
            : null,
        collapsedGoalChanges: m.collapsedGoalChanges,
        personalityTitle: m.personality.title,
        awardTitle: award?.title ?? '—',
        awardReason: award?.reason ?? '',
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
    combinedYearsEquivalent: (combinedWorkouts / 365).toFixed(1),
    soloEntries,
    groupAwards,
    myAward: awardsByMember.get(signedInMemberId) ?? null,
    yearDots,
    diagnostics,
  };
}
