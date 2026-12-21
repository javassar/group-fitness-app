import type { Goal } from '../data/types';
import { describeGoal, formatWeeklyDays } from '../lib/goals';

interface EarlyGoalConfirmModalProps {
  year: number;
  goal: Goal;
  isSaving: boolean;
  errorMessage?: string | null;
  onConfirmGoal: () => void;
  onChangeGoal: () => void;
}

export function EarlyGoalConfirmModal({
  year,
  goal,
  isSaving,
  errorMessage,
  onConfirmGoal,
  onChangeGoal,
}: EarlyGoalConfirmModalProps) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="early-goal-confirm-title"
    >
      <div className="modal-card">
        <h2 id="early-goal-confirm-title" className="modal-title">
          Confirm your {year} goal
        </h2>
        <p className="modal-message">
          In December, you set your {year} goal to{' '}
          <strong>{describeGoal(goal, year)}</strong> (
          {formatWeeklyDays(goal, year)}). Keep this target for {year}, or adjust
          it now without penalty.
        </p>
        {errorMessage && <p className="form-error">{errorMessage}</p>}
        <div className="modal-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={isSaving}
            onClick={onConfirmGoal}
          >
            {isSaving ? 'Saving...' : `Confirm ${year} Goal`}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={isSaving}
            onClick={onChangeGoal}
          >
            Change Goal (no penalty)
          </button>
        </div>
      </div>
    </div>
  );
}
