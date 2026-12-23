import { describe, expect, it } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import type { Goal, GoalHistoryEntry, GroupStatsRow } from '../data/types';
import { daysInYear } from './dates';
import { computeGoalStatus } from './goals';
import { computeMemberYearAccounting } from './pauses';
import {
  collapseGoalHistoryWithin24h,
  computeMemberStatusHistory,
  computeStatusHistory,
  countGoalDirections,
  formatCompactDurationText,
  formatDurationText,
  formatGoalDirectionText,
  isGoalMet,
} from './goalStatus';

const YEAR = 2027; // non-leap year (365 days)
const MEMBER_ID = 'm-test';

function makeGoalEntry(
  effectiveDate: string,
  newGoal: Goal,
  oldGoal: Goal | null = null,
  changedAt = `${effectiveDate}T12:00:00.000Z`
): GoalHistoryEntry {
  return {
    memberId: MEMBER_ID,
    oldGoal,
    newGoal,
    changedAt,
    effectiveDate,
  };
}

describe('computeMemberStatusHistory and computeStatusHistory', () => {
  it('1. worked out Jan 1, 2, 3, evaluated through Jan 3: gap +1.5, on_track, "3 days"', () => {
    const res = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-03',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03'],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
    });

    expect(res).not.toBeNull();
    expect(res?.state).toBe('on_track');
    expect(res?.runDays).toBe(3);
    expect(res?.durationText).toBe('3 days');
    expect(res?.gaps).toHaveLength(3);
    expect(res?.gaps[2].gap).toBe(1.5);
  });

  it('2. worked out Jan 1 and 2 only, evaluated through Jan 10: behind from Jan 9, runDays 2, "2 days"', () => {
    const res = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
    });

    expect(res).not.toBeNull();
    expect(res?.gaps).toHaveLength(10);
    // Jan 8 (index 7): 2 - 0.5 * 8 = -2 (not strictly < -2)
    expect(res?.gaps[7].date).toBe('2027-01-08');
    expect(res?.gaps[7].gap).toBe(-2);
    // Jan 9 (index 8): 2 - 0.5 * 9 = -2.5 (< -2 -> behind)
    expect(res?.gaps[8].date).toBe('2027-01-09');
    expect(res?.gaps[8].gap).toBe(-2.5);
    expect(res?.state).toBe('behind');
    expect(res?.runDays).toBe(2);
    expect(res?.durationText).toBe('2 days');
  });

  it('3. continuing case 2, worked out Jan 11-16: behind on Jan 15 (gap -0.5), on_track on Jan 16 (gap 0), runDays 1, "1 day"', () => {
    const res = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-16',
      todayStatus: 'worked_out',
      workedOutDates: [
        '2027-01-01',
        '2027-01-02',
        '2027-01-11',
        '2027-01-12',
        '2027-01-13',
        '2027-01-14',
        '2027-01-15',
        '2027-01-16',
      ],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
    });

    expect(res).not.toBeNull();
    expect(res?.gaps).toHaveLength(16);
    expect(res?.gaps[14].date).toBe('2027-01-15');
    expect(res?.gaps[14].gap).toBe(-0.5);
    expect(res?.gaps[15].date).toBe('2027-01-16');
    expect(res?.gaps[15].gap).toBe(0);
    expect(res?.state).toBe('on_track');
    expect(res?.runDays).toBe(1);
    expect(res?.durationText).toBe('1 day');
  });

  it('4. case 2 with goal changed from 50% to 10% on Jan 9: never behind, on_track for all 10 days, "10 days"', () => {
    const res = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory: [
        makeGoalEntry('2027-01-01', { type: 'percent', value: 50 }),
        makeGoalEntry(
          '2027-01-09',
          { type: 'percent', value: 10 },
          { type: 'percent', value: 50 }
        ),
      ],
    });

    expect(res).not.toBeNull();
    expect(res?.state).toBe('on_track');
    expect(res?.runDays).toBe(10);
    expect(res?.durationText).toBe('10 days');
    expect(res?.gaps[8].goal).toEqual({ type: 'percent', value: 10 });
    expect(res?.gaps[8].gap).toBeCloseTo(1.1, 10);
  });

  it('uses the latest changedAt when multiple goal changes share the same effectiveDate', () => {
    const res = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory: [
        makeGoalEntry('2027-01-01', { type: 'percent', value: 50 }, null, '2027-01-01T08:00:00Z'),
        makeGoalEntry(
          '2027-01-09',
          { type: 'percent', value: 80 },
          { type: 'percent', value: 50 },
          '2027-01-09T09:00:00Z'
        ),
        makeGoalEntry(
          '2027-01-09',
          { type: 'percent', value: 10 },
          { type: 'percent', value: 80 },
          '2027-01-09T18:00:00Z'
        ),
      ],
    });

    expect(res?.state).toBe('on_track');
    expect(res?.runDays).toBe(10);
    expect(res?.gaps[8].goal).toEqual({ type: 'percent', value: 10 });
  });

  it('5. formats duration text across day, week, and month boundaries', () => {
    expect(formatDurationText(1)).toBe('1 day');
    expect(formatDurationText(13)).toBe('13 days');
    expect(formatDurationText(14)).toBe('2 weeks');
    expect(formatDurationText(59)).toBe('8 weeks');
    expect(formatDurationText(60)).toBe('2 months');
    expect(formatDurationText(89)).toBe('2 months');
    expect(formatDurationText(90)).toBe('3 months');
  });

  it('6. today not logged ends evaluation yesterday; logging today as no_workout adds one evaluated day', () => {
    const goalHistory = [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })];

    const unlogged = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-05',
      todayStatus: null,
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory,
    });
    expect(unlogged?.lastEvaluatedDate).toBe('2027-01-04');
    expect(unlogged?.gaps).toHaveLength(4);

    const loggedRest = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-05',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory,
    });
    expect(loggedRest?.lastEvaluatedDate).toBe('2027-01-05');
    expect(loggedRest?.gaps).toHaveLength(5);
  });

  it('7. member with no goal rows gets no status; days before first goal are not evaluated', () => {
    const noGoal = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory: [],
    });
    expect(noGoal).toBeNull();

    const midMonthStart = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-06'],
      goalHistory: [makeGoalEntry('2027-01-06', { type: 'percent', value: 50 })],
    });
    expect(midMonthStart).not.toBeNull();
    // Only Jan 6 through Jan 10 (5 days) are evaluated
    expect(midMonthStart?.gaps).toHaveLength(5);
    expect(midMonthStart?.gaps[0].date).toBe('2027-01-06');
    // Still counts workouts and calendar days from Jan 1 through Jan 6
    expect(midMonthStart?.gaps[0].counted).toBe(6);
    expect(midMonthStart?.gaps[0].workouts).toBe(3);
    expect(midMonthStart?.gaps[0].gap).toBe(0);
    expect(midMonthStart?.runDays).toBe(5);
  });

  it('8. goal met: days goal 3 with 3 worked-out days is met; raising to 5 is not met and returns to on_track/behind', () => {
    const goal3: Goal = { type: 'days', value: 3 };
    const goal5: Goal = { type: 'days', value: 5 };
    const accounting = computeMemberYearAccounting({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03'],
    });

    expect(isGoalMet(goal3, YEAR, accounting)).toBe(true);
    expect(isGoalMet(goal5, YEAR, accounting)).toBe(false);

    const statusAfterRaise = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03'],
      goalHistory: [
        makeGoalEntry('2027-01-01', goal3),
        makeGoalEntry('2027-01-05', goal5, goal3),
      ],
    });
    expect(statusAfterRaise?.state).toBe('on_track');
  });

  it('9. countGoalDirections counts raised, lowered, and equal-target switches accurately', () => {
    const changes: Array<{ oldGoal: Goal | null; newGoal: Goal }> = [
      // First goal should be skipped
      { oldGoal: null, newGoal: { type: 'percent', value: 10 } },
      // 10% (37) -> 50% (183): raised
      { oldGoal: { type: 'percent', value: 10 }, newGoal: { type: 'percent', value: 50 } },
      // 50% (183) -> 40% (146): lowered
      { oldGoal: { type: 'percent', value: 50 }, newGoal: { type: 'percent', value: 40 } },
      // 146 days -> 40% in 2027 (Math.round(365 * 0.4) = 146): equal -> neither
      { oldGoal: { type: 'days', value: 146 }, newGoal: { type: 'percent', value: 40 } },
    ];

    const counts = countGoalDirections(changes, YEAR);
    expect(counts).toEqual({ raised: 1, lowered: 1 });
    expect(formatGoalDirectionText(counts)).toBe('(raised 1 time, lowered 1 time)');
    expect(formatGoalDirectionText({ raised: 0, lowered: 0 })).toBeNull();
    expect(formatGoalDirectionText({ raised: 0, lowered: 9 })).toBe('(lowered 9 times)');
  });

  it('10. final-day gap without pauses equals surplus / den from computeGoalStatus', () => {
    const goal: Goal = { type: 'days', value: 200 };
    const workedOutDates = ['2027-01-01', '2027-01-03', '2027-01-05', '2027-01-08'];
    const memberToday = '2027-01-10';
    const daysCounted = 10; // todayStatus is 'no_workout' -> Jan 1..10 = 10 days

    const history = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday,
      todayStatus: 'no_workout',
      workedOutDates,
      goalHistory: [makeGoalEntry('2027-01-01', goal)],
    });

    const D = daysInYear(YEAR);
    const surplus = workedOutDates.length * D - goal.value * daysCounted;
    const expectedGap = surplus / D;

    // Verify consistency with computeGoalStatus
    const oldStatus = computeGoalStatus(goal, YEAR, workedOutDates.length, daysCounted);
    expect(oldStatus.state).toBe('behind');
    expect(history?.gaps[history.gaps.length - 1].gap).toBeCloseTo(expectedGap, 12);
  });

  it('computeStatusHistory maps multiple members from group inputs', () => {
    const rows: GroupStatsRow[] = [
      {
        memberId: 'm-1',
        name: 'One',
        timeZone: 'UTC',
        memberToday: '2027-01-03',
        workedOutBeforeToday: 2,
        todayStatus: 'worked_out',
      },
      {
        memberId: 'm-2',
        name: 'Two',
        timeZone: 'UTC',
        memberToday: '2027-01-03',
        workedOutBeforeToday: 0,
        todayStatus: null,
      },
    ];

    const map = computeStatusHistory({
      year: YEAR,
      rows,
      workedOutDates: [
        { memberId: 'm-1', logDate: '2027-01-01' },
        { memberId: 'm-1', logDate: '2027-01-02' },
        { memberId: 'm-1', logDate: '2027-01-03' },
      ],
      goalHistory: [
        {
          memberId: 'm-1',
          oldGoal: null,
          newGoal: { type: 'percent', value: 50 },
          changedAt: '2027-01-01T10:00:00Z',
          effectiveDate: '2027-01-01',
        },
      ],
    });

    expect(map.get('m-1')?.state).toBe('on_track');
    expect(map.get('m-1')?.durationText).toBe('3 days');
    expect(map.get('m-2')).toBeUndefined();
  });

  it('MockDataClient provides worked-out dates, full goal history, behind, on-track, and goal-met states in 2026', async () => {
    const client = new MockDataClient('test');
    const year = 2026;
    const [rows, goals, workedOutDates, goalHistory] = await Promise.all([
      client.getGroupStats(year),
      client.getGoals(year),
      client.getGroupWorkedOutDates(year),
      client.getGoalHistory(year),
    ]);

    expect(workedOutDates.length).toBeGreaterThan(0);
    expect(goalHistory.length).toBeGreaterThan(0);

    const statusMap = computeStatusHistory({
      year,
      rows,
      workedOutDates,
      goalHistory,
    });

    const states = Array.from(statusMap.values()).map((s) => s.state);
    expect(states).toContain('on_track');
    expect(states).toContain('behind');

    const metCount = goals.filter((g) => {
      const row = rows.find((r) => r.memberId === g.memberId)!;
      const accounting = computeMemberYearAccounting({
        year,
        memberId: g.memberId,
        memberToday: row.memberToday,
        todayStatus: row.todayStatus,
        workedOutDates: workedOutDates
          .filter((d) => d.memberId === g.memberId)
          .map((d) => d.logDate),
      });
      return isGoalMet(g.goal, year, accounting);
    }).length;
    expect(metCount).toBeGreaterThanOrEqual(1);
  });

  it('formatCompactDurationText formats days, weeks, and months with singular/plural units', () => {
    expect(formatCompactDurationText(1)).toBe('1 day');
    expect(formatCompactDurationText(13)).toBe('13 days');
    expect(formatCompactDurationText(14)).toBe('2 wks');
    expect(formatCompactDurationText(21)).toBe('3 wks');
    expect(formatCompactDurationText(59)).toBe('8 wks');
    expect(formatCompactDurationText(60)).toBe('2 mos');
    expect(formatCompactDurationText(100)).toBe('3 mos');
  });

  it('collapses 24h rapid goal reverts and prefers chronological changedAt across westward timezone shifts', () => {
    const reverted = collapseGoalHistoryWithin24h([
      {
        memberId: 'm1',
        oldGoal: null,
        newGoal: { type: 'percent', value: 40 },
        changedAt: '2026-01-01T12:00:00Z',
        effectiveDate: '2026-01-01',
      },
      {
        memberId: 'm1',
        oldGoal: { type: 'percent', value: 40 },
        newGoal: { type: 'percent', value: 55 },
        changedAt: '2026-04-01T14:00:00Z',
        effectiveDate: '2026-04-01',
      },
      {
        memberId: 'm1',
        oldGoal: { type: 'percent', value: 55 },
        newGoal: { type: 'percent', value: 40 },
        changedAt: '2026-04-01T14:10:00Z',
        effectiveDate: '2026-04-01',
      },
    ]);
    expect(reverted).toHaveLength(1);
    expect(countGoalDirections(reverted, YEAR)).toEqual({ raised: 0, lowered: 0 });

    // Simulate westward timezone switch: 60% logged just after midnight EDT (May 2),
    // replaced 5 mins later after switching to MST where it was still May 1 (50%).
    const hist = computeMemberStatusHistory({
      year: YEAR,
      memberId: 'm1',
      memberToday: '2027-05-05',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-05-01', '2027-05-02', '2027-05-03', '2027-05-04', '2027-05-05'],
      goalHistory: [
        {
          memberId: 'm1',
          oldGoal: null,
          newGoal: { type: 'percent', value: 40 },
          changedAt: '2027-01-01T12:00:00Z',
          effectiveDate: '2027-01-01',
        },
        {
          memberId: 'm1',
          oldGoal: { type: 'percent', value: 40 },
          newGoal: { type: 'percent', value: 60 },
          changedAt: '2027-05-02T04:15:00Z',
          effectiveDate: '2027-05-02',
        },
        {
          memberId: 'm1',
          oldGoal: { type: 'percent', value: 60 },
          newGoal: { type: 'percent', value: 50 },
          changedAt: '2027-05-02T04:20:00Z',
          effectiveDate: '2027-05-01',
        },
      ],
    });
    expect(hist?.currentGoal).toEqual({ type: 'percent', value: 50 });
  });
});
