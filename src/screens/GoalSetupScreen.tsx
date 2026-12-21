import { useState } from 'react';
import type { Goal, GoalType } from '../data/types';
import {
  computeRequiredWeeklyPace,
  describeGoal,
  formatGoalHelperText,
  formatRequiredWeeklyPace,
  formatWeeklyDays,
  validateGoalAttainability,
  validateGoalInput,
  type GoalPaceAccounting,
} from '../lib/goals';

interface GoalSetupScreenProps {
  year: number;
  memberName?: string;
  accounting?: GoalPaceAccounting;
  onSaveGoal: (goal: Goal) => Promise<void>;
  onNotYou: () => void;
  onCancel?: () => void;
  onSkipGoal?: () => void;
  nextYearPivot?: {
    nextYear: number;
    onPlanNextYearInstead: () => void;
  };
  isPlanningNextYear?: boolean;
  isSaving: boolean;
  errorMessage?: string | null;
}

export function GoalSetupScreen({
  year,
  memberName,
  accounting,
  onSaveGoal,
  onNotYou,
  onCancel,
  onSkipGoal,
  nextYearPivot,
  isPlanningNextYear = false,
  isSaving,
  errorMessage,
}: GoalSetupScreenProps) {
  const [goalType, setGoalType] = useState<GoalType>('days');
  const [valueStr, setValueStr] = useState('');
  const [hasTyped, setHasTyped] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isConfirmingSkip, setIsConfirmingSkip] = useState(false);

  const trimmed = valueStr.trim();
  const numValue = trimmed === '' ? NaN : Number(trimmed);
  const validationError = hasTyped ? validateGoalInput(goalType, numValue, year) : null;
  const isBasicValid = trimmed !== '' && validateGoalInput(goalType, numValue, year) === null;
  const attainabilityError =
    isBasicValid && hasTyped && accounting
      ? validateGoalAttainability({ type: goalType, value: numValue }, year, accounting)
      : null;
  const displayError = validationError ?? attainabilityError;
  const isValid = isBasicValid && attainabilityError === null;

  // Live helper line when input is valid
  const liveHelper = isBasicValid
    ? formatGoalHelperText({ type: goalType, value: numValue }, year, accounting)
    : '';

  const handleSetGoalClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (isValid) {
      setIsConfirming(true);
    }
  };

  const handleConfirm = async () => {
    if (!isValid || isSaving) return;
    await onSaveGoal({
      type: goalType,
      value: numValue,
    });
  };

  const pendingGoal: Goal = {
    type: goalType,
    value: isValid ? numValue : 0,
  };
  const confirmPaceText =
    isConfirming && accounting
      ? `${formatRequiredWeeklyPace(
          computeRequiredWeeklyPace(pendingGoal, year, accounting).paceRequired
        )} for the rest of ${year}`
      : formatWeeklyDays(pendingGoal, year);

  return (
    <div className="screen-center">
      <div className="screen-card goal-setup-card">
        <header className="goal-setup-top-bar">
          {onCancel ? (
            <button
              type="button"
              className="btn-text-link goal-change-cancel-btn"
              onClick={onCancel}
              disabled={isSaving}
            >
              Cancel
            </button>
          ) : (
            <>
              <span className="goal-setup-user">
                {memberName ? `Signed in as ${memberName}` : ''}
              </span>
              <button
                type="button"
                className="btn-text-link goal-setup-not-you-btn"
                onClick={onNotYou}
                disabled={isSaving}
              >
                Not you?
              </button>
            </>
          )}
        </header>

        {isConfirmingSkip && onSkipGoal ? (
          <div className="goal-confirm-box">
            <h1 className="screen-title">Skip your {year} goal?</h1>
            <p className="screen-subtitle">
              Goals help keep the group accountable, and without one you&apos;ll sit
              at the bottom of the leaderboard. You can always set a {year} goal
              later from Today or Settings.
            </p>
            <div className="goal-confirm-actions">
              <button
                type="button"
                className="btn-primary"
                disabled={isSaving}
                onClick={() => setIsConfirmingSkip(false)}
              >
                Go back
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={isSaving}
                onClick={onSkipGoal}
              >
                Continue without a goal
              </button>
            </div>
          </div>
        ) : !isConfirming ? (
          <>
            <h1 className="screen-title">Set your {year} goal</h1>
            <p className="screen-subtitle">
              {isPlanningNextYear
                ? `Choose how many days you want to work out in ${year}, or what percent of days. You can edit it freely before January 1 without penalty.`
                : 'Choose how many days you will work out this year, or what percent of days. You can change it later, but it takes effort and the group sees every change.'}
            </p>

            <form onSubmit={handleSetGoalClick} className="goal-setup-form">
              <div className="segmented-control" role="group" aria-label="Goal unit">
                <button
                  type="button"
                  className={`segmented-btn ${goalType === 'days' ? 'active' : ''}`}
                  onClick={() => {
                    setGoalType('days');
                  }}
                >
                  Days
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${goalType === 'percent' ? 'active' : ''}`}
                  onClick={() => {
                    setGoalType('percent');
                  }}
                >
                  Percent of days
                </button>
              </div>

              <div className="form-group">
                <label htmlFor="goal-input" className="sr-only">
                  {goalType === 'days' ? 'Number of days' : 'Percent of days'}
                </label>
                <input
                  id="goal-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className="input-field goal-input"
                  placeholder={goalType === 'days' ? 'e.g. 180' : 'e.g. 50'}
                  value={valueStr}
                  onChange={(e) => {
                    setValueStr(e.target.value);
                    setHasTyped(true);
                  }}
                  autoFocus
                />

                {liveHelper && <p className="goal-helper-text">{liveHelper}</p>}
                {displayError && (
                  <p className="form-error goal-validation-error">{displayError}</p>
                )}
              </div>

              {errorMessage && <p className="form-error">{errorMessage}</p>}

              <button
                type="submit"
                className="btn-primary"
                disabled={!isValid || isSaving}
              >
                Set goal
              </button>
            </form>

            {nextYearPivot && (
              <div className="goal-setup-next-year-pivot">
                <h2 className="goal-setup-pivot-title">
                  Just starting for {nextYearPivot.nextYear}?
                </h2>
                <p className="goal-setup-pivot-copy">
                  Skip setting a {year} goal and go straight to planning{' '}
                  {nextYearPivot.nextYear}.
                </p>
                <button
                  type="button"
                  className="btn-secondary goal-setup-pivot-btn"
                  disabled={isSaving}
                  onClick={nextYearPivot.onPlanNextYearInstead}
                >
                  Skip {year} &amp; set {nextYearPivot.nextYear} goal
                </button>
              </div>
            )}

            {onSkipGoal && (
              <div className="goal-setup-skip-wrap">
                <button
                  type="button"
                  className="btn-text-link goal-setup-skip-btn"
                  disabled={isSaving}
                  onClick={() => setIsConfirmingSkip(true)}
                >
                  Skip setting a {year} goal
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="goal-confirm-box">
            <h1 className="screen-title">Confirm your goal</h1>
            <p className="screen-subtitle">
              Your {year} goal will be{' '}
              <strong>{describeGoal(pendingGoal, year, accounting?.effectiveTotalDays)}</strong> ({confirmPaceText}).{' '}
              {isPlanningNextYear
                ? 'You can change it anytime before January 1 without it counting as a goal change.'
                : 'Changing it later means typing a passage with no mistakes.'}
            </p>

            {errorMessage && <p className="form-error">{errorMessage}</p>}

            <div className="goal-confirm-actions">
              <button
                type="button"
                className="btn-primary"
                disabled={isSaving}
                onClick={handleConfirm}
              >
                {isSaving ? 'Saving...' : 'Confirm goal'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={isSaving}
                onClick={() => setIsConfirming(false)}
              >
                Go back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
