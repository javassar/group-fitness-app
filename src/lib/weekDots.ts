import type { DayStatus } from '../data/types';
import { parseDateParts } from './dates';

export type WeekDotState = 'worked_out' | 'paused' | 'missed' | 'open';

export interface WeekDot {
  date: string; // YYYY-MM-DD
  state: WeekDotState;
  isToday: boolean;
}

export interface ComputeWeekDotsParams {
  memberToday: string; // YYYY-MM-DD
  todayStatus: DayStatus | null;
  workedOutDates: Iterable<string>;
  pausedDates: Iterable<string>;
  year: number;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function getRollingSevenDates(memberToday: string): string[] {
  const { year, month, day } = parseDateParts(memberToday);
  const todayUtc = Date.UTC(year, month - 1, day);
  const dates: string[] = [];

  for (let offset = -6; offset <= 0; offset++) {
    const d = new Date(todayUtc + offset * 86400000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${dayStr}`);
  }

  return dates;
}

export function computeWeekDots({
  memberToday,
  todayStatus,
  workedOutDates,
  pausedDates,
  year,
}: ComputeWeekDotsParams): WeekDot[] {
  const rollingDates = getRollingSevenDates(memberToday);
  const workedOutSet =
    workedOutDates instanceof Set ? workedOutDates : new Set(workedOutDates);
  const pausedSet = pausedDates instanceof Set ? pausedDates : new Set(pausedDates);

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  return rollingDates.map((date) => {
    const isToday = date === memberToday;

    // Dates outside the target year (e.g., late December in early January) stay open
    if (date < yearStart || date > yearEnd) {
      return { date, state: 'open', isToday };
    }

    let state: WeekDotState;
    if (workedOutSet.has(date) || (isToday && todayStatus === 'worked_out')) {
      state = 'worked_out';
    } else if (pausedSet.has(date)) {
      state = 'paused';
    } else if (date < memberToday) {
      state = 'missed';
    } else if (isToday && todayStatus === 'no_workout') {
      state = 'missed';
    } else {
      state = 'open';
    }

    return { date, state, isToday };
  });
}

export function describeWeekDots(dots: ReadonlyArray<WeekDot>): string {
  const workedOutDays: string[] = [];

  for (const dot of dots) {
    if (dot.state !== 'worked_out') continue;
    const { year, month, day } = parseDateParts(dot.date);
    const dayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    workedOutDays.push(WEEKDAY_NAMES[dayIndex]);
  }

  if (workedOutDays.length === 0) {
    return 'Last 7 days: no workouts yet';
  }

  return `Last 7 days: worked out ${workedOutDays.join(', ')}`;
}
