import { useEffect, useState } from 'react';
import type { Goal } from '../data/types';
import { daysInYear } from '../lib/dates';
import {
  computeWorkoutsTarget,
  formatRequiredWeeklyPace,
  formatWeeklyPace,
  type DynamicPaceResult,
  type GoalStatus,
} from '../lib/goals';
import {
  formatCompactDurationText,
  type MemberStatusHistory,
} from '../lib/goalStatus';
import { CheckIcon } from './Icons';
import { ProgressBar } from './ProgressBar';

interface GoalCardProps {
  goal: Goal;
  year: number;
  status: GoalStatus;
  goalMet?: boolean;
  requiredPace?: number | null;
  dynamicPace?: DynamicPaceResult | null;
  excludedPausedDaysCount?: number;
  effectiveTotalDays?: number;
  workoutDays?: number;
  daysCounted?: number;
  statusHistory?: MemberStatusHistory | null;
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
  workoutDays = 0,
  daysCounted = 0,
  statusHistory = null,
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

  const yearDays = daysInYear(year);
  const fullYearTarget = computeWorkoutsTarget(goal, year, yearDays);
  const targetDays = dynamicPace
    ? dynamicPace.workoutsGoal
    : computeWorkoutsTarget(goal, year, effectiveTotalDays ?? yearDays);
  const goalPct =
    goal.type === 'percent'
      ? goal.value
      : Math.round((goal.value / yearDays) * 100);

  const showPauseAdjustment =
    Boolean(dynamicPace) &&
    excludedPausedDaysCount > 0 &&
    dynamicPace!.workoutsGoal < fullYearTarget;

  let statusContent;
  if (goalMet) {
    statusContent = (
      <span className="goal-card-status is-met">
        <CheckIcon size={13} className="stats-status-icon" />
        <span>Goal met</span>
      </span>
    );
  } else if (status.state === 'on_track') {
    const duration = statusHistory
      ? ` · ${formatCompactDurationText(statusHistory.runDays)}`
      : '';
    statusContent = (
      <span className="goal-card-status is-ontrack">On track{duration}</span>
    );
  } else if (status.state === 'behind') {
    const duration = statusHistory
      ? ` · ${formatCompactDurationText(statusHistory.runDays)}`
      : '';
    statusContent = (
      <span className="goal-card-status is-behind">Behind{duration}</span>
    );
  } else {
    statusContent = (
      <span className="goal-card-status is-pending">No streak yet</span>
    );
  }

  return (
    <>
      <section className="goal-card" aria-label={`${year} workout goal`}>
        <div className="goal-card-header">
          <div className="goal-card-heading">
            <span className="goal-card-title">{year} GOAL</span>
            <span className="goal-card-target">
              · {goalPct}% ({targetDays}d)
            </span>
          </div>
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

        <ProgressBar
          year={year}
          workoutDays={workoutDays}
          daysCounted={daysCounted}
          goal={goal}
        />

        <div className="goal-card-footer">
          <span className="stats-sub-days">
            <span className="stats-sub-count">{workoutDays}</span>
            <span className="stats-sub-total"> / {daysCounted} days</span>
          </span>
          {statusContent}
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
