import { describe, expect, it } from 'vitest';
import type { GroupStatsRow } from '../data/types';
import {
  compareLeaderboardMembers,
  computeStats,
  type LeaderboardSortableItem,
} from './stats';

function makeRow(overrides: Partial<GroupStatsRow>): GroupStatsRow {
  return {
    memberId: 'm1',
    name: 'Jackie',
    timeZone: 'America/Los_Angeles',
    memberToday: '2027-01-01',
    workedOutBeforeToday: 0,
    todayStatus: null,
    ...overrides,
  };
}

describe('computeStats', () => {
  it('handles January 1, today unlogged: daysCounted 0, percent null', () => {
    const row = makeRow({
      memberToday: '2027-01-01',
      workedOutBeforeToday: 0,
      todayStatus: null,
    });
    const stats = computeStats(2027, row);
    expect(stats.daysCounted).toBe(0);
    expect(stats.workoutDays).toBe(0);
    expect(stats.percent).toBeNull();
  });

  it('handles January 1, today worked_out: 1 of 1, 100 percent', () => {
    const row = makeRow({
      memberToday: '2027-01-01',
      workedOutBeforeToday: 0,
      todayStatus: 'worked_out',
    });
    const stats = computeStats(2027, row);
    expect(stats.daysCounted).toBe(1);
    expect(stats.workoutDays).toBe(1);
    expect(stats.percent).toBe(1.0);
  });

  it('handles March 1, 2027 (non-leap), today unlogged, workedOutBeforeToday 30: daysCounted 59', () => {
    const row = makeRow({
      memberToday: '2027-03-01',
      workedOutBeforeToday: 30,
      todayStatus: null,
    });
    const stats = computeStats(2027, row);
    // 2027-03-01 is day 60; unlogged today subtracts 1 = 59 days counted
    expect(stats.daysCounted).toBe(59);
    expect(stats.workoutDays).toBe(30);
    expect(stats.percent).toBeCloseTo(30 / 59, 5);
  });

  it('handles March 1, 2028 (leap year), today unlogged: daysCounted 60', () => {
    const row = makeRow({
      memberToday: '2028-03-01',
      workedOutBeforeToday: 25,
      todayStatus: null,
    });
    const stats = computeStats(2028, row);
    // In leap year 2028, 2028-03-01 is day 61; unlogged today subtracts 1 = 60 days counted
    expect(stats.daysCounted).toBe(60);
    expect(stats.workoutDays).toBe(25);
    expect(stats.percent).toBeCloseTo(25 / 60, 5);
  });

  it('handles today no_workout: day counted, workout not counted', () => {
    const row = makeRow({
      memberToday: '2027-01-05',
      workedOutBeforeToday: 2,
      todayStatus: 'no_workout',
    });
    const stats = computeStats(2027, row);
    // Day 5 of the year is counted because it was logged
    expect(stats.daysCounted).toBe(5);
    // workoutDays does not increase
    expect(stats.workoutDays).toBe(2);
    expect(stats.percent).toBeCloseTo(2 / 5, 5);
  });

  it('handles past year (memberToday in following year): daysCounted equals days in that year and todayStatus is ignored', () => {
    const row = makeRow({
      memberToday: '2028-01-15',
      workedOutBeforeToday: 180,
      todayStatus: 'worked_out', // should be ignored for past year
    });
    // Target year 2027 had 365 days
    const stats = computeStats(2027, row);
    expect(stats.daysCounted).toBe(365);
    expect(stats.workoutDays).toBe(180);
    expect(stats.percent).toBeCloseTo(180 / 365, 5);
  });

  it('handles future year: daysCounted 0, percent null', () => {
    const row = makeRow({
      memberToday: '2027-06-01',
      workedOutBeforeToday: 0,
      todayStatus: null,
    });
    const stats = computeStats(2028, row);
    expect(stats.daysCounted).toBe(0);
    expect(stats.workoutDays).toBe(0);
    expect(stats.percent).toBeNull();
  });

  it('subtracts paused days from daysCounted when calculating percentage', () => {
    const row = makeRow({
      memberToday: '2027-03-01', // day 60, unlogged -> 59 calendar days
      workedOutBeforeToday: 30,
      todayStatus: null,
    });
    // With 9 paused days elapsed, daysCounted becomes 59 - 9 = 50
    const stats = computeStats(2027, row, 9);
    expect(stats.daysCounted).toBe(50);
    expect(stats.workoutDays).toBe(30);
    expect(stats.percent).toBe(0.6); // 30 / 50 = 60%
  });
});

function makeLeaderboardItem(
  memberId: string,
  name: string,
  percent: number | null,
  options: {
    goalMet?: boolean;
    state?: 'on_track' | 'behind';
    runDays?: number;
  } = {}
): LeaderboardSortableItem {
  return {
    row: makeRow({ memberId, name }),
    stats: {
      daysCounted: percent === null ? 0 : 100,
      workoutDays: percent === null ? 0 : Math.round(percent * 100),
      percent,
    },
    goalMet: options.goalMet ?? false,
    statusHistory: options.state
      ? { state: options.state, runDays: options.runDays ?? 1 }
      : null,
  };
}

describe('compareLeaderboardMembers', () => {
  it('ranks everyone including the signed-in member by goal met, then on-track descending, then behind ascending, then unranked at bottom', () => {
    const items: LeaderboardSortableItem[] = [
      makeLeaderboardItem('m-no-goal', 'Joie', 0.9),
      makeLeaderboardItem('m-behind-long', 'Jan', 0.3, { state: 'behind', runDays: 20 }),
      makeLeaderboardItem('m-behind-short', 'Jack', 0.45, { state: 'behind', runDays: 2 }),
      makeLeaderboardItem('m-on-short', 'Taylor', 0.8, { state: 'on_track', runDays: 14 }),
      makeLeaderboardItem('m-on-long', 'Audrey', 0.55, { state: 'on_track', runDays: 45 }),
      makeLeaderboardItem('m-met', 'Gray', 0.5, {
        goalMet: true,
        state: 'on_track',
        runDays: 10,
      }),
      makeLeaderboardItem('m-self', 'Jackie', 0.25, { state: 'behind', runDays: 12 }),
    ];

    items.sort((a, b) => compareLeaderboardMembers(a, b));

    expect(items.map((i) => i.row.memberId)).toEqual([
      'm-met',
      'm-on-long',
      'm-on-short',
      'm-behind-short',
      'm-self',
      'm-behind-long',
      'm-no-goal',
    ]);
  });

  it('orders shortest on-track streak last when everyone has an on-track streak', () => {
    const items: LeaderboardSortableItem[] = [
      makeLeaderboardItem('m-a', 'Alex', 0.6, { state: 'on_track', runDays: 5 }),
      makeLeaderboardItem('m-b', 'Bri', 0.5, { state: 'on_track', runDays: 30 }),
      makeLeaderboardItem('m-c', 'Cam', 0.7, { state: 'on_track', runDays: 18 }),
      makeLeaderboardItem('m-self', 'Jackie', 0.4, { state: 'on_track', runDays: 2 }),
    ];

    items.sort((a, b) => compareLeaderboardMembers(a, b));

    expect(items.map((i) => i.row.memberId)).toEqual([
      'm-b',
      'm-c',
      'm-a',
      'm-self',
    ]);
  });

  it('breaks ties within the same streak length by workout percentage descending then name', () => {
    const items: LeaderboardSortableItem[] = [
      makeLeaderboardItem('m-1', 'Zoe', 0.5, { state: 'on_track', runDays: 20 }),
      makeLeaderboardItem('m-2', 'Amy', 0.5, { state: 'on_track', runDays: 20 }),
      makeLeaderboardItem('m-3', 'Maya', 0.75, { state: 'on_track', runDays: 20 }),
      makeLeaderboardItem('m-4', 'Eli', 0.6, { goalMet: true, state: 'on_track', runDays: 5 }),
      makeLeaderboardItem('m-5', 'Ben', 0.8, { goalMet: true, state: 'on_track', runDays: 15 }),
    ];

    items.sort((a, b) => compareLeaderboardMembers(a, b));

    expect(items.map((i) => i.row.memberId)).toEqual([
      'm-5',
      'm-4',
      'm-3',
      'm-2',
      'm-1',
    ]);
  });

  it('orders unranked members at the bottom by percentage descending (null last) then name', () => {
    const items: LeaderboardSortableItem[] = [
      makeLeaderboardItem('m-null-b', 'Zack', null),
      makeLeaderboardItem('m-null-a', 'Anna', null),
      makeLeaderboardItem('m-low', 'Chris', 0.3),
      makeLeaderboardItem('m-high', 'Dana', 0.7),
    ];

    items.sort((a, b) => compareLeaderboardMembers(a, b));

    expect(items.map((i) => i.row.memberId)).toEqual([
      'm-high',
      'm-low',
      'm-null-a',
      'm-null-b',
    ]);
  });
});
