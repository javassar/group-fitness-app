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
import { createDataClient, isMockMode } from './data';
import { deviceTimeZone, todayLocal } from './lib/dates';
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
  clearStoredMemberId,
  getStoredInstallHintDismissed,
  getStoredMemberId,
  getStoredPasscode,
  setStoredInstallHintDismissed,
} from './lib/storage';
import { PasscodeScreen } from './screens/PasscodeScreen';
import { NamePickerScreen } from './screens/NamePickerScreen';
import { GoalSetupScreen } from './screens/GoalSetupScreen';
import { GoalChangeScreen } from './screens/GoalChangeScreen';
import { TodayScreen } from './screens/TodayScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { PlannerScreen } from './screens/PlannerScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TabBar, type TabType } from './components/TabBar';

export function App() {
  const [passcode, setPasscode] = useState<string | null>(() => getStoredPasscode());
  const [memberId, setMemberId] = useState<string | null>(() => getStoredMemberId());

  // Active DataClient instance based on the passcode
  const [client, setClient] = useState<DataClient>(() =>
    createDataClient(passcode ?? '')
  );

  const [members, setMembers] = useState<Member[]>([]);
  const [statsRows, setStatsRows] = useState<GroupStatsRow[]>([]);
  const [memberLogs, setMemberLogs] = useState<DayLog[]>([]);
  const [viewingMemberLogs, setViewingMemberLogs] = useState<DayLog[]>([]);
  const [memberGoals, setMemberGoals] = useState<MemberGoal[]>([]);
  const [goalChanges, setGoalChanges] = useState<GoalChange[]>([]);
  const [memberPauses, setMemberPauses] = useState<MemberPause[]>([]);
  const [groupWorkedOutDates, setGroupWorkedOutDates] = useState<MemberWorkedOutDate[]>([]);
  const [goalHistory, setGoalHistory] = useState<GoalHistoryEntry[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planRoutines, setPlanRoutines] = useState<PlanRoutine[]>([]);
  const loadedPlanRangesRef = useRef<{ startDate: string; endDate: string }[]>([]);
  const pendingPlanRangesRef = useRef<Set<string>>(new Set());
  const [isChangingGoal, setIsChangingGoal] = useState(false);
  const [skipFrictionPassage, setSkipFrictionPassage] = useState(false);
  const [isUnfeasibleAlertDismissed, setIsUnfeasibleAlertDismissed] = useState(false);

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

  const showInstallHint = isIOS() && !isStandalone() && !installHintDismissed;

  const handleDismissInstallHint = () => {
    setStoredInstallHintDismissed();
    setInstallHintDismissed(true);
  };

  // Track the current local day to detect midnight day rollover
  const [currentDate, setCurrentDate] = useState(() => todayLocal());
  const currentDateRef = useRef(currentDate);

  useEffect(() => {
    currentDateRef.current = currentDate;
  }, [currentDate]);

  const currentYear = parseInt(currentDate.slice(0, 4), 10);

  // Update DataClient whenever passcode changes
  const handlePasscodeChange = (newPasscode: string) => {
    setPasscode(newPasscode);
    setClient(createDataClient(newPasscode));
  };

  const handleAuthError = useCallback((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('invalid passcode')) {
      clearAllAuth();
      setPasscode(null);
      setMemberId(null);
      setErrorMessage(null);
      return true;
    }
    return false;
  }, []);

  // Main data loader
  const loadData = useCallback(async () => {
    if (!passcode) {
      setIsLoading(false);
      return;
    }

    try {
      setErrorMessage(null);
      // 1. Fetch member list
      const memberList = await client.listMembers();
      setMembers(memberList);

      // If stored memberId is invalid or not in memberList, clear it
      const currentStoredId = getStoredMemberId();
      if (currentStoredId && !memberList.some((m) => m.id === currentStoredId)) {
        clearStoredMemberId();
        setMemberId(null);
        setIsLoading(false);
        return;
      }

      if (!memberId) {
        setIsLoading(false);
        return;
      }

      // Check time zone sync for signed-in member
      const signedInMember = memberList.find((m) => m.id === memberId);
      const localTz = deviceTimeZone();
      if (signedInMember && signedInMember.timeZone !== localTz) {
        await client.setMemberTimeZone(signedInMember.id, localTz);
        signedInMember.timeZone = localTz;
        setMembers([...memberList]);
      }

      // 2. Fetch stats and member logs
      const stats = await client.getGroupStats(currentYear);
      setStatsRows(stats);

      const logs = await client.getMemberLogs(memberId, currentYear);
      setMemberLogs(logs);

      // 3. Fetch goals, goal changes, pauses, worked-out dates, plans, and routines
      const pausesPromise = client.getMemberPauses(currentYear);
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
        const [goals, changes, pauses, workedOutDates, history, loadedPlans, loadedRoutines] =
          await Promise.all([
            client.getGoals(currentYear),
            client.getGoalChanges(currentYear),
            pausesPromise,
            workedOutDatesPromise,
            client.getGoalHistory(currentYear),
            plansPromise,
            routinesPromise,
          ]);
        setMemberGoals(goals);
        setGoalChanges(changes);
        setMemberPauses(pauses);
        setGroupWorkedOutDates(workedOutDates);
        setGoalHistory(history);
        setPlans(loadedPlans);
        setPlanRoutines(loadedRoutines);
        loadedPlanRangesRef.current = [{ startDate: planStart, endDate: planEnd }];
      } else {
        setMemberGoals([]);
        setGoalChanges([]);
        setGoalHistory([]);
        const [pauses, workedOutDates, loadedPlans, loadedRoutines] = await Promise.all([
          pausesPromise,
          workedOutDatesPromise,
          plansPromise,
          routinesPromise,
        ]);
        setMemberPauses(pauses);
        setGroupWorkedOutDates(workedOutDates);
        setPlans(loadedPlans);
        setPlanRoutines(loadedRoutines);
        loadedPlanRangesRef.current = [{ startDate: planStart, endDate: planEnd }];
      }

      // If viewing another member's history, load their logs too
      const viewingId = historyViewingMemberId ?? memberId;
      if (viewingId === memberId) {
        setViewingMemberLogs(logs);
      } else {
        const otherLogs = await client.getMemberLogs(viewingId, currentYear);
        setViewingMemberLogs(otherLogs);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMessage('Could not load data. Please check your connection.');
      }
    } finally {
      setIsLoading(false);
      setHasLoadedInitial(true);
    }
  }, [passcode, memberId, client, currentYear, currentDate, historyViewingMemberId, handleAuthError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Visibility and day-rollover listeners
  useEffect(() => {
    const checkRolloverAndReload = () => {
      const nowLocal = todayLocal();
      if (nowLocal !== currentDateRef.current) {
        setCurrentDate(nowLocal);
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
        setCurrentDate(nowLocal);
        loadData();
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
    clearStoredMemberId();
    setMemberId(null);
    setHistoryViewingMemberId(null);
    setMemberGoals([]);
    setGoalChanges([]);
    setMemberPauses([]);
    setGroupWorkedOutDates([]);
    setGoalHistory([]);
    setPlans([]);
    setIsChangingGoal(false);
    setSkipFrictionPassage(false);
    setIsUnfeasibleAlertDismissed(false);
    setHasLoadedInitial(false);
    setActiveTab('today');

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
    if (selectedId !== memberId) {
      try {
        const otherLogs = await client.getMemberLogs(selectedId, currentYear);
        setViewingMemberLogs(otherLogs);
      } catch (err) {
        handleAuthError(err);
      }
    } else {
      setViewingMemberLogs(memberLogs);
    }
    setActiveTab('history');
  };

  // Save or clear today log
  const handleSaveToday = async (status: DayStatus, note: string | null) => {
    if (!memberId) return;
    setIsSaving(true);
    try {
      await client.setDayLog(memberId, currentDate, status, note);
      await loadData();
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMessage('Failed to save log. Try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearToday = async () => {
    if (!memberId) return;
    setIsSaving(true);
    try {
      await client.clearDayLog(memberId, currentDate);
      await loadData();
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMessage('Failed to clear log. Try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Save goal from GoalSetupScreen
  const handleSaveGoal = async (goal: Goal) => {
    if (!memberId) return;
    setIsSaving(true);
    setGoalErrorMessage(null);
    try {
      await client.setGoal(memberId, currentYear, goal);
      setIsUnfeasibleAlertDismissed(false);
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
    if (!memberId) return;
    const summary = computeMemberPauseSummary(
      memberId,
      memberPauses,
      currentYear,
      currentDate
    );
    const newPausedState = !summary.isPaused;
    await client.setMemberPause(memberId, currentYear, newPausedState);
    await loadData();
  };

  // Save or clear past day log from History
  const handleSaveDayLog = async (date: string, status: DayStatus, note: string | null) => {
    if (!memberId) return;
    setIsSaving(true);
    try {
      await client.setDayLog(memberId, date, status, note);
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
    if (!memberId) return;
    setIsSaving(true);
    try {
      await client.clearDayLog(memberId, date);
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
      if (!passcode || !memberId) return;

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
    [passcode, memberId, client, handleAuthError]
  );

  // Save, skip, or delete a single day's plan without triggering a full reload
  const handleSavePlan = async (date: string, text: string, isSkip = false) => {
    if (!memberId) return;
    try {
      await client.setPlan(memberId, date, text, isSkip);
      const cleaned = isSkip ? '' : text.trim().slice(0, 200);
      setPlans((prev) => {
        const filtered = prev.filter(
          (p) => !(p.memberId === memberId && p.date === date)
        );
        if (!isSkip && cleaned.length === 0) {
          return filtered;
        }
        return [
          ...filtered,
          {
            memberId,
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
    if (!memberId) return;
    try {
      await client.upsertPlanRoutine(memberId, routine);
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
    if (!memberId) return;
    try {
      await client.deletePlanRoutine(memberId, routineId);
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
    if (!memberId) return;
    try {
      await client.replaceMemberRoutines(
        memberId,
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
            (p) => !(p.memberId === memberId && redundantSet.has(p.date) && !p.isSkip)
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

  // If no passcode stored, show Passcode screen
  if (!passcode) {
    return <PasscodeScreen client={client} onPasscodeSuccess={handlePasscodeChange} />;
  }

  // If no member selected, show Name Picker screen
  if (!memberId) {
    return (
      <NamePickerScreen
        members={members}
        onSelectMember={(selectedId) => {
          setMemberId(selectedId);
        }}
      />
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

  const signedInMember = members.find((m) => m.id === memberId) ?? {
    id: memberId,
    name: 'You',
    timeZone: deviceTimeZone(),
  };

  // Goal requirement gate (SPEC-3.md section 5.4)
  const signedInGoal = memberGoals.find((g) => g.memberId === memberId);
  const isGoalRequired = currentYear >= GOALS_START_YEAR && !signedInGoal;

  const signedInTodayLog = memberLogs.find((l) => l.date === currentDate) ?? null;
  const signedInRow = statsRows.find((r) => r.memberId === memberId);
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
      <GoalSetupScreen
        year={currentYear}
        memberName={signedInMember.name}
        accounting={signedInAccounting}
        onSaveGoal={handleSaveGoal}
        onNotYou={handleNotYou}
        isSaving={isSaving}
        errorMessage={goalErrorMessage}
      />
    );
  }

  // Full-screen goal change flow (SPEC-3.md section 6.5)
  if (isChangingGoal && signedInGoal) {
    return (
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
    );
  }

  const viewingId = historyViewingMemberId ?? memberId;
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

  return (
    <div className="app-layout">
      {isMockMode() && (
        <div className="demo-banner" role="status">
          Demo mode: fake data, nothing is saved.
        </div>
      )}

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
            onSaveToday={handleSaveToday}
            onClearToday={handleClearToday}
            isAlertDismissed={isUnfeasibleAlertDismissed}
            onDismissAlert={() => setIsUnfeasibleAlertDismissed(true)}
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
            logs={viewingId === memberId ? memberLogs : viewingMemberLogs}
            isSaving={isSaving}
            memberPauses={memberPauses}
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
            passcode={passcode}
            todayDate={currentDate}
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

      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />
    </div>
  );
}

export default App;
