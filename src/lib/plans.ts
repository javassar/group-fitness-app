import { getCurrentWeekDates, parseDateParts, type WeekDayInfo } from './dates';

export type PlannerWeekChoice = 'this' | 'next';

export function addDays(dateStr: string, days: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const utc = Date.UTC(year, month - 1, day) + days * 86400000;
  const d = new Date(utc);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dayStr = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dayStr}`;
}

export function getPlannerWeekDates(
  memberToday: string,
  which: 'prev' | PlannerWeekChoice
): WeekDayInfo[] {
  const offset = which === 'prev' ? -7 : which === 'next' ? 7 : 0;
  return getCurrentWeekDates(addDays(memberToday, offset));
}

export function getPlannerFetchRange(memberToday: string): {
  startDate: string;
  endDate: string;
} {
  const thisWeek = getCurrentWeekDates(memberToday);
  const sunday = thisWeek[0].date;
  // Pad by 1 day on each side so members in other time zones are always covered
  return {
    startDate: addDays(sunday, -8),
    endDate: addDays(sunday, 14),
  };
}

export interface CopyLastWeekParams {
  targetWeekDates: ReadonlyArray<WeekDayInfo>;
  previousWeekDates: ReadonlyArray<WeekDayInfo>;
  todayDate: string;
  existingPlansByDate: ReadonlyMap<string, string>;
  previousPlansByDate: ReadonlyMap<string, string>;
}

export interface PlanUpdate {
  date: string;
  text: string;
}

export function computeCopyLastWeekUpdates({
  targetWeekDates,
  previousWeekDates,
  todayDate,
  existingPlansByDate,
  previousPlansByDate,
}: CopyLastWeekParams): PlanUpdate[] {
  const updates: PlanUpdate[] = [];
  const count = Math.min(targetWeekDates.length, previousWeekDates.length);

  for (let i = 0; i < count; i++) {
    const targetDate = targetWeekDates[i].date;
    const sourceDate = previousWeekDates[i].date;

    if (targetDate < todayDate) continue;

    const currentText = (existingPlansByDate.get(targetDate) ?? '').trim();
    if (currentText !== '') continue;

    const sourceText = (previousPlansByDate.get(sourceDate) ?? '').trim();
    if (sourceText === '') continue;

    updates.push({ date: targetDate, text: sourceText });
  }

  return updates;
}

export function formatPlanMonthDay(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  });
}
