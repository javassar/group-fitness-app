import { useEffect, useState } from 'react';
import type { Goal } from '../data/types';
import { daysInYear } from '../lib/dates';
import {
  computeWorkoutsTarget,
  describeGoal,
  formatRequiredWeeklyPace,
  formatWeeklyPace,
  getGoalCardHeadline,
  type DynamicPaceResult,
  type GoalStatus,
} from '../lib/goals';

interface GoalCardProps {
  goal: Goal;
  year: number;
  status: GoalStatus;
  goalMet?: boolean;
  requiredPace?: number | null;
  dynamicPace?: DynamicPaceResult | null;
  excludedPausedDaysCount?: number;
  effectiveTotalDays?: number;
}

export function GoalCard({
  goal,
  year,
  status,
  goalMet = false,
  requiredPace,
  dynamicPace,
  excludedPausedDaysCount = 0,
  effectiveTotalDays,
}: GoalCardProps) {
  const [isPaceInfoOpen, setIsPaceInfoOpen] = useState(false);

  useEffect(() => {
    if (!isPaceInfoOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPaceInfoOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPaceInfoOpen]);

  const effectivePace =
    dynamicPace !== undefined && dynamicPace !== null
      ? dynamicPace.paceRequired
      : requiredPace;
  const paceText =
    effectivePace !== undefined
      ? formatRequiredWeeklyPace(effectivePace)
      : formatWeeklyPace(goal, year);

  const fullYearTarget = computeWorkoutsTarget(goal, year, daysInYear(year));
  const showPauseAdjustment =
    Boolean(dynamicPace) &&
    excludedPausedDaysCount > 0 &&
    dynamicPace!.workoutsGoal < fullYearTarget;

  return (
    <>
      <section className="goal-card" aria-label={`${year} workout goal`}>
        <div className="goal-card-header">
          <span className="goal-card-title">{year} GOAL</span>
          <button
            type="button"
            className="goal-pace-badge"
            onClick={() => setIsPaceInfoOpen(true)}
            aria-haspopup="dialog"
            aria-label={`${paceText}. Tap to see how this pace is calculated.`}
          >
            {paceText}
          </button>
        </div>

        <div className="goal-card-body">
          <p className="goal-card-desc">
            {describeGoal(goal, year, effectiveTotalDays)}
          </p>
          <p className="goal-card-status">
            {getGoalCardHeadline({ goalMet, status })}
          </p>
        </div>
      </section>

      {isPaceInfoOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pace-info-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsPaceInfoOpen(false);
            }
          }}
        >
          <div className="modal-card">
            <h2 id="pace-info-title" className="modal-title">
              Required Weekly Pace
            </h2>
            <p className="modal-message">
              This number updates dynamically as the year goes on. It shows how
              many workouts per week you need from now through the end of{' '}
              {year} to finish your goal, based on your logged workouts, the
              active days left in the year, and any paused days.
            </p>
            {dynamicPace ? (
              <div className="modal-breakdown">
                {dynamicPace.workoutsNeeded === 0 ? (
                  <p>
                    You have already reached your {dynamicPace.workoutsGoal}
                    -workout target for {year}, so your remaining pace is{' '}
                    <strong>{paceText}</strong>.
                  </p>
                ) : dynamicPace.daysRemaining === 0 ? (
                  <p>
                    Right now, you still need{' '}
                    <strong>
                      {dynamicPace.workoutsNeeded}{' '}
                      {dynamicPace.workoutsNeeded === 1 ? 'workout' : 'workouts'}
                    </strong>{' '}
                    toward your {dynamicPace.workoutsGoal}-workout target, with{' '}
                    <strong>0 active days left</strong> in {year}.
                  </p>
                ) : (
                  <p>
                    Right now, you need{' '}
                    <strong>
                      {dynamicPace.workoutsNeeded}{' '}
                      {dynamicPace.workoutsNeeded === 1 ? 'workout' : 'workouts'}
                    </strong>{' '}
                    toward your {dynamicPace.workoutsGoal}-workout target across{' '}
                    <strong>
                      {dynamicPace.daysRemaining} remaining active{' '}
                      {dynamicPace.daysRemaining === 1 ? 'day' : 'days'}
                    </strong>{' '}
                    ({dynamicPace.workoutsNeeded} ÷ {dynamicPace.daysRemaining} × 7 ={' '}
                    <strong>{paceText}</strong>).
                  </p>
                )}
                {showPauseAdjustment && (
                  <p className="modal-breakdown-note">
                    Adjusted for {excludedPausedDaysCount} paused{' '}
                    {excludedPausedDaysCount === 1 ? 'day' : 'days'}.
                  </p>
                )}
              </div>
            ) : (
              <p className="modal-breakdown">
                Your {year} target pace is <strong>{paceText}</strong>.
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setIsPaceInfoOpen(false)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
