import { useEffect, useState } from 'react';
import type { Goal } from '../data/types';
import {
  describeGoal,
  formatRequiredWeeklyPace,
  formatWeeklyPace,
  goalStatusText,
  type DynamicPaceResult,
  type GoalStatus,
} from '../lib/goals';

interface GoalCardProps {
  goal: Goal;
  year: number;
  status: GoalStatus;
  requiredPace?: number;
  dynamicPace?: DynamicPaceResult | null;
}

export function GoalCard({
  goal,
  year,
  status,
  requiredPace,
  dynamicPace,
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

  const effectivePace = dynamicPace?.paceRequired ?? requiredPace;
  const paceText =
    effectivePace !== undefined
      ? formatRequiredWeeklyPace(effectivePace)
      : formatWeeklyPace(goal, year);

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
          <p className="goal-card-desc">{describeGoal(goal, year)}</p>
          <p className="goal-card-status">{goalStatusText(status)}</p>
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
              <p className="modal-breakdown">
                {dynamicPace.workoutsNeeded === 0 ? (
                  <>
                    You have already reached your {dynamicPace.workoutsGoal}
                    -workout target for {year}, so your remaining pace is{' '}
                    <strong>{paceText}</strong>.
                  </>
                ) : (
                  <>
                    Right now, you need{' '}
                    <strong>
                      {dynamicPace.workoutsNeeded}{' '}
                      {dynamicPace.workoutsNeeded === 1 ? 'workout' : 'workouts'}
                    </strong>{' '}
                    across{' '}
                    <strong>
                      {dynamicPace.daysRemaining} remaining active{' '}
                      {dynamicPace.daysRemaining === 1 ? 'day' : 'days'}
                    </strong>{' '}
                    ({dynamicPace.workoutsNeeded} ÷ {dynamicPace.daysRemaining} × 7 ={' '}
                    <strong>{paceText}</strong>).
                  </>
                )}
              </p>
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
