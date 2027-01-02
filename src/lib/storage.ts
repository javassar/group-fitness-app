// Safe localStorage access helpers.
// All storage calls are wrapped in try/catch blocks so the app does not crash
// if localStorage is blocked by private browsing mode or storage quotas.

import {
  DEFAULT_THEME,
  getBirthdayThemeOverride,
  getHolidayThemeOverride,
  getUpcomingHolidayOffer,
  isValidThemeId,
  type BirthdayMemberIdentity,
  type HolidayOffer,
  type ThemeId,
} from './themes';

const KEY_PASSCODE = 'gfa.passcode';
const KEY_MEMBER_ID = 'gfa.memberId';
const KEY_DEMO_MODE = 'gfa.demoMode';
const KEY_DEMO_MEMBER_ID = 'gfa.demoMemberId';
const KEY_INSTALL_HINT_DISMISSED = 'gfa.installHintDismissed';
const KEY_THEME = 'gfa.theme';
const KEY_HOLIDAY_DISMISSED = 'gfa.holidayThemeDismissed';
const KEY_HOLIDAY_EARLY_OPT_IN = 'gfa.holidayEarlyOptIn';
const KEY_HOLIDAY_PROMPT_DISMISSED = 'gfa.holidayPromptDismissed';
const KEY_UNFEASIBLE_DISMISSAL_PREFIX = 'gfa.unfeasibleDismissal';
const KEY_EARLY_GOAL_CONFIRMED_PREFIX = 'gfa.earlyGoalConfirmed';
const KEY_GOAL_SKIPPED_PREFIX = 'gfa.goalSetupSkipped';
const KEY_NO_GOAL_TODAY_DISMISSED_PREFIX = 'gfa.noGoalTodayDismissed';
const KEY_WRAPPED_DISMISSED_PREFIX = 'gfa.wrappedDismissedToday';
const KEY_WRAPPED_SEEN_PREFIX = 'gfa.wrappedAutoOpened';
const KEY_NEW_YEARS_ELIGIBLE_PREFIX = 'gfa.newYearsEligible';
const KEY_SMALL_WINS_MODE_PREFIX = 'gfa.smallWinsMode';
const KEY_SMALL_WINS_SEEN_PREFIX = 'gfa.smallWinsSeen';
const KEY_QUARTER_AUTO_OPENED_PREFIX = 'gfa.quarterAutoOpened';
const KEY_QUARTER_DISMISSED_PREFIX = 'gfa.quarterDismissed';

export type SmallWinsMode = 'off' | 'less' | 'more';

export type UnfeasibleDismissal =
  | { mode: 'year' }
  | { mode: 'until'; remindOnDate: string };

export function getStoredPasscode(): string | null {
  try {
    return localStorage.getItem(KEY_PASSCODE);
  } catch {
    return null;
  }
}

export function setStoredPasscode(passcode: string): void {
  try {
    localStorage.setItem(KEY_PASSCODE, passcode);
  } catch {
    // Ignore storage errors if private mode disables writes
  }
}

export function clearStoredPasscode(): void {
  try {
    localStorage.removeItem(KEY_PASSCODE);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredMemberId(): string | null {
  try {
    return localStorage.getItem(KEY_MEMBER_ID);
  } catch {
    return null;
  }
}

export function setStoredMemberId(memberId: string): void {
  try {
    localStorage.setItem(KEY_MEMBER_ID, memberId);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredMemberId(): void {
  try {
    localStorage.removeItem(KEY_MEMBER_ID);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllAuth(): void {
  clearStoredPasscode();
  clearStoredMemberId();
}

export function getStoredInstallHintDismissed(): boolean {
  try {
    return localStorage.getItem(KEY_INSTALL_HINT_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setStoredInstallHintDismissed(): void {
  try {
    localStorage.setItem(KEY_INSTALL_HINT_DISMISSED, '1');
  } catch {
    // Ignore storage errors
  }
}

export function getStoredDemoMode(): boolean {
  try {
    return localStorage.getItem(KEY_DEMO_MODE) === '1';
  } catch {
    return false;
  }
}

export function setStoredDemoMode(): void {
  try {
    localStorage.setItem(KEY_DEMO_MODE, '1');
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredDemoMode(): void {
  try {
    localStorage.removeItem(KEY_DEMO_MODE);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredDemoMemberId(): string | null {
  try {
    return localStorage.getItem(KEY_DEMO_MEMBER_ID);
  } catch {
    return null;
  }
}

export function setStoredDemoMemberId(memberId: string): void {
  try {
    localStorage.setItem(KEY_DEMO_MEMBER_ID, memberId);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredDemoMemberId(): void {
  try {
    localStorage.removeItem(KEY_DEMO_MEMBER_ID);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(KEY_THEME);
    return isValidThemeId(raw) ? raw : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function setStoredTheme(theme: ThemeId): void {
  try {
    localStorage.setItem(KEY_THEME, theme);
  } catch {
    // Ignore storage errors
  }
}

export function getDismissedHolidayKey(): string | null {
  try {
    return localStorage.getItem(KEY_HOLIDAY_DISMISSED);
  } catch {
    return null;
  }
}

export function setDismissedHolidayKey(key: string): void {
  try {
    localStorage.setItem(KEY_HOLIDAY_DISMISSED, key);
  } catch {
    // Ignore storage errors
  }
}

export function clearDismissedHolidayKey(): void {
  try {
    localStorage.removeItem(KEY_HOLIDAY_DISMISSED);
  } catch {
    // Ignore storage errors
  }
}

export function getEarlyHolidayOptInKey(): string | null {
  try {
    return localStorage.getItem(KEY_HOLIDAY_EARLY_OPT_IN);
  } catch {
    return null;
  }
}

export function getHolidayPromptDismissedKey(): string | null {
  try {
    return localStorage.getItem(KEY_HOLIDAY_PROMPT_DISMISSED);
  } catch {
    return null;
  }
}

function setStorageValue(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors
  }
}

function removeStorageValue(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export interface ResolveThemeOptions {
  allowNewYearsOverride?: boolean;
  signedInMember?: BirthdayMemberIdentity | null;
}

/**
 * Resolves the theme to display right now: signed-in member's birthday takeover
 * (unless dismissed for this year), else active holiday takeover (unless dismissed
 * for this holiday occurrence or gated for newcomers on New Year's), else active early
 * holiday opt-in through that holiday, otherwise the user's saved theme.
 */
export function resolveEffectiveTheme(
  now: Date = new Date(),
  options: ResolveThemeOptions = {}
): ThemeId {
  const { allowNewYearsOverride = true, signedInMember = null } = options;
  const birthdayOverride = getBirthdayThemeOverride(signedInMember, now);
  if (birthdayOverride && getDismissedHolidayKey() !== birthdayOverride.key) {
    return birthdayOverride.theme;
  }

  const override = getHolidayThemeOverride(now);
  if (
    override &&
    getDismissedHolidayKey() !== override.key &&
    (override.theme !== 'newyears' || allowNewYearsOverride)
  ) {
    return override.theme;
  }

  const offer = getUpcomingHolidayOffer(now);
  if (offer && getEarlyHolidayOptInKey() === offer.key) {
    return offer.theme;
  }

  return getStoredTheme();
}

/**
 * Returns the monthly early holiday opt-in offer if the user hasn't already dismissed
 * or opted into it (and isn't already using that holiday theme).
 */
export function getActiveHolidayOfferPrompt(now: Date = new Date()): HolidayOffer | null {
  const offer = getUpcomingHolidayOffer(now);
  if (!offer) return null;
  if (getHolidayPromptDismissedKey() === offer.key) return null;
  if (getEarlyHolidayOptInKey() === offer.key) return null;
  if (getStoredTheme() === offer.theme) return null;
  return offer;
}

/** Toggles early seasonal theme activation without overwriting the user's base theme. */
export function setEarlyHolidayOptIn(offerKey: string, enabled: boolean): void {
  if (enabled) {
    setStorageValue(KEY_HOLIDAY_EARLY_OPT_IN, offerKey);
    return;
  }
  if (getEarlyHolidayOptInKey() === offerKey) {
    removeStorageValue(KEY_HOLIDAY_EARLY_OPT_IN);
  }
}

/** Marks the monthly early-offer pop-up dismissed without affecting holiday-day auto-takeover. */
export function dismissHolidayOfferPrompt(offerKey: string): void {
  setStorageValue(KEY_HOLIDAY_PROMPT_DISMISSED, offerKey);
}

/**
 * Applies a manual Settings theme selection without erasing the user's regular theme
 * when opting back into an active holiday takeover.
 */
export function saveUserThemeChoice(
  nextTheme: ThemeId,
  now: Date = new Date(),
  options: ResolveThemeOptions = {}
): ThemeId {
  const { allowNewYearsOverride = true, signedInMember = null } = options;
  const birthdayOverride = getBirthdayThemeOverride(signedInMember, now);
  if (birthdayOverride) {
    if (nextTheme === birthdayOverride.theme) {
      clearDismissedHolidayKey();
      return birthdayOverride.theme;
    }
    setDismissedHolidayKey(birthdayOverride.key);
    const offer = getUpcomingHolidayOffer(now);
    if (offer && getEarlyHolidayOptInKey() === offer.key && nextTheme !== offer.theme) {
      removeStorageValue(KEY_HOLIDAY_EARLY_OPT_IN);
      setStorageValue(KEY_HOLIDAY_PROMPT_DISMISSED, offer.key);
    }
    setStoredTheme(nextTheme);
    return nextTheme;
  }

  const override = getHolidayThemeOverride(now);
  const overrideActive =
    override !== null && (override.theme !== 'newyears' || allowNewYearsOverride);
  if (overrideActive && override) {
    if (nextTheme === override.theme) {
      clearDismissedHolidayKey();
      return override.theme;
    }
    setDismissedHolidayKey(override.key);
    if (getEarlyHolidayOptInKey() === override.key) {
      removeStorageValue(KEY_HOLIDAY_EARLY_OPT_IN);
    }
  }

  const offer = getUpcomingHolidayOffer(now);
  if (offer && getEarlyHolidayOptInKey() === offer.key && nextTheme !== offer.theme) {
    removeStorageValue(KEY_HOLIDAY_EARLY_OPT_IN);
    setStorageValue(KEY_HOLIDAY_PROMPT_DISMISSED, offer.key);
  }

  setStoredTheme(nextTheme);
  return nextTheme;
}

function unfeasibleDismissalKey(
  memberId: string,
  year: number,
  isDemo: boolean
): string {
  const scope = isDemo ? 'demo' : 'live';
  return `${KEY_UNFEASIBLE_DISMISSAL_PREFIX}.${scope}.${year}.${memberId}`;
}

/** Reads a member's saved dismissal choice for the "Goal No Longer Achievable" modal. */
export function getUnfeasibleGoalDismissal(
  memberId: string,
  year: number,
  isDemo = false
): UnfeasibleDismissal | null {
  try {
    const raw = localStorage.getItem(unfeasibleDismissalKey(memberId, year, isDemo));
    if (!raw) return null;
    if (raw === 'year') return { mode: 'year' };
    if (raw.startsWith('until:')) {
      const remindOnDate = raw.slice('until:'.length);
      if (/^\d{4}-\d{2}-\d{2}$/.test(remindOnDate)) {
        return { mode: 'until', remindOnDate };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Saves either a rest-of-year dismissal or a remind-tomorrow date for a member and year. */
export function setUnfeasibleGoalDismissal(
  memberId: string,
  year: number,
  dismissal: UnfeasibleDismissal,
  isDemo = false
): void {
  const value =
    dismissal.mode === 'year' ? 'year' : `until:${dismissal.remindOnDate}`;
  setStorageValue(unfeasibleDismissalKey(memberId, year, isDemo), value);
}

/** Clears any saved dismissal so a newly adjusted goal can alert if needed later. */
export function clearUnfeasibleGoalDismissal(
  memberId: string,
  year: number,
  isDemo = false
): void {
  removeStorageValue(unfeasibleDismissalKey(memberId, year, isDemo));
}

/** Returns true when the saved dismissal hides the alert on `todayDate`. */
export function isUnfeasibleGoalDismissedOnDate(
  dismissal: UnfeasibleDismissal | null,
  todayDate: string
): boolean {
  if (!dismissal) return false;
  if (dismissal.mode === 'year') return true;
  return todayDate < dismissal.remindOnDate;
}

function earlyGoalConfirmedKey(
  memberId: string,
  year: number,
  isDemo: boolean
): string {
  const scope = isDemo ? 'demo' : 'live';
  return `${KEY_EARLY_GOAL_CONFIRMED_PREFIX}.${scope}.${year}.${memberId}`;
}

export function getEarlyGoalConfirmed(
  memberId: string,
  year: number,
  isDemo = false
): boolean {
  try {
    return localStorage.getItem(earlyGoalConfirmedKey(memberId, year, isDemo)) === '1';
  } catch {
    return false;
  }
}

export function setEarlyGoalConfirmed(
  memberId: string,
  year: number,
  isDemo = false
): void {
  setStorageValue(earlyGoalConfirmedKey(memberId, year, isDemo), '1');
}

function wrappedScopedKey(
  prefix: string,
  memberId: string,
  year: number,
  isDemo: boolean
): string {
  return `${prefix}.${isDemo ? 'demo' : 'live'}.${year}.${memberId}`;
}

function getScopedFlag(
  prefix: string,
  memberId: string,
  year: number,
  isDemo = false
): boolean {
  try {
    return (
      localStorage.getItem(wrappedScopedKey(prefix, memberId, year, isDemo)) === '1'
    );
  } catch {
    return false;
  }
}

function setScopedFlag(
  prefix: string,
  memberId: string,
  year: number,
  isDemo = false
): void {
  setStorageValue(wrappedScopedKey(prefix, memberId, year, isDemo), '1');
}

function clearScopedFlag(
  prefix: string,
  memberId: string,
  year: number,
  isDemo = false
): void {
  removeStorageValue(wrappedScopedKey(prefix, memberId, year, isDemo));
}

export function getGoalSetupSkipped(
  memberId: string,
  year: number,
  isDemo = false
): boolean {
  return getScopedFlag(KEY_GOAL_SKIPPED_PREFIX, memberId, year, isDemo);
}

export function setGoalSetupSkipped(
  memberId: string,
  year: number,
  isDemo = false
): void {
  setScopedFlag(KEY_GOAL_SKIPPED_PREFIX, memberId, year, isDemo);
}

export function clearGoalSetupSkipped(
  memberId: string,
  year: number,
  isDemo = false
): void {
  clearScopedFlag(KEY_GOAL_SKIPPED_PREFIX, memberId, year, isDemo);
}

export function getNoGoalTodayBannerDismissed(
  memberId: string,
  year: number,
  isDemo = false
): boolean {
  return getScopedFlag(KEY_NO_GOAL_TODAY_DISMISSED_PREFIX, memberId, year, isDemo);
}

export function setNoGoalTodayBannerDismissed(
  memberId: string,
  year: number,
  isDemo = false
): void {
  setScopedFlag(KEY_NO_GOAL_TODAY_DISMISSED_PREFIX, memberId, year, isDemo);
}

export function clearNoGoalTodayBannerDismissed(
  memberId: string,
  year: number,
  isDemo = false
): void {
  clearScopedFlag(KEY_NO_GOAL_TODAY_DISMISSED_PREFIX, memberId, year, isDemo);
}

export function getWrappedDismissedFromToday(
  memberId: string,
  wrappedYear: number,
  isDemo = false
): boolean {
  return getScopedFlag(KEY_WRAPPED_DISMISSED_PREFIX, memberId, wrappedYear, isDemo);
}

export function setWrappedDismissedFromToday(
  memberId: string,
  wrappedYear: number,
  isDemo = false
): void {
  setScopedFlag(KEY_WRAPPED_DISMISSED_PREFIX, memberId, wrappedYear, isDemo);
}

export function getWrappedAutoOpened(
  memberId: string,
  wrappedYear: number,
  isDemo = false
): boolean {
  return getScopedFlag(KEY_WRAPPED_SEEN_PREFIX, memberId, wrappedYear, isDemo);
}

export function setWrappedAutoOpened(
  memberId: string,
  wrappedYear: number,
  isDemo = false
): void {
  setScopedFlag(KEY_WRAPPED_SEEN_PREFIX, memberId, wrappedYear, isDemo);
}

export function getStoredNewYearsEligible(
  memberId: string,
  newYearsYear: number,
  isDemo = false
): boolean | null {
  try {
    const val = localStorage.getItem(
      wrappedScopedKey(KEY_NEW_YEARS_ELIGIBLE_PREFIX, memberId, newYearsYear, isDemo)
    );
    if (val === '1') return true;
    if (val === '0') return false;
    return null;
  } catch {
    return null;
  }
}

export function setStoredNewYearsEligible(
  memberId: string,
  newYearsYear: number,
  eligible: boolean,
  isDemo = false
): void {
  setStorageValue(
    wrappedScopedKey(KEY_NEW_YEARS_ELIGIBLE_PREFIX, memberId, newYearsYear, isDemo),
    eligible ? '1' : '0'
  );
}

function smallWinsModeKey(memberId: string, isDemo: boolean): string {
  return `${KEY_SMALL_WINS_MODE_PREFIX}.${isDemo ? 'demo' : 'live'}.${memberId}`;
}

export function getStoredSmallWinsMode(
  memberId: string,
  isDemo = false
): SmallWinsMode {
  try {
    const val = localStorage.getItem(smallWinsModeKey(memberId, isDemo));
    if (val === 'less' || val === 'more') return val;
    return 'off';
  } catch {
    return 'off';
  }
}

export function setStoredSmallWinsMode(
  memberId: string,
  mode: SmallWinsMode,
  isDemo = false
): void {
  if (mode === 'off') {
    removeStorageValue(smallWinsModeKey(memberId, isDemo));
    return;
  }
  setStorageValue(smallWinsModeKey(memberId, isDemo), mode);
}

export function getSeenSmallWinIds(
  memberId: string,
  year: number,
  isDemo = false
): Set<string> {
  try {
    const raw = localStorage.getItem(
      wrappedScopedKey(KEY_SMALL_WINS_SEEN_PREFIX, memberId, year, isDemo)
    );
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function markSmallWinSeen(
  memberId: string,
  year: number,
  winId: string,
  isDemo = false
): Set<string> {
  const next = getSeenSmallWinIds(memberId, year, isDemo);
  next.add(winId);
  const trimmed = Array.from(next).slice(-200);
  setStorageValue(
    wrappedScopedKey(KEY_SMALL_WINS_SEEN_PREFIX, memberId, year, isDemo),
    JSON.stringify(trimmed)
  );
  return new Set(trimmed);
}

export function isWrappedPreviewQueryParam(
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): boolean {
  try {
    const params = new URLSearchParams(search);
    return params.get('wrappedPreview') === '1';
  } catch {
    return false;
  }
}

export function isDoodleGalleryQueryParam(
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): boolean {
  try {
    const params = new URLSearchParams(search);
    return params.get('doodleGallery') === '1';
  } catch {
    return false;
  }
}

export type QuarterPreviewParam = 'auto' | 1 | 2 | 3 | null;

function quarterScopedKey(
  prefix: string,
  memberId: string,
  year: number,
  quarter: 1 | 2 | 3,
  isDemo: boolean
): string {
  return `${prefix}.${isDemo ? 'demo' : 'live'}.${year}.Q${quarter}.${memberId}`;
}

export function getQuarterAutoOpened(
  memberId: string,
  year: number,
  quarter: 1 | 2 | 3,
  isDemo = false
): boolean {
  try {
    return (
      localStorage.getItem(
        quarterScopedKey(KEY_QUARTER_AUTO_OPENED_PREFIX, memberId, year, quarter, isDemo)
      ) === '1'
    );
  } catch {
    return false;
  }
}

export function setQuarterAutoOpened(
  memberId: string,
  year: number,
  quarter: 1 | 2 | 3,
  isDemo = false
): void {
  setStorageValue(
    quarterScopedKey(KEY_QUARTER_AUTO_OPENED_PREFIX, memberId, year, quarter, isDemo),
    '1'
  );
}

export function getQuarterDismissedFromToday(
  memberId: string,
  year: number,
  quarter: 1 | 2 | 3,
  isDemo = false
): boolean {
  try {
    return (
      localStorage.getItem(
        quarterScopedKey(KEY_QUARTER_DISMISSED_PREFIX, memberId, year, quarter, isDemo)
      ) === '1'
    );
  } catch {
    return false;
  }
}

export function setQuarterDismissedFromToday(
  memberId: string,
  year: number,
  quarter: 1 | 2 | 3,
  isDemo = false
): void {
  setStorageValue(
    quarterScopedKey(KEY_QUARTER_DISMISSED_PREFIX, memberId, year, quarter, isDemo),
    '1'
  );
}

export function getQuarterPreviewQueryParam(
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): QuarterPreviewParam {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('quarterPreview')?.trim().toLowerCase();
    if (!raw) return null;
    if (raw === '1' || raw === 'auto' || raw === 'true') return 'auto';
    if (raw === 'q1') return 1;
    if (raw === 'q2' || raw === '2') return 2;
    if (raw === 'q3' || raw === '3') return 3;
    return null;
  } catch {
    return null;
  }
}
