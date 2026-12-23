import { useEffect, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Goal } from '../data/types';
import { daysInYear } from '../lib/dates';
import { describeGoalShort } from '../lib/goals';

export interface ProgressBarInfoTarget {
  memberName: string;
  isSelf: boolean;
  year: number;
  workoutDays: number;
  daysCounted: number;
  goal?: Goal | null;
  excludedPausedDaysCount?: number;
}

interface ProgressBarProps {
  year: number;
  workoutDays: number;
  daysCounted: number;
  goal?: Goal | null;
  isCelebrating?: boolean;
  isGoalMet?: boolean;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
}

/**
 * Shared horizontal progress bar with an optional vertical target tick mark,
 * used on both the yearly goal card and group leaderboard cards.
 */
export function ProgressBar({
  year,
  workoutDays,
  daysCounted,
  goal = null,
  isCelebrating = false,
  isGoalMet = false,
  onClick,
  ariaLabel,
}: ProgressBarProps) {
  const yearDays = daysInYear(year);
  const percent =
    daysCounted > 0 ? Math.min(1, Math.max(0, workoutDays / daysCounted)) : null;

  const progressWidth =
    percent !== null
      ? workoutDays > 0
        ? Math.min(100, Math.max(Math.round(percent * 100), 2))
        : 0
      : 0;

  const tickFraction = goal
    ? Math.min(1, Math.max(0, goal.value / (goal.type === 'days' ? yearDays : 100)))
    : null;
  const tickPercent = tickFraction !== null ? tickFraction * 100 : null;

  const barContent = (
    <div className="progress-bar-wrapper">
      <div className="progress-bar-track" aria-hidden="true">
        <div
          className={`progress-bar-fill${isGoalMet ? ' is-goal-met' : ''}`}
          style={{ width: `${progressWidth}%` }}
        />
        {isCelebrating && (
          <span className="progress-bar-shimmer" aria-hidden="true" />
        )}
      </div>
      {tickPercent !== null && goal && (
        <span
          className="progress-bar-goal-tick"
          style={{
            left: `clamp(0px, calc(${tickPercent}% - 1px), calc(100% - 2px))`,
          }}
          role={onClick ? undefined : 'img'}
          aria-hidden={onClick ? true : undefined}
          aria-label={onClick ? undefined : `Goal: ${describeGoalShort(goal)}`}
        />
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className="progress-bar-trigger"
        onClick={onClick}
        aria-haspopup="dialog"
        aria-label={
          ariaLabel ?? 'Progress bar. Tap to see how this is calculated.'
        }
      >
        {barContent}
      </button>
    );
  }

  return barContent;
}

/**
 * Shared explanation modal opened when tapping any progress bar on the Today
 * goal card or Leaderboard rows.
 */
export function ProgressBarInfoModal({
  target,
  onClose,
}: {
  target: ProgressBarInfoTarget | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, onClose]);

  if (!target || typeof document === 'undefined') {
    return null;
  }

  const {
    memberName,
    isSelf,
    year,
    workoutDays,
    daysCounted,
    goal = null,
    excludedPausedDaysCount = 0,
  } = target;

  const yearDays = daysInYear(year);
  const pctSoFar =
    daysCounted > 0 ? Math.round((workoutDays / daysCounted) * 100) : 0;
  const tickPct =
    goal !== null
      ? Math.round(
          Math.min(1, Math.max(0, goal.value / (goal.type === 'days' ? yearDays : 100))) *
            100
        )
      : null;

  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-bar-info-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="modal-card">
        <h2 id="progress-bar-info-title" className="modal-title">
          Progress Bar
        </h2>
        <p className="modal-message">
          The filled bar shows the percentage of active days worked out{' '}
          <strong>so far this year</strong> — not out of all {yearDays} days in{' '}
          {year}.
        </p>
        <p className="modal-message">
          Early in the year, when only a few days have passed, each workout or
          rest day shifts the bar a lot. As more days build up over time, daily
          swings smooth out.
        </p>
        <div className="modal-breakdown">
          {daysCounted > 0 ? (
            <p>
              <strong>{isSelf ? 'Right now:' : `${memberName}:`}</strong>{' '}
              <strong>{workoutDays}</strong> of{' '}
              <strong>
                {daysCounted} active {daysCounted === 1 ? 'day' : 'days'}
              </strong>{' '}
              so far ({workoutDays} ÷ {daysCounted} = <strong>{pctSoFar}%</strong>
              ).
            </p>
          ) : (
            <p>
              <strong>{isSelf ? 'Right now:' : `${memberName}:`}</strong> Waiting
              for the first active day in {year} (<strong>0%</strong> so far).
            </p>
          )}
          {goal && tickPct !== null && (
            <p className="modal-breakdown-note">
              The vertical tick marks {isSelf ? 'your' : `${memberName}'s`}{' '}
              <strong>{describeGoalShort(goal)}</strong> target (
              {goal.type === 'percent'
                ? `${goal.value}% of the bar`
                : `${tickPct}% — ${goal.value} of ${yearDays} days`}
              ). Passing it means {isSelf ? "you're" : `${memberName} is`} on
              track.
            </p>
          )}
          {excludedPausedDaysCount > 0 && (
            <p className="modal-breakdown-note">
              Excludes {excludedPausedDaysCount} paused{' '}
              {excludedPausedDaysCount === 1 ? 'day' : 'days'} from active days
              so far.
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
