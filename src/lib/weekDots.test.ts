import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import { todayLocal } from './dates';
import { computeMemberPauseSummary } from './pauses';
import { computeWeekDots, describeWeekDots, type WeekDot } from './weekDots';

const YEAR = 2027;

describe('computeWeekDots (rolling 7 days)', () => {
  it('1. Wed Jan 13 covers Thu Jan 7 through Wed Jan 13 with todayStatus null', () => {
    const dots = computeWeekDots({
      memberToday: '2027-01-13',
      todayStatus: null,
      workedOutDates: ['2027-01-10', '2027-01-12'],
      pausedDates: [],
      year: YEAR,
    });

    expect(dots).toEqual<WeekDot[]>([
      { date: '2027-01-07', state: 'missed', isToday: false },
      { date: '2027-01-08', state: 'missed', isToday: false },
      { date: '2027-01-09', state: 'missed', isToday: false },
      { date: '2027-01-10', state: 'worked_out', isToday: false },
      { date: '2027-01-11', state: 'missed', isToday: false },
      { date: '2027-01-12', state: 'worked_out', isToday: false },
      { date: '2027-01-13', state: 'open', isToday: true },
    ]);
  });

  it('2. Wed Jan 13 with todayStatus worked_out and Jan 13 in workedOutDates', () => {
    const dots = computeWeekDots({
      memberToday: '2027-01-13',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-10', '2027-01-12', '2027-01-13'],
      pausedDates: [],
      year: YEAR,
    });

    expect(dots[6]).toEqual<WeekDot>({
      date: '2027-01-13',
      state: 'worked_out',
      isToday: true,
    });
  });

  it('3. Wed Jan 13 with todayStatus no_workout makes rightmost dot missed with isToday true', () => {
    const dots = computeWeekDots({
      memberToday: '2027-01-13',
      todayStatus: 'no_workout',
      workedOutDates: ['2027-01-10', '2027-01-12'],
      pausedDates: [],
      year: YEAR,
    });

    expect(dots[6]).toEqual<WeekDot>({
      date: '2027-01-13',
      state: 'missed',
      isToday: true,
    });
  });

  it('4. worked_out wins over paused on Jan 12; paused Jan 11 shows paused', () => {
    const dots = computeWeekDots({
      memberToday: '2027-01-13',
      todayStatus: null,
      workedOutDates: ['2027-01-12'],
      pausedDates: ['2027-01-11', '2027-01-12'],
      year: YEAR,
    });

    expect(dots).toEqual<WeekDot[]>([
      { date: '2027-01-07', state: 'missed', isToday: false },
      { date: '2027-01-08', state: 'missed', isToday: false },
      { date: '2027-01-09', state: 'missed', isToday: false },
      { date: '2027-01-10', state: 'missed', isToday: false },
      { date: '2027-01-11', state: 'paused', isToday: false },
      { date: '2027-01-12', state: 'worked_out', isToday: false },
      { date: '2027-01-13', state: 'open', isToday: true },
    ]);
  });

  it('5. year boundary: Fri Jan 1 2027 keeps Dec 26-31 open and Jan 1 worked_out', () => {
    const dots = computeWeekDots({
      memberToday: '2027-01-01',
      todayStatus: 'worked_out',
      workedOutDates: ['2027-01-01'],
      pausedDates: [],
      year: YEAR,
    });

    expect(dots).toEqual<WeekDot[]>([
      { date: '2026-12-26', state: 'open', isToday: false },
      { date: '2026-12-27', state: 'open', isToday: false },
      { date: '2026-12-28', state: 'open', isToday: false },
      { date: '2026-12-29', state: 'open', isToday: false },
      { date: '2026-12-30', state: 'open', isToday: false },
      { date: '2026-12-31', state: 'open', isToday: false },
      { date: '2027-01-01', state: 'worked_out', isToday: true },
    ]);

    // Before logging on Jan 1, all 7 dots are completely empty ('open') with no prior-year workouts or pauses
    const unloggedJan1 = computeWeekDots({
      memberToday: '2027-01-01',
      todayStatus: null,
      workedOutDates: ['2026-12-28', '2026-12-30', '2026-12-31'],
      pausedDates: ['2026-12-29'],
      year: YEAR,
    });
    expect(unloggedJan1.every((d) => d.state === 'open')).toBe(true);
  });

  it('6. rolling window shifts forward by 1 day on consecutive days', () => {
    const sunDots = computeWeekDots({
      memberToday: '2027-01-10',
      todayStatus: null,
      workedOutDates: [],
      pausedDates: [],
      year: YEAR,
    });
    expect(sunDots[0].date).toBe('2027-01-04');
    expect(sunDots[6]).toEqual<WeekDot>({
      date: '2027-01-10',
      state: 'open',
      isToday: true,
    });

    const monDots = computeWeekDots({
      memberToday: '2027-01-11',
      todayStatus: null,
      workedOutDates: [],
      pausedDates: [],
      year: YEAR,
    });
    expect(monDots[0].date).toBe('2027-01-05');
    expect(monDots[6]).toEqual<WeekDot>({
      date: '2027-01-11',
      state: 'open',
      isToday: true,
    });
  });
});

describe('describeWeekDots', () => {
  it('7. lists worked-out weekday names in rolling order or reports no workouts yet', () => {
    const withWorkouts = computeWeekDots({
      memberToday: '2027-01-13',
      todayStatus: null,
      workedOutDates: ['2027-01-10', '2027-01-12'],
      pausedDates: [],
      year: YEAR,
    });
    expect(describeWeekDots(withWorkouts)).toBe(
      'Last 7 days: worked out Sunday, Tuesday'
    );

    const noWorkouts = computeWeekDots({
      memberToday: '2027-01-13',
      todayStatus: null,
      workedOutDates: [],
      pausedDates: [],
      year: YEAR,
    });
    expect(describeWeekDots(noWorkouts)).toBe('Last 7 days: no workouts yet');
  });
});

describe('MockDataClient rolling 7-day dots variety', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('provides full, empty, partial, and paused patterns in the rolling 7-day window', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-15T12:00:00Z'));

    const client = new MockDataClient('test');
    const year = parseInt(todayLocal().slice(0, 4), 10);
    const [rows, workedOutDates, pauses] = await Promise.all([
      client.getGroupStats(year),
      client.getGroupWorkedOutDates(year),
      client.getMemberPauses(year),
    ]);

    const getDotsFor = (memberId: string) => {
      const row = rows.find((r) => r.memberId === memberId)!;
      const pauseSummary = computeMemberPauseSummary(
        memberId,
        pauses,
        year,
        row.memberToday
      );
      return computeWeekDots({
        memberToday: row.memberToday,
        todayStatus: row.todayStatus,
        workedOutDates: workedOutDates
          .filter((d) => d.memberId === memberId)
          .map((d) => d.logDate),
        pausedDates: pauseSummary.pausedDates,
        year,
      });
    };

    const grayDots = getDotsFor('m-gray');
    expect(grayDots.every((d) => d.state === 'worked_out')).toBe(true);

    const janDots = getDotsFor('m-jan');
    expect(janDots.some((d) => d.state === 'worked_out')).toBe(false);

    const jackieDots = getDotsFor('m-jackie');
    expect(jackieDots.some((d) => d.state === 'worked_out')).toBe(true);
    expect(jackieDots.some((d) => d.state === 'missed')).toBe(true);

    const audreyDots = getDotsFor('m-audrey');
    expect(audreyDots.some((d) => d.state === 'paused')).toBe(true);
  });
});
