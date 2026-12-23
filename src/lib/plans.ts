import {
  addDays,
  getCurrentWeekDates,
  getDateRangeAscending,
  parseDateParts,
  type WeekDayInfo,
} from './dates';
export { addDays };
import type {
  MonthlyOrdinal,
  Plan,
  PlanRoutine,
  PlanRoutineInput,
  RoutineFrequency,
} from '../data/types';

export type PlannerWeekChoice = 'this' | 'next';
export type PlannerViewMode = 'week' | 'rolling';

const PLANNER_VIEW_STORAGE_KEY = 'group-fitness-planner-view';
export const DEFAULT_ROLLING_FORWARD_DAYS = 60;
export const ROLLING_PAST_DAYS = 14;
export const ROLLING_LOAD_STEP_DAYS = 30;

export function readPlannerViewMode(): PlannerViewMode {
  if (typeof window === 'undefined') return 'week';
  try {
    const raw = window.localStorage.getItem(PLANNER_VIEW_STORAGE_KEY);
    return raw === 'rolling' ? 'rolling' : 'week';
  } catch {
    return 'week';
  }
}

export function savePlannerViewMode(mode: PlannerViewMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLANNER_VIEW_STORAGE_KEY, mode);
  } catch {
    // Ignore storage failures (e.g. Safari private browsing)
  }
}

export function getRollingPlannerDates(
  todayDate: string,
  forwardDays = DEFAULT_ROLLING_FORWARD_DAYS,
  pastDays = 0
): string[] {
  const safeForward = Math.max(1, forwardDays);
  const safePast = Math.max(0, pastDays);
  const startDate = safePast > 0 ? addDays(todayDate, -safePast) : todayDate;
  const endDate = addDays(todayDate, safeForward - 1);
  return getDateRangeAscending(startDate, endDate);
}

export function getRollingPlannerFetchRange(
  todayDate: string,
  forwardDays = DEFAULT_ROLLING_FORWARD_DAYS,
  pastDays = ROLLING_PAST_DAYS
): { startDate: string; endDate: string } {
  const safeForward = Math.max(1, forwardDays);
  const safePast = Math.max(0, pastDays);
  return {
    startDate: addDays(todayDate, -(safePast + 1)),
    endDate: addDays(todayDate, safeForward),
  };
}

const DAY_MS = 86400000;
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const LONG_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function getWeekday(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getSundayOfWeek(dateStr: string): string {
  return addDays(dateStr, -getWeekday(dateStr));
}

export function getPlannerWeekDatesByOffset(
  memberToday: string,
  weekOffset: number
): WeekDayInfo[] {
  return getCurrentWeekDates(addDays(memberToday, weekOffset * 7));
}

export function getPlannerWeekDates(
  memberToday: string,
  which: 'prev' | PlannerWeekChoice
): WeekDayInfo[] {
  const offset = which === 'prev' ? -1 : which === 'next' ? 1 : 0;
  return getPlannerWeekDatesByOffset(memberToday, offset);
}

export function getPlannerFetchRange(
  memberToday: string,
  centerOffset = 0
): {
  startDate: string;
  endDate: string;
} {
  const centerWeek = getPlannerWeekDatesByOffset(memberToday, centerOffset);
  const sunday = centerWeek[0].date;
  // Cover 2 weeks before through 2 weeks after the viewed week, plus 1-day TZ padding
  return {
    startDate: addDays(sunday, -15),
    endDate: addDays(sunday, 21),
  };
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

export function formatPlannerWeekHeading(
  weekDays: ReadonlyArray<WeekDayInfo>,
  weekOffset: number,
  todayDate: string
): { title: string; range: string } {
  let title: string;
  if (weekOffset === 0) {
    title = 'This week';
  } else if (weekOffset === 1) {
    title = 'Next week';
  } else if (weekOffset === -1) {
    title = 'Last week';
  } else if (weekOffset > 1) {
    title = `In ${weekOffset} weeks`;
  } else {
    title = `${Math.abs(weekOffset)} weeks ago`;
  }

  const first = weekDays[0]?.date ?? todayDate;
  const last = weekDays[weekDays.length - 1]?.date ?? todayDate;
  const startParts = parseDateParts(first);
  const endParts = parseDateParts(last);
  const todayYear = parseDateParts(todayDate).year;

  const startLabel = formatPlanMonthDay(first);
  const endDateObj = new Date(Date.UTC(endParts.year, endParts.month - 1, endParts.day));
  const endLabel =
    startParts.month === endParts.month && startParts.year === endParts.year
      ? String(endParts.day)
      : endDateObj.toLocaleDateString('en-US', {
          timeZone: 'UTC',
          month: 'short',
          day: 'numeric',
        });

  const yearSuffix =
    endParts.year !== todayYear || startParts.year !== todayYear
      ? `, ${endParts.year}`
      : '';

  return {
    title,
    range: `${startLabel} – ${endLabel}${yearSuffix}`,
  };
}

export function getEffectiveRoutineStartDate(
  startDate: string | null | undefined,
  todayDate: string,
  frequency: RoutineFrequency
): string {
  if (!startDate) return todayDate;
  if (startDate >= todayDate) return startDate;

  if (frequency === 'biweekly') {
    const todaySunday = getSundayOfWeek(todayDate);
    const startSunday = getSundayOfWeek(startDate);
    const todayParts = parseDateParts(todaySunday);
    const startParts = parseDateParts(startSunday);
    const diffDays = Math.round(
      (Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day) -
        Date.UTC(startParts.year, startParts.month - 1, startParts.day)) /
        DAY_MS
    );
    if (diffDays % 14 === 0) {
      return todayDate;
    }
    return addDays(todaySunday, 7);
  }

  return todayDate;
}

export function isRoutineActive(
  routine: Pick<PlanRoutine, 'endDate' | 'isActive' | 'isDeleted'>,
  todayDate: string
): boolean {
  if (routine.isDeleted) return false;
  if (routine.isActive === false) return false;
  return routine.endDate === null || routine.endDate >= todayDate;
}

export type RoutineStatusKind =
  | 'active'
  | 'ending'
  | 'off_week'
  | 'upcoming'
  | 'inactive';

export interface RoutineDisplayStatus {
  kind: RoutineStatusKind;
  label: string;
  isActive: boolean;
}

export function getRoutineDisplayStatus(
  routine: Pick<
    PlanRoutine,
    'frequency' | 'weekdays' | 'monthlyOrdinal' | 'startDate' | 'endDate' | 'isActive' | 'isDeleted'
  >,
  todayDate: string
): RoutineDisplayStatus {
  if (!isRoutineActive(routine, todayDate)) {
    return { kind: 'inactive', label: 'Not active', isActive: false };
  }
  if (routine.startDate > todayDate) {
    return {
      kind: 'upcoming',
      label: `Starts ${formatPlanMonthDay(routine.startDate)}`,
      isActive: true,
    };
  }
  if (routine.endDate !== null && routine.endDate >= todayDate) {
    return {
      kind: 'ending',
      label: `Active · Ends ${formatPlanMonthDay(routine.endDate)}`,
      isActive: true,
    };
  }
  if (routine.frequency !== 'weekly') {
    const thisSunday = getSundayOfWeek(todayDate);
    let matchesThisWeek = false;
    for (let i = 0; i < 7; i += 1) {
      if (routineMatchesDate(routine, addDays(thisSunday, i))) {
        matchesThisWeek = true;
        break;
      }
    }
    if (!matchesThisWeek) {
      return { kind: 'off_week', label: 'Active · Off week', isActive: true };
    }
  }
  return { kind: 'active', label: 'Active', isActive: true };
}

export function routineMatchesDate(
  routine: Pick<
    PlanRoutine,
    'frequency' | 'weekdays' | 'monthlyOrdinal' | 'startDate'
  > & {
    endDate?: string | null;
    isActive?: boolean;
  },
  dateStr: string
): boolean {
  if (routine.isActive === false && !routine.endDate) {
    return false;
  }
  if (dateStr < routine.startDate) {
    return false;
  }
  if (routine.endDate && dateStr > routine.endDate) {
    return false;
  }

  const dow = getWeekday(dateStr);
  if (!routine.weekdays.includes(dow)) {
    return false;
  }

  if (routine.frequency === 'weekly') {
    return true;
  }

  if (routine.frequency === 'biweekly') {
    const targetSunday = getSundayOfWeek(dateStr);
    const startSunday = getSundayOfWeek(routine.startDate);
    const targetParts = parseDateParts(targetSunday);
    const startParts = parseDateParts(startSunday);
    const diffDays = Math.round(
      (Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day) -
        Date.UTC(startParts.year, startParts.month - 1, startParts.day)) /
        DAY_MS
    );
    return diffDays % 14 === 0;
  }

  if (routine.frequency === 'monthly') {
    if (routine.monthlyOrdinal === -1) {
      return addDays(dateStr, 7).slice(5, 7) !== dateStr.slice(5, 7);
    }
    const { day } = parseDateParts(dateStr);
    const nth = Math.floor((day - 1) / 7) + 1;
    return nth === routine.monthlyOrdinal;
  }

  return false;
}

export interface ResolvedDatePlan {
  text: string | null;
  source: 'none' | 'routine' | 'override' | 'skip';
  routineText: string | null;
  matchingRoutines: PlanRoutine[];
}

export function resolvePlanForDate(
  dateStr: string,
  memberPlansByDate: ReadonlyMap<string, Pick<Plan, 'text' | 'isSkip'>>,
  memberRoutines: ReadonlyArray<PlanRoutine>
): ResolvedDatePlan {
  const matchingRoutines = memberRoutines.filter((r) => routineMatchesDate(r, dateStr));
  const routineText =
    matchingRoutines.length > 0
      ? matchingRoutines.map((r) => r.text).join(', ')
      : null;

  const entry = memberPlansByDate.get(dateStr);
  if (entry) {
    if (entry.isSkip) {
      return {
        text: null,
        source: 'skip',
        routineText,
        matchingRoutines,
      };
    }
    const clean = entry.text.trim();
    if (clean.length > 0) {
      return {
        text: clean,
        source: 'override',
        routineText,
        matchingRoutines,
      };
    }
  }

  if (routineText) {
    return {
      text: routineText,
      source: 'routine',
      routineText,
      matchingRoutines,
    };
  }

  return {
    text: null,
    source: 'none',
    routineText: null,
    matchingRoutines: [],
  };
}

export function getOrdinalOfDateInMonth(dateStr: string): MonthlyOrdinal {
  const { day } = parseDateParts(dateStr);
  const nth = Math.floor((day - 1) / 7) + 1;
  if (nth >= 5) {
    return -1;
  }
  return nth as 1 | 2 | 3 | 4;
}

export function formatMonthlyOrdinal(ordinal: MonthlyOrdinal): string {
  switch (ordinal) {
    case 1:
      return '1st';
    case 2:
      return '2nd';
    case 3:
      return '3rd';
    case 4:
      return '4th';
    case -1:
      return 'Last';
  }
}

export function formatRoutineScheduleSummary(
  routine: Pick<PlanRoutine, 'frequency' | 'weekdays' | 'monthlyOrdinal'>
): string {
  const sortedDays = [...routine.weekdays].sort((a, b) => a - b);
  if (routine.frequency === 'monthly') {
    const dayIdx = sortedDays[0] ?? 0;
    const ordLabel = formatMonthlyOrdinal(routine.monthlyOrdinal ?? 1);
    return `Monthly · ${ordLabel} ${LONG_WEEKDAYS[dayIdx]}`;
  }

  const dayList =
    sortedDays.length === 7
      ? 'Every day'
      : sortedDays.map((d) => SHORT_WEEKDAYS[d]).join(', ');
  const prefix = routine.frequency === 'weekly' ? 'Every week' : 'Every 2 weeks';
  return `${prefix} · ${dayList}`;
}

export function formatRoutineSourceCaption(
  matchingRoutines: ReadonlyArray<Pick<PlanRoutine, 'frequency'>>
): string {
  if (matchingRoutines.length === 0) return '';
  if (matchingRoutines.length === 1) {
    switch (matchingRoutines[0].frequency) {
      case 'weekly':
        return 'Repeats weekly';
      case 'biweekly':
        return 'Repeats every 2 weeks';
      case 'monthly':
        return 'Repeats monthly';
    }
  }
  return 'From routines';
}

export function buildRoutinesFromWeek(params: {
  weekDays: ReadonlyArray<WeekDayInfo>;
  resolvedTextByDate: ReadonlyMap<string, string>;
  frequency: 'weekly' | 'biweekly';
  startDate: string;
  todayDate: string;
}): { routines: PlanRoutineInput[]; redundantDates: string[] } {
  const { weekDays, resolvedTextByDate, frequency, startDate, todayDate } = params;
  const groups = new Map<string, number[]>();
  const redundantDates: string[] = [];

  for (const day of weekDays) {
    const clean = (resolvedTextByDate.get(day.date) ?? '').trim().slice(0, 200);
    if (!clean) continue;

    const dow = getWeekday(day.date);
    const existing = groups.get(clean);
    if (existing) {
      if (!existing.includes(dow)) existing.push(dow);
    } else {
      groups.set(clean, [dow]);
    }

    if (day.date >= todayDate) {
      redundantDates.push(day.date);
    }
  }

  const routines: PlanRoutineInput[] = [];
  for (const [text, weekdays] of groups.entries()) {
    routines.push({
      text,
      frequency,
      weekdays: [...weekdays].sort((a, b) => a - b),
      monthlyOrdinal: null,
      startDate,
    });
  }

  return { routines, redundantDates };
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

export type PlanSaveAction =
  | { kind: 'noop' }
  | { kind: 'save'; text: string; isSkip: boolean };

/**
 * Resolves how a draft plan input should be persisted relative to any underlying
 * repeating routine (creating a skip, custom override, routine reset, or plain save).
 */
export function computePlanSaveAction(
  draftValue: string,
  resolved: Pick<ResolvedDatePlan, 'routineText' | 'source' | 'text'>
): PlanSaveAction {
  const cleanedDraft = draftValue.trim().slice(0, 200);

  if (resolved.routineText !== null) {
    if (cleanedDraft === '') {
      if (resolved.source === 'skip') {
        return { kind: 'noop' };
      }
      return { kind: 'save', text: '', isSkip: true };
    }
    if (cleanedDraft === resolved.routineText) {
      if (resolved.source === 'override' || resolved.source === 'skip') {
        return { kind: 'save', text: '', isSkip: false };
      }
      return { kind: 'noop' };
    }
    if (resolved.source === 'override' && resolved.text === cleanedDraft) {
      return { kind: 'noop' };
    }
    return { kind: 'save', text: cleanedDraft, isSkip: false };
  }

  const currentText = resolved.text ?? '';
  if (cleanedDraft === currentText) {
    return { kind: 'noop' };
  }
  return { kind: 'save', text: cleanedDraft, isSkip: false };
}
