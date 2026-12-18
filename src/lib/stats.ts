import type { GroupStatsRow } from '../data/types';
import { dayOfYear } from './dates';
import type { MemberStatusHistory } from './goalStatus';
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

export interface LeaderboardSortableItem extends GroupSortableItem {
  goalMet?: boolean;
  statusHistory?: Pick<MemberStatusHistory, 'state' | 'runDays'> | null;
}

function compareByPercentAndName(
  a: GroupSortableItem,
  b: GroupSortableItem
): number {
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

export function compareGroupMembers(
  a: GroupSortableItem,
  b: GroupSortableItem,
  signedInMemberId: string
): number {
  if (a.row.memberId === signedInMemberId) return -1;
  if (b.row.memberId === signedInMemberId) return 1;
  return compareByPercentAndName(a, b);
}

function getLeaderboardRank(item: LeaderboardSortableItem): {
  tier: number;
  streakScore: number;
} {
  const status = item.statusHistory ?? null;
  const streakScore =
    status === null
      ? 0
      : status.state === 'on_track'
      ? status.runDays
      : -status.runDays;

  if (item.goalMet) {
    return { tier: 2, streakScore };
  }
  if (status !== null) {
    return { tier: 1, streakScore };
  }
  return { tier: 0, streakScore: 0 };
}

/**
 * Sorts group cards as a leaderboard: goal met first, then longest on-track
 * streak down to longest behind streak, and finally members without a goal or
 * streak at the bottom. Ties break by workout % descending and then
 * alphabetically by name.
 */
export function compareLeaderboardMembers(
  a: LeaderboardSortableItem,
  b: LeaderboardSortableItem
): number {
  const rankA = getLeaderboardRank(a);
  const rankB = getLeaderboardRank(b);

  if (rankA.tier !== rankB.tier) {
    return rankB.tier - rankA.tier;
  }
  if (rankA.streakScore !== rankB.streakScore) {
    return rankB.streakScore - rankA.streakScore;
  }
  return compareByPercentAndName(a, b);
}
