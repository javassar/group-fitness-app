import type {
  DayStatus,
  Goal,
  GoalHistoryEntry,
  GroupStatsRow,
  MemberPause,
  MemberWorkedOutDate,
} from '../data/types';
import { daysInYear, parseDateParts } from './dates';
import { computeWorkoutsTarget, isGoalMet } from './goals';
import { computeMemberYearAccounting } from './pauses';

export { isGoalMet };

export type TrackingState = 'on_track' | 'behind';

export interface DailyGapEntry {
  date: string;
  gap: number;
  counted: number;
  workouts: number;
  goal: Goal;
}

export const MIN_STREAK_COUNTED_DAYS = 7;

export interface MemberStatusHistory {
  state: TrackingState;
  runDays: number;
  longestOnTrackRun: number;
  durationText: string;
  gaps: DailyGapEntry[];
  lastEvaluatedDate: string;
  currentGoal: Goal;
}

export interface GoalDirectionCounts {
  raised: number;
  lowered: number;
}

export interface ComputeMemberStatusHistoryParams {
  year: number;
  memberId: string;
  memberToday: string;
  todayStatus: DayStatus | null;
  workedOutDates: Iterable<string>;
  goalHistory: GoalHistoryEntry[];
  memberPauses?: MemberPause[];
}

export interface ComputeStatusHistoryParams {
  year: number;
  rows: GroupStatsRow[];
  workedOutDates: MemberWorkedOutDate[];
  goalHistory: GoalHistoryEntry[];
  memberPauses?: MemberPause[];
}

export function formatDurationText(runDays: number): string {
  if (runDays <= 13) {
    return `${runDays} ${runDays === 1 ? 'day' : 'days'}`;
  }
  if (runDays <= 59) {
    return `${Math.floor(runDays / 7)} weeks`;
  }
  return `${Math.floor(runDays / 30)} months`;
}

export function formatCompactDurationText(runDays: number): string {
  if (runDays <= 13) {
    return `${runDays} ${runDays === 1 ? 'day' : 'days'}`;
  }
  if (runDays <= 59) {
    const weeks = Math.floor(runDays / 7);
    return `${weeks} ${weeks === 1 ? 'wk' : 'wks'}`;
  }
  const months = Math.floor(runDays / 30);
  return `${months} ${months === 1 ? 'mo' : 'mos'}`;
}

function clampDateToYear(dateStr: string, yearStart: string, yearEnd: string): string {
  if (dateStr < yearStart) return yearStart;
  if (dateStr > yearEnd) return yearEnd;
  return dateStr;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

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

function buildEffectiveGoalTimeline(
  entries: GoalHistoryEntry[],
  year: number
): GoalHistoryEntry[] {
  if (entries.length === 0) return [];

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  // Clamp each entry's effectiveDate to its own year so a timezone shift near Jan 1 cannot push it out of the year
  const clamped = entries.map((entry) => ({
    ...entry,
    effectiveDate: clampDateToYear(entry.effectiveDate, yearStart, yearEnd),
  }));

  // Sort chronologically by write timestamp so a westward timezone switch can never
  // leave an earlier discarded goal ahead of a newer goal.
  const sorted = clamped.sort((a, b) => {
    const byTime = a.changedAt.localeCompare(b.changedAt);
    if (byTime !== 0) return byTime;
    return a.effectiveDate.localeCompare(b.effectiveDate);
  });

  // Later writes replace same-day (or any out-of-order later-effectiveDate) entries.
  const timeline: GoalHistoryEntry[] = [];
  for (const entry of sorted) {
    while (
      timeline.length > 0 &&
      timeline[timeline.length - 1].effectiveDate >= entry.effectiveDate
    ) {
      timeline.pop();
    }
    timeline.push(entry);
  }
  return timeline;
}

function formatUtcDate(utcMs: number): string {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeMemberStatusHistory({
  year,
  memberId,
  memberToday,
  todayStatus,
  workedOutDates,
  goalHistory,
  memberPauses = [],
}: ComputeMemberStatusHistoryParams): MemberStatusHistory | null {
  const memberEntries = goalHistory.filter((entry) => entry.memberId === memberId);
  const timeline = buildEffectiveGoalTimeline(memberEntries, year);
  if (timeline.length === 0) {
    return null;
  }

  const accounting = computeMemberYearAccounting({
    year,
    memberId,
    memberToday,
    todayStatus,
    workedOutDates,
    memberPauses,
  });

  const lastCompletedDay = accounting.lastCompletedDay;
  if (lastCompletedDay === null) {
    return null;
  }

  const yearStart = `${year}-01-01`;
  const evalStartDate = timeline[0].effectiveDate;
  if (evalStartDate > lastCompletedDay) {
    return null;
  }

  const excludedPausedSet = new Set(accounting.excludedPausedDates);
  const workedOutSet =
    workedOutDates instanceof Set ? workedOutDates : new Set(workedOutDates);

  const D = daysInYear(year);
  const startParts = parseDateParts(yearStart);
  const endParts = parseDateParts(lastCompletedDay);
  let curUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  const endUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day);

  let calendarDays = 0;
  let pausedSoFar = 0;
  let workoutsSoFar = 0;
  let goalIdx = 0;

  const gaps: DailyGapEntry[] = [];
  let state: TrackingState | null = null;
  let runStartIndex = 0;
  let waitingDaysCount = 0;
  let currentOnTrackRun = 0;
  let longestOnTrackRun = 0;

  while (curUtc <= endUtc) {
    const dateStr = formatUtcDate(curUtc);
    calendarDays += 1;

    if (excludedPausedSet.has(dateStr)) {
      pausedSoFar += 1;
    }
    if (workedOutSet.has(dateStr)) {
      workoutsSoFar += 1;
    }

    while (
      goalIdx + 1 < timeline.length &&
      timeline[goalIdx + 1].effectiveDate <= dateStr
    ) {
      goalIdx += 1;
    }

    if (dateStr >= evalStartDate) {
      const counted = calendarDays - pausedSoFar;
      if (counted > 0 && counted < MIN_STREAK_COUNTED_DAYS) {
        waitingDaysCount += 1;
      } else if (counted >= MIN_STREAK_COUNTED_DAYS) {
        const activeGoal = timeline[goalIdx].newGoal;
        const den = activeGoal.type === 'days' ? D : 100;
        // Compute integer surplus first so exact boundary checks avoid float drift
        const surplus = workoutsSoFar * den - activeGoal.value * counted;
        const gap = surplus / den;
        const nextState: TrackingState = surplus >= 0 ? 'on_track' : 'behind';

        const entryIndex = gaps.length;
        gaps.push({
          date: dateStr,
          gap,
          counted,
          workouts: workoutsSoFar,
          goal: activeGoal,
        });

        if (state === null) {
          state = nextState;
          runStartIndex = entryIndex;
          currentOnTrackRun = nextState === 'on_track' ? 1 + waitingDaysCount : 0;
        } else {
          if (nextState === 'on_track') {
            currentOnTrackRun += 1;
          } else {
            currentOnTrackRun = 0;
          }
          if (nextState !== state) {
            state = nextState;
            runStartIndex = entryIndex;
          }
        }

        if (currentOnTrackRun > longestOnTrackRun) {
          longestOnTrackRun = currentOnTrackRun;
        }
      }
    }

    curUtc += 86400000;
  }

  if (state === null || gaps.length === 0) {
    return null;
  }

  const runDays =
    state === 'on_track' && runStartIndex === 0
      ? gaps.length + waitingDaysCount
      : gaps.length - runStartIndex;
  const lastEntry = gaps[gaps.length - 1];

  return {
    state,
    runDays,
    longestOnTrackRun,
    durationText: formatDurationText(runDays),
    gaps,
    lastEvaluatedDate: lastEntry.date,
    currentGoal: lastEntry.goal,
  };
}

export function computeStatusHistory({
  year,
  rows,
  workedOutDates,
  goalHistory,
  memberPauses = [],
}: ComputeStatusHistoryParams): Map<string, MemberStatusHistory> {
  const workedOutByMember = new Map<string, Set<string>>();
  for (const item of workedOutDates) {
    let set = workedOutByMember.get(item.memberId);
    if (!set) {
      set = new Set<string>();
      workedOutByMember.set(item.memberId, set);
    }
    set.add(item.logDate);
  }

  const historyByMember = new Map<string, GoalHistoryEntry[]>();
  for (const entry of goalHistory) {
    let list = historyByMember.get(entry.memberId);
    if (!list) {
      list = [];
      historyByMember.set(entry.memberId, list);
    }
    list.push(entry);
  }

  const result = new Map<string, MemberStatusHistory>();
  for (const row of rows) {
    const status = computeMemberStatusHistory({
      year,
      memberId: row.memberId,
      memberToday: row.memberToday,
      todayStatus: row.todayStatus,
      workedOutDates: workedOutByMember.get(row.memberId) ?? [],
      goalHistory: historyByMember.get(row.memberId) ?? [],
      memberPauses,
    });
    if (status) {
      result.set(row.memberId, status);
    }
  }

  return result;
}

export function countGoalDirections(
  changes: ReadonlyArray<{ oldGoal: Goal | null; newGoal: Goal }>,
  year: number
): GoalDirectionCounts {
  let raised = 0;
  let lowered = 0;
  const fullYearDays = daysInYear(year);

  for (const change of changes) {
    if (change.oldGoal === null) continue;
    const oldTarget = computeWorkoutsTarget(change.oldGoal, year, fullYearDays);
    const newTarget = computeWorkoutsTarget(change.newGoal, year, fullYearDays);
    if (newTarget > oldTarget) {
      raised += 1;
    } else if (newTarget < oldTarget) {
      lowered += 1;
    }
  }

  return { raised, lowered };
}

export function formatGoalDirectionText({ raised, lowered }: GoalDirectionCounts): string | null {
  if (raised === 0 && lowered === 0) {
    return null;
  }

  const parts: string[] = [];
  if (raised > 0) {
    parts.push(`raised ${raised} ${raised === 1 ? 'time' : 'times'}`);
  }
  if (lowered > 0) {
    parts.push(`lowered ${lowered} ${lowered === 1 ? 'time' : 'times'}`);
  }
  return `(${parts.join(', ')})`;
}
