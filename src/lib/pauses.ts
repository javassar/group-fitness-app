import type { DayStatus, MemberPause } from '../data/types';
import {
  dayOfYear,
  daysInYear,
  getDateRangeDescending,
  getUnloggedDates,
  getYesterday,
} from './dates';

export interface MemberPauseSummary {
  isPaused: boolean;
  pausedAt: string | null;
  pausedDates: string[];
  pausedDaysCount: number;
  pausedDaysElapsed: number;
}

export interface MemberYearAccounting {
  lastCompletedDay: string | null;
  isPaused: boolean;
  pausedAt: string | null;
  rawPausedDates: string[];
  excludedPausedDates: string[];
  excludedPausedDaysCount: number;
  excludedPausedDaysElapsed: number;
  daysCounted: number;
  workoutDays: number;
  effectiveTotalDays: number;
}

export interface ComputeMemberYearAccountingParams {
  year: number;
  memberId: string;
  memberToday: string;
  todayStatus: DayStatus | null;
  workedOutDates: Iterable<string>;
  memberPauses?: MemberPause[];
}

/**
 * Returns the last completed calendar date in `year` for a member, or null if
 * no day in `year` has completed yet.
 */
export function getLastCompletedDay(
  year: number,
  memberToday: string,
  todayStatus: DayStatus | null
): string | null {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  if (memberToday < yearStart) {
    return null;
  }
  if (memberToday > yearEnd) {
    return yearEnd;
  }

  const candidate = todayStatus !== null ? memberToday : getYesterday(memberToday);
  return candidate < yearStart ? null : candidate;
}

/**
 * Enumerates all dates between startStr and endStr inclusive in YYYY-MM-DD format using UTC.
 */
export function enumerateDateRange(startStr: string, endStr: string): string[] {
  if (startStr > endStr) return [];
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  let cur = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  const dates: string[] = [];

  while (cur <= endUtc) {
    const d = new Date(cur);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${day}`);
    cur += 86400000;
  }

  return dates;
}

/**
 * Computes the pause state and paused dates for a member in a given year.
 */
export function computeMemberPauseSummary(
  memberId: string,
  allPauses: MemberPause[],
  year: number,
  todayDateStr: string
): MemberPauseSummary {
  const memberPauses = allPauses.filter(
    (p) => p.memberId === memberId && p.year === year
  );

  const activePause = memberPauses.find((p) => p.endDate === null);
  const isPaused = Boolean(activePause);
  const pausedAt = activePause ? activePause.startDate : null;

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  const pausedDateSet = new Set<string>();

  for (const p of memberPauses) {
    const effectiveStart = p.startDate < yearStart ? yearStart : p.startDate;
    const effectiveEnd = p.endDate ? p.endDate : todayDateStr;
    const clampedEnd =
      effectiveEnd > yearEnd
        ? yearEnd
        : effectiveEnd > todayDateStr
        ? todayDateStr
        : effectiveEnd;

    if (effectiveStart <= clampedEnd) {
      const dates = enumerateDateRange(effectiveStart, clampedEnd);
      for (const d of dates) {
        pausedDateSet.add(d);
      }
    }
  }

  const pausedDates = Array.from(pausedDateSet).sort();
  const pausedDaysCount = pausedDates.length;
  const pausedDaysElapsed = pausedDates.filter((d) => d <= todayDateStr).length;

  return {
    isPaused,
    pausedAt,
    pausedDates,
    pausedDaysCount,
    pausedDaysElapsed,
  };
}

/**
 * Single shared accounting helper for a member's year:
 * - lastCompletedDay: memberToday if todayStatus != null, else yesterday (clamped to year)
 * - excludedPausedDates: paused dates minus any date with a 'worked_out' log
 * - daysCounted: calendar days Jan 1..lastCompletedDay minus excludedPausedDates <= lastCompletedDay
 * - workoutDays: worked_out logs in Jan 1..lastCompletedDay
 * - effectiveTotalDays: daysInYear(year) minus all excludedPausedDates through memberToday
 */
export function computeMemberYearAccounting({
  year,
  memberId,
  memberToday,
  todayStatus,
  workedOutDates,
  memberPauses = [],
}: ComputeMemberYearAccountingParams): MemberYearAccounting {
  const lastCompletedDay = getLastCompletedDay(year, memberToday, todayStatus);
  const pauseSummary = computeMemberPauseSummary(
    memberId,
    memberPauses,
    year,
    memberToday
  );

  const yearStart = `${year}-01-01`;
  const completedWorkoutSet = new Set<string>();
  if (lastCompletedDay !== null) {
    for (const date of workedOutDates) {
      if (date >= yearStart && date <= lastCompletedDay) {
        completedWorkoutSet.add(date);
      }
    }
  }

  const excludedPausedDates = pauseSummary.pausedDates.filter(
    (d) => !completedWorkoutSet.has(d)
  );
  const excludedPausedDaysElapsed =
    lastCompletedDay === null
      ? 0
      : excludedPausedDates.filter((d) => d <= lastCompletedDay).length;

  const calendarDaysElapsed =
    lastCompletedDay === null ? 0 : dayOfYear(lastCompletedDay);
  const daysCounted = Math.max(0, calendarDaysElapsed - excludedPausedDaysElapsed);
  const workoutDays = completedWorkoutSet.size;
  const effectiveTotalDays = Math.max(
    0,
    daysInYear(year) - excludedPausedDates.length
  );

  return {
    lastCompletedDay,
    isPaused: pauseSummary.isPaused,
    pausedAt: pauseSummary.pausedAt,
    rawPausedDates: pauseSummary.pausedDates,
    excludedPausedDates,
    excludedPausedDaysCount: excludedPausedDates.length,
    excludedPausedDaysElapsed,
    daysCounted,
    workoutDays,
    effectiveTotalDays,
  };
}

/**
 * Shared helper for both the unlogged-days banner and History "Only unlogged" filter.
 * Returns unlogged past dates (Jan 1 through yesterday), excluding paused dates.
 */
export function getUnloggedPastDates(
  year: number,
  memberToday: string,
  loggedDates: Iterable<string>,
  memberId: string,
  memberPauses: MemberPause[] = []
): string[] {
  const loggedSet = loggedDates instanceof Set ? loggedDates : new Set(loggedDates);
  const rawUnlogged = getUnloggedDates(year, memberToday, loggedSet);
  const pauseSummary = computeMemberPauseSummary(
    memberId,
    memberPauses,
    year,
    memberToday
  );
  const pausedSet = new Set(pauseSummary.pausedDates);
  return rawUnlogged.filter((d) => !pausedSet.has(d));
}

/**
 * Returns editable unlogged past dates for History's "Only unlogged" filter
 * (`minDate` through yesterday, including Jan 1-7 prior-year grace days),
 * excluding any date that already has a log or is paused in either year.
 */
export function getHistoryUnloggedDates({
  year,
  memberToday,
  minDate,
  loggedDates,
  memberId,
  memberPauses = [],
  prevYearPauses = [],
}: {
  year: number;
  memberToday: string;
  minDate: string;
  loggedDates: Iterable<string>;
  memberId: string;
  memberPauses?: MemberPause[];
  prevYearPauses?: MemberPause[];
}): string[] {
  const yesterday = getYesterday(memberToday);
  if (minDate > yesterday) {
    return [];
  }

  const loggedSet = loggedDates instanceof Set ? loggedDates : new Set(loggedDates);
  const pauseSummary = computeMemberPauseSummary(
    memberId,
    memberPauses,
    year,
    memberToday
  );
  const pausedSet = new Set(pauseSummary.pausedDates);

  const prevYearEnd = `${year - 1}-12-31`;
  if (minDate <= prevYearEnd && prevYearPauses.length > 0) {
    const prevSummary = computeMemberPauseSummary(
      memberId,
      prevYearPauses,
      year - 1,
      prevYearEnd
    );
    for (const d of prevSummary.pausedDates) {
      pausedSet.add(d);
    }
  }

  return getDateRangeDescending(minDate, yesterday).filter(
    (d) => !loggedSet.has(d) && !pausedSet.has(d)
  );
}
