// Date and time zone helper functions.
// All calendar arithmetic uses UTC methods to prevent off-by-one errors caused by local daylight saving transitions.

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map((val) => parseInt(val, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function isDemoRuntimeActive(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const useMock = import.meta.env.VITE_USE_MOCK;
  if (useMock === 'true' || !url || !anonKey) {
    return true;
  }
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const demoParam = params.get('demo')?.toLowerCase();
    if (demoParam === '1' || demoParam === 'true') {
      return true;
    }
    return window.localStorage.getItem('gfa.demoMode') === '1';
  } catch {
    return false;
  }
}

/**
 * Reads an optional `?demoDate=YYYY-MM-DD` query override for interactive testing.
 */
export function getDemoDateQueryParam(
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): string | null {
  if (!search) return null;
  try {
    const value = new URLSearchParams(search).get('demoDate')?.trim();
    if (!value || !isValidCalendarDate(value)) return null;
    return value;
  } catch {
    return null;
  }
}

export function todayLocal(): string {
  if (isDemoRuntimeActive()) {
    const demoDate = getDemoDateQueryParam();
    if (demoDate) return demoDate;
  }
  // 'en-CA' outputs YYYY-MM-DD format using the browser's local time zone
  return new Date().toLocaleDateString('en-CA');
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map((val) => parseInt(val, 10));
  return { year: y, month: m, day: d };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function dayOfYear(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  // Pure UTC day subtraction prevents daylight saving time offset bugs
  const currentUtc = Date.UTC(year, month - 1, day);
  const startUtc = Date.UTC(year, 0, 1);
  return Math.round((currentUtc - startUtc) / 86400000) + 1;
}

export function addDays(dateStr: string, days: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const targetUtc = Date.UTC(year, month - 1, day) + days * 86400000;
  const d = new Date(targetUtc);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dayStr = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dayStr}`;
}

export function getYesterday(dateStr: string): string {
  return addDays(dateStr, -1);
}

export function getDateRangeDescending(startDate: string, endDate: string): string[] {
  if (startDate > endDate) {
    return [];
  }
  const { year: sYear, month: sMonth, day: sDay } = parseDateParts(startDate);
  const { year: eYear, month: eMonth, day: eDay } = parseDateParts(endDate);
  let currentUtc = Date.UTC(eYear, eMonth - 1, eDay);
  const startUtc = Date.UTC(sYear, sMonth - 1, sDay);

  const dates: string[] = [];
  while (currentUtc >= startUtc) {
    const d = new Date(currentUtc);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${day}`);
    currentUtc -= 86400000;
  }
  return dates;
}

export function getDateRangeAscending(startDate: string, endDate: string): string[] {
  if (startDate > endDate) {
    return [];
  }
  const { year: sYear, month: sMonth, day: sDay } = parseDateParts(startDate);
  const { year: eYear, month: eMonth, day: eDay } = parseDateParts(endDate);
  let currentUtc = Date.UTC(sYear, sMonth - 1, sDay);
  const endUtc = Date.UTC(eYear, eMonth - 1, eDay);

  const dates: string[] = [];
  while (currentUtc <= endUtc) {
    const d = new Date(currentUtc);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${day}`);
    currentUtc += 86400000;
  }
  return dates;
}

export function getUnloggedDates(
  year: number,
  memberToday: string,
  loggedDates: Set<string> | string[]
): string[] {
  const yearStart = `${year}-01-01`;
  const yesterday = getYesterday(memberToday);

  // If yesterday is prior to the start of the year (e.g. on Jan 1), there are no unlogged days yet
  if (yesterday < yearStart) {
    return [];
  }

  const yearEnd = `${year}-12-31`;
  const effectiveEnd = yesterday > yearEnd ? yearEnd : yesterday;

  if (effectiveEnd < yearStart) {
    return [];
  }

  const logSet = loggedDates instanceof Set ? loggedDates : new Set(loggedDates);
  const allDays = getDateRangeDescending(yearStart, effectiveEnd);
  return allDays.filter((date) => !logSet.has(date));
}

export function formatDateLong(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateShort(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export interface WeekDayInfo {
  date: string;
  label: string;
  dayName: string;
}

export function getCurrentWeekDates(dateStr: string): WeekDayInfo[] {
  const { year, month, day } = parseDateParts(dateStr);
  const currentUtc = Date.UTC(year, month - 1, day);
  const d = new Date(currentUtc);
  const dayOfWeek = d.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const daysSinceSunday = dayOfWeek; // Sunday is index 0
  const sundayUtc = currentUtc - daysSinceSunday * 86400000;

  const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const week: WeekDayInfo[] = [];

  for (let i = 0; i < 7; i++) {
    const dayUtc = sundayUtc + i * 86400000;
    const dateObj = new Date(dayUtc);
    const y = dateObj.getUTCFullYear();
    const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
    const dVal = String(dateObj.getUTCDate()).padStart(2, '0');
    week.push({
      date: `${y}-${m}-${dVal}`,
      label: labels[i],
      dayName: dayNames[i],
    });
  }

  return week;
}

/**
 * Returns the earliest date a member may backlog/edit for `todayDate`:
 * normally Jan 1 of the current year, extended up to 7 days back into
 * December during Jan 1-7 and phasing out by Jan 8.
 */
export function getBacklogMinDate(todayDate: string): string {
  const yearStart = `${todayDate.slice(0, 4)}-01-01`;
  const graceStart = addDays(todayDate, -7);
  return graceStart < yearStart ? graceStart : yearStart;
}

export function resolveSelectedDateOnRollover({
  selectedDate,
  prevTodayDate,
  nextTodayDate,
  minDate,
}: {
  selectedDate: string;
  prevTodayDate: string;
  nextTodayDate: string;
  minDate: string;
}): string {
  if (
    selectedDate === prevTodayDate ||
    selectedDate > nextTodayDate ||
    selectedDate < minDate
  ) {
    return nextTodayDate;
  }
  return selectedDate;
}
