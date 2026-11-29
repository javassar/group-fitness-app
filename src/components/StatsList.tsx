import { useEffect, useState } from 'react';
import type {
  GoalHistoryEntry,
  GroupStatsRow,
  MemberGoal,
  MemberPause,
  MemberWorkedOutDate,
} from '../data/types';
import { daysInYear } from '../lib/dates';
import { describeGoalShort, GOALS_START_YEAR } from '../lib/goals';
import {
  computeStatusHistory,
  countGoalDirections,
  formatGoalDirectionText,
  isGoalMet,
} from '../lib/goalStatus';
import { computeMemberPauseSummary } from '../lib/pauses';
import { computeStats } from '../lib/stats';
import { computeWeekDots, describeWeekDots } from '../lib/weekDots';
import { CheckIcon } from './Icons';

interface StatsListProps {
  rows: GroupStatsRow[];
  currentYear: number;
  signedInMemberId: string;
  memberGoals?: MemberGoal[];
  memberPauses?: MemberPause[];
  workedOutDates?: MemberWorkedOutDate[];
  goalHistory?: GoalHistoryEntry[];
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
  onSelectMember,
}: StatsListProps) {
  const [isDotsInfoOpen, setIsDotsInfoOpen] = useState(false);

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
  const statusHistoryMap = showGoals
    ? computeStatusHistory({
        year: currentYear,
        rows,
        workedOutDates: workedOutDates ?? [],
        goalHistory: goalHistory ?? [],
        memberPauses: memberPauses ?? [],
      })
    : new Map();

  const yearDays = daysInYear(currentYear);

  const workedOutByMember = new Map<string, Set<string>>();
  for (const item of workedOutDates ?? []) {
    let set = workedOutByMember.get(item.memberId);
    if (!set) {
      set = new Set<string>();
      workedOutByMember.set(item.memberId, set);
    }
    set.add(item.logDate);
  }

  // Compute stats for each row and sort: percent descending (null last, ties by name)
  const items = rows.map((row) => {
    const pauseSummary = computeMemberPauseSummary(
      row.memberId,
      memberPauses ?? [],
      currentYear,
      row.memberToday
    );
    const stats = computeStats(currentYear, row, pauseSummary.pausedDaysElapsed);
    const weekDots = computeWeekDots({
      memberToday: row.memberToday,
      todayStatus: row.todayStatus,
      workedOutDates: workedOutByMember.get(row.memberId) ?? [],
      pausedDates: pauseSummary.pausedDates,
      year: currentYear,
    });
    const weekDotsLabel = describeWeekDots(weekDots);
    const goal = memberGoals?.find((g) => g.memberId === row.memberId);
    const statusHistory = showGoals ? statusHistoryMap.get(row.memberId) ?? null : null;
    const goalMet =
      showGoals && goal
        ? isGoalMet(
            goal.goal,
            currentYear,
            stats.workoutDays,
            row.memberToday,
            pauseSummary.pausedDaysCount,
            pauseSummary.pausedDaysElapsed
          )
        : false;
    const memberHistory = (goalHistory ?? []).filter(
      (h) => h.memberId === row.memberId
    );
    const directionText =
      showGoals && goal
        ? formatGoalDirectionText(countGoalDirections(memberHistory, currentYear))
        : null;

    return {
      row,
      pauseSummary,
      stats,
      weekDots,
      weekDotsLabel,
      goal,
      statusHistory,
      goalMet,
      directionText,
    };
  });

  items.sort((a, b) => {
    // The signed-in user is always displayed first at the top
    if (a.row.memberId === signedInMemberId) return -1;
    if (b.row.memberId === signedInMemberId) return 1;

    if (a.stats.percent === null && b.stats.percent === null) {
      return a.row.name.localeCompare(b.row.name);
    }
    if (a.stats.percent === null) return 1;
    if (b.stats.percent === null) return -1;
    if (b.stats.percent !== a.stats.percent) {
      return b.stats.percent - a.stats.percent;
    }
    return a.row.name.localeCompare(b.row.name);
  });

  return (
    <div className="stats-list" role="region" aria-label="Group workout statistics">
      {items.map(
        ({
          row,
          stats,
          weekDots,
          weekDotsLabel,
          goal,
          pauseSummary,
          statusHistory,
          goalMet,
          directionText,
        }) => {
          const isCurrentMember = row.memberId === signedInMemberId;
          const progressWidth =
            stats.percent !== null
              ? stats.workoutDays > 0
                ? Math.min(100, Math.max(Math.round(stats.percent * 100), 2))
                : 0
              : 0;

          const tickFraction =
            showGoals && goal
              ? Math.min(
                  1,
                  Math.max(
                    0,
                    goal.goal.value / (goal.goal.type === 'days' ? yearDays : 100)
                  )
                )
              : null;
          const tickPercent = tickFraction !== null ? tickFraction * 100 : null;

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

          return (
            <div
              key={row.memberId}
              role="button"
              tabIndex={0}
              className={`stats-row ${isCurrentMember ? 'is-self' : ''}`}
              onClick={() => onSelectMember(row.memberId)}
              onKeyDown={(e) => {
                if (
                  (e.key === 'Enter' || e.key === ' ') &&
                  !(e.target as HTMLElement).closest('.stats-week-dots')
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
                    {pauseSummary.isPaused && (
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

              <div className="progress-bar-wrapper">
                <div className="progress-bar-track" aria-hidden="true">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${progressWidth}%` }}
                  />
                </div>
                {tickPercent !== null && goal && (
                  <span
                    className="progress-bar-goal-tick"
                    style={{
                      left: `clamp(0px, calc(${tickPercent}% - 1px), calc(100% - 2px))`,
                    }}
                    role="img"
                    aria-label={`Goal: ${describeGoalShort(goal.goal)}`}
                  />
                )}
              </div>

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
