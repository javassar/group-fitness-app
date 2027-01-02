import { describe, expect, it } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import type { Goal, GoalHistoryEntry, GroupStatsRow, MemberPause } from '../data/types';
import {
  evaluateMorningStreakRisk,
  type StreakPauseRange,
} from '../../api/_lib/streakRisk';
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
  it('1. waits during Days 1-6 (returns null) and turns on_track at Day 7 when on pace', () => {
    const day3 = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-03',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03'],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
    });
    expect(day3).toBeNull();

    const day7 = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-07',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-07'],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
    });

    expect(day7).not.toBeNull();
    expect(day7?.state).toBe('on_track');
    expect(day7?.runDays).toBe(7);
    expect(day7?.longestOnTrackRun).toBe(7);
    expect(day7?.durationText).toBe('7 days');
    expect(day7?.gaps).toHaveLength(1);
    expect(day7?.gaps[0].gap).toBe(0.5);
  });

  it('2. worked out Jan 1 and 2 only, evaluated through Jan 10: behind immediately on Day 7 (no buffer), runDays 4, "4 days"', () => {
    const res = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
    });

    expect(res).not.toBeNull();
    expect(res?.gaps).toHaveLength(4);
    expect(res?.gaps[0].date).toBe('2027-01-07');
    expect(res?.gaps[0].gap).toBe(-1.5);
    expect(res?.gaps[3].date).toBe('2027-01-10');
    expect(res?.gaps[3].gap).toBe(-3);
    expect(res?.state).toBe('behind');
    expect(res?.runDays).toBe(4);
    expect(res?.longestOnTrackRun).toBe(0);
    expect(res?.durationText).toBe('4 days');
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
    expect(res?.gaps).toHaveLength(10);
    expect(res?.gaps[8].date).toBe('2027-01-15');
    expect(res?.gaps[8].gap).toBe(-0.5);
    expect(res?.gaps[9].date).toBe('2027-01-16');
    expect(res?.gaps[9].gap).toBe(0);
    expect(res?.state).toBe('on_track');
    expect(res?.runDays).toBe(1);
    expect(res?.durationText).toBe('1 day');
  });

  it('4. case 2 with goal changed from 50% to 10% on Jan 9: behind Jan 7-8, on_track from Jan 9, "2 days"', () => {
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
    expect(res?.runDays).toBe(2);
    expect(res?.durationText).toBe('2 days');
    expect(res?.gaps[2].goal).toEqual({ type: 'percent', value: 10 });
    expect(res?.gaps[2].gap).toBeCloseTo(1.1, 10);
  });

  it('uses the latest changedAt when multiple goal changes share the same effectiveDate', () => {
    const res = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-10',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory: [
        makeGoalEntry('2027-01-01', { type: 'percent', value: 25 }, null, '2027-01-01T08:00:00Z'),
        makeGoalEntry(
          '2027-01-09',
          { type: 'percent', value: 80 },
          { type: 'percent', value: 25 },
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
    expect(res?.gaps[2].goal).toEqual({ type: 'percent', value: 10 });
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
      memberToday: '2027-01-08',
      todayStatus: null,
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
      goalHistory,
    });
    expect(unlogged?.lastEvaluatedDate).toBe('2027-01-07');
    expect(unlogged?.gaps).toHaveLength(1);

    const loggedRest = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-08',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
      goalHistory,
    });
    expect(loggedRest?.lastEvaluatedDate).toBe('2027-01-08');
    expect(loggedRest?.gaps).toHaveLength(2);
  });

  it('7. member with no goal rows gets no status; days before first goal and Day 7 are not evaluated', () => {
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
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-06', '2027-01-07', '2027-01-09'],
      goalHistory: [makeGoalEntry('2027-01-06', { type: 'percent', value: 50 })],
    });
    expect(midMonthStart).not.toBeNull();
    // Jan 6 is day 6 (waiting for Day 7), so Jan 7 through Jan 10 (4 days) are evaluated
    expect(midMonthStart?.gaps).toHaveLength(4);
    expect(midMonthStart?.gaps[0].date).toBe('2027-01-07');
    expect(midMonthStart?.gaps[0].counted).toBe(7);
    expect(midMonthStart?.gaps[0].workouts).toBe(4);
    expect(midMonthStart?.gaps[0].gap).toBe(0.5);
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
        memberToday: '2027-01-08',
        workedOutBeforeToday: 4,
        todayStatus: 'worked_out',
      },
      {
        memberId: 'm-2',
        name: 'Two',
        timeZone: 'UTC',
        memberToday: '2027-01-08',
        workedOutBeforeToday: 0,
        todayStatus: null,
      },
      {
        memberId: 'm-3',
        name: 'Three',
        timeZone: 'UTC',
        memberToday: '2027-01-03',
        workedOutBeforeToday: 2,
        todayStatus: 'worked_out',
      },
    ];

    const map = computeStatusHistory({
      year: YEAR,
      rows,
      workedOutDates: [
        { memberId: 'm-1', logDate: '2027-01-01' },
        { memberId: 'm-1', logDate: '2027-01-02' },
        { memberId: 'm-1', logDate: '2027-01-03' },
        { memberId: 'm-1', logDate: '2027-01-05' },
        { memberId: 'm-1', logDate: '2027-01-08' },
        { memberId: 'm-3', logDate: '2027-01-01' },
        { memberId: 'm-3', logDate: '2027-01-02' },
        { memberId: 'm-3', logDate: '2027-01-03' },
      ],
      goalHistory: [
        {
          memberId: 'm-1',
          oldGoal: null,
          newGoal: { type: 'percent', value: 50 },
          changedAt: '2027-01-01T10:00:00Z',
          effectiveDate: '2027-01-01',
        },
        {
          memberId: 'm-3',
          oldGoal: null,
          newGoal: { type: 'percent', value: 50 },
          changedAt: '2027-01-01T10:00:00Z',
          effectiveDate: '2027-01-01',
        },
      ],
    });

    expect(map.get('m-1')?.state).toBe('on_track');
    expect(map.get('m-1')?.durationText).toBe('8 days');
    expect(map.get('m-2')).toBeUndefined();
    expect(map.get('m-3')).toBeUndefined();
  });

  it('11. flips immediately to behind without a -2 buffer (Jeannie 242/364 vs 67%) and respects paused Week 1', () => {
    // 242 workouts in days 1..242, paused Dec 30, rest Dec 29 & Dec 31 -> 242/364 = 66.48% < 67%
    const dates242: string[] = [];
    for (let i = 0; i < 242; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      dates242.push(d);
    }
    const jeannieLike = computeMemberStatusHistory({
      year: 2026,
      memberId: MEMBER_ID,
      memberToday: '2026-12-31',
      todayStatus: 'no_workout',
      workedOutDates: dates242,
      goalHistory: [makeGoalEntry('2026-01-01', { type: 'percent', value: 67 })],
      memberPauses: [
        { id: 1, memberId: MEMBER_ID, year: 2026, startDate: '2026-12-30', endDate: '2026-12-30' },
      ],
    });
    expect(jeannieLike?.state).toBe('behind');
    expect(jeannieLike?.gaps[jeannieLike.gaps.length - 1].gap).toBeCloseTo(-1.88, 2);

    // Paused Jan 1-5: 6 counted days through Jan 11 -> still waiting for Day 7; Day 7 is Jan 12
    const pausedDay6 = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-11',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-07', '2027-01-08', '2027-01-09', '2027-01-11'],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
      memberPauses: [
        { id: 2, memberId: MEMBER_ID, year: YEAR, startDate: '2027-01-01', endDate: '2027-01-05' },
      ],
    });
    expect(pausedDay6).toBeNull();

    const pausedDay7 = computeMemberStatusHistory({
      year: YEAR,
      memberId: MEMBER_ID,
      memberToday: '2027-01-12',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-07', '2027-01-08', '2027-01-09', '2027-01-12'],
      goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 50 })],
      memberPauses: [
        { id: 2, memberId: MEMBER_ID, year: YEAR, startDate: '2027-01-01', endDate: '2027-01-05' },
      ],
    });
    expect(pausedDay7?.state).toBe('on_track');
    expect(pausedDay7?.runDays).toBe(7);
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

  it('matches api/_lib/streakRisk evaluateMorningStreakRisk 1:1 across goals, pauses, and 24h changes', () => {
    const isoSpan = (startDate: string, count: number): string[] => {
      const [y, m, d] = startDate.split('-').map(Number);
      return Array.from({ length: count }, (_, i) => {
        const dt = new Date(Date.UTC(y, m - 1, d + i));
        const yy = dt.getUTCFullYear();
        const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(dt.getUTCDate()).padStart(2, '0');
        return `${yy}-${mm}-${dd}`;
      });
    };

    const scenarios: Array<{
      label: string;
      today: string;
      workedOutDates: string[];
      goalHistory: GoalHistoryEntry[];
      pauses: MemberPause[];
    }> = [
      {
        label: '90% goal after 1 rest day',
        today: '2027-01-12',
        workedOutDates: isoSpan('2027-01-01', 10),
        goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 90 })],
        pauses: [],
      },
      {
        label: '75% goal with pause block in week 1',
        today: '2027-01-18',
        workedOutDates: isoSpan('2027-01-08', 8),
        goalHistory: [makeGoalEntry('2027-01-01', { type: 'percent', value: 75 })],
        pauses: [{ memberId: MEMBER_ID, year: YEAR, startDate: '2027-01-01', endDate: '2027-01-07' }],
      },
      {
        label: '24h collapsed goal change mid-month',
        today: '2027-01-20',
        workedOutDates: isoSpan('2027-01-01', 12),
        goalHistory: [
          makeGoalEntry('2027-01-01', { type: 'days', value: 200 }, null, '2027-01-01T08:00:00Z'),
          makeGoalEntry('2027-01-15', { type: 'percent', value: 80 }, { type: 'days', value: 200 }, '2027-01-15T10:00:00Z'),
          makeGoalEntry('2027-01-15', { type: 'percent', value: 65 }, { type: 'percent', value: 80 }, '2027-01-15T15:00:00Z'),
        ],
        pauses: [],
      },
    ];

    for (const sc of scenarios) {
      const before = computeMemberStatusHistory({
        year: YEAR,
        memberId: MEMBER_ID,
        memberToday: sc.today,
        todayStatus: null,
        workedOutDates: sc.workedOutDates,
        goalHistory: sc.goalHistory,
        memberPauses: sc.pauses,
      });
      const afterRest = computeMemberStatusHistory({
        year: YEAR,
        memberId: MEMBER_ID,
        memberToday: sc.today,
        todayStatus: 'no_workout',
        workedOutDates: sc.workedOutDates,
        goalHistory: sc.goalHistory,
        memberPauses: sc.pauses,
      });
      const accounting = computeMemberYearAccounting({
        year: YEAR,
        memberId: MEMBER_ID,
        memberToday: sc.today,
        todayStatus: null,
        workedOutDates: sc.workedOutDates,
        memberPauses: sc.pauses,
      });
      const met = before ? isGoalMet(before.currentGoal, YEAR, accounting) : false;
      const expectedAtRisk =
        !met && before?.state === 'on_track' && afterRest?.state === 'behind';

      const riskPauses: StreakPauseRange[] = sc.pauses.map((p) => ({
        startDate: p.startDate,
        endDate: p.endDate,
      }));
      const actual = evaluateMorningStreakRisk({
        memberToday: sc.today,
        workedOutDates: sc.workedOutDates,
        goalHistory: sc.goalHistory.map((h) => ({
          oldGoal: h.oldGoal,
          newGoal: h.newGoal,
          changedAt: h.changedAt,
          effectiveDate: h.effectiveDate,
        })),
        pauses: riskPauses,
      });

      expect(actual.atRisk, sc.label).toBe(expectedAtRisk);
      if (actual.atRisk && before) {
        expect(actual.currentStreakDays, sc.label).toBe(before.runDays);
      }
    }
  });
});
