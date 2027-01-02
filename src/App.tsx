import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DataClient,
  DayLog,
  DayStatus,
  Goal,
  GoalChange,
  GoalHistoryEntry,
  GroupStatsRow,
  GroupYearLogEntry,
  Member,
  MemberGoal,
  MemberPause,
  MemberPauseInput,
  MemberWorkedOutDate,
  Plan,
  PlanRoutine,
  PlanRoutineInput,
  WrappedNoteStatus,
} from './data/types';
import {
  createDataClient,
  getDemoPresetQueryParam,
  isDemoQueryParam,
  isMockMode,
} from './data';
import { DEMO_DEFAULT_MEMBER_ID } from './data/mockClient';
import {
  addDays,
  daysInYear,
  deviceTimeZone,
  getBacklogMinDate,
  getDemoDateQueryParam,
  parseDateParts,
  todayLocal,
} from './lib/dates';
import {
  computeRequiredWeeklyPace,
  GOALS_START_YEAR,
  isLastTwoWeeksOfYear,
} from './lib/goals';
import {
  computeMemberPauseSummary,
  computeMemberYearAccounting,
  getUnloggedPastDates,
} from './lib/pauses';
import { getPlannerFetchRange, resolvePlanForDate } from './lib/plans';
import { isIOS, isStandalone } from './lib/platform';
import { createPushSyncManager } from './lib/push';
import {
  clearAllAuth,
  clearGoalSetupSkipped,
  clearNoGoalTodayBannerDismissed,
  clearStoredDemoMemberId,
  clearStoredDemoMode,
  clearStoredMemberId,
  clearUnfeasibleGoalDismissal,
  dismissHolidayOfferPrompt,
  getActiveHolidayOfferPrompt,
  getEarlyGoalConfirmed,
  getEarlyHolidayOptInKey,
  getGoalSetupSkipped,
  getNoGoalTodayBannerDismissed,
  getQuarterAutoOpened,
  getQuarterDismissedFromToday,
  getQuarterPreviewQueryParam,
  getSeenSmallWinIds,
  getStoredDemoMemberId,
  getStoredDemoMode,
  getStoredInstallHintDismissed,
  getStoredMemberId,
  getStoredNewYearsEligible,
  getStoredPasscode,
  getStoredSmallWinsMode,
  getStoredTheme,
  getUnfeasibleGoalDismissal,
  getWrappedAutoOpened,
  getWrappedDismissedFromToday,
  isDoodleGalleryQueryParam,
  isUnfeasibleGoalDismissedOnDate,
  isWrappedPreviewQueryParam,
  markSmallWinSeen,
  resolveEffectiveTheme,
  saveUserThemeChoice,
  setEarlyGoalConfirmed,
  setEarlyHolidayOptIn,
  setGoalSetupSkipped,
  setNoGoalTodayBannerDismissed,
  setQuarterAutoOpened,
  setQuarterDismissedFromToday,
  setStoredDemoMemberId,
  setStoredDemoMode,
  setStoredInstallHintDismissed,
  setStoredMemberId,
  setStoredNewYearsEligible,
  setStoredSmallWinsMode,
  setUnfeasibleGoalDismissal,
  setWrappedAutoOpened,
  setWrappedDismissedFromToday,
  type SmallWinsMode,
  type UnfeasibleDismissal,
} from './lib/storage';
import { computeYearWrapped } from './lib/wrapped';
import {
  buildSampleQuarterlySummary,
  computeQuarterlyCheckIn,
  getActiveQuarterWindow,
} from './lib/quarterly';
import { QuarterlyCheckInModal } from './components/QuarterlyCheckInModal';
import {
  applyTheme,
  getBirthdayThemeOverride,
  type HolidayOffer,
  type ThemeId,
} from './lib/themes';
import { WrappedModal } from './components/WrappedModal';
import { WrappedDoodleGallery } from './components/WrappedDoodles';
import { PasscodeScreen } from './screens/PasscodeScreen';
import { NamePickerScreen } from './screens/NamePickerScreen';
import { GoalSetupScreen } from './screens/GoalSetupScreen';
import { GoalChangeScreen } from './screens/GoalChangeScreen';
import { TodayScreen } from './screens/TodayScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { PlannerScreen } from './screens/PlannerScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { HolidayOfferModal } from './components/HolidayOfferModal';
import { EarlyGoalConfirmModal } from './components/EarlyGoalConfirmModal';
import { UnfeasibleGoalModal } from './components/UnfeasibleGoalModal';
import { TabBar, type TabType } from './components/TabBar';

function mergePlanRanges(
  ranges: ReadonlyArray<{ startDate: string; endDate: string }>,
  addition: { startDate: string; endDate: string }
): { startDate: string; endDate: string }[] {
  const merged = [...ranges, addition].sort((a, b) =>
    a.startDate.localeCompare(b.startDate)
  );
  const collapsed: { startDate: string; endDate: string }[] = [];
  for (const item of merged) {
    const prev = collapsed[collapsed.length - 1];
    if (!prev || item.startDate > prev.endDate) {
      collapsed.push({ ...item });
    } else if (item.endDate > prev.endDate) {
      prev.endDate = item.endDate;
    }
  }
  return collapsed;
}

function isMissingRpcError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /could not find the function|does not exist|schema cache/i.test(msg);
}

const NEW_YEARS_MIN_WORKOUTS = 5;

function toLocalDate(dateStr: string): Date {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(year, month - 1, day);
}

export function App() {
  const isEnvMock = isMockMode();
  const [passcode, setPasscode] = useState<string | null>(() => getStoredPasscode());
  const [memberId, setMemberId] = useState<string | null>(() => getStoredMemberId());
  const [demoMode, setDemoMode] = useState<boolean>(() => {
    if (isDemoQueryParam()) {
      setStoredDemoMode();
      if (!getStoredDemoMemberId()) {
        setStoredDemoMemberId(DEMO_DEFAULT_MEMBER_ID);
      }
      return true;
    }
    return getStoredDemoMode();
  });
  const [demoMemberId, setDemoMemberId] = useState<string | null>(() => {
    if (isDemoQueryParam() || getStoredDemoMode()) {
      return getStoredDemoMemberId() ?? DEMO_DEFAULT_MEMBER_ID;
    }
    return null;
  });

  const isDemo = isEnvMock || demoMode;
  const effectivePasscode = demoMode ? 'test' : passcode;
  const effectiveMemberId = demoMode ? demoMemberId : memberId;
  const [pushSync] = useState(() => createPushSyncManager());

  useEffect(() => {
    pushSync.syncActiveMemberId(isDemo ? null : memberId);
  }, [pushSync, isDemo, memberId]);

  // Active DataClient instance based on demo mode or the stored passcode
  const [client, setClient] = useState<DataClient>(() =>
    demoMode
      ? createDataClient('test', { forceDemo: true })
      : createDataClient(passcode ?? '')
  );

  const [members, setMembers] = useState<Member[]>([]);
  const [statsRows, setStatsRows] = useState<GroupStatsRow[]>([]);
  const [memberLogs, setMemberLogs] = useState<DayLog[]>([]);
  const [viewingMemberLogs, setViewingMemberLogs] = useState<DayLog[]>([]);
  const [memberGoals, setMemberGoals] = useState<MemberGoal[]>([]);
  const [nextYearGoals, setNextYearGoals] = useState<MemberGoal[]>([]);
  const [goalChanges, setGoalChanges] = useState<GoalChange[]>([]);
  const [memberPauses, setMemberPauses] = useState<MemberPause[]>([]);
  const [prevYearPauses, setPrevYearPauses] = useState<MemberPause[]>([]);
  const [groupWorkedOutDates, setGroupWorkedOutDates] = useState<MemberWorkedOutDate[]>([]);
  const [goalHistory, setGoalHistory] = useState<GoalHistoryEntry[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planRoutines, setPlanRoutines] = useState<PlanRoutine[]>([]);
  const loadedPlanRangesRef = useRef<{ startDate: string; endDate: string }[]>([]);
  const pendingPlanRangesRef = useRef<Set<string>>(new Set());
  const inFlightPlanKeysRef = useRef<Set<string>>(new Set());
  const [plannerDrafts, setPlannerDrafts] = useState<Record<string, string>>({});
  const [isChangingGoal, setIsChangingGoal] = useState(false);
  const [isSettingCurrentGoal, setIsSettingCurrentGoal] = useState(false);
  const [editingNextYearGoal, setEditingNextYearGoal] = useState(false);
  const [sessionSkippedGoalKeys, setSessionSkippedGoalKeys] = useState<string[]>([]);
  const [sessionNoGoalDismissedKeys, setSessionNoGoalDismissedKeys] = useState<string[]>([]);
  const [skipFrictionPassage, setSkipFrictionPassage] = useState(false);
  const [isPenaltyFreeGoalChange, setIsPenaltyFreeGoalChange] = useState(false);
  const [sessionConfirmedEarlyGoalKey, setSessionConfirmedEarlyGoalKey] = useState<string | null>(
    null
  );
  const [wrappedDataset, setWrappedDataset] = useState<{
    year: number;
    logs: GroupYearLogEntry[];
    goals: MemberGoal[];
    goalHistory: GoalHistoryEntry[];
    pauses: MemberPause[];
    plans: Plan[];
  } | null>(null);
  const [wrappedNoteStatus, setWrappedNoteStatus] = useState<WrappedNoteStatus>({
    incomingNote: null,
    hasNextYearNote: false,
  });
  const [isWrappedOpen, setIsWrappedOpen] = useState(false);
  const [sessionWrappedHandledKeys, setSessionWrappedHandledKeys] = useState<string[]>([]);
  const [sessionWrappedDismissedKey, setSessionWrappedDismissedKey] = useState<string | null>(
    null
  );
  const [quarterYearLogs, setQuarterYearLogs] = useState<GroupYearLogEntry[] | null>(null);
  const [isQuarterOpen, setIsQuarterOpen] = useState(false);
  const [sessionQuarterDismissedKey, setSessionQuarterDismissedKey] = useState<string | null>(
    null
  );
  const [sessionUnfeasibleDismissal, setSessionUnfeasibleDismissal] = useState<{
    key: string;
    dismissal: UnfeasibleDismissal;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<TabType>('today');
  const [historyViewingMemberId, setHistoryViewingMemberId] = useState<string | null>(null);
  const [historyInitialOnlyUnlogged, setHistoryInitialOnlyUnlogged] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    onRetry?: () => void;
  } | null>(null);
  const [goalErrorMessage, setGoalErrorMessage] = useState<string | null>(null);

  // Track the current local day to detect midnight day rollover
  const [currentDate, setCurrentDate] = useState(() => todayLocal());
  const currentDateRef = useRef(currentDate);
  const loadSeqRef = useRef(0);
  const sessionEpochRef = useRef(0);
  const historySelectSeqRef = useRef(0);
  const isLoadingInFlightRef = useRef(false);
  const lastLoadStartedAtRef = useRef(0);
  const loadDataRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const ensurePlannerRangeRef = useRef<(startDate: string, endDate: string) => Promise<void>>(
    () => Promise.resolve()
  );

  const [installHintDismissed, setInstallHintDismissed] = useState(() =>
    getStoredInstallHintDismissed()
  );
  const [themeRevision, setThemeRevision] = useState(0);
  const [smallWinsRevision, setSmallWinsRevision] = useState(0);
  const [holidayOfferPrompt, setHolidayOfferPrompt] = useState<HolidayOffer | null>(() =>
    getActiveHolidayOfferPrompt(toLocalDate(todayLocal()))
  );
  const [holidayPromptEnabled, setHolidayPromptEnabled] = useState<boolean>(() => {
    const offer = getActiveHolidayOfferPrompt(toLocalDate(todayLocal()));
    return offer !== null && getEarlyHolidayOptInKey() === offer.key;
  });

  useEffect(() => {
    currentDateRef.current = currentDate;
  }, [currentDate]);

  const syncWithClock = useCallback((dateStr = currentDateRef.current) => {
    setThemeRevision((v) => v + 1);
    const nextOffer = getActiveHolidayOfferPrompt(toLocalDate(dateStr));
    setHolidayOfferPrompt((prev) =>
      prev?.key === nextOffer?.key ? prev : nextOffer
    );
    setHolidayPromptEnabled(
      nextOffer !== null && getEarlyHolidayOptInKey() === nextOffer.key
    );
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncWithClock();
      }
    };
    const handleFocus = () => {
      syncWithClock();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [syncWithClock]);

  const currentYear = parseInt(currentDate.slice(0, 4), 10);
  const [prevYear, setPrevYear] = useState(currentYear);

  const monthDay = currentDate.slice(5, 10);
  const newYearsThemeYear =
    monthDay === '12-31'
      ? currentYear + 1
      : monthDay === '01-01'
      ? currentYear
      : null;
  const signedInEndingOrPrevYearWorkouts = !effectiveMemberId || !hasLoadedInitial
    ? 0
    : monthDay === '12-31'
    ? groupWorkedOutDates.length > 0
      ? groupWorkedOutDates.filter((d) => d.memberId === effectiveMemberId).length
      : memberLogs.filter((l) => l.status === 'worked_out').length
    : monthDay === '01-01' && wrappedDataset?.year === currentYear - 1
    ? wrappedDataset.logs.filter(
        (l) => l.memberId === effectiveMemberId && l.status === 'worked_out'
      ).length
    : 0;
  const liveNewYearsEligible = signedInEndingOrPrevYearWorkouts >= NEW_YEARS_MIN_WORKOUTS;
  const cachedNewYearsEligible =
    effectiveMemberId && newYearsThemeYear !== null
      ? getStoredNewYearsEligible(effectiveMemberId, newYearsThemeYear, isDemo)
      : null;
  const allowNewYearsOverride =
    Boolean(effectiveMemberId) &&
    (hasLoadedInitial ? liveNewYearsEligible : (cachedNewYearsEligible ?? true));

  useEffect(() => {
    if (!hasLoadedInitial || !effectiveMemberId || newYearsThemeYear === null) {
      return;
    }
    setStoredNewYearsEligible(
      effectiveMemberId,
      newYearsThemeYear,
      liveNewYearsEligible,
      isDemo
    );
  }, [
    hasLoadedInitial,
    effectiveMemberId,
    newYearsThemeYear,
    liveNewYearsEligible,
    isDemo,
  ]);

  const currentClockDate = toLocalDate(currentDate);
  const signedInMemberForTheme =
    members.find((m) => m.id === effectiveMemberId) ?? null;
  const birthdayOverride = getBirthdayThemeOverride(
    signedInMemberForTheme,
    currentClockDate
  );
  // themeRevision triggers re-evaluation after localStorage theme mutations or tab wake.
  const theme: ThemeId =
    themeRevision >= 0
      ? resolveEffectiveTheme(currentClockDate, {
          allowNewYearsOverride,
          signedInMember: signedInMemberForTheme,
        })
      : getStoredTheme();

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleSelectTheme = (nextTheme: ThemeId) => {
    saveUserThemeChoice(nextTheme, currentClockDate, {
      allowNewYearsOverride,
      signedInMember: signedInMemberForTheme,
    });
    setThemeRevision((v) => v + 1);
  };

  const smallWinsMode: SmallWinsMode =
    smallWinsRevision >= 0 && effectiveMemberId
      ? getStoredSmallWinsMode(effectiveMemberId, isDemo)
      : 'off';

  const seenSmallWinIds =
    smallWinsRevision >= 0 && effectiveMemberId
      ? getSeenSmallWinIds(effectiveMemberId, currentYear, isDemo)
      : new Set<string>();

  const handleSelectSmallWinsMode = (nextMode: SmallWinsMode) => {
    if (!effectiveMemberId) return;
    setStoredSmallWinsMode(effectiveMemberId, nextMode, isDemo);
    setSmallWinsRevision((v) => v + 1);
  };

  const handleSmallWinTriggered = (winId: string) => {
    if (!effectiveMemberId) return;
    markSmallWinSeen(effectiveMemberId, currentYear, winId, isDemo);
    setSmallWinsRevision((v) => v + 1);
  };

  const handleToggleHolidayOffer = (enabled: boolean) => {
    if (!holidayOfferPrompt) return;
    setEarlyHolidayOptIn(holidayOfferPrompt.key, enabled);
    setHolidayPromptEnabled(enabled);
    setThemeRevision((v) => v + 1);
  };

  const handleDismissHolidayOffer = () => {
    if (!holidayOfferPrompt) return;
    dismissHolidayOfferPrompt(holidayOfferPrompt.key);
    setHolidayOfferPrompt(null);
  };

  const showInstallHint = isIOS() && !isStandalone() && !installHintDismissed;

  const handleDismissInstallHint = () => {
    setStoredInstallHintDismissed();
    setInstallHintDismissed(true);
  };

  if (currentYear !== prevYear) {
    setPrevYear(currentYear);
    setIsChangingGoal(false);
    setIsSettingCurrentGoal(false);
    setEditingNextYearGoal(false);
    setSkipFrictionPassage(false);
    setIsPenaltyFreeGoalChange(false);
    setSessionConfirmedEarlyGoalKey(null);
    setWrappedDataset(null);
    setIsWrappedOpen(false);
    setSessionWrappedHandledKeys([]);
    setSessionWrappedDismissedKey(null);
    setQuarterYearLogs(null);
    setIsQuarterOpen(false);
    setSessionQuarterDismissedKey(null);
    setSessionUnfeasibleDismissal(null);
    setGoalErrorMessage(null);
    setViewingMemberLogs([]);
    setPrevYearPauses([]);
    setPlannerDrafts({});
  }

  useEffect(() => {
    inFlightPlanKeysRef.current.clear();
  }, [currentYear]);

  // Update DataClient whenever passcode changes
  const handlePasscodeChange = (newPasscode: string) => {
    setPasscode(newPasscode);
    setClient(createDataClient(newPasscode));
  };

  const resetSessionUiState = () => {
    sessionEpochRef.current += 1;
    historySelectSeqRef.current += 1;
    loadedPlanRangesRef.current = [];
    pendingPlanRangesRef.current.clear();
    inFlightPlanKeysRef.current.clear();
    setPlannerDrafts({});
    setHistoryViewingMemberId(null);
    setMemberGoals([]);
    setNextYearGoals([]);
    setGoalChanges([]);
    setMemberPauses([]);
    setPrevYearPauses([]);
    setGroupWorkedOutDates([]);
    setGoalHistory([]);
    setPlans([]);
    setIsChangingGoal(false);
    setIsSettingCurrentGoal(false);
    setEditingNextYearGoal(false);
    setSessionSkippedGoalKeys([]);
    setSessionNoGoalDismissedKeys([]);
    setSkipFrictionPassage(false);
    setIsPenaltyFreeGoalChange(false);
    setSessionConfirmedEarlyGoalKey(null);
    setWrappedDataset(null);
    setIsWrappedOpen(false);
    setSessionWrappedHandledKeys([]);
    setSessionWrappedDismissedKey(null);
    setQuarterYearLogs(null);
    setIsQuarterOpen(false);
    setSessionQuarterDismissedKey(null);
    setSessionUnfeasibleDismissal(null);
    setHasLoadedInitial(false);
    setActiveTab('today');
    setErrorBanner(null);
  };

  const resetLoadedGroupData = () => {
    setMembers([]);
    setStatsRows([]);
    setMemberLogs([]);
    setViewingMemberLogs([]);
    setPlanRoutines([]);
    resetSessionUiState();
    setGoalErrorMessage(null);
  };

  // Enter public demo mode without touching real group auth or Supabase
  const handleEnterDemoMode = () => {
    setStoredDemoMode();
    setStoredDemoMemberId(DEMO_DEFAULT_MEMBER_ID);
    resetLoadedGroupData();
    setIsLoading(true);
    setDemoMode(true);
    setDemoMemberId(DEMO_DEFAULT_MEMBER_ID);
    setClient(createDataClient('test', { forceDemo: true }));
  };

  // Exit public demo mode and return to the passcode screen (or existing real session)
  const handleExitDemoMode = () => {
    clearStoredDemoMode();
    clearStoredDemoMemberId();
    if (
      typeof window !== 'undefined' &&
      (isDemoQueryParam(window.location.search) ||
        getDemoDateQueryParam(window.location.search) ||
        getDemoPresetQueryParam(window.location.search) !== 'default')
    ) {
      const url = new URL(window.location.href);
      url.searchParams.delete('demo');
      url.searchParams.delete('demoDate');
      url.searchParams.delete('demoPreset');
      window.history.replaceState({}, '', url.toString());
    }
    resetLoadedGroupData();
    setDemoMode(false);
    setDemoMemberId(null);
    setClient(createDataClient(passcode ?? ''));
  };

  const handleAuthError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('invalid passcode')) {
        if (demoMode) {
          return false;
        }
        clearAllAuth();
        setPasscode(null);
        setMemberId(null);
        setErrorBanner(null);
        return true;
      }
      return false;
    },
    [demoMode]
  );

  const fetchLogsWithGraceWindow = useCallback(
    async (targetMemberId: string) => {
      const backlogMinDate = getBacklogMinDate(currentDate);
      const hasPriorYearBacklog = backlogMinDate < `${currentYear}-01-01`;
      const [currentYearLogs, prevYearLogs] = await Promise.all([
        client.getMemberLogs(targetMemberId, currentYear),
        hasPriorYearBacklog
          ? client.getMemberLogs(targetMemberId, currentYear - 1)
          : Promise.resolve<DayLog[]>([]),
      ]);
      return [
        ...prevYearLogs.filter((l) => l.date >= backlogMinDate),
        ...currentYearLogs,
      ];
    },
    [client, currentDate, currentYear]
  );

  // Main data loader
  const loadData = useCallback(async () => {
    const requestSeq = ++loadSeqRef.current;

    if (!effectivePasscode) {
      isLoadingInFlightRef.current = false;
      setIsLoading(false);
      return;
    }

    isLoadingInFlightRef.current = true;
    lastLoadStartedAtRef.current = Date.now();
    try {
      setErrorBanner(null);
      // 1. Fetch member list
      const memberList = await client.listMembers();
      if (requestSeq !== loadSeqRef.current) return;
      setMembers(memberList);

      // If stored memberId is invalid or not in memberList, clear it
      if (effectiveMemberId && !memberList.some((m) => m.id === effectiveMemberId)) {
        if (demoMode) {
          clearStoredDemoMemberId();
          setDemoMemberId(null);
        } else {
          clearStoredMemberId();
          setMemberId(null);
          pushSync.detachOnMemberSwitch(client);
        }
        setIsLoading(false);
        return;
      }

      if (!effectiveMemberId) {
        setIsLoading(false);
        return;
      }

      // Check time zone sync for signed-in member (non-fatal if browser reports an unknown zone)
      const signedInMember = memberList.find((m) => m.id === effectiveMemberId);
      if (!isDemo && signedInMember) {
        void pushSync.bindMember(client, signedInMember.id);
      }
      const localTz = deviceTimeZone();
      if (signedInMember && localTz && signedInMember.timeZone !== localTz) {
        try {
          await client.setMemberTimeZone(signedInMember.id, localTz);
          if (requestSeq !== loadSeqRef.current) return;
          signedInMember.timeZone = localTz;
          setMembers([...memberList]);
        } catch (err) {
          if (handleAuthError(err)) return;
        }
      }

      // 2. Fetch stats and member logs (including active Jan 1-7 grace days from Dec)
      const stats = await client.getGroupStats(currentYear);
      if (requestSeq !== loadSeqRef.current) return;
      setStatsRows(stats);

      const logs = await fetchLogsWithGraceWindow(effectiveMemberId);
      if (requestSeq !== loadSeqRef.current) return;
      setMemberLogs(logs);

      // 3. Fetch goals, goal changes, pauses, worked-out dates, plans, and routines
      const hasPriorYearBacklog = getBacklogMinDate(currentDate) < `${currentYear}-01-01`;
      const pausesPromise = client.getMemberPauses(currentYear);
      const prevPausesPromise = hasPriorYearBacklog
        ? client.getMemberPauses(currentYear - 1)
        : Promise.resolve<MemberPause[]>([]);
      const workedOutDatesPromise = client.getGroupWorkedOutDates(currentYear);
      const { startDate: defaultStart, endDate: defaultEnd } = getPlannerFetchRange(currentDate);
      let planStart = defaultStart;
      let planEnd = defaultEnd;
      for (const r of loadedPlanRangesRef.current) {
        if (r.startDate < planStart) planStart = r.startDate;
        if (r.endDate > planEnd) planEnd = r.endDate;
      }
      const plansPromise = client.getPlans(planStart, planEnd);
      const routinesPromise = client.getPlanRoutines();
      const showNextYearGoalPrompt =
        currentYear >= GOALS_START_YEAR && isLastTwoWeeksOfYear(currentDate, currentYear);
      const nextYearGoalsPromise = showNextYearGoalPrompt
        ? client.getGoals(currentYear + 1)
        : Promise.resolve<MemberGoal[]>([]);

      const currentMonth = currentDate.slice(5, 7);
      const isJanWindow =
        currentMonth === '01' && currentYear - 1 >= GOALS_START_YEAR;
      const isQ1Window =
        (currentMonth === '01' || currentMonth === '02' || currentMonth === '03') &&
        currentYear - 1 >= GOALS_START_YEAR;
      const isPreviewRequested = isDemo || isWrappedPreviewQueryParam();
      const targetWrappedYear = isQ1Window
        ? currentYear - 1
        : isPreviewRequested
        ? currentYear
        : null;

      const wrappedLogsPromise =
        targetWrappedYear !== null
          ? client.getGroupYearLogs(targetWrappedYear).catch((err) => {
              if (isMissingRpcError(err)) return [] as GroupYearLogEntry[];
              throw err;
            })
          : Promise.resolve<GroupYearLogEntry[]>([]);
      const wrappedNotePromise =
        targetWrappedYear !== null
          ? client
              .getWrappedNoteStatus(effectiveMemberId, targetWrappedYear)
              .catch((err) => {
                if (isMissingRpcError(err)) {
                  return { incomingNote: null, hasNextYearNote: false };
                }
                throw err;
              })
          : Promise.resolve<WrappedNoteStatus>({ incomingNote: null, hasNextYearNote: false });
      const wrappedPastGoalsPromise =
        targetWrappedYear !== null && targetWrappedYear < currentYear
          ? client.getGoals(targetWrappedYear)
          : Promise.resolve<MemberGoal[]>([]);
      const wrappedPastHistoryPromise =
        targetWrappedYear !== null && targetWrappedYear < currentYear
          ? client.getGoalHistory(targetWrappedYear)
          : Promise.resolve<GoalHistoryEntry[]>([]);
      const wrappedPastPausesPromise =
        targetWrappedYear !== null && targetWrappedYear < currentYear
          ? client.getMemberPauses(targetWrappedYear)
          : Promise.resolve<MemberPause[]>([]);
      const wrappedYearPlansPromise =
        targetWrappedYear !== null
          ? client
              .getPlans(`${targetWrappedYear}-01-01`, `${targetWrappedYear}-12-31`)
              .catch((err) => {
                if (isMissingRpcError(err)) return [] as Plan[];
                throw err;
              })
          : Promise.resolve<Plan[]>([]);

      const quarterPreviewParam = getQuarterPreviewQueryParam();
      const loadQuarterWindow =
        currentYear >= GOALS_START_YEAR
          ? getActiveQuarterWindow(currentDate, quarterPreviewParam)
          : null;
      const quarterLogsPromise =
        loadQuarterWindow !== null
          ? targetWrappedYear === loadQuarterWindow.year
            ? wrappedLogsPromise
            : client.getGroupYearLogs(loadQuarterWindow.year).catch((err) => {
                if (isMissingRpcError(err)) return [] as GroupYearLogEntry[];
                throw err;
              })
          : Promise.resolve<GroupYearLogEntry[] | null>(null);
      const quarterPlansPromise =
        loadQuarterWindow !== null
          ? targetWrappedYear === loadQuarterWindow.year
            ? wrappedYearPlansPromise
            : client
                .getPlans(`${loadQuarterWindow.year}-01-01`, loadQuarterWindow.evalEnd)
                .catch((err) => {
                  if (isMissingRpcError(err)) return [] as Plan[];
                  throw err;
                })
          : Promise.resolve<Plan[]>([]);

      const mergePlansSnapshot = (loadedPlans: Plan[]) => {
        loadedPlanRangesRef.current = mergePlanRanges(loadedPlanRangesRef.current, {
          startDate: planStart,
          endDate: planEnd,
        });
        setPlans((prev) => [
          ...prev.filter(
            (p) =>
              p.date < planStart ||
              p.date > planEnd ||
              inFlightPlanKeysRef.current.has(`${p.memberId}:${p.date}`)
          ),
          ...loadedPlans.filter(
            (p) => !inFlightPlanKeysRef.current.has(`${p.memberId}:${p.date}`)
          ),
        ]);
      };

      if (currentYear >= GOALS_START_YEAR) {
        const [
          goals,
          loadedNextYearGoals,
          changes,
          pauses,
          loadedPrevPauses,
          workedOutDates,
          history,
          loadedPlans,
          loadedRoutines,
          wLogs,
          wNoteStatus,
          wPastGoals,
          wPastHistory,
          wPastPauses,
          wYearPlans,
          qLogs,
          qPlans,
        ] = await Promise.all([
          client.getGoals(currentYear),
          nextYearGoalsPromise,
          client.getGoalChanges(currentYear),
          pausesPromise,
          prevPausesPromise,
          workedOutDatesPromise,
          client.getGoalHistory(currentYear),
          plansPromise,
          routinesPromise,
          wrappedLogsPromise,
          wrappedNotePromise,
          wrappedPastGoalsPromise,
          wrappedPastHistoryPromise,
          wrappedPastPausesPromise,
          wrappedYearPlansPromise,
          quarterLogsPromise,
          quarterPlansPromise,
        ]);
        if (requestSeq !== loadSeqRef.current) return;
        setMemberGoals(goals);
        setNextYearGoals(loadedNextYearGoals);
        setGoalChanges(changes);
        setMemberPauses(pauses);
        setPrevYearPauses(loadedPrevPauses);
        setGroupWorkedOutDates(workedOutDates);
        setGoalHistory(history);
        const allFetchedPlans =
          qPlans.length > 0 ? [...loadedPlans, ...qPlans] : loadedPlans;
        mergePlansSnapshot(allFetchedPlans);
        setPlanRoutines(loadedRoutines);
        setWrappedNoteStatus(wNoteStatus);
        if (loadQuarterWindow && qLogs !== null) {
          setQuarterYearLogs(qLogs);
          if (loadQuarterWindow.isAutoOpenWindow || quarterPreviewParam !== null) {
            const qGoal = goals.find((g) => g.memberId === effectiveMemberId)?.goal ?? null;
            const qTodayStatus = logs.find((l) => l.date === currentDate)?.status ?? null;
            const qSummary = computeQuarterlyCheckIn({
              year: loadQuarterWindow.year,
              quarter: loadQuarterWindow.quarter,
              todayDate: currentDate,
              isPreview: loadQuarterWindow.isPreview,
              memberId: effectiveMemberId,
              memberName: signedInMember?.name ?? '',
              yearLogs: qLogs,
              memberGoal: qGoal,
              memberPauses: pauses,
              plans: allFetchedPlans,
              planRoutines: loadedRoutines,
              todayStatus: qTodayStatus,
            });
            if (
              (qSummary.eligibility !== 'none' || quarterPreviewParam !== null) &&
              !getQuarterAutoOpened(
                effectiveMemberId,
                loadQuarterWindow.year,
                loadQuarterWindow.quarter,
                isDemo
              )
            ) {
              setQuarterAutoOpened(
                effectiveMemberId,
                loadQuarterWindow.year,
                loadQuarterWindow.quarter,
                isDemo
              );
              setIsQuarterOpen(true);
            }
          }
        } else {
          setQuarterYearLogs(null);
        }
        if (targetWrappedYear !== null) {
          setWrappedDataset({
            year: targetWrappedYear,
            logs: wLogs,
            goals: targetWrappedYear === currentYear ? goals : wPastGoals,
            goalHistory: targetWrappedYear === currentYear ? history : wPastHistory,
            pauses: targetWrappedYear === currentYear ? pauses : wPastPauses,
            plans: wYearPlans,
          });
          const hasWorkouts = wLogs.some(
            (l) => l.memberId === effectiveMemberId && l.status === 'worked_out'
          );
          if (
            hasWorkouts &&
            (isJanWindow || isWrappedPreviewQueryParam()) &&
            !getWrappedAutoOpened(effectiveMemberId, targetWrappedYear, isDemo)
          ) {
            const autoScopeKey = `${isDemo ? 'demo' : 'live'}:${targetWrappedYear}:${effectiveMemberId}`;
            setWrappedAutoOpened(effectiveMemberId, targetWrappedYear, isDemo);
            setSessionWrappedHandledKeys((prev) =>
              prev.includes(autoScopeKey) ? prev : [...prev, autoScopeKey]
            );
            setIsWrappedOpen(true);
          }
        } else {
          setWrappedDataset(null);
        }
      } else {
        setMemberGoals([]);
        setNextYearGoals([]);
        setGoalChanges([]);
        setGoalHistory([]);
        setWrappedDataset(null);
        const [pauses, loadedPrevPauses, workedOutDates, loadedPlans, loadedRoutines] =
          await Promise.all([
            pausesPromise,
            prevPausesPromise,
            workedOutDatesPromise,
            plansPromise,
            routinesPromise,
          ]);
        if (requestSeq !== loadSeqRef.current) return;
        setMemberPauses(pauses);
        setPrevYearPauses(loadedPrevPauses);
        setGroupWorkedOutDates(workedOutDates);
        mergePlansSnapshot(loadedPlans);
        setPlanRoutines(loadedRoutines);
      }

      // If viewing another member's history, load their logs too
      const viewingId = historyViewingMemberId ?? effectiveMemberId;
      if (viewingId === effectiveMemberId) {
        setViewingMemberLogs(logs);
      } else {
        const otherLogs = await fetchLogsWithGraceWindow(viewingId);
        if (requestSeq !== loadSeqRef.current) return;
        setViewingMemberLogs(otherLogs);
      }

      setHasLoadedInitial(true);
    } catch (err) {
      if (requestSeq !== loadSeqRef.current) return;
      if (!handleAuthError(err)) {
        setErrorBanner({
          message: 'Could not load data. Please check your connection.',
          onRetry: () => {
            void loadDataRef.current();
          },
        });
      }
    } finally {
      if (requestSeq === loadSeqRef.current) {
        isLoadingInFlightRef.current = false;
        setIsLoading(false);
      }
    }
  }, [
    effectivePasscode,
    effectiveMemberId,
    demoMode,
    isDemo,
    client,
    currentYear,
    currentDate,
    historyViewingMemberId,
    handleAuthError,
    fetchLogsWithGraceWindow,
    pushSync,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Visibility and day-rollover listeners
  useEffect(() => {
    const checkRolloverAndReload = () => {
      const nowLocal = todayLocal();
      if (nowLocal !== currentDateRef.current) {
        currentDateRef.current = nowLocal;
        setCurrentDate(nowLocal);
        syncWithClock(nowLocal);
        // Updating currentDate recreates loadData and triggers useEffect([loadData]) for the new day/year
        return;
      }
      if (
        isLoadingInFlightRef.current ||
        Date.now() - lastLoadStartedAtRef.current < 1500
      ) {
        return;
      }
      loadData();
    };

    const handleForeground = () => {
      checkRolloverAndReload();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleForeground();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleForeground);
    // Periodic check for midnight rollover
    const rolloverInterval = setInterval(() => {
      const nowLocal = todayLocal();
      if (nowLocal !== currentDateRef.current) {
        currentDateRef.current = nowLocal;
        setCurrentDate(nowLocal);
        syncWithClock(nowLocal);
      }
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleForeground);
      clearInterval(rolloverInterval);
    };
  }, [loadData, syncWithClock]);

  // Sign out / switch member (keep browser PushSubscription alive so picking the next member re-binds it)
  const handleNotYou = async () => {
    // Immediately clear stored member state so the UI switches to the Name Picker with zero lag
    if (demoMode) {
      clearStoredDemoMemberId();
      setDemoMemberId(null);
    } else {
      clearStoredMemberId();
      setMemberId(null);
    }
    resetSessionUiState();

    if (isDemo) {
      return;
    }

    await pushSync.detachOnMemberSwitch(client);
  };

  // Log out of the current group passcode completely and return to the Passcode screen
  const handleLogOutGroup = () => {
    const prevClient = client;
    const hadSession = !isDemo && Boolean(effectivePasscode);
    clearAllAuth();
    resetLoadedGroupData();
    setPasscode(null);
    setMemberId(null);
    setClient(createDataClient(''));
    if (hadSession) {
      void pushSync.cleanupOnGroupLogout(prevClient);
    }
  };

  // Open a specific member's History tab
  const handleSelectMemberFromStats = async (selectedId: string) => {
    const selectSeq = ++historySelectSeqRef.current;
    const epoch = sessionEpochRef.current;
    setHistoryViewingMemberId(selectedId);
    setHistoryInitialOnlyUnlogged(false);
    setActiveTab('history');
    if (selectedId !== effectiveMemberId) {
      try {
        const otherLogs = await fetchLogsWithGraceWindow(selectedId);
        if (
          selectSeq !== historySelectSeqRef.current ||
          epoch !== sessionEpochRef.current
        ) {
          return;
        }
        setViewingMemberLogs(otherLogs);
      } catch (err) {
        if (
          selectSeq !== historySelectSeqRef.current ||
          epoch !== sessionEpochRef.current
        ) {
          return;
        }
        if (!handleAuthError(err)) {
          setErrorBanner({
            message: 'Could not load that log. Please check your connection.',
            onRetry: () => {
              void handleSelectMemberFromStats(selectedId);
            },
          });
        }
      }
    } else {
      setViewingMemberLogs(memberLogs);
    }
  };

  const buildGoalScopeKey = (targetYear: number, targetMemberId: string) =>
    `${isDemo ? 'demo' : 'live'}:${targetYear}:${targetMemberId}`;

  const markGoalSkipped = (targetYear: number) => {
    if (!effectiveMemberId) return;
    const key = buildGoalScopeKey(targetYear, effectiveMemberId);
    setGoalSetupSkipped(effectiveMemberId, targetYear, isDemo);
    setSessionSkippedGoalKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  // Save goal from GoalSetupScreen or GoalChangeScreen
  const handleSaveGoal = async (goal: Goal, targetYear = currentYear): Promise<boolean> => {
    if (!effectiveMemberId) return false;
    setIsSaving(true);
    setGoalErrorMessage(null);
    try {
      await client.setGoal(effectiveMemberId, targetYear, goal);
      const savedScopeKey = buildGoalScopeKey(targetYear, effectiveMemberId);
      clearGoalSetupSkipped(effectiveMemberId, targetYear, isDemo);
      clearNoGoalTodayBannerDismissed(effectiveMemberId, targetYear, isDemo);
      setSessionSkippedGoalKeys((prev) => prev.filter((k) => k !== savedScopeKey));
      setSessionNoGoalDismissedKeys((prev) => prev.filter((k) => k !== savedScopeKey));
      if (targetYear === currentYear) {
        setIsSettingCurrentGoal(false);
        clearUnfeasibleGoalDismissal(effectiveMemberId, currentYear, isDemo);
        setSessionUnfeasibleDismissal(null);
        setEarlyGoalConfirmed(effectiveMemberId, currentYear, isDemo);
        setSessionConfirmedEarlyGoalKey(
          `${isDemo ? 'demo' : 'live'}:${currentYear}:${effectiveMemberId}`
        );
      }
      await loadData();
      return true;
    } catch (err) {
      if (!handleAuthError(err)) {
        setGoalErrorMessage('Failed to save goal. Try again.');
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle vacation / injury pause for signed-in member
  const handleToggleMemberPause = async () => {
    if (!effectiveMemberId) return;
    const summary = computeMemberPauseSummary(
      effectiveMemberId,
      memberPauses,
      currentYear,
      currentDate
    );
    const newPausedState = !summary.isPaused;
    await client.setMemberPause(effectiveMemberId, currentYear, newPausedState);
    await loadData();
  };

  const handleSaveMemberPause = async (input: MemberPauseInput) => {
    if (!effectiveMemberId) return;
    await client.saveMemberPause(effectiveMemberId, currentYear, input);
    await loadData();
  };

  const handleDeleteMemberPause = async (pauseId: number) => {
    if (!effectiveMemberId) return;
    await client.deleteMemberPause(effectiveMemberId, currentYear, pauseId);
    await loadData();
  };

  // Save or clear past day log from History or Today
  const handleSaveDayLog = async (
    date: string,
    status: DayStatus,
    note: string | null
  ): Promise<boolean> => {
    if (!effectiveMemberId) return false;
    setIsSaving(true);
    setErrorBanner(null);
    try {
      await client.setDayLog(effectiveMemberId, date, status, note);
      await loadData();
      return true;
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorBanner({
          message: 'Failed to save log.',
          onRetry: () => {
            void handleSaveDayLog(date, status, note);
          },
        });
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearDayLog = async (date: string): Promise<boolean> => {
    if (!effectiveMemberId) return false;
    setIsSaving(true);
    setErrorBanner(null);
    try {
      await client.clearDayLog(effectiveMemberId, date);
      await loadData();
      return true;
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorBanner({
          message: 'Failed to clear log.',
          onRetry: () => {
            void handleClearDayLog(date);
          },
        });
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const ensurePlannerRange = useCallback(
    async (startDate: string, endDate: string) => {
      if (!effectivePasscode || !effectiveMemberId) return;

      const isCovered = loadedPlanRangesRef.current.some(
        (r) => r.startDate <= startDate && r.endDate >= endDate
      );
      if (isCovered) return;

      const key = `${startDate}:${endDate}`;
      if (pendingPlanRangesRef.current.has(key)) return;
      pendingPlanRangesRef.current.add(key);
      const epoch = sessionEpochRef.current;

      try {
        const fetched = await client.getPlans(startDate, endDate);
        if (epoch !== sessionEpochRef.current) return;
        setPlans((prev) => [
          ...prev.filter(
            (p) =>
              p.date < startDate ||
              p.date > endDate ||
              inFlightPlanKeysRef.current.has(`${p.memberId}:${p.date}`)
          ),
          ...fetched.filter(
            (p) => !inFlightPlanKeysRef.current.has(`${p.memberId}:${p.date}`)
          ),
        ]);

        loadedPlanRangesRef.current = mergePlanRanges(loadedPlanRangesRef.current, {
          startDate,
          endDate,
        });
      } catch (err) {
        if (epoch !== sessionEpochRef.current) return;
        if (!handleAuthError(err)) {
          setErrorBanner({
            message: 'Could not load plans for that week.',
            onRetry: () => {
              void ensurePlannerRangeRef.current(startDate, endDate);
            },
          });
        }
      } finally {
        pendingPlanRangesRef.current.delete(key);
      }
    },
    [effectivePasscode, effectiveMemberId, client, handleAuthError]
  );

  useEffect(() => {
    loadDataRef.current = loadData;
    ensurePlannerRangeRef.current = ensurePlannerRange;
  }, [loadData, ensurePlannerRange]);

  // Save, skip, or delete a single day's plan without triggering a full reload
  const handleSavePlan = async (date: string, text: string, isSkip = false) => {
    if (!effectiveMemberId) return;
    const planKey = `${effectiveMemberId}:${date}`;
    const epoch = sessionEpochRef.current;
    inFlightPlanKeysRef.current.add(planKey);
    try {
      await client.setPlan(effectiveMemberId, date, text, isSkip);
      if (epoch !== sessionEpochRef.current) return;
      const cleaned = isSkip ? '' : text.trim().slice(0, 200);
      setPlans((prev) => {
        const filtered = prev.filter(
          (p) => !(p.memberId === effectiveMemberId && p.date === date)
        );
        if (!isSkip && cleaned.length === 0) {
          return filtered;
        }
        return [
          ...filtered,
          {
            memberId: effectiveMemberId,
            date,
            text: cleaned,
            isSkip,
            updatedAt: new Date().toISOString(),
          },
        ];
      });
    } catch (err) {
      if (epoch === sessionEpochRef.current && !handleAuthError(err)) {
        setErrorBanner({
          message: 'Failed to save plan.',
          onRetry: () => {
            void handleSavePlan(date, text, isSkip);
          },
        });
      }
      throw err;
    } finally {
      inFlightPlanKeysRef.current.delete(planKey);
    }
  };

  const handleSaveRoutine = async (routine: PlanRoutineInput) => {
    if (!effectiveMemberId) return;
    try {
      await client.upsertPlanRoutine(effectiveMemberId, routine);
      const refreshed = await client.getPlanRoutines();
      setPlanRoutines(refreshed);
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorBanner({ message: 'Failed to save routine. Try again.' });
      }
      throw err;
    }
  };

  const handleDeleteRoutine = async (routineId: string) => {
    if (!effectiveMemberId) return;
    try {
      await client.deletePlanRoutine(effectiveMemberId, routineId);
      const refreshed = await client.getPlanRoutines();
      setPlanRoutines(refreshed);
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorBanner({ message: 'Failed to delete routine. Try again.' });
      }
      throw err;
    }
  };

  const handleSetRoutineActive = async (routineId: string, isActive: boolean) => {
    if (!effectiveMemberId) return;
    try {
      await client.setPlanRoutineActive(effectiveMemberId, routineId, isActive);
      const refreshed = await client.getPlanRoutines();
      setPlanRoutines(refreshed);
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorBanner({ message: 'Failed to update routine status. Try again.' });
      }
      throw err;
    }
  };

  const handleReplaceMemberRoutines = async (
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates: string[]
  ) => {
    if (!effectiveMemberId) return;
    try {
      await client.replaceMemberRoutines(
        effectiveMemberId,
        routines,
        replaceExisting,
        redundantDates
      );
      const refreshed = await client.getPlanRoutines();
      setPlanRoutines(refreshed);
      if (redundantDates.length > 0) {
        const redundantSet = new Set(redundantDates);
        setPlans((prev) =>
          prev.filter(
            (p) => !(p.memberId === effectiveMemberId && redundantSet.has(p.date) && !p.isSkip)
          )
        );
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorBanner({ message: 'Failed to save week as routine. Try again.' });
      }
      throw err;
    }
  };

  const activeDemoDate = isDemo ? getDemoDateQueryParam() : null;
  const activeDemoPreset = isDemo ? getDemoPresetQueryParam() : 'default';
  const demoMetaParts = [
    activeDemoDate,
    activeDemoPreset !== 'default' ? `${activeDemoPreset} preset` : null,
  ].filter(Boolean);
  const demoBanner = isDemo ? (
    <div className="demo-banner" role="status">
      <span>
        Demo mode{demoMetaParts.length > 0 ? ` (${demoMetaParts.join(' · ')})` : ''}: fake data, nothing is saved.
      </span>
      {demoMode && (
        <button
          type="button"
          className="demo-banner-exit"
          onClick={handleExitDemoMode}
        >
          Exit demo
        </button>
      )}
    </div>
  ) : null;

  const [showDoodleGallery, setShowDoodleGallery] = useState(() =>
    isDoodleGalleryQueryParam()
  );

  // If developer gallery (?doodleGallery=1) is requested, show all Wrapped animations immediately
  if (showDoodleGallery) {
    return (
      <WrappedDoodleGallery
        onClose={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('doodleGallery');
          window.history.replaceState({}, '', url.toString());
          setShowDoodleGallery(false);
        }}
      />
    );
  }

  // If no passcode stored and not in demo mode, show Passcode screen
  if (!effectivePasscode) {
    return (
      <PasscodeScreen
        client={client}
        onPasscodeSuccess={handlePasscodeChange}
        onEnterDemoMode={handleEnterDemoMode}
      />
    );
  }

  // If no member selected, show Name Picker screen
  if (!effectiveMemberId) {
    return (
      <div className="app-layout">
        {demoBanner}
        <NamePickerScreen
          members={members}
          onSelectMember={(selectedId) => {
            if (demoMode) {
              setStoredDemoMemberId(selectedId);
              setDemoMemberId(selectedId);
            } else {
              setStoredMemberId(selectedId);
              setMemberId(selectedId);
              if (!isEnvMock) {
                void pushSync.bindMember(client, selectedId);
              }
            }
          }}
          onLogOutGroup={demoMode ? undefined : handleLogOutGroup}
        />
      </div>
    );
  }

  // Error state with retry (shown if initial load fails before completing full payload)
  if (!hasLoadedInitial && errorBanner && !isLoading) {
    return (
      <div className="screen-center">
        <div className="screen-card">
          <p className="form-error">{errorBanner.message}</p>
          <button
            type="button"
            className="btn-primary"
            onClick={errorBanner.onRetry ?? loadData}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  // Initial loading state - show Loading... until all initial data (including goals) has finished loading
  if (!hasLoadedInitial || (isLoading && members.length === 0)) {
    return (
      <div className="screen-center">
        <p className="loading-text">Loading...</p>
      </div>
    );
  }

  const signedInMember = members.find((m) => m.id === effectiveMemberId) ?? {
    id: effectiveMemberId,
    name: 'You',
    timeZone: deviceTimeZone(),
  };

  // Goal requirement gate (SPEC-3.md section 5.4 — pushed, yet optional)
  const signedInGoal = memberGoals.find((g) => g.memberId === effectiveMemberId);
  const currentGoalScopeKey = `${isDemo ? 'demo' : 'live'}:${currentYear}:${signedInMember.id}`;
  const hasSkippedCurrentYearGoal =
    getGoalSetupSkipped(signedInMember.id, currentYear, isDemo) ||
    sessionSkippedGoalKeys.includes(currentGoalScopeKey);
  const isGoalRequired =
    currentYear >= GOALS_START_YEAR && !signedInGoal && !hasSkippedCurrentYearGoal;
  const noGoalBannerDismissed =
    getNoGoalTodayBannerDismissed(signedInMember.id, currentYear, isDemo) ||
    sessionNoGoalDismissedKeys.includes(currentGoalScopeKey);

  const signedInRow = statsRows.find((r) => r.memberId === effectiveMemberId);
  const effectiveCurrentDate =
    !isDemo &&
    hasLoadedInitial &&
    signedInRow?.memberToday &&
    signedInRow.memberToday.slice(0, 4) === String(currentYear)
      ? signedInRow.memberToday
      : currentDate;
  const signedInTodayLog = memberLogs.find((l) => l.date === effectiveCurrentDate) ?? null;
  const signedInWorkedOutDates =
    groupWorkedOutDates.length > 0
      ? groupWorkedOutDates
          .filter((d) => d.memberId === signedInMember.id)
          .map((d) => d.logDate)
      : memberLogs.filter((l) => l.status === 'worked_out').map((l) => l.date);

  const signedInAccounting = computeMemberYearAccounting({
    year: currentYear,
    memberId: signedInMember.id,
    memberToday: signedInRow?.memberToday ?? effectiveCurrentDate,
    todayStatus: signedInRow ? signedInRow.todayStatus : (signedInTodayLog?.status ?? null),
    workedOutDates: signedInWorkedOutDates,
    memberPauses,
  });

  const showNextYearGoalPrompt =
    currentYear >= GOALS_START_YEAR && isLastTwoWeeksOfYear(effectiveCurrentDate, currentYear);
  const nextYear = currentYear + 1;
  const signedInNextYearGoal =
    nextYearGoals.find((g) => g.memberId === effectiveMemberId) ?? null;

  const currentMonth = effectiveCurrentDate.slice(5, 7);
  const isJanuaryWindow =
    currentMonth === '01' && currentYear - 1 >= GOALS_START_YEAR;
  const isQ1WrappedWindow =
    (currentMonth === '01' || currentMonth === '02' || currentMonth === '03') &&
    currentYear - 1 >= GOALS_START_YEAR;
  const isWrappedPreview = isDemo || isWrappedPreviewQueryParam();
  const wrappedSummary =
    wrappedDataset && members.length > 0
      ? computeYearWrapped({
          year: wrappedDataset.year,
          signedInMemberId: signedInMember.id,
          members,
          yearLogs: wrappedDataset.logs,
          memberGoals: wrappedDataset.goals,
          goalHistory: wrappedDataset.goalHistory,
          memberPauses: wrappedDataset.pauses,
          plans: wrappedDataset.plans,
          planRoutines,
          referenceDate:
            wrappedDataset.year === currentYear ? effectiveCurrentDate : undefined,
          existingNextYearGoal:
            wrappedDataset.year === currentYear
              ? (signedInNextYearGoal?.goal ?? null)
              : (signedInGoal?.goal ?? null),
        })
      : null;

  const quarterPreviewParam = getQuarterPreviewQueryParam();
  const activeQuarterWindow =
    currentYear >= GOALS_START_YEAR
      ? getActiveQuarterWindow(effectiveCurrentDate, quarterPreviewParam)
      : null;

  const quarterSummary = (() => {
    if (!activeQuarterWindow || quarterYearLogs === null) return null;
    const mergedByKey = new Map<string, GroupYearLogEntry>();
    for (const row of quarterYearLogs) {
      mergedByKey.set(`${row.memberId}:${row.logDate}`, row);
    }
    const yearPrefix = `${activeQuarterWindow.year}-`;
    for (const l of memberLogs) {
      if (!l.date.startsWith(yearPrefix)) continue;
      const key = `${signedInMember.id}:${l.date}`;
      const existing = mergedByKey.get(key);
      if (existing && existing.status === l.status) continue;
      mergedByKey.set(key, {
        memberId: signedInMember.id,
        logDate: l.date,
        status: l.status,
        loggedSameDay: l.date === effectiveCurrentDate,
        loggedLocalAt: existing?.loggedLocalAt ?? null,
      });
    }
    return computeQuarterlyCheckIn({
      year: activeQuarterWindow.year,
      quarter: activeQuarterWindow.quarter,
      todayDate: effectiveCurrentDate,
      isPreview: activeQuarterWindow.isPreview,
      memberId: signedInMember.id,
      memberName: signedInMember.name,
      yearLogs: Array.from(mergedByKey.values()),
      memberGoal: signedInGoal?.goal ?? null,
      memberPauses,
      plans,
      planRoutines,
      todayStatus: signedInRow
        ? signedInRow.todayStatus
        : (signedInTodayLog?.status ?? null),
    });
  })();

  const isJan1 = effectiveCurrentDate === `${currentYear}-01-01`;
  const wrappedScopeKey = wrappedSummary
    ? `${isDemo ? 'demo' : 'live'}:${wrappedSummary.year}:${signedInMember.id}`
    : null;
  const hasHandledWrapped =
    wrappedSummary !== null &&
    (getWrappedAutoOpened(signedInMember.id, wrappedSummary.year, isDemo) ||
      (wrappedScopeKey !== null && sessionWrappedHandledKeys.includes(wrappedScopeKey)));
  const suppressJan1GoalPrompts =
    isJan1 && wrappedSummary !== null && (isWrappedOpen || !hasHandledWrapped);

  const isExplicitlySettingCurrentGoal =
    currentYear >= GOALS_START_YEAR && isSettingCurrentGoal && !signedInGoal && !editingNextYearGoal;

  if (
    isExplicitlySettingCurrentGoal ||
    (isGoalRequired && !suppressJan1GoalPrompts && !isWrappedOpen && !editingNextYearGoal)
  ) {
    return (
      <div className="app-layout">
        {demoBanner}
        <GoalSetupScreen
          year={currentYear}
          memberName={signedInMember.name}
          accounting={signedInAccounting}
          onSaveGoal={async (goal) => {
            await handleSaveGoal(goal, currentYear);
          }}
          onNotYou={handleNotYou}
          onCancel={
            isExplicitlySettingCurrentGoal
              ? () => {
                  setGoalErrorMessage(null);
                  setIsSettingCurrentGoal(false);
                }
              : undefined
          }
          onSkipGoal={
            !isExplicitlySettingCurrentGoal
              ? () => markGoalSkipped(currentYear)
              : undefined
          }
          nextYearPivot={
            !isExplicitlySettingCurrentGoal && showNextYearGoalPrompt
              ? {
                  nextYear,
                  onPlanNextYearInstead: () => {
                    markGoalSkipped(currentYear);
                    setGoalErrorMessage(null);
                    setEditingNextYearGoal(true);
                  },
                }
              : undefined
          }
          isSaving={isSaving}
          errorMessage={goalErrorMessage}
        />
      </div>
    );
  }

  if (editingNextYearGoal && showNextYearGoalPrompt) {
    const nextYearAccounting = {
      workoutDays: 0,
      daysCounted: 0,
      effectiveTotalDays: daysInYear(nextYear),
    };
    return (
      <div className="app-layout">
        {demoBanner}
        {signedInNextYearGoal ? (
          <GoalChangeScreen
            currentGoal={signedInNextYearGoal.goal}
            year={nextYear}
            accounting={nextYearAccounting}
            skipPassage={true}
            noPenalty={true}
            onSaveGoal={async (newGoal) => {
              const saved = await handleSaveGoal(newGoal, nextYear);
              if (saved) {
                setEditingNextYearGoal(false);
              }
            }}
            onCancel={() => {
              setGoalErrorMessage(null);
              setEditingNextYearGoal(false);
            }}
            isSaving={isSaving}
            errorMessage={goalErrorMessage}
          />
        ) : (
          <GoalSetupScreen
            year={nextYear}
            memberName={signedInMember.name}
            accounting={nextYearAccounting}
            isPlanningNextYear={true}
            onSaveGoal={async (goal) => {
              const saved = await handleSaveGoal(goal, nextYear);
              if (saved) {
                setEditingNextYearGoal(false);
              }
            }}
            onNotYou={handleNotYou}
            onCancel={() => {
              setGoalErrorMessage(null);
              setEditingNextYearGoal(false);
            }}
            onSkipGoal={() => {
              markGoalSkipped(nextYear);
              setGoalErrorMessage(null);
              setEditingNextYearGoal(false);
            }}
            isSaving={isSaving}
            errorMessage={goalErrorMessage}
          />
        )}
      </div>
    );
  }

  // Full-screen goal change flow (SPEC-3.md section 6.5)
  if (isChangingGoal && signedInGoal) {
    return (
      <div className="app-layout">
        {demoBanner}
        <GoalChangeScreen
          currentGoal={signedInGoal.goal}
          year={currentYear}
          accounting={signedInAccounting}
          skipPassage={skipFrictionPassage}
          noPenalty={isPenaltyFreeGoalChange}
          onSaveGoal={async (newGoal) => {
            const saved = await handleSaveGoal(newGoal, currentYear);
            if (saved) {
              setIsChangingGoal(false);
              setSkipFrictionPassage(false);
              setIsPenaltyFreeGoalChange(false);
            }
          }}
          onCancel={() => {
            setGoalErrorMessage(null);
            setIsChangingGoal(false);
            setSkipFrictionPassage(false);
            setIsPenaltyFreeGoalChange(false);
          }}
          isSaving={isSaving}
          errorMessage={goalErrorMessage}
        />
      </div>
    );
  }

  const viewingId = historyViewingMemberId ?? effectiveMemberId;
  const viewingMember = members.find((m) => m.id === viewingId) ?? signedInMember;
  const viewingRow = statsRows.find((r) => r.memberId === viewingId);
  const viewingTodayDate =
    viewingId === signedInMember.id
      ? effectiveCurrentDate
      : viewingRow?.memberToday &&
          viewingRow.memberToday.slice(0, 4) === String(currentYear)
        ? viewingRow.memberToday
        : effectiveCurrentDate;

  // Find signed-in member's today log and resolved today plan (override, skip, or routine)
  const todayLog = signedInTodayLog;
  const signedInPlanMap = new Map<string, Plan>();
  for (const p of plans) {
    if (p.memberId === signedInMember.id) {
      signedInPlanMap.set(p.date, p);
    }
  }
  const signedInRoutines = planRoutines.filter(
    (r) => r.memberId === signedInMember.id
  );
  const todayPlan = resolvePlanForDate(
    effectiveCurrentDate,
    signedInPlanMap,
    signedInRoutines
  ).text;

  // Unlogged days calculation (same shared helper as HistoryScreen "Only unlogged")
  const unloggedDates = getUnloggedPastDates(
    currentYear,
    effectiveCurrentDate,
    memberLogs.map((l) => l.date),
    signedInMember.id,
    memberPauses
  );

  const earlyConfirmScopeKey = `${isDemo ? 'demo' : 'live'}:${currentYear}:${signedInMember.id}`;
  const isEarlyGoalConfirmed =
    sessionConfirmedEarlyGoalKey === earlyConfirmScopeKey ||
    getEarlyGoalConfirmed(signedInMember.id, currentYear, isDemo);
  const signedInInitialGoalEntry = goalHistory.find(
    (h) => h.memberId === signedInMember.id && h.oldGoal === null
  );
  const needsEarlyGoalConfirm =
    currentYear >= GOALS_START_YEAR &&
    !suppressJan1GoalPrompts &&
    Boolean(signedInGoal) &&
    signedInGoal!.changeCount === 0 &&
    !isEarlyGoalConfirmed &&
    signedInInitialGoalEntry !== undefined &&
    signedInInitialGoalEntry.effectiveDate < `${currentYear}-01-01`;

  const isWrappedDismissedFromToday =
    wrappedSummary !== null &&
    (sessionWrappedDismissedKey === wrappedScopeKey ||
      getWrappedDismissedFromToday(signedInMember.id, wrappedSummary.year, isDemo));
  const showWrappedTodayCard =
    isJanuaryWindow && wrappedSummary !== null && !isWrappedDismissedFromToday;
  const showWrappedInSettings =
    wrappedSummary !== null && (isQ1WrappedWindow || isWrappedPreview);
  const quarterScopeKey = activeQuarterWindow
    ? `${isDemo ? 'demo' : 'live'}:${activeQuarterWindow.year}:Q${activeQuarterWindow.quarter}:${signedInMember.id}`
    : null;
  const isQuarterDismissedFromToday =
    activeQuarterWindow !== null &&
    quarterScopeKey !== null &&
    (sessionQuarterDismissedKey === quarterScopeKey ||
      getQuarterDismissedFromToday(
        signedInMember.id,
        activeQuarterWindow.year,
        activeQuarterWindow.quarter,
        isDemo
      ));
  const showQuarterTodayCard =
    Boolean(
      activeQuarterWindow?.isBannerWindow &&
        quarterSummary &&
        quarterSummary.eligibility !== 'none'
    ) && !isQuarterDismissedFromToday;
  const hasRealQuarterData =
    quarterSummary !== null && quarterSummary.eligibility !== 'none';
  const effectiveQuarterModalSummary = hasRealQuarterData
    ? quarterSummary
    : quarterPreviewParam !== null || isDemo
    ? buildSampleQuarterlySummary(
        quarterPreviewParam === 2
          ? 'ten_day_q2'
          : quarterPreviewParam === 3
          ? 'eod_q3'
          : 'mwf_q1',
        currentYear,
        signedInMember.name
      )
    : null;
  const showQuarterInSettings = Boolean(
    hasRealQuarterData ||
      (currentYear >= GOALS_START_YEAR && (quarterPreviewParam !== null || isDemo))
  );
  const canEditNextYearGoalInWrapped =
    wrappedSummary !== null &&
    (wrappedSummary.year === currentYear
      ? isLastTwoWeeksOfYear(effectiveCurrentDate, currentYear)
      : isJan1);

  const dismissalScopeKey = `${isDemo ? 'demo' : 'live'}:${currentYear}:${signedInMember.id}`;
  const activeUnfeasibleDismissal =
    sessionUnfeasibleDismissal?.key === dismissalScopeKey
      ? sessionUnfeasibleDismissal.dismissal
      : getUnfeasibleGoalDismissal(signedInMember.id, currentYear, isDemo);
  const isUnfeasibleAlertDismissed = isUnfeasibleGoalDismissedOnDate(
    activeUnfeasibleDismissal,
    effectiveCurrentDate
  );

  const handleDismissUnfeasibleAlert = (dismissal: UnfeasibleDismissal) => {
    setUnfeasibleGoalDismissal(signedInMember.id, currentYear, dismissal, isDemo);
    setSessionUnfeasibleDismissal({ key: dismissalScopeKey, dismissal });
  };

  const signedInDynamicPace = signedInGoal
    ? computeRequiredWeeklyPace(signedInGoal.goal, currentYear, signedInAccounting)
    : null;
  const showWrappedModal = isWrappedOpen && wrappedSummary !== null;
  const showEarlyGoalConfirmModal =
    needsEarlyGoalConfirm && Boolean(signedInGoal) && !showWrappedModal;
  const showUnfeasibleGoalModal =
    activeTab === 'today' &&
    currentYear >= GOALS_START_YEAR &&
    Boolean(signedInGoal) &&
    Boolean(signedInDynamicPace?.isUnfeasible) &&
    !isUnfeasibleAlertDismissed &&
    !showWrappedModal &&
    !showEarlyGoalConfirmModal;
  const showHolidayOfferModal =
    holidayOfferPrompt !== null &&
    !birthdayOverride &&
    !showWrappedModal &&
    !showEarlyGoalConfirmModal &&
    !showUnfeasibleGoalModal;
  const showQuarterModal =
    isQuarterOpen &&
    effectiveQuarterModalSummary !== null &&
    !showWrappedModal &&
    !showEarlyGoalConfirmModal &&
    !showUnfeasibleGoalModal &&
    !showHolidayOfferModal;

  return (
    <div className="app-layout">
      {demoBanner}

      <header className="app-header">
        <div className="app-header-main">
          <h1 className="app-header-title">Fitness Tracker</h1>
          <div className="app-header-user">
            <span>Signed in as {signedInMember.name}</span>
            <button
              type="button"
              className="btn-text-link"
              onClick={handleNotYou}
            >
              Not you?
            </button>
          </div>
        </div>
      </header>

      {errorBanner && (
        <div className="toast-error" role="alert">
          <span>{errorBanner.message}</span>
          <div className="toast-error-actions">
            {errorBanner.onRetry && (
              <button
                type="button"
                className="btn-text-link"
                onClick={errorBanner.onRetry}
              >
                Try again
              </button>
            )}
            <button
              type="button"
              className="btn-text-link"
              onClick={() => setErrorBanner(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="app-main">
        {activeTab === 'today' && (
          <TodayScreen
            todayDate={effectiveCurrentDate}
            currentYear={currentYear}
            signedInMemberId={signedInMember.id}
            statsRows={statsRows}
            todayLog={todayLog}
            birthdayGreetingName={theme === 'birthday' ? signedInMember.name : undefined}
            todayPlan={todayPlan}
            plans={plans}
            planRoutines={planRoutines}
            memberLogs={memberLogs}
            unloggedCount={unloggedDates.length}
            isSaving={isSaving}
            showInstallHint={showInstallHint}
            memberGoals={memberGoals}
            goalChanges={goalChanges}
            memberPauses={memberPauses}
            workedOutDates={groupWorkedOutDates}
            goalHistory={goalHistory}
            smallWinsMode={smallWinsMode}
            seenSmallWinIds={seenSmallWinIds}
            onSmallWinTriggered={handleSmallWinTriggered}
            onGoToSettings={() => setActiveTab('settings')}
            onDismissInstallHint={handleDismissInstallHint}
            onReviewUnlogged={() => {
              setHistoryViewingMemberId(signedInMember.id);
              setHistoryInitialOnlyUnlogged(true);
              setViewingMemberLogs(memberLogs);
              setActiveTab('history');
            }}
            onSelectMember={handleSelectMemberFromStats}
            onEnsurePlanRange={ensurePlannerRange}
            onSaveDayLog={handleSaveDayLog}
            onClearDayLog={handleClearDayLog}
            onSetCurrentGoal={() => {
              setGoalErrorMessage(null);
              setIsSettingCurrentGoal(true);
            }}
            isNoGoalBannerDismissed={noGoalBannerDismissed}
            onDismissNoGoalBanner={() => {
              setNoGoalTodayBannerDismissed(signedInMember.id, currentYear, isDemo);
              setSessionNoGoalDismissedKeys((prev) =>
                prev.includes(currentGoalScopeKey) ? prev : [...prev, currentGoalScopeKey]
              );
            }}
            nextYearGoal={signedInNextYearGoal?.goal ?? null}
            showNextYearGoalPrompt={showNextYearGoalPrompt}
            onConfigureNextYearGoal={() => {
              setGoalErrorMessage(null);
              setEditingNextYearGoal(true);
            }}
            wrappedBanner={
              showWrappedTodayCard && wrappedSummary
                ? {
                    year: wrappedSummary.year,
                    totalWorkouts: wrappedSummary.totalWorkouts,
                    personalityTitle: wrappedSummary.personality.title,
                  }
                : null
            }
            onOpenWrapped={() => setIsWrappedOpen(true)}
            onDismissWrapped={() => {
              if (!wrappedSummary || !wrappedScopeKey) return;
              setWrappedDismissedFromToday(signedInMember.id, wrappedSummary.year, isDemo);
              setSessionWrappedDismissedKey(wrappedScopeKey);
            }}
            quarterBanner={
              showQuarterTodayCard && quarterSummary
                ? {
                    label: quarterSummary.label,
                    rangeLabel: quarterSummary.rangeLabel,
                    workouts: quarterSummary.quarterWorkouts,
                    percent: quarterSummary.quarterPercent,
                    isPreview: quarterSummary.isPreview,
                  }
                : null
            }
            onOpenQuarterCheckIn={() => setIsQuarterOpen(true)}
            onDismissQuarterCheckIn={() => {
              if (!activeQuarterWindow || !quarterScopeKey) return;
              setQuarterDismissedFromToday(
                signedInMember.id,
                activeQuarterWindow.year,
                activeQuarterWindow.quarter,
                isDemo
              );
              setSessionQuarterDismissedKey(quarterScopeKey);
            }}
          />
        )}
        {activeTab === 'history' && (
          <HistoryScreen
            currentYear={currentYear}
            todayDate={viewingTodayDate}
            viewingMember={viewingMember}
            signedInMemberId={signedInMember.id}
            logs={viewingId === effectiveMemberId ? memberLogs : viewingMemberLogs}
            isSaving={isSaving}
            memberPauses={memberPauses}
            prevYearPauses={prevYearPauses}
            signedInGoal={signedInGoal?.goal ?? null}
            signedInStatsRow={statsRows.find((r) => r.memberId === signedInMember.id)}
            workedOutDates={groupWorkedOutDates}
            initialOnlyUnlogged={historyInitialOnlyUnlogged}
            onBackToSelf={() => {
              setHistoryViewingMemberId(signedInMember.id);
              setViewingMemberLogs(memberLogs);
            }}
            onSaveDayLog={handleSaveDayLog}
            onClearDayLog={handleClearDayLog}
          />
        )}
        {activeTab === 'planner' && (
          <PlannerScreen
            todayDate={effectiveCurrentDate}
            currentYear={currentYear}
            signedInMemberId={signedInMember.id}
            statsRows={statsRows}
            workedOutDates={groupWorkedOutDates}
            memberPauses={memberPauses}
            plans={plans}
            planRoutines={planRoutines}
            onSavePlan={handleSavePlan}
            onEnsurePlanRange={ensurePlannerRange}
            onSaveRoutine={handleSaveRoutine}
            onDeleteRoutine={handleDeleteRoutine}
            onSetRoutineActive={handleSetRoutineActive}
            onReplaceMemberRoutines={handleReplaceMemberRoutines}
            drafts={plannerDrafts}
            onDraftsChange={setPlannerDrafts}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsScreen
            client={client}
            signedInMemberId={signedInMember.id}
            signedInMemberName={signedInMember.name}
            isBirthdayThemeActive={theme === 'birthday' && birthdayOverride !== null}
            passcode={effectivePasscode}
            todayDate={effectiveCurrentDate}
            theme={theme}
            onSelectTheme={handleSelectTheme}
            smallWinsMode={smallWinsMode}
            onSelectSmallWinsMode={handleSelectSmallWinsMode}
            isDemo={isDemo}
            currentGoal={signedInGoal?.goal ?? null}
            currentYear={currentYear}
            nextYearGoal={signedInNextYearGoal?.goal ?? null}
            showNextYearGoalPrompt={showNextYearGoalPrompt}
            memberPauses={memberPauses}
            onToggleMemberPause={handleToggleMemberPause}
            onSaveMemberPause={handleSaveMemberPause}
            onDeleteMemberPause={handleDeleteMemberPause}
            onChangeGoal={() => {
              setSkipFrictionPassage(false);
              setIsPenaltyFreeGoalChange(false);
              setIsChangingGoal(true);
            }}
            onSetCurrentGoal={() => {
              setGoalErrorMessage(null);
              setIsSettingCurrentGoal(true);
            }}
            onConfigureNextYearGoal={() => {
              setGoalErrorMessage(null);
              setEditingNextYearGoal(true);
            }}
            wrappedEntry={
              showWrappedInSettings && wrappedSummary
                ? {
                    year: wrappedSummary.year,
                    isPreview: isWrappedPreview && !isQ1WrappedWindow,
                  }
                : null
            }
            onOpenWrapped={() => setIsWrappedOpen(true)}
            quarterEntry={
              showQuarterInSettings && effectiveQuarterModalSummary
                ? {
                    label: effectiveQuarterModalSummary.label,
                    rangeLabel: effectiveQuarterModalSummary.rangeLabel,
                    year: effectiveQuarterModalSummary.year,
                    isPreview: effectiveQuarterModalSummary.isPreview,
                  }
                : null
            }
            onOpenQuarterCheckIn={() => setIsQuarterOpen(true)}
          />
        )}
      </main>

      {showWrappedModal && wrappedSummary && (
        <WrappedModal
          summary={wrappedSummary}
          todayDate={effectiveCurrentDate}
          isPreview={isWrappedPreview || wrappedSummary.year === currentYear}
          canEditNextYearGoalInWrapped={canEditNextYearGoalInWrapped}
          isSavingGoal={isSaving}
          noteStatus={wrappedNoteStatus}
          onSaveNextYearGoal={async (goal) => {
            return handleSaveGoal(goal, wrappedSummary.recommendation.nextYear);
          }}
          onStickWithGoal={async () => {
            if (!wrappedSummary.recommendation.existingNextYearGoal) return true;
            if (wrappedSummary.recommendation.nextYear === currentYear) {
              return handleSaveGoal(
                wrappedSummary.recommendation.existingNextYearGoal,
                currentYear
              );
            }
            return true;
          }}
          onSkipNextYearGoal={
            canEditNextYearGoalInWrapped
              ? () => {
                  markGoalSkipped(wrappedSummary.recommendation.nextYear);
                }
              : undefined
          }
          onSaveWrappedNote={async (note) => {
            try {
              await client.setWrappedNote(
                signedInMember.id,
                wrappedSummary.recommendation.nextYear,
                note
              );
              const refreshed = await client.getWrappedNoteStatus(
                signedInMember.id,
                wrappedSummary.year
              );
              setWrappedNoteStatus(refreshed);
              return true;
            } catch (err) {
              handleAuthError(err);
              return false;
            }
          }}
          onClose={() => {
            setIsWrappedOpen(false);
            if (wrappedScopeKey) {
              setWrappedAutoOpened(signedInMember.id, wrappedSummary.year, isDemo);
              setSessionWrappedHandledKeys((prev) =>
                prev.includes(wrappedScopeKey) ? prev : [...prev, wrappedScopeKey]
              );
            }
          }}
        />
      )}

      {showEarlyGoalConfirmModal && signedInGoal && (
        <EarlyGoalConfirmModal
          year={currentYear}
          goal={signedInGoal.goal}
          isSaving={isSaving}
          errorMessage={goalErrorMessage}
          onConfirmGoal={async () => {
            await handleSaveGoal(signedInGoal.goal, currentYear);
          }}
          onChangeGoal={() => {
            setGoalErrorMessage(null);
            setSkipFrictionPassage(true);
            setIsPenaltyFreeGoalChange(true);
            setIsChangingGoal(true);
          }}
        />
      )}

      {showUnfeasibleGoalModal && (
        <UnfeasibleGoalModal
          year={currentYear}
          onAdjustGoal={() => {
            setSkipFrictionPassage(true);
            setIsPenaltyFreeGoalChange(false);
            setIsChangingGoal(true);
          }}
          onRemindTomorrow={() =>
            handleDismissUnfeasibleAlert({
              mode: 'until',
              remindOnDate: addDays(effectiveCurrentDate, 1),
            })
          }
          onDismissForYear={() => handleDismissUnfeasibleAlert({ mode: 'year' })}
        />
      )}

      {showHolidayOfferModal && holidayOfferPrompt && (
        <HolidayOfferModal
          offer={holidayOfferPrompt}
          enabled={holidayPromptEnabled}
          onToggle={handleToggleHolidayOffer}
          onDismiss={handleDismissHolidayOffer}
        />
      )}

      {showQuarterModal && effectiveQuarterModalSummary && (
        <QuarterlyCheckInModal
          summary={effectiveQuarterModalSummary}
          hasRealData={hasRealQuarterData}
          onAdjustGoal={
            effectiveQuarterModalSummary.goalPath?.canAdjustGoal
              ? () => {
                  setIsQuarterOpen(false);
                  setSkipFrictionPassage(true);
                  setIsPenaltyFreeGoalChange(false);
                  setIsChangingGoal(true);
                }
              : undefined
          }
          onClose={() => {
            setIsQuarterOpen(false);
            if (quarterScopeKey && activeQuarterWindow) {
              setQuarterAutoOpened(
                signedInMember.id,
                activeQuarterWindow.year,
                activeQuarterWindow.quarter,
                isDemo
              );
            }
          }}
        />
      )}

      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />
    </div>
  );
}

export default App;
