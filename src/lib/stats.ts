import type { GroupStatsRow } from '../data/types';
import { dayOfYear } from './dates';
import { getLastCompletedDay, type MemberYearAccounting } from './pauses';

export interface MemberStats {
  daysCounted: number;
  workoutDays: number;
  percent: number | null;
}

export function computeStats(
  year: number,
  row: GroupStatsRow,
  accountingOrPausedDays: Pick<MemberYearAccounting, 'daysCounted' | 'workoutDays'> | number = 0
): MemberStats {
  if (typeof accountingOrPausedDays === 'object' && accountingOrPausedDays !== null) {
    const daysCounted = Math.max(0, accountingOrPausedDays.daysCounted);
    const workoutDays = Math.max(0, accountingOrPausedDays.workoutDays);
    const percent =
      daysCounted === 0 ? null : Math.min(1, workoutDays / daysCounted);
    return {
      daysCounted,
      workoutDays,
      percent,
    };
  }

  const lastCompletedDay = getLastCompletedDay(
    year,
    row.memberToday,
    row.todayStatus
  );

  let daysCounted: number;
  let workoutDays: number;

  if (lastCompletedDay === null) {
    daysCounted = 0;
    workoutDays = 0;
  } else {
    daysCounted = dayOfYear(lastCompletedDay);
    const includeTodayWorkout =
      row.memberToday <= `${year}-12-31` && row.todayStatus === 'worked_out';
    workoutDays = row.workedOutBeforeToday + (includeTodayWorkout ? 1 : 0);
  }

  const activeDaysCounted = Math.max(0, daysCounted - accountingOrPausedDays);
  const percent =
    activeDaysCounted === 0
      ? null
      : Math.min(1, Math.max(0, workoutDays / activeDaysCounted));

  return {
    daysCounted: activeDaysCounted,
    workoutDays,
    percent,
  };
}

export interface GroupSortableItem {
  row: GroupStatsRow;
  stats: MemberStats;
}

export function compareGroupMembers(
  a: GroupSortableItem,
  b: GroupSortableItem,
  signedInMemberId: string
): number {
  if (a.row.memberId === signedInMemberId) return -1;
  if (b.row.memberId === signedInMemberId) return 1;

  if (a.stats.percent === null && b.stats.percent === null) {
    return a.row.name.localeCompare(b.row.name);
  }
  if (a.stats.percent === null) return 1;
  if (b.stats.percent === null) return -1;
  if (b.stats.percent !== a.stats.percent) {
    return b.stats.percent - a.stats.percent;
  }
  return a.row.name.localeCompare(b.row.name);
}
