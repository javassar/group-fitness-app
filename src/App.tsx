import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DataClient,
  DayLog,
  DayStatus,
  Goal,
  GoalChange,
  GoalHistoryEntry,
  GroupStatsRow,
  Member,
  MemberGoal,
  MemberPause,
  MemberWorkedOutDate,
  Plan,
  PlanRoutine,
  PlanRoutineInput,
} from './data/types';
import { createDataClient, isDemoQueryParam, isMockMode } from './data';
import { DEMO_DEFAULT_MEMBER_ID } from './data/mockClient';
import { addDays, deviceTimeZone, getBacklogMinDate, todayLocal } from './lib/dates';
import { GOALS_START_YEAR } from './lib/goals';
import {
  computeMemberPauseSummary,
  computeMemberYearAccounting,
  getUnloggedPastDates,
} from './lib/pauses';
import { getPlannerFetchRange, resolvePlanForDate } from './lib/plans';
import { isIOS, isStandalone } from './lib/platform';
import { unsubscribeFromPush } from './lib/push';
import {
  clearAllAuth,
  clearStoredDemoMemberId,
  clearStoredDemoMode,
  clearStoredMemberId,
  clearUnfeasibleGoalDismissal,
  dismissHolidayOfferPrompt,
  getActiveHolidayOfferPrompt,
  getEarlyHolidayOptInKey,
  getStoredDemoMemberId,
  getStoredDemoMode,
  getStoredInstallHintDismissed,
  getStoredMemberId,
  getStoredPasscode,
  getUnfeasibleGoalDismissal,
  isUnfeasibleGoalDismissedOnDate,
  resolveEffectiveTheme,
  saveUserThemeChoice,
  setEarlyHolidayOptIn,
  setStoredDemoMemberId,
  setStoredDemoMode,
  setStoredInstallHintDismissed,
  setStoredMemberId,
  setUnfeasibleGoalDismissal,
  type UnfeasibleDismissal,
} from './lib/storage';
import { applyTheme, type HolidayOffer, type ThemeId } from './lib/themes';
import { PasscodeScreen } from './screens/PasscodeScreen';
import { NamePickerScreen } from './screens/NamePickerScreen';
import { GoalSetupScreen } from './screens/GoalSetupScreen';
import { GoalChangeScreen } from './screens/GoalChangeScreen';
import { TodayScreen } from './screens/TodayScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { PlannerScreen } from './screens/PlannerScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { HolidayOfferModal } from './components/HolidayOfferModal';
import { TabBar, type TabType } from './components/TabBar';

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
  const [goalChanges, setGoalChanges] = useState<GoalChange[]>([]);
  const [memberPauses, setMemberPauses] = useState<MemberPause[]>([]);
  const [prevYearPauses, setPrevYearPauses] = useState<MemberPause[]>([]);
  const [groupWorkedOutDates, setGroupWorkedOutDates] = useState<MemberWorkedOutDate[]>([]);
  const [goalHistory, setGoalHistory] = useState<GoalHistoryEntry[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planRoutines, setPlanRoutines] = useState<PlanRoutine[]>([]);
  const loadedPlanRangesRef = useRef<{ startDate: string; endDate: string }[]>([]);
  const pendingPlanRangesRef = useRef<Set<string>>(new Set());
  const [isChangingGoal, setIsChangingGoal] = useState(false);
  const [skipFrictionPassage, setSkipFrictionPassage] = useState(false);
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [goalErrorMessage, setGoalErrorMessage] = useState<string | null>(null);

  const [installHintDismissed, setInstallHintDismissed] = useState(() =>
    getStoredInstallHintDismissed()
  );
  const [theme, setTheme] = useState<ThemeId>(() => resolveEffectiveTheme());
  const [holidayOfferPrompt, setHolidayOfferPrompt] = useState<HolidayOffer | null>(() =>
    getActiveHolidayOfferPrompt()
  );
  const [holidayPromptEnabled, setHolidayPromptEnabled] = useState<boolean>(() => {
    const offer = getActiveHolidayOfferPrompt();
    return offer !== null && getEarlyHolidayOptInKey() === offer.key;
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const syncWithClock = () => {
      setTheme(resolveEffectiveTheme());
      const nextOffer = getActiveHolidayOfferPrompt();
      setHolidayOfferPrompt((prev) => {
        if (prev?.key === nextOffer?.key) return prev;
        setHolidayPromptEnabled(
          nextOffer !== null && getEarlyHolidayOptInKey() === nextOffer.key
        );
        return nextOffer;
      });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncWithClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', syncWithClock);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', syncWithClock);
    };
  }, []);

  const handleSelectTheme = (nextTheme: ThemeId) => {
    const resolved = saveUserThemeChoice(nextTheme);
    setTheme(resolved);
    applyTheme(resolved);
  };

  const handleToggleHolidayOffer = (enabled: boolean) => {
    if (!holidayOfferPrompt) return;
    setEarlyHolidayOptIn(holidayOfferPrompt.key, enabled);
    setHolidayPromptEnabled(enabled);
    const resolved = resolveEffectiveTheme();
    setTheme(resolved);
    applyTheme(resolved);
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

  // Track the current local day to detect midnight day rollover
  const [currentDate, setCurrentDate] = useState(() => todayLocal());
  const currentDateRef = useRef(currentDate);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    currentDateRef.current = currentDate;
  }, [currentDate]);

  const currentYear = parseInt(currentDate.slice(0, 4), 10);
  const [prevYear, setPrevYear] = useState(currentYear);

  if (currentYear !== prevYear) {
    setPrevYear(currentYear);
    setIsChangingGoal(false);
    setSkipFrictionPassage(false);
    setSessionUnfeasibleDismissal(null);
    setGoalErrorMessage(null);
    setViewingMemberLogs([]);
    setPrevYearPauses([]);
  }

  // Update DataClient whenever passcode changes
  const handlePasscodeChange = (newPasscode: string) => {
    setPasscode(newPasscode);
    setClient(createDataClient(newPasscode));
  };

  // Enter public demo mode without touching real group auth or Supabase
  const handleEnterDemoMode = () => {
    setStoredDemoMode();
    setStoredDemoMemberId(DEMO_DEFAULT_MEMBER_ID);
    loadedPlanRangesRef.current = [];
    pendingPlanRangesRef.current.clear();
    setMembers([]);
    setStatsRows([]);
    setMemberLogs([]);
    setViewingMemberLogs([]);
    setMemberGoals([]);
    setGoalChanges([]);
    setMemberPauses([]);
    setPrevYearPauses([]);
    setGroupWorkedOutDates([]);
    setGoalHistory([]);
    setPlans([]);
    setPlanRoutines([]);
    setHistoryViewingMemberId(null);
    setIsChangingGoal(false);
    setSkipFrictionPassage(false);
    setSessionUnfeasibleDismissal(null);
    setErrorMessage(null);
    setGoalErrorMessage(null);
    setHasLoadedInitial(false);
    setIsLoading(true);
    setActiveTab('today');
    setDemoMode(true);
    setDemoMemberId(DEMO_DEFAULT_MEMBER_ID);
    setClient(createDataClient('test', { forceDemo: true }));
  };

  // Exit public demo mode and return to the passcode screen (or existing real session)
  const handleExitDemoMode = () => {
    clearStoredDemoMode();
    clearStoredDemoMemberId();
    if (typeof window !== 'undefined' && isDemoQueryParam(window.location.search)) {
      const url = new URL(window.location.href);
      url.searchParams.delete('demo');
      window.history.replaceState({}, '', url.toString());
    }
    loadedPlanRangesRef.current = [];
    pendingPlanRangesRef.current.clear();
    setMembers([]);
    setStatsRows([]);
    setMemberLogs([]);
    setViewingMemberLogs([]);
    setMemberGoals([]);
    setGoalChanges([]);
    setMemberPauses([]);
    setPrevYearPauses([]);
    setGroupWorkedOutDates([]);
    setGoalHistory([]);
    setPlans([]);
    setPlanRoutines([]);
    setHistoryViewingMemberId(null);
    setIsChangingGoal(false);
    setSkipFrictionPassage(false);
    setSessionUnfeasibleDismissal(null);
    setErrorMessage(null);
    setGoalErrorMessage(null);
    setHasLoadedInitial(false);
    setActiveTab('today');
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
        setErrorMessage(null);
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
      setIsLoading(false);
      return;
    }

    try {
      setErrorMessage(null);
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
        }
        setIsLoading(false);
        return;
      }

      if (!effectiveMemberId) {
        setIsLoading(false);
        return;
      }

      // Check time zone sync for signed-in member
      const signedInMember = memberList.find((m) => m.id === effectiveMemberId);
      const localTz = deviceTimeZone();
      if (signedInMember && signedInMember.timeZone !== localTz) {
        await client.setMemberTimeZone(signedInMember.id, localTz);
        if (requestSeq !== loadSeqRef.current) return;
        signedInMember.timeZone = localTz;
        setMembers([...memberList]);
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
      if (currentYear >= GOALS_START_YEAR) {
        const [
          goals,
          changes,
          pauses,
          loadedPrevPauses,
          workedOutDates,
          history,
          loadedPlans,
          loadedRoutines,
        ] = await Promise.all([
          client.getGoals(currentYear),
          client.getGoalChanges(currentYear),
          pausesPromise,
          prevPausesPromise,
          workedOutDatesPromise,
          client.getGoalHistory(currentYear),
          plansPromise,
          routinesPromise,
        ]);
        if (requestSeq !== loadSeqRef.current) return;
        setMemberGoals(goals);
        setGoalChanges(changes);
        setMemberPauses(pauses);
        setPrevYearPauses(loadedPrevPauses);
        setGroupWorkedOutDates(workedOutDates);
        setGoalHistory(history);
        setPlans(loadedPlans);
        setPlanRoutines(loadedRoutines);
        loadedPlanRangesRef.current = [{ startDate: planStart, endDate: planEnd }];
      } else {
        setMemberGoals([]);
        setGoalChanges([]);
        setGoalHistory([]);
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
        setPlans(loadedPlans);
        setPlanRoutines(loadedRoutines);
        loadedPlanRangesRef.current = [{ startDate: planStart, endDate: planEnd }];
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
    } catch (err) {
      if (requestSeq !== loadSeqRef.current) return;
      if (!handleAuthError(err)) {
        setErrorMessage('Could not load data. Please check your connection.');
      }
    } finally {
      if (requestSeq === loadSeqRef.current) {
        setIsLoading(false);
        setHasLoadedInitial(true);
      }
    }
  }, [
    effectivePasscode,
    effectiveMemberId,
    demoMode,
    client,
    currentYear,
    currentDate,
    historyViewingMemberId,
    handleAuthError,
    fetchLogsWithGraceWindow,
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
        // Updating currentDate recreates loadData and triggers useEffect([loadData]) for the new day/year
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
      }
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleForeground);
      clearInterval(rolloverInterval);
    };
  }, [loadData]);

  // Sign out / switch member
  const handleNotYou = async () => {
    // Immediately clear stored member state so the UI switches to the Name Picker with zero lag
    if (demoMode) {
      clearStoredDemoMemberId();
      setDemoMemberId(null);
    } else {
      clearStoredMemberId();
      setMemberId(null);
    }
    setHistoryViewingMemberId(null);
    setMemberGoals([]);
    setGoalChanges([]);
    setMemberPauses([]);
    setPrevYearPauses([]);
    setGroupWorkedOutDates([]);
    setGoalHistory([]);
    setPlans([]);
    setIsChangingGoal(false);
    setSkipFrictionPassage(false);
    setSessionUnfeasibleDismissal(null);
    setHasLoadedInitial(false);
    setActiveTab('today');

    if (isDemo) {
      return;
    }

    // Clean up push notification subscription in the background (non-blocking)
    try {
      const endpoint = await unsubscribeFromPush();
      if (endpoint) {
        await client.removePushSubscription(endpoint);
      }
    } catch {
      // Continue even if unsubscribe fails
    }
  };

  // Open a specific member's History tab
  const handleSelectMemberFromStats = async (selectedId: string) => {
    setHistoryViewingMemberId(selectedId);
    setHistoryInitialOnlyUnlogged(false);
    if (selectedId !== effectiveMemberId) {
      try {
        const otherLogs = await fetchLogsWithGraceWindow(selectedId);
        setViewingMemberLogs(otherLogs);
      } catch (err) {
        handleAuthError(err);
      }
    } else {
      setViewingMemberLogs(memberLogs);
    }
    setActiveTab('history');
  };

  // Save goal from GoalSetupScreen
  const handleSaveGoal = async (goal: Goal) => {
    if (!effectiveMemberId) return;
    setIsSaving(true);
    setGoalErrorMessage(null);
    try {
      await client.setGoal(effectiveMemberId, currentYear, goal);
      clearUnfeasibleGoalDismissal(effectiveMemberId, currentYear, isDemo);
      setSessionUnfeasibleDismissal(null);
      await loadData();
    } catch (err) {
      if (!handleAuthError(err)) {
        setGoalErrorMessage('Failed to save goal. Try again.');
      }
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

  // Save or clear past day log from History
  const handleSaveDayLog = async (date: string, status: DayStatus, note: string | null) => {
    if (!effectiveMemberId) return;
    setIsSaving(true);
    try {
      await client.setDayLog(effectiveMemberId, date, status, note);
      await loadData();
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMessage('Failed to save log. Try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearDayLog = async (date: string) => {
    if (!effectiveMemberId) return;
    setIsSaving(true);
    try {
      await client.clearDayLog(effectiveMemberId, date);
      await loadData();
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMessage('Failed to clear log. Try again.');
      }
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

      try {
        const fetched = await client.getPlans(startDate, endDate);
        setPlans((prev) => [
          ...prev.filter((p) => p.date < startDate || p.date > endDate),
          ...fetched,
        ]);

        const merged = [...loadedPlanRangesRef.current, { startDate, endDate }].sort(
          (a, b) => a.startDate.localeCompare(b.startDate)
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
        loadedPlanRangesRef.current = collapsed;
      } catch (err) {
        if (!handleAuthError(err)) {
          setErrorMessage('Could not load plans for that week.');
        }
      } finally {
        pendingPlanRangesRef.current.delete(key);
      }
    },
    [effectivePasscode, effectiveMemberId, client, handleAuthError]
  );

  // Save, skip, or delete a single day's plan without triggering a full reload
  const handleSavePlan = async (date: string, text: string, isSkip = false) => {
    if (!effectiveMemberId) return;
    try {
      await client.setPlan(effectiveMemberId, date, text, isSkip);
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
      if (!handleAuthError(err)) {
        setErrorMessage('Failed to save plan. Try again.');
      }
      throw err;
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
        setErrorMessage('Failed to save routine. Try again.');
      }
      throw err;
    }
  };

  const handleDeleteRoutine = async (routineId: string) => {
    if (!effectiveMemberId) return;
    try {
      await client.deletePlanRoutine(effectiveMemberId, routineId);
      setPlanRoutines((prev) => prev.filter((r) => r.id !== routineId));
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMessage('Failed to delete routine. Try again.');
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
        setErrorMessage('Failed to save week as routine. Try again.');
      }
      throw err;
    }
  };

  const demoBanner = isDemo ? (
    <div className="demo-banner" role="status">
      <span>Demo mode: fake data, nothing is saved.</span>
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
            }
          }}
        />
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

  // Error state with retry
  if (errorMessage && members.length === 0) {
    return (
      <div className="screen-center">
        <div className="screen-card">
          <p className="form-error">{errorMessage}</p>
          <button type="button" className="btn-primary" onClick={loadData}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const signedInMember = members.find((m) => m.id === effectiveMemberId) ?? {
    id: effectiveMemberId,
    name: 'You',
    timeZone: deviceTimeZone(),
  };

  // Goal requirement gate (SPEC-3.md section 5.4)
  const signedInGoal = memberGoals.find((g) => g.memberId === effectiveMemberId);
  const isGoalRequired = currentYear >= GOALS_START_YEAR && !signedInGoal;

  const signedInTodayLog = memberLogs.find((l) => l.date === currentDate) ?? null;
  const signedInRow = statsRows.find((r) => r.memberId === effectiveMemberId);
  const signedInWorkedOutDates =
    groupWorkedOutDates.length > 0
      ? groupWorkedOutDates
          .filter((d) => d.memberId === signedInMember.id)
          .map((d) => d.logDate)
      : memberLogs.filter((l) => l.status === 'worked_out').map((l) => l.date);

  const signedInAccounting = computeMemberYearAccounting({
    year: currentYear,
    memberId: signedInMember.id,
    memberToday: signedInRow?.memberToday ?? currentDate,
    todayStatus: signedInRow ? signedInRow.todayStatus : (signedInTodayLog?.status ?? null),
    workedOutDates: signedInWorkedOutDates,
    memberPauses,
  });

  if (isGoalRequired) {
    return (
      <div className="app-layout">
        {demoBanner}
        <GoalSetupScreen
          year={currentYear}
          memberName={signedInMember.name}
          accounting={signedInAccounting}
          onSaveGoal={handleSaveGoal}
          onNotYou={handleNotYou}
          isSaving={isSaving}
          errorMessage={goalErrorMessage}
        />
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
          onSaveGoal={async (newGoal) => {
            await handleSaveGoal(newGoal);
            setIsChangingGoal(false);
            setSkipFrictionPassage(false);
          }}
          onCancel={() => {
            setGoalErrorMessage(null);
            setIsChangingGoal(false);
            setSkipFrictionPassage(false);
          }}
          isSaving={isSaving}
          errorMessage={goalErrorMessage}
        />
      </div>
    );
  }

  const viewingId = historyViewingMemberId ?? effectiveMemberId;
  const viewingMember = members.find((m) => m.id === viewingId) ?? signedInMember;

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
    currentDate,
    signedInPlanMap,
    signedInRoutines
  ).text;

  // Unlogged days calculation (same shared helper as HistoryScreen "Only unlogged")
  const unloggedDates = getUnloggedPastDates(
    currentYear,
    currentDate,
    memberLogs.map((l) => l.date),
    signedInMember.id,
    memberPauses
  );

  const dismissalScopeKey = `${isDemo ? 'demo' : 'live'}:${currentYear}:${signedInMember.id}`;
  const activeUnfeasibleDismissal =
    sessionUnfeasibleDismissal?.key === dismissalScopeKey
      ? sessionUnfeasibleDismissal.dismissal
      : getUnfeasibleGoalDismissal(signedInMember.id, currentYear, isDemo);
  const isUnfeasibleAlertDismissed = isUnfeasibleGoalDismissedOnDate(
    activeUnfeasibleDismissal,
    currentDate
  );

  const handleDismissUnfeasibleAlert = (dismissal: UnfeasibleDismissal) => {
    setUnfeasibleGoalDismissal(signedInMember.id, currentYear, dismissal, isDemo);
    setSessionUnfeasibleDismissal({ key: dismissalScopeKey, dismissal });
  };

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

      {errorMessage && (
        <div className="toast-error" role="alert">
          <span>{errorMessage}</span>
          <button type="button" className="btn-text-link" onClick={loadData}>
            Try again
          </button>
        </div>
      )}

      <main className="app-main">
        {activeTab === 'today' && (
          <TodayScreen
            todayDate={currentDate}
            currentYear={currentYear}
            signedInMemberId={signedInMember.id}
            statsRows={statsRows}
            todayLog={todayLog}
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
            isAlertDismissed={isUnfeasibleAlertDismissed}
            onRemindTomorrowAlert={() =>
              handleDismissUnfeasibleAlert({
                mode: 'until',
                remindOnDate: addDays(currentDate, 1),
              })
            }
            onDismissAlertForYear={() => handleDismissUnfeasibleAlert({ mode: 'year' })}
            onChangeGoal={(skipPassage) => {
              setSkipFrictionPassage(Boolean(skipPassage));
              setIsChangingGoal(true);
            }}
          />
        )}
        {activeTab === 'history' && (
          <HistoryScreen
            currentYear={currentYear}
            todayDate={currentDate}
            viewingMember={viewingMember}
            signedInMemberId={signedInMember.id}
            logs={viewingId === effectiveMemberId ? memberLogs : viewingMemberLogs}
            isSaving={isSaving}
            memberPauses={memberPauses}
            prevYearPauses={prevYearPauses}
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
            todayDate={currentDate}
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
            onReplaceMemberRoutines={handleReplaceMemberRoutines}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsScreen
            client={client}
            signedInMemberId={signedInMember.id}
            passcode={effectivePasscode}
            todayDate={currentDate}
            theme={theme}
            onSelectTheme={handleSelectTheme}
            isDemo={isDemo}
            currentGoal={signedInGoal?.goal ?? null}
            currentYear={currentYear}
            memberPauses={memberPauses}
            onToggleMemberPause={handleToggleMemberPause}
            onChangeGoal={() => {
              setSkipFrictionPassage(false);
              setIsChangingGoal(true);
            }}
          />
        )}
      </main>

      {holidayOfferPrompt && (
        <HolidayOfferModal
          offer={holidayOfferPrompt}
          enabled={holidayPromptEnabled}
          onToggle={handleToggleHolidayOffer}
          onDismiss={handleDismissHolidayOffer}
        />
      )}

      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />
    </div>
  );
}

export default App;
