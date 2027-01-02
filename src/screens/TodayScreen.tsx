import { useRef, useState } from 'react';
import type {
  DayLog,
  DayStatus,
  Goal,
  GoalChange,
  GoalHistoryEntry,
  GroupStatsRow,
  MemberGoal,
  MemberPause,
  MemberWorkedOutDate,
  Plan,
  PlanRoutine,
} from '../data/types';
import { GoalCard } from '../components/GoalCard';
import { GoalChangesList } from '../components/GoalChangesList';
import { InstallHint } from '../components/InstallHint';
import { BirthdayCakeIcon, SparkleStarIcon } from '../components/Icons';
import { StatsList } from '../components/StatsList';
import { TodayCard, type TodayCardCelebrationHandle } from '../components/TodayCard';
import { addDays, getBacklogMinDate, resolveSelectedDateOnRollover } from '../lib/dates';
import {
  computeGoalStatus,
  computeRequiredWeeklyPace,
  describeGoal,
  GOALS_START_YEAR,
  isGoalMet,
  type GoalStatus,
  type WorkoutCelebrationInfo,
} from '../lib/goals';
import { computeMemberStatusHistory } from '../lib/goalStatus';
import { computeMemberYearAccounting } from '../lib/pauses';
import { getPlannerFetchRange, resolvePlanForDate } from '../lib/plans';
import { computeTodayCelebration } from '../lib/smallWins';
import { computeStats } from '../lib/stats';
import type { SmallWinsMode } from '../lib/storage';

interface TodayScreenProps {
  todayDate: string;
  currentYear: number;
  signedInMemberId: string;
  statsRows: GroupStatsRow[];
  todayLog: DayLog | null;
  birthdayGreetingName?: string;
  todayPlan?: string | null;
  plans?: Plan[];
  planRoutines?: PlanRoutine[];
  memberLogs: DayLog[];
  unloggedCount: number;
  isSaving: boolean;
  showInstallHint: boolean;
  memberGoals?: MemberGoal[];
  goalChanges?: GoalChange[];
  memberPauses?: MemberPause[];
  workedOutDates?: MemberWorkedOutDate[];
  goalHistory?: GoalHistoryEntry[];
  smallWinsMode?: SmallWinsMode;
  seenSmallWinIds?: ReadonlySet<string>;
  onSmallWinTriggered?: (winId: string) => void;
  onSetCurrentGoal?: () => void;
  isNoGoalBannerDismissed?: boolean;
  onDismissNoGoalBanner?: () => void;
  nextYearGoal?: Goal | null;
  showNextYearGoalPrompt?: boolean;
  onConfigureNextYearGoal?: () => void;
  wrappedBanner?: {
    year: number;
    totalWorkouts: number;
    personalityTitle: string;
  } | null;
  onOpenWrapped?: () => void;
  onDismissWrapped?: () => void;
  quarterBanner?: {
    label: 'Q1' | 'Q2' | 'Q3';
    rangeLabel: string;
    workouts: number;
    percent: number;
    isPreview: boolean;
  } | null;
  onOpenQuarterCheckIn?: () => void;
  onDismissQuarterCheckIn?: () => void;
  onGoToSettings?: () => void;
  onDismissInstallHint: () => void;
  onReviewUnlogged: () => void;
  onSelectMember: (memberId: string) => void;
  onEnsurePlanRange?: (startDate: string, endDate: string) => Promise<void>;
  onSaveDayLog: (date: string, status: DayStatus, note: string | null) => Promise<boolean | void>;
  onClearDayLog: (date: string) => Promise<boolean | void>;
}

export function TodayScreen({
  todayDate,
  currentYear,
  signedInMemberId,
  statsRows,
  todayLog,
  birthdayGreetingName,
  todayPlan,
  plans,
  planRoutines,
  memberLogs,
  unloggedCount,
  isSaving,
  showInstallHint,
  memberGoals,
  goalChanges,
  memberPauses,
  workedOutDates,
  goalHistory,
  smallWinsMode = 'off',
  seenSmallWinIds,
  onSmallWinTriggered,
  onSetCurrentGoal,
  isNoGoalBannerDismissed = false,
  onDismissNoGoalBanner,
  nextYearGoal = null,
  showNextYearGoalPrompt = false,
  onConfigureNextYearGoal,
  wrappedBanner = null,
  onOpenWrapped,
  onDismissWrapped,
  quarterBanner = null,
  onOpenQuarterCheckIn,
  onDismissQuarterCheckIn,
  onGoToSettings,
  onDismissInstallHint,
  onReviewUnlogged,
  onSelectMember,
  onEnsurePlanRange,
  onSaveDayLog,
  onClearDayLog,
}: TodayScreenProps) {
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [prevTodayDate, setPrevTodayDate] = useState(todayDate);
  const [prevYear, setPrevYear] = useState(currentYear);
  const [goalCompletionBurstKey, setGoalCompletionBurstKey] = useState(0);
  const todayCardCelebrationRef = useRef<TodayCardCelebrationHandle | null>(null);

  const minDate = getBacklogMinDate(todayDate);

  if (currentYear !== prevYear) {
    setPrevYear(currentYear);
    setGoalCompletionBurstKey(0);
  }

  // Advance selectedDate on midnight rollover if viewing today or a locked prior-year day
  if (todayDate !== prevTodayDate) {
    setPrevTodayDate(todayDate);
    const nextSelected = resolveSelectedDateOnRollover({
      selectedDate,
      prevTodayDate,
      nextTodayDate: todayDate,
      minDate,
    });
    if (nextSelected !== selectedDate) {
      setSelectedDate(nextSelected);
    }
  }

  const canGoPrev = selectedDate > minDate;
  const canGoNext = selectedDate < todayDate;

  const handleSelectDate = (date: string) => {
    if (date < minDate || date > todayDate) return;
    setSelectedDate(date);
    if (onEnsurePlanRange) {
      const range = getPlannerFetchRange(date);
      void onEnsurePlanRange(range.startDate, range.endDate);
    }
  };

  const handlePrevDay = () => {
    if (!canGoPrev) return;
    handleSelectDate(addDays(selectedDate, -1));
  };

  const handleNextDay = () => {
    if (!canGoNext) return;
    handleSelectDate(addDays(selectedDate, 1));
  };

  const selectedLog =
    memberLogs.find((l) => l.date === selectedDate) ??
    (selectedDate === todayDate ? todayLog : null);

  let selectedPlan: string | null = selectedDate === todayDate ? (todayPlan ?? null) : null;
  const signedInPlanMap = new Map<string, Plan>();
  const signedInRoutines = (planRoutines ?? []).filter(
    (r) => r.memberId === signedInMemberId
  );
  if (plans || planRoutines) {
    for (const p of plans ?? []) {
      if (p.memberId === signedInMemberId) {
        signedInPlanMap.set(p.date, p);
      }
    }
    selectedPlan = resolvePlanForDate(
      selectedDate,
      signedInPlanMap,
      signedInRoutines
    ).text;
  }

  const signedInWorkedOutDates = (workedOutDates ?? [])
    .filter((d) => d.memberId === signedInMemberId)
    .map((d) => d.logDate);

  const signedInGoal = memberGoals?.find((g) => g.memberId === signedInMemberId);
  const signedInRow = statsRows.find((r) => r.memberId === signedInMemberId);
  const signedInAccounting = signedInRow
    ? computeMemberYearAccounting({
        year: currentYear,
        memberId: signedInMemberId,
        memberToday: signedInRow.memberToday,
        todayStatus: signedInRow.todayStatus,
        workedOutDates: signedInWorkedOutDates,
        memberPauses: memberPauses ?? [],
      })
    : computeMemberYearAccounting({
        year: currentYear,
        memberId: signedInMemberId,
        memberToday: todayDate,
        todayStatus: todayLog?.status ?? null,
        workedOutDates: memberLogs
          .filter((l) => l.status === 'worked_out')
          .map((l) => l.date),
        memberPauses: memberPauses ?? [],
      });

  const signedInStats = signedInRow
    ? computeStats(currentYear, signedInRow, signedInAccounting)
    : null;
  const baseGoalStatus =
    signedInGoal && signedInStats
      ? computeGoalStatus(
          signedInGoal.goal,
          currentYear,
          signedInStats.workoutDays,
          signedInStats.daysCounted
        )
      : { state: 'not_started' as const };

  const signedInStatusHistory =
    currentYear >= GOALS_START_YEAR && signedInGoal && signedInRow
      ? computeMemberStatusHistory({
          year: currentYear,
          memberId: signedInMemberId,
          memberToday: signedInRow.memberToday,
          todayStatus: signedInRow.todayStatus,
          workedOutDates: signedInWorkedOutDates,
          goalHistory: goalHistory ?? [],
          memberPauses: memberPauses ?? [],
        })
      : null;

  // Keep GoalCard's on_track / behind state consistent with computeStatusHistory
  const goalStatus: GoalStatus =
    signedInStatusHistory === null
      ? { state: 'not_started' }
      : signedInStatusHistory.state === 'on_track'
      ? {
          state: 'on_track',
          daysAhead:
            baseGoalStatus.state === 'on_track' ? (baseGoalStatus.daysAhead ?? 0) : 0,
        }
      : {
          state: 'behind',
          daysBehind: baseGoalStatus.daysBehind,
        };

  const dynamicPace = signedInGoal
    ? computeRequiredWeeklyPace(signedInGoal.goal, currentYear, signedInAccounting)
    : null;
  const signedInGoalMet = signedInGoal
    ? isGoalMet(signedInGoal.goal, currentYear, signedInAccounting)
    : false;

  const effectiveMemberToday = signedInRow?.memberToday ?? todayDate;
  const effectiveTodayStatus = signedInRow
    ? signedInRow.todayStatus
    : (todayLog?.status ?? null);
  const effectiveWorkedOutDates = signedInRow
    ? signedInWorkedOutDates
    : memberLogs.filter((l) => l.status === 'worked_out').map((l) => l.date);
  const celebrationInfo = computeTodayCelebration({
    mode: smallWinsMode,
    year: currentYear,
    targetDate: selectedDate,
    memberId: signedInMemberId,
    memberToday: effectiveMemberToday,
    todayStatus: effectiveTodayStatus,
    workedOutDates: effectiveWorkedOutDates,
    goal: signedInGoal?.goal,
    goalHistory: goalHistory ?? [],
    memberPauses: memberPauses ?? [],
    memberPlanMap: signedInPlanMap,
    memberRoutines: signedInRoutines,
    seenWinIds: seenSmallWinIds,
  });

  const goalReplayInfo: WorkoutCelebrationInfo | null =
    signedInGoal && signedInGoalMet && dynamicPace
      ? (() => {
          const goalCount = dynamicPace.workoutsGoal;
          const unitWord = goalCount === 1 ? 'workout' : 'workouts';
          return {
            message: `${currentYear} Goal Complete!`,
            subtitle: `${goalCount} / ${goalCount} ${unitWord}`,
            goalTargetCount: goalCount,
            goalUnitWord: unitWord,
            isGoalCompletion: true,
            isFinalCountdown: false,
          };
        })()
      : null;

  return (
    <div className="screen-content">
      {showInstallHint && <InstallHint onDismiss={onDismissInstallHint} />}

      {birthdayGreetingName && (
        <aside className="birthday-greeting-banner" aria-label="Birthday greeting">
          <BirthdayCakeIcon size={21} className="birthday-banner-icon" />
          <span>Happy Birthday, {birthdayGreetingName}!</span>
        </aside>
      )}

      {unloggedCount > 0 && (
        <aside className="unlogged-banner" aria-label="Unlogged days notice">
          <span className="unlogged-banner-text">
            {unloggedCount} unlogged day{unloggedCount === 1 ? '' : 's'} this year
          </span>
          <button
            type="button"
            className="btn-review"
            onClick={onReviewUnlogged}
          >
            Review
          </button>
        </aside>
      )}

      {signedInAccounting.isPaused && (
        <aside className="pause-today-banner" aria-label="Tracking paused notice">
          <div className="pause-banner-content">
            <span className="pause-banner-text">
              Tracking is currently paused. Enjoy your recovery / time off.
            </span>
            {onGoToSettings && (
              <button
                type="button"
                className="btn-pause-resume-link"
                onClick={onGoToSettings}
              >
                Resume in Settings &rarr;
              </button>
            )}
          </div>
        </aside>
      )}

      {wrappedBanner && onOpenWrapped && (
        <aside className="wrapped-today-card" aria-label={`${wrappedBanner.year} Wrapped notice`}>
          <div className="wrapped-today-info">
            <div className="wrapped-today-title-row">
              <SparkleStarIcon size={15} className="wrapped-today-icon" />
              <span className="wrapped-today-title">
                Your {wrappedBanner.year} Wrapped is ready
              </span>
            </div>
            <span className="wrapped-today-sub">
              {wrappedBanner.totalWorkouts} workouts · {wrappedBanner.personalityTitle}
            </span>
          </div>
          <div className="wrapped-today-actions">
            <button
              type="button"
              className="btn-primary wrapped-today-open-btn"
              onClick={onOpenWrapped}
            >
              Open
            </button>
            {onDismissWrapped && (
              <button
                type="button"
                className="btn-text-link wrapped-today-dismiss-btn"
                onClick={onDismissWrapped}
                title="Hide from Today (still available in Settings)"
              >
                Dismiss
              </button>
            )}
          </div>
        </aside>
      )}

      {quarterBanner && onOpenQuarterCheckIn && (
        <aside
          className="wrapped-today-card"
          aria-label={`${quarterBanner.label} Check-In notice`}
        >
          <div className="wrapped-today-info">
            <div className="wrapped-today-title-row">
              <SparkleStarIcon size={15} className="wrapped-today-icon" />
              <span className="wrapped-today-title">
                Your {quarterBanner.label} Check-In is ready
                {quarterBanner.isPreview ? ' (Preview)' : ''}
              </span>
            </div>
            <span className="wrapped-today-sub">
              {quarterBanner.rangeLabel} · {quarterBanner.workouts}{' '}
              {quarterBanner.workouts === 1 ? 'workout' : 'workouts'} ({quarterBanner.percent}%)
            </span>
          </div>
          <div className="wrapped-today-actions">
            <button
              type="button"
              className="btn-primary wrapped-today-open-btn"
              onClick={onOpenQuarterCheckIn}
            >
              Open
            </button>
            {onDismissQuarterCheckIn && (
              <button
                type="button"
                className="btn-text-link wrapped-today-dismiss-btn"
                onClick={onDismissQuarterCheckIn}
                title="Hide from Today (still available in Settings)"
              >
                Dismiss
              </button>
            )}
          </div>
        </aside>
      )}

      <TodayCard
        todayDate={todayDate}
        minDate={minDate}
        selectedDate={selectedDate}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
        onPrevDay={handlePrevDay}
        onNextDay={handleNextDay}
        onSelectDate={handleSelectDate}
        currentStatus={selectedLog?.status ?? null}
        savedNote={selectedLog?.note ?? null}
        dayPlan={selectedPlan}
        celebrationInfo={celebrationInfo}
        goalMet={signedInGoalMet}
        celebrationHandleRef={todayCardCelebrationRef}
        onGoalCompleted={() => setGoalCompletionBurstKey((k) => k + 1)}
        onCelebrationCancelled={() => setGoalCompletionBurstKey(0)}
        onSmallWinTriggered={onSmallWinTriggered}
        memberLogs={memberLogs}
        isSaving={isSaving}
        onSave={(status, note) => onSaveDayLog(selectedDate, status, note)}
        onClear={() => onClearDayLog(selectedDate)}
      />

      {currentYear >= GOALS_START_YEAR && signedInGoal && (
        <GoalCard
          goal={signedInGoal.goal}
          year={currentYear}
          status={goalStatus}
          goalMet={signedInGoalMet}
          requiredPace={dynamicPace?.paceRequired}
          dynamicPace={dynamicPace}
          excludedPausedDaysCount={signedInAccounting.excludedPausedDaysCount}
          effectiveTotalDays={signedInAccounting.effectiveTotalDays}
          workoutDays={signedInAccounting.workoutDays}
          daysCounted={signedInAccounting.daysCounted}
          statusHistory={signedInStatusHistory}
          celebrationTriggerKey={goalCompletionBurstKey}
          onReplayGoalCelebration={
            goalReplayInfo
              ? () => todayCardCelebrationRef.current?.replayGoalCelebration(goalReplayInfo)
              : undefined
          }
          nextYearGoal={nextYearGoal}
          showNextYearPrompt={showNextYearGoalPrompt}
          onConfigureNextYearGoal={onConfigureNextYearGoal}
        />
      )}

      {currentYear >= GOALS_START_YEAR &&
        !signedInGoal &&
        showNextYearGoalPrompt &&
        nextYearGoal && (
          <section
            className="goal-card goal-card-planning-only"
            aria-label={`${currentYear + 1} workout goal`}
          >
            <div className="goal-card-header">
              <div className="goal-card-heading">
                <span className="goal-card-title">{currentYear + 1} GOAL</span>
                <span className="goal-card-target">
                  · {describeGoal(nextYearGoal, currentYear + 1)}
                </span>
              </div>
              <span className="goal-card-status is-pending">Starts Jan 1</span>
            </div>
            <p className="goal-card-planning-copy">
              Planned ahead — edits before January 1 don&apos;t count as a goal change.
            </p>
            <div className="goal-card-next-year">
              {onSetCurrentGoal && (
                <button
                  type="button"
                  className="btn-text-link goal-card-secondary-link"
                  onClick={onSetCurrentGoal}
                >
                  Set {currentYear} goal
                </button>
              )}
              {onConfigureNextYearGoal && (
                <button
                  type="button"
                  className="goal-card-next-year-btn"
                  onClick={onConfigureNextYearGoal}
                >
                  Edit {currentYear + 1} goal
                </button>
              )}
            </div>
          </section>
        )}

      {currentYear >= GOALS_START_YEAR &&
        !signedInGoal &&
        !(showNextYearGoalPrompt && nextYearGoal) &&
        !isNoGoalBannerDismissed &&
        onSetCurrentGoal && (
          <section
            className="goal-card goal-card-planning-only"
            aria-label={`${currentYear} workout goal`}
          >
            <div className="goal-card-header">
              <div className="goal-card-heading">
                <span className="goal-card-title">{currentYear} GOAL</span>
                <span className="goal-card-target">· Not set</span>
              </div>
              {onDismissNoGoalBanner && (
                <button
                  type="button"
                  className="btn-text-link wrapped-today-dismiss-btn"
                  onClick={onDismissNoGoalBanner}
                >
                  Dismiss
                </button>
              )}
            </div>
            <p className="goal-card-planning-copy">
              Set a yearly goal to track your weekly pace and streak on the leaderboard.
            </p>
            <div className="goal-card-no-goal-actions">
              <button
                type="button"
                className="btn-primary goal-card-cta-btn"
                onClick={onSetCurrentGoal}
              >
                Set {currentYear} Goal
              </button>
              {showNextYearGoalPrompt && onConfigureNextYearGoal && (
                <button
                  type="button"
                  className="btn-secondary goal-card-cta-btn"
                  onClick={onConfigureNextYearGoal}
                >
                  Plan {currentYear + 1} Instead
                </button>
              )}
            </div>
          </section>
        )}

      <StatsList
        rows={statsRows}
        currentYear={currentYear}
        signedInMemberId={signedInMemberId}
        memberGoals={memberGoals}
        memberPauses={memberPauses}
        workedOutDates={workedOutDates}
        goalHistory={goalHistory}
        celebrationTriggerKey={goalCompletionBurstKey}
        onSelectMember={onSelectMember}
      />

      {currentYear >= GOALS_START_YEAR && (
        <GoalChangesList
          changes={goalChanges ?? []}
          goalHistory={goalHistory}
          members={statsRows}
        />
      )}
    </div>
  );
}
