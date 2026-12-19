import type { Goal } from '../data/types';
import { daysInYear } from '../lib/dates';
import { describeGoalShort } from '../lib/goals';

interface ProgressBarProps {
  year: number;
  workoutDays: number;
  daysCounted: number;
  goal?: Goal | null;
  isCelebrating?: boolean;
  isGoalMet?: boolean;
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

  return (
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
          role="img"
          aria-label={`Goal: ${describeGoalShort(goal)}`}
        />
      )}
    </div>
  );
}
