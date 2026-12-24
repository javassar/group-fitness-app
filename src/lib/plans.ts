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
export const MAX_CYCLE_DAYS = 90;

export function diffDatesDays(startDate: string, endDate: string): number {
  const startParts = parseDateParts(startDate);
  const endParts = parseDateParts(endDate);
  return Math.round(
    (Date.UTC(endParts.year, endParts.month - 1, endParts.day) -
      Date.UTC(startParts.year, startParts.month - 1, startParts.day)) /
      DAY_MS
  );
}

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
    | 'frequency'
    | 'weekdays'
    | 'monthlyOrdinal'
    | 'startDate'
    | 'endDate'
    | 'isActive'
    | 'isDeleted'
    | 'cycleDays'
    | 'anchorDate'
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
  if (routine.frequency !== 'weekly' && routine.frequency !== 'cycle') {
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
  if (
    routine.frequency === 'cycle' &&
    Array.isArray(routine.cycleDays) &&
    routine.cycleDays.length === 14
  ) {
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

export function getRoutineTextForDate(
  routine: Pick<
    PlanRoutine,
    'text' | 'frequency' | 'weekdays' | 'monthlyOrdinal' | 'startDate'
  > & {
    endDate?: string | null;
    isActive?: boolean;
    cycleDays?: string[] | null;
    anchorDate?: string | null;
  },
  dateStr: string
): string | null {
  if (routine.isActive === false && !routine.endDate) {
    return null;
  }
  if (dateStr < routine.startDate) {
    return null;
  }
  if (routine.endDate && dateStr > routine.endDate) {
    return null;
  }

  if (routine.frequency === 'cycle') {
    const days = routine.cycleDays ?? [];
    if (days.length === 0) {
      return null;
    }
    const anchor = routine.anchorDate || routine.startDate;
    const diff = diffDatesDays(anchor, dateStr);
    if (diff < 0) {
      return null;
    }
    const idx = diff % days.length;
    const slot = (days[idx] ?? '').trim();
    return slot.length > 0 ? slot : null;
  }

  const dow = getWeekday(dateStr);
  if (!routine.weekdays.includes(dow)) {
    return null;
  }

  if (routine.frequency === 'weekly') {
    return routine.text;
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
    return diffDays % 14 === 0 ? routine.text : null;
  }

  if (routine.frequency === 'monthly') {
    if (routine.monthlyOrdinal === -1) {
      return addDays(dateStr, 7).slice(5, 7) !== dateStr.slice(5, 7)
        ? routine.text
        : null;
    }
    const { day } = parseDateParts(dateStr);
    const nth = Math.floor((day - 1) / 7) + 1;
    return nth === routine.monthlyOrdinal ? routine.text : null;
  }

  return null;
}

export function routineMatchesDate(
  routine: Pick<
    PlanRoutine,
    'frequency' | 'weekdays' | 'monthlyOrdinal' | 'startDate'
  > & {
    text?: string;
    endDate?: string | null;
    isActive?: boolean;
    cycleDays?: string[] | null;
    anchorDate?: string | null;
  },
  dateStr: string
): boolean {
  return (
    getRoutineTextForDate(
      {
        ...routine,
        text: routine.text ?? 'match',
      },
      dateStr
    ) !== null
  );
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
  const matchingRoutines: PlanRoutine[] = [];
  const matchedTexts: string[] = [];
  for (const r of memberRoutines) {
    const slotText = getRoutineTextForDate(r, dateStr);
    if (slotText !== null) {
      matchingRoutines.push(r);
      matchedTexts.push(slotText);
    }
  }
  const routineText = matchedTexts.length > 0 ? matchedTexts.join(', ') : null;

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

function isSundayAlignedCycle(
  routine: Pick<PlanRoutine, 'cycleDays' | 'anchorDate' | 'startDate'>
): boolean {
  const days = routine.cycleDays ?? [];
  const anchor = routine.anchorDate || routine.startDate;
  return (days.length === 7 || days.length === 14) && Boolean(anchor) && getWeekday(anchor) === 0;
}

export function formatRoutineScheduleSummary(
  routine: Pick<
    PlanRoutine,
    'frequency' | 'weekdays' | 'monthlyOrdinal' | 'cycleDays' | 'anchorDate' | 'startDate'
  >
): string {
  if (routine.frequency === 'cycle') {
    const days = routine.cycleDays ?? [];
    if (days.length === 0) return 'Custom cycle';
    if (days.length === 1) {
      return `Every day · ${days[0]?.trim() || 'Rest'}`;
    }
    if (isSundayAlignedCycle(routine)) {
      const weekPart = days
        .slice(0, 7)
        .map((t, i) => (t.trim() ? `${SHORT_WEEKDAYS[i]}: ${t.trim()}` : null))
        .filter((s): s is string => s !== null);
      const isTwoWeekPattern =
        days.length === 14 && days.slice(7).every((t) => !t.trim());
      if (days.length === 7 || isTwoWeekPattern) {
        const prefix = isTwoWeekPattern ? 'Every 2 weeks' : 'Every week';
        return weekPart.length > 0 ? `${prefix} · ${weekPart.join(', ')}` : prefix;
      }
    }
    const entries = days.map((t, idx) => `Day ${idx + 1}: ${t.trim() || 'Rest'}`);
    return `Every ${days.length} days · ${entries.join(', ')}`;
  }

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
  matchingRoutines: ReadonlyArray<
    Pick<PlanRoutine, 'frequency' | 'cycleDays' | 'anchorDate' | 'startDate'>
  >
): string {
  if (matchingRoutines.length === 0) return '';
  if (matchingRoutines.length === 1) {
    const r = matchingRoutines[0];
    switch (r.frequency) {
      case 'weekly':
        return 'Repeats weekly';
      case 'biweekly':
        return 'Repeats every 2 weeks';
      case 'monthly':
        return 'Repeats monthly';
      case 'cycle': {
        const len = r.cycleDays?.length ?? 0;
        if (len === 1) return 'Repeats daily';
        if (len === 7 && isSundayAlignedCycle(r)) return 'Repeats weekly';
        if (
          len === 14 &&
          isSundayAlignedCycle(r) &&
          (r.cycleDays ?? []).slice(7).every((t) => !t.trim())
        ) {
          return 'Repeats every 2 weeks';
        }
        return `Repeats every ${len} days`;
      }
    }
  }
  return 'From routines';
}

export function getDefaultCycleRoutineName(cycleLength: number): string {
  if (cycleLength === 1) return 'Daily routine';
  return `${cycleLength}-day routine`;
}

export function buildCycleRoutineFromWeek(params: {
  name?: string;
  weekDays: ReadonlyArray<WeekDayInfo>;
  resolvedTextByDate: ReadonlyMap<string, string>;
  frequency: 'weekly' | 'biweekly';
  startDate: string;
  todayDate: string;
}): { routine: PlanRoutineInput | null; redundantDates: string[] } {
  const { name, weekDays, resolvedTextByDate, frequency, startDate, todayDate } = params;
  const slots = weekDays.map((day) =>
    (resolvedTextByDate.get(day.date) ?? '').trim().slice(0, 200)
  );
  if (!slots.some((s) => s.length > 0)) {
    return { routine: null, redundantDates: [] };
  }

  const cycleDays =
    frequency === 'biweekly' ? [...slots, ...Array(7).fill('')] : slots;
  const anchorDate = weekDays[0]?.date ?? startDate;
  const cleanName = (name ?? '').trim().slice(0, 200);
  const defaultName =
    frequency === 'biweekly' ? 'Every 2 weeks routine' : '7-day routine';

  const redundantDates = weekDays
    .filter((d) => d.date >= todayDate)
    .map((d) => d.date);

  return {
    routine: {
      text: cleanName || defaultName,
      frequency: 'cycle',
      weekdays: [],
      monthlyOrdinal: null,
      startDate,
      cycleDays,
      anchorDate,
    },
    redundantDates,
  };
}

export function buildCycleRoutineFromDates(params: {
  name?: string;
  dates: ReadonlyArray<string>;
  resolvedTextByDate: ReadonlyMap<string, string>;
  todayDate: string;
}): { routine: PlanRoutineInput | null; redundantDates: string[] } {
  const { name, dates, resolvedTextByDate, todayDate } = params;
  if (dates.length === 0 || dates.length > MAX_CYCLE_DAYS) {
    return { routine: null, redundantDates: [] };
  }
  const cycleDays = dates.map((d) =>
    (resolvedTextByDate.get(d) ?? '').trim().slice(0, 200)
  );
  if (!cycleDays.some((s) => s.length > 0)) {
    return { routine: null, redundantDates: [] };
  }

  const startDate = dates[0] >= todayDate ? dates[0] : todayDate;
  const cleanName = (name ?? '').trim().slice(0, 200);
  return {
    routine: {
      text: cleanName || getDefaultCycleRoutineName(cycleDays.length),
      frequency: 'cycle',
      weekdays: [],
      monthlyOrdinal: null,
      startDate,
      cycleDays,
      anchorDate: dates[0],
    },
    redundantDates: dates.filter((d) => d >= todayDate),
  };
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
