import { useState } from 'react';
import type {
  DayLog,
  DayStatus,
  GoalChange,
  GoalHistoryEntry,
  GroupStatsRow,
  MemberGoal,
  MemberPause,
  MemberWorkedOutDate,
} from '../data/types';
import { GoalCard } from '../components/GoalCard';
import { GoalChangesList } from '../components/GoalChangesList';
import { InstallHint } from '../components/InstallHint';
import { StatsList } from '../components/StatsList';
import { TodayCard } from '../components/TodayCard';
import { UnfeasibleGoalModal } from '../components/UnfeasibleGoalModal';
import {
  computeGoalStatus,
  computeRequiredWeeklyPace,
  GOALS_START_YEAR,
  isGoalMet,
  type GoalStatus,
} from '../lib/goals';
import { computeMemberStatusHistory } from '../lib/goalStatus';
import { computeMemberYearAccounting } from '../lib/pauses';
import { computeStats } from '../lib/stats';

interface TodayScreenProps {
  todayDate: string;
  currentYear: number;
  signedInMemberId: string;
  statsRows: GroupStatsRow[];
  todayLog: DayLog | null;
  todayPlan?: string | null;
  memberLogs: DayLog[];
  unloggedCount: number;
  isSaving: boolean;
  showInstallHint: boolean;
  memberGoals?: MemberGoal[];
  goalChanges?: GoalChange[];
  memberPauses?: MemberPause[];
  workedOutDates?: MemberWorkedOutDate[];
  goalHistory?: GoalHistoryEntry[];
  isAlertDismissed?: boolean;
  onDismissAlert?: () => void;
  onChangeGoal?: (skipPassage?: boolean) => void;
  onGoToSettings?: () => void;
  onDismissInstallHint: () => void;
  onReviewUnlogged: () => void;
  onSelectMember: (memberId: string) => void;
  onSaveToday: (status: DayStatus, note: string | null) => Promise<void>;
  onClearToday: () => Promise<void>;
}

export function TodayScreen({
  todayDate,
  currentYear,
  signedInMemberId,
  statsRows,
  todayLog,
  todayPlan,
  memberLogs,
  unloggedCount,
  isSaving,
  showInstallHint,
  memberGoals,
  goalChanges,
  memberPauses,
  workedOutDates,
  goalHistory,
  isAlertDismissed,
  onDismissAlert,
  onChangeGoal,
  onGoToSettings,
  onDismissInstallHint,
  onReviewUnlogged,
  onSelectMember,
  onSaveToday,
  onClearToday,
}: TodayScreenProps) {
  const [localDismissed, setLocalDismissed] = useState(false);
  const alertDismissed = isAlertDismissed ?? localDismissed;

  const handleDismissAlert = () => {
    setLocalDismissed(true);
    onDismissAlert?.();
  };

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

  return (
    <div className="screen-content">
      {showInstallHint && <InstallHint onDismiss={onDismissInstallHint} />}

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

      <TodayCard
        todayDate={todayDate}
        currentStatus={todayLog?.status ?? null}
        savedNote={todayLog?.note ?? null}
        todayPlan={todayPlan}
        memberLogs={memberLogs}
        isSaving={isSaving}
        onSave={onSaveToday}
        onClear={onClearToday}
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
        />
      )}

      {currentYear >= GOALS_START_YEAR &&
        dynamicPace?.isUnfeasible &&
        !alertDismissed && (
          <UnfeasibleGoalModal
            onAdjustGoal={() => {
              onChangeGoal?.(true);
            }}
            onDismiss={handleDismissAlert}
          />
        )}

      <StatsList
        rows={statsRows}
        currentYear={currentYear}
        signedInMemberId={signedInMemberId}
        memberGoals={memberGoals}
        memberPauses={memberPauses}
        workedOutDates={workedOutDates}
        goalHistory={goalHistory}
        onSelectMember={onSelectMember}
      />

      {currentYear >= GOALS_START_YEAR && (
        <GoalChangesList changes={goalChanges ?? []} />
      )}
    </div>
  );
}
