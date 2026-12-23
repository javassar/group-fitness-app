import { useEffect, useState } from 'react';
import type {
  GoalHistoryEntry,
  GroupStatsRow,
  MemberGoal,
  MemberPause,
  MemberWorkedOutDate,
} from '../data/types';
import { describeGoalShort, GOALS_START_YEAR } from '../lib/goals';
import {
  collapseGoalHistoryWithin24h,
  computeStatusHistory,
  countGoalDirections,
  formatGoalDirectionText,
  isGoalMet,
  type MemberStatusHistory,
} from '../lib/goalStatus';
import { computeMemberYearAccounting } from '../lib/pauses';
import { compareLeaderboardMembers, computeStats } from '../lib/stats';
import { computeWeekDots, describeWeekDots } from '../lib/weekDots';
import { CheckIcon } from './Icons';
import {
  ProgressBar,
  ProgressBarInfoModal,
  type ProgressBarInfoTarget,
} from './ProgressBar';

interface StatsListProps {
  rows: GroupStatsRow[];
  currentYear: number;
  signedInMemberId: string;
  memberGoals?: MemberGoal[];
  memberPauses?: MemberPause[];
  workedOutDates?: MemberWorkedOutDate[];
  goalHistory?: GoalHistoryEntry[];
  celebrationTriggerKey?: number;
  onSelectMember: (memberId: string) => void;
}

export function StatsList({
  rows,
  currentYear,
  signedInMemberId,
  memberGoals,
  memberPauses,
  workedOutDates,
  goalHistory,
  celebrationTriggerKey = 0,
  onSelectMember,
}: StatsListProps) {
  const [isDotsInfoOpen, setIsDotsInfoOpen] = useState(false);
  const [progressInfoTarget, setProgressInfoTarget] =
    useState<ProgressBarInfoTarget | null>(null);

  useEffect(() => {
    if (!isDotsInfoOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDotsInfoOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDotsInfoOpen]);

  const showGoals = currentYear >= GOALS_START_YEAR;
  const statusHistoryMap: Map<string, MemberStatusHistory> = showGoals
    ? computeStatusHistory({
        year: currentYear,
        rows,
        workedOutDates: workedOutDates ?? [],
        goalHistory: goalHistory ?? [],
        memberPauses: memberPauses ?? [],
      })
    : new Map();

  const workedOutByMember = new Map<string, Set<string>>();
  for (const item of workedOutDates ?? []) {
    let set = workedOutByMember.get(item.memberId);
    if (!set) {
      set = new Set<string>();
      workedOutByMember.set(item.memberId, set);
    }
    set.add(item.logDate);
  }

  // Compute stats for each row and sort as a streak leaderboard
  const items = rows.map((row) => {
    const memberWorkedOut = workedOutByMember.get(row.memberId) ?? [];
    const accounting = computeMemberYearAccounting({
      year: currentYear,
      memberId: row.memberId,
      memberToday: row.memberToday,
      todayStatus: row.todayStatus,
      workedOutDates: memberWorkedOut,
      memberPauses: memberPauses ?? [],
    });
    const stats = computeStats(currentYear, row, accounting);
    const weekDots = computeWeekDots({
      memberToday: row.memberToday,
      todayStatus: row.todayStatus,
      workedOutDates: memberWorkedOut,
      pausedDates: accounting.rawPausedDates,
      year: currentYear,
    });
    const weekDotsLabel = describeWeekDots(weekDots);
    const goal = memberGoals?.find((g) => g.memberId === row.memberId);
    const statusHistory = showGoals ? statusHistoryMap.get(row.memberId) ?? null : null;
    const goalMet =
      showGoals && goal ? isGoalMet(goal.goal, currentYear, accounting) : false;
    const memberHistory = (goalHistory ?? []).filter(
      (h) => h.memberId === row.memberId
    );
    const collapsedMemberHistory = collapseGoalHistoryWithin24h(memberHistory);
    const directionText =
      showGoals && goal
        ? formatGoalDirectionText(countGoalDirections(collapsedMemberHistory, currentYear))
        : null;

    return {
      row,
      isPaused: accounting.isPaused,
      excludedPausedDaysCount: accounting.excludedPausedDaysCount,
      stats,
      weekDots,
      weekDotsLabel,
      goal,
      statusHistory,
      goalMet,
      directionText,
    };
  });

  items.sort((a, b) => compareLeaderboardMembers(a, b));

  return (
    <div className="stats-list" role="region" aria-label="Group workout statistics">
      {items.length > 0 && (
        <div className="stats-list-header">
          <span className="stats-list-title">LEADERBOARD</span>
          <span className="stats-list-subtitle">
            {showGoals ? 'By on-track streak' : 'By workout %'}
          </span>
        </div>
      )}
      {items.map(
        ({
          row,
          stats,
          weekDots,
          weekDotsLabel,
          goal,
          isPaused,
          excludedPausedDaysCount,
          statusHistory,
          goalMet,
          directionText,
        }) => {
          const isCurrentMember = row.memberId === signedInMemberId;

          let statusAriaLabel = '';
          if (showGoals && goal) {
            if (goalMet) {
              statusAriaLabel = ', Goal met';
            } else if (statusHistory) {
              statusAriaLabel = `, ${
                statusHistory.state === 'on_track' ? 'On track' : 'Behind'
              } for ${statusHistory.durationText}`;
            } else {
              statusAriaLabel = ', No streak yet, waiting for data';
            }
          }

          const isSelfCelebrating =
            isCurrentMember && goalMet && celebrationTriggerKey > 0;

          return (
            <div
              key={
                isSelfCelebrating
                  ? `${row.memberId}-celebrate-${celebrationTriggerKey}`
                  : row.memberId
              }
              role="button"
              tabIndex={0}
              className={`stats-row ${isCurrentMember ? 'is-self' : ''}${
                isSelfCelebrating ? ' is-goal-celebrating' : ''
              }`}
              onClick={() => onSelectMember(row.memberId)}
              onKeyDown={(e) => {
                if (
                  (e.key === 'Enter' || e.key === ' ') &&
                  !(e.target as HTMLElement).closest(
                    '.stats-week-dots, .progress-bar-trigger'
                  )
                ) {
                  e.preventDefault();
                  onSelectMember(row.memberId);
                }
              }}
              aria-label={`${row.name}${statusAriaLabel}, ${stats.workoutDays} of ${stats.daysCounted} days, ${weekDotsLabel}${isCurrentMember ? ' (you)' : ''}`}
            >
              <div className="stats-row-header">
                <div className="stats-row-name-block">
                  <div className="stats-row-name-group">
                    <span className="stats-name">{row.name}</span>
                    {isCurrentMember && <span className="stats-you-badge">YOU</span>}
                    {isPaused && (
                      <span className="stats-paused-badge">ON LEAVE</span>
                    )}
                    {row.todayStatus === 'worked_out' && (
                      <span
                        className="status-dot worked"
                        title="Worked out today"
                        aria-label="Worked out today"
                      />
                    )}
                    {row.todayStatus === 'no_workout' && (
                      <span
                        className="status-dot rest"
                        title="No workout today"
                        aria-label="No workout today"
                      />
                    )}
                  </div>
                  {showGoals && (
                    <div className="stats-goal-text">
                      {goal ? (
                        <>
                          Goal: {describeGoalShort(goal.goal)}
                          {directionText ? ` ${directionText}` : ''}
                        </>
                      ) : (
                        'No goal set yet'
                      )}
                    </div>
                  )}
                </div>

                {showGoals && goal && goalMet && (
                  <div className="stats-status stats-status-met">
                    <span className="stats-status-primary">
                      <CheckIcon size={13} className="stats-status-icon" />
                      <span>Goal met</span>
                    </span>
                  </div>
                )}

                {showGoals && goal && !goalMet && statusHistory && (
                  <div
                    className={`stats-status ${
                      statusHistory.state === 'on_track'
                        ? 'stats-status-ontrack'
                        : 'stats-status-behind'
                    }`}
                  >
                    <span className="stats-status-primary">
                      {statusHistory.state === 'on_track' ? 'On track' : 'Behind'}
                    </span>
                    <span className="stats-status-duration">
                      for {statusHistory.durationText}
                    </span>
                  </div>
                )}

                {showGoals && goal && !goalMet && !statusHistory && (
                  <div className="stats-status stats-status-pending">
                    <span className="stats-status-primary">No streak yet</span>
                    <span className="stats-status-duration">waiting for data</span>
                  </div>
                )}
              </div>

              <ProgressBar
                year={currentYear}
                workoutDays={stats.workoutDays}
                daysCounted={stats.daysCounted}
                goal={showGoals && goal ? goal.goal : null}
                ariaLabel={`${row.name}'s progress bar: ${stats.workoutDays} of ${stats.daysCounted} days${
                  stats.percent !== null
                    ? ` (${Math.round(stats.percent * 100)}%)`
                    : ''
                }. Tap to see how it works.`}
                onClick={(e) => {
                  e.stopPropagation();
                  setProgressInfoTarget({
                    memberName: isCurrentMember ? 'You' : row.name,
                    isSelf: isCurrentMember,
                    year: currentYear,
                    workoutDays: stats.workoutDays,
                    daysCounted: stats.daysCounted,
                    goal: showGoals && goal ? goal.goal : null,
                    excludedPausedDaysCount,
                  });
                }}
              />

              <div className="stats-row-sub">
                <span className="stats-sub-days">
                  <span className="stats-sub-count">{stats.workoutDays}</span>
                  <span className="stats-sub-total"> / {stats.daysCounted} days</span>
                </span>
                <button
                  type="button"
                  className="stats-week-dots"
                  aria-haspopup="dialog"
                  aria-label={`${weekDotsLabel}. Tap to see what the dots mean.`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsDotsInfoOpen(true);
                  }}
                >
                  {weekDots.map((dot) => (
                    <span
                      key={dot.date}
                      className={`stats-week-slot${dot.isToday ? ' is-today' : ''}`}
                      aria-hidden="true"
                    >
                      <span
                        className={`stats-week-dot is-${dot.state}`}
                        aria-hidden="true"
                      />
                    </span>
                  ))}
                </button>
              </div>
            </div>
          );
        }
      )}

      <ProgressBarInfoModal
        target={progressInfoTarget}
        onClose={() => setProgressInfoTarget(null)}
      />

      {isDotsInfoOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dots-info-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsDotsInfoOpen(false);
            }
          }}
        >
          <div className="modal-card">
            <h2 id="dots-info-title" className="modal-title">
              Last 7 Days
            </h2>
            <p className="modal-message">
              These 7 dots show each person&apos;s rolling 7-day activity ending
              today (left to right), regardless of their yearly goal.
            </p>
            <ul className="week-legend-list">
              <li className="week-legend-item">
                <span className="stats-week-slot" aria-hidden="true">
                  <span className="stats-week-dot is-worked_out" />
                </span>
                <span>
                  <strong>Worked out</strong> — Logged a workout that day.
                </span>
              </li>
              <li className="week-legend-item">
                <span className="stats-week-slot" aria-hidden="true">
                  <span className="stats-week-dot is-missed" />
                </span>
                <span>
                  <strong>Missed / rest</strong> — Rest day or unlogged past day.
                </span>
              </li>
              <li className="week-legend-item">
                <span className="stats-week-slot" aria-hidden="true">
                  <span className="stats-week-dot is-open" />
                </span>
                <span>
                  <strong>Open</strong> — Today before logging (or prior year).
                </span>
              </li>
              <li className="week-legend-item">
                <span className="stats-week-slot" aria-hidden="true">
                  <span className="stats-week-dot is-paused" />
                </span>
                <span>
                  <strong>Paused</strong> — Vacation or injury pause day.
                </span>
              </li>
              <li className="week-legend-item">
                <span className="stats-week-slot is-today" aria-hidden="true">
                  <span className="stats-week-dot is-open" />
                </span>
                <span>
                  <strong>Today</strong> — Thin ring marks today on the right.
                </span>
              </li>
            </ul>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setIsDotsInfoOpen(false)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
