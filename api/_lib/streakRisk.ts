export type GoalType = 'days' | 'percent';

export interface StreakGoal {
  type: GoalType;
  value: number;
}

export interface StreakGoalHistoryEntry {
  oldGoal: StreakGoal | null;
  newGoal: StreakGoal;
  changedAt: string;
  effectiveDate: string;
}

export interface StreakPauseRange {
  startDate: string;
  endDate: string | null;
}

export interface MorningStreakRiskResult {
  atRisk: boolean;
  currentStreakDays: number;
}

const MIN_STREAK_COUNTED_DAYS = 7;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function parseIsoDateUtc(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map((v) => parseInt(v, 10));
  return Date.UTC(y, m - 1, d);
}

function formatUtcDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysInYear(year: number): number {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

function collapseGoalHistoryWithin24h(
  entries: ReadonlyArray<StreakGoalHistoryEntry>
): StreakGoalHistoryEntry[] {
  if (entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => a.changedAt.localeCompare(b.changedAt));

  const clusters: StreakGoalHistoryEntry[][] = [];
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

  const collapsed: StreakGoalHistoryEntry[] = [];
  for (const cluster of clusters) {
    const first = cluster[0];
    const last = cluster[cluster.length - 1];
    collapsed.push({
      ...last,
      oldGoal: first.oldGoal,
    });
  }
  return collapsed;
}

function buildGoalTimeline(
  goalHistory: ReadonlyArray<StreakGoalHistoryEntry>,
  year: number,
  maxDate: string
): StreakGoalHistoryEntry[] {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const clamp = (d: string) => (d < yearStart ? yearStart : d > yearEnd ? yearEnd : d);

  const normalized = collapseGoalHistoryWithin24h(goalHistory)
    .map((entry) => ({
      ...entry,
      effectiveDate: clamp(entry.effectiveDate),
    }))
    .filter((entry) => entry.effectiveDate <= maxDate)
    .sort((a, b) => a.changedAt.localeCompare(b.changedAt));

  const byDate = new Map<string, StreakGoalHistoryEntry>();
  for (const entry of normalized) {
    byDate.set(entry.effectiveDate, entry);
  }

  return Array.from(byDate.values()).sort((a, b) =>
    a.effectiveDate.localeCompare(b.effectiveDate)
  );
}

/**
 * Determines whether an opted-in member who has NOT logged yet today currently
 * holds an active on-track streak (through yesterday) that would flip to behind
 * if they do not work out today. Matches `computeMemberStatusHistory` 1:1.
 */
export function evaluateMorningStreakRisk({
  memberToday,
  workedOutDates,
  goalHistory,
  pauses,
}: {
  memberToday: string;
  workedOutDates: ReadonlyArray<string>;
  goalHistory: ReadonlyArray<StreakGoalHistoryEntry>;
  pauses: ReadonlyArray<StreakPauseRange>;
}): MorningStreakRiskResult {
  const year = parseInt(memberToday.slice(0, 4), 10);
  if (!Number.isFinite(year)) {
    return { atRisk: false, currentStreakDays: 0 };
  }

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  if (memberToday < yearStart || memberToday > yearEnd) {
    return { atRisk: false, currentStreakDays: 0 };
  }

  const workedOutSet = new Set(
    workedOutDates.filter((d) => d >= yearStart && d < memberToday)
  );
  if (workedOutDates.includes(memberToday)) {
    return { atRisk: false, currentStreakDays: 0 };
  }

  // Build excluded paused dates through memberToday (unlogged today cannot be worked_out)
  const pausedSet = new Set<string>();
  const todayUtc = parseIsoDateUtc(memberToday);
  const yearStartUtc = parseIsoDateUtc(yearStart);
  for (const p of pauses) {
    const startStr = p.startDate < yearStart ? yearStart : p.startDate;
    const rawEnd = p.endDate === null || p.endDate > memberToday ? memberToday : p.endDate;
    const endStr = rawEnd > yearEnd ? yearEnd : rawEnd;
    if (startStr > endStr) continue;
    let cur = Math.max(yearStartUtc, parseIsoDateUtc(startStr));
    const end = Math.min(todayUtc, parseIsoDateUtc(endStr));
    while (cur <= end) {
      pausedSet.add(formatUtcDate(cur));
      cur += 86400000;
    }
  }

  if (pausedSet.has(memberToday)) {
    return { atRisk: false, currentStreakDays: 0 };
  }

  const timeline = buildGoalTimeline(goalHistory, year, memberToday);
  if (timeline.length === 0) {
    return { atRisk: false, currentStreakDays: 0 };
  }

  const yesterdayUtc = todayUtc - 86400000;
  if (yesterdayUtc < yearStartUtc) {
    return { atRisk: false, currentStreakDays: 0 };
  }
  const yesterdayStr = formatUtcDate(yesterdayUtc);
  const evalStartDate = timeline[0].effectiveDate;
  if (evalStartDate > yesterdayStr) {
    return { atRisk: false, currentStreakDays: 0 };
  }

  const D = daysInYear(year);
  let curUtc = yearStartUtc;
  let calendarDays = 0;
  let pausedSoFar = 0;
  let workoutsSoFar = 0;
  let goalIdx = 0;

  let evaluatedCount = 0;
  let state: 'on_track' | 'behind' | null = null;
  let runStartIndex = 0;
  let waitingDaysCount = 0;
  let currentGoal = timeline[0].newGoal;

  while (curUtc <= yesterdayUtc) {
    const dateStr = formatUtcDate(curUtc);
    calendarDays += 1;

    if (pausedSet.has(dateStr) && !workedOutSet.has(dateStr)) {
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
        const surplus = workoutsSoFar * den - activeGoal.value * counted;
        const nextState: 'on_track' | 'behind' = surplus >= 0 ? 'on_track' : 'behind';

        if (state === null || nextState !== state) {
          state = nextState;
          runStartIndex = evaluatedCount;
        }
        evaluatedCount += 1;
        currentGoal = activeGoal;
      }
    }

    curUtc += 86400000;
  }

  if (state !== 'on_track' || evaluatedCount === 0) {
    return { atRisk: false, currentStreakDays: 0 };
  }

  const runDays =
    runStartIndex === 0 ? evaluatedCount + waitingDaysCount : evaluatedCount - runStartIndex;

  // If yearly target is already met, resting today keeps the goal met
  let excludedPausedTotal = 0;
  for (const d of pausedSet) {
    if (!workedOutSet.has(d)) {
      excludedPausedTotal += 1;
    }
  }
  const effectiveTotalDays = Math.max(0, D - excludedPausedTotal);
  const currentDen = currentGoal.type === 'days' ? D : 100;
  const workoutsGoal =
    effectiveTotalDays > 0 && currentGoal.value > 0
      ? Math.floor((effectiveTotalDays * currentGoal.value + currentDen - 1) / currentDen)
      : 0;
  if (workoutsSoFar > 0 && effectiveTotalDays > 0 && workoutsSoFar >= workoutsGoal) {
    return { atRisk: false, currentStreakDays: runDays };
  }

  // Advance timeline to memberToday to evaluate resting today
  while (
    goalIdx + 1 < timeline.length &&
    timeline[goalIdx + 1].effectiveDate <= memberToday
  ) {
    goalIdx += 1;
  }
  const todayGoal = timeline[goalIdx].newGoal;
  const todayDen = todayGoal.type === 'days' ? D : 100;
  const countedToday = calendarDays - pausedSoFar + 1;
  const surplusAfterRest = workoutsSoFar * todayDen - todayGoal.value * countedToday;

  return {
    atRisk: surplusAfterRest < 0,
    currentStreakDays: runDays,
  };
}
