import { useEffect, useRef, useState } from 'react';
import type { Goal, GoalType, WrappedNoteStatus } from '../data/types';
import { daysInYear } from '../lib/dates';
import {
  computeWorkoutsTarget,
  describeGoal,
  validateGoalInput,
} from '../lib/goals';
import type { MemberWrappedSummary, YearDotCell } from '../lib/wrapped';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CrownIcon,
  SparkleStarIcon,
  XIcon,
} from './Icons';

interface WrappedModalProps {
  summary: MemberWrappedSummary;
  todayDate: string;
  isPreview: boolean;
  canEditNextYearGoalInWrapped: boolean;
  isSavingGoal: boolean;
  noteStatus: WrappedNoteStatus;
  onSaveNextYearGoal: (goal: Goal) => Promise<boolean>;
  onStickWithGoal: () => Promise<boolean>;
  onSaveWrappedNote: (note: string | null) => Promise<boolean>;
  onClose: () => void;
}

type SlideId =
  | 'cover'
  | 'totals'
  | 'rhythm'
  | 'personality'
  | 'goal'
  | 'group'
  | 'bestie'
  | 'awards'
  | 'dots'
  | 'next_goal'
  | 'note';

const SHORT_MONTHS = [
  'J',
  'F',
  'M',
  'A',
  'M',
  'J',
  'J',
  'A',
  'S',
  'O',
  'N',
  'D',
] as const;

function formatTieList(items: ReadonlyArray<string>): string {
  if (items.length === 0) return '—';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} & ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, & ${items[items.length - 1]}`;
}

export function WrappedModal({
  summary,
  isPreview,
  canEditNextYearGoalInWrapped,
  isSavingGoal,
  noteStatus,
  onSaveNextYearGoal,
  onStickWithGoal,
  onSaveWrappedNote,
  onClose,
}: WrappedModalProps) {
  const slides: SlideId[] = ['cover', 'totals', 'rhythm', 'personality'];
  if (summary.goalSummary) {
    slides.push('goal');
  }
  if (summary.soloEntries.length >= 2) {
    slides.push('group');
  }
  if (summary.bestie) {
    slides.push('bestie');
  }
  if (summary.myAward || summary.groupAwards.length >= 2) {
    slides.push('awards');
  }
  slides.push('dots', 'next_goal', 'note');

  const [slideIndex, setSlideIndex] = useState(0);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Next-year goal picker state
  const [customMode, setCustomMode] = useState(summary.recommendation.customOnly);
  const [customType, setCustomType] = useState<GoalType>('percent');
  const [customValueStr, setCustomValueStr] = useState(
    summary.recommendation.basePercent > 0
      ? String(summary.recommendation.basePercent)
      : '30'
  );
  const [pendingReplaceGoal, setPendingReplaceGoal] = useState<Goal | null>(null);
  const [goalActionMsg, setGoalActionMsg] = useState<string | null>(null);
  const [goalErrorMsg, setGoalErrorMsg] = useState<string | null>(null);

  // Note to next year state
  const [noteText, setNoteText] = useState('');
  const [isEditingExistingNote, setIsEditingExistingNote] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState<string | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const safeIndex = Math.min(slideIndex, slides.length - 1);
  const activeSlide = slides[safeIndex];
  const nextYear = summary.recommendation.nextYear;
  const existingNextGoal = summary.recommendation.existingNextYearGoal;

  const goNext = () => {
    setSlideIndex((prev) => Math.min(slides.length - 1, prev + 1));
  };

  const goPrev = () => {
    setSlideIndex((prev) => Math.max(0, prev - 1));
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showDiagnostics) {
        if (e.key === 'Escape') {
          setShowDiagnostics(false);
        }
        return;
      }
      const activeTag = document.activeElement?.tagName;
      const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      if (e.key === 'Escape') {
        onClose();
      } else if (!isTyping && e.key === 'ArrowRight') {
        goNext();
      } else if (!isTyping && e.key === 'ArrowLeft') {
        goPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (
      target.closest(
        'button, input, textarea, a, label, .wrapped-scroll-area, .wrapped-interactive'
      )
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const ratioX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (ratioX < 0.28) {
      goPrev();
    } else if (safeIndex < slides.length - 1) {
      goNext();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartXRef.current;
    const dy = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  // Group Year Dots by month 0..11
  const dotsByMonth: YearDotCell[][] = Array.from({ length: 12 }, () => []);
  for (const cell of summary.yearDots) {
    dotsByMonth[cell.monthIndex]?.push(cell);
  }

  // Next-year custom goal validation
  const customNum = customValueStr.trim() === '' ? NaN : Number(customValueStr.trim());
  const customError = validateGoalInput(customType, customNum, nextYear);
  const customPreviewDays =
    customError === null
      ? computeWorkoutsTarget(
          { type: customType, value: customNum },
          nextYear,
          daysInYear(nextYear)
        )
      : null;

  const attemptGoalSave = async (goal: Goal) => {
    setGoalErrorMsg(null);
    setGoalActionMsg(null);
    if (
      existingNextGoal &&
      (existingNextGoal.type !== goal.type || existingNextGoal.value !== goal.value) &&
      (!pendingReplaceGoal ||
        pendingReplaceGoal.type !== goal.type ||
        pendingReplaceGoal.value !== goal.value)
    ) {
      setPendingReplaceGoal(goal);
      return;
    }
    const ok = await onSaveNextYearGoal(goal);
    if (ok) {
      setPendingReplaceGoal(null);
      setGoalActionMsg(`${nextYear} goal saved: ${describeGoal(goal, nextYear)}`);
    } else {
      setGoalErrorMsg('Could not save your goal. Please try again.');
    }
  };

  const handleConfirmStick = async () => {
    setGoalErrorMsg(null);
    setGoalActionMsg(null);
    setPendingReplaceGoal(null);
    const ok = await onStickWithGoal();
    if (ok && existingNextGoal) {
      setGoalActionMsg(
        `Locked in: ${describeGoal(existingNextGoal, nextYear)}`
      );
      goNext();
    }
  };

  const handleSaveNote = async () => {
    setIsSavingNote(true);
    setNoteFeedback(null);
    const ok = await onSaveWrappedNote(noteText);
    setIsSavingNote(false);
    if (ok) {
      setIsEditingExistingNote(false);
      setNoteFeedback(
        noteText.trim().length > 0
          ? `Saved! It stays hidden until your ${nextYear} Wrapped.`
          : 'Note cleared.'
      );
    } else {
      setNoteFeedback('Could not save note. Please try again.');
    }
  };

  return (
    <div
      className="wrapped-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${summary.year} Wrapped`}
    >
      <div
        className="wrapped-shell"
        onClick={handleStageClick}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top segmented progress bars & controls */}
        <header className="wrapped-header">
          <div className="wrapped-progress-bars" aria-hidden="true">
            {slides.map((id, idx) => (
              <div
                key={id}
                className={`wrapped-progress-segment ${
                  idx < safeIndex
                    ? 'is-complete'
                    : idx === safeIndex
                    ? 'is-active'
                    : ''
                }`}
              />
            ))}
          </div>

          <div className="wrapped-top-row">
            <div className="wrapped-top-left">
              <span className="wrapped-year-pill">
                <SparkleStarIcon size={12} />
                <span>{summary.year} WRAPPED</span>
              </span>
              {isPreview && <span className="wrapped-preview-badge">PREVIEW</span>}
            </div>

            <div className="wrapped-top-actions">
              {isPreview && (
                <button
                  type="button"
                  className="wrapped-diag-btn"
                  onClick={() => setShowDiagnostics(true)}
                >
                  Rules table
                </button>
              )}
              <button
                type="button"
                className="wrapped-close-btn"
                onClick={onClose}
                aria-label="Close Wrapped"
              >
                <XIcon size={18} />
              </button>
            </div>
          </div>
        </header>

        {/* Active slide stage */}
        <main key={activeSlide} className="wrapped-stage">
          {activeSlide === 'cover' && (
            <div className="wrapped-card is-cover">
              <span className="wrapped-kicker">YOUR YEAR IN REVIEW</span>
              <h1 className="wrapped-hero-title">
                {summary.memberName}&apos;s {summary.year}
              </h1>
              <p className="wrapped-lead">
                Every workout, rhythm shift, milestone, and group moment from{' '}
                {summary.year} in one story.
              </p>
              <button
                type="button"
                className="btn-primary wrapped-start-btn"
                onClick={goNext}
              >
                Start Wrapped
              </button>
            </div>
          )}

          {activeSlide === 'totals' && (
            <div className="wrapped-card">
              <span className="wrapped-kicker">THE BIG PICTURE</span>
              <div className="wrapped-big-stat">
                <span className="wrapped-big-number">{summary.totalWorkouts}</span>
                <span className="wrapped-big-unit">
                  workout{summary.totalWorkouts === 1 ? '' : 's'} in {summary.year}
                </span>
              </div>

              <div className="wrapped-stat-pair">
                <div className="wrapped-stat-tile">
                  <span className="wrapped-stat-value">{summary.workoutPercent}%</span>
                  <span className="wrapped-stat-label">
                    of {summary.nonPausedDays} active days
                  </span>
                </div>
                <div className="wrapped-stat-tile">
                  <span className="wrapped-stat-value">{summary.avgDaysPerWeek}</span>
                  <span className="wrapped-stat-label">avg days per week</span>
                </div>
              </div>
            </div>
          )}

          {activeSlide === 'rhythm' && (
            <div className="wrapped-card">
              <span className="wrapped-kicker">YOUR RHYTHM</span>
              <h2 className="wrapped-section-title">When you thrived</h2>

              <div className="wrapped-rhythm-grid">
                <div className="wrapped-rhythm-tile is-highlight">
                  <span className="wrapped-tile-label">Best month</span>
                  <span className="wrapped-tile-value">
                    {formatTieList(summary.bestMonths)}
                  </span>
                  <span className="wrapped-tile-sub">
                    {summary.bestMonthWorkouts}{' '}
                    {summary.bestMonthWorkouts === 1 ? 'workout' : 'workouts'}
                  </span>
                </div>

                <div className="wrapped-rhythm-tile">
                  <span className="wrapped-tile-label">Quietest month</span>
                  <span className="wrapped-tile-value">
                    {formatTieList(summary.quietestMonths)}
                  </span>
                  <span className="wrapped-tile-sub">
                    {summary.quietestMonthWorkouts}{' '}
                    {summary.quietestMonthWorkouts === 1 ? 'workout' : 'workouts'}
                  </span>
                </div>

                <div className="wrapped-rhythm-tile is-highlight">
                  <span className="wrapped-tile-label">Power day</span>
                  <span className="wrapped-tile-value">
                    {formatTieList(summary.powerDays)}
                  </span>
                  <span className="wrapped-tile-sub">
                    {summary.powerDayPercent}% workout rate
                  </span>
                </div>

                <div className="wrapped-rhythm-tile">
                  <span className="wrapped-tile-label">Weakest weekday</span>
                  <span className="wrapped-tile-value">
                    {formatTieList(summary.weakestDays)}
                  </span>
                  <span className="wrapped-tile-sub">
                    {summary.weakestDayPercent}% workout rate
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeSlide === 'personality' && (
            <div className="wrapped-card">
              <span className="wrapped-kicker">WORKOUT PERSONALITY</span>
              <div className="wrapped-personality-badge">
                <SparkleStarIcon size={20} />
                <span>YOUR ARCHETYPE</span>
              </div>
              <h2 className="wrapped-personality-title">
                {summary.personality.title}
              </h2>
              <p className="wrapped-lead">{summary.personality.description}</p>
              <div className="wrapped-stat-chip">
                {summary.personality.reasonStat}
              </div>
            </div>
          )}

          {activeSlide === 'goal' && summary.goalSummary && (
            <div className="wrapped-card">
              <span className="wrapped-kicker">YOUR {summary.year} GOAL</span>
              <div
                className={`wrapped-goal-status-pill ${
                  summary.goalSummary.metFinalGoal ? 'is-met' : 'is-missed'
                }`}
              >
                {summary.goalSummary.metFinalGoal && <CheckIcon size={14} />}
                <span>
                  {summary.goalSummary.metFinalGoal ? 'Goal Met' : 'Year Complete'}
                </span>
              </div>
              <h2 className="wrapped-goal-headline">
                {summary.goalSummary.headline}
              </h2>
              {summary.goalSummary.changeLine && (
                <p className="wrapped-lead">{summary.goalSummary.changeLine}</p>
              )}
              <div className="wrapped-stat-tile wrapped-single-tile">
                <span className="wrapped-stat-value">
                  {summary.goalSummary.longestOnTrackRun}{' '}
                  {summary.goalSummary.longestOnTrackRun === 1 ? 'day' : 'days'}
                </span>
                <span className="wrapped-stat-label">longest on-track run</span>
              </div>
            </div>
          )}

          {activeSlide === 'group' && (
            <div className="wrapped-card">
              <span className="wrapped-kicker">YOU AND THE GROUP</span>
              <h2 className="wrapped-group-headline">
                Together you worked out {summary.combinedWorkouts} times.
              </h2>
              <p className="wrapped-lead">
                That&apos;s about {summary.combinedYearsEquivalent} years of daily
                workouts.
              </p>

              <div className="wrapped-solo-card wrapped-scroll-area">
                <div className="wrapped-solo-header">
                  <span>SOLO MISSIONS</span>
                  <span>Days only one person trained</span>
                </div>
                <ul className="wrapped-solo-list">
                  {summary.soloEntries.map((entry) => (
                    <li
                      key={entry.memberId}
                      className={`wrapped-solo-row ${
                        entry.memberId === summary.memberId ? 'is-self' : ''
                      }`}
                    >
                      <span className="wrapped-solo-name">
                        {entry.hasCrown && (
                          <CrownIcon size={15} className="wrapped-crown-icon" />
                        )}
                        <span>{entry.memberName}</span>
                      </span>
                      <span className="wrapped-solo-count">
                        {entry.soloDays} {entry.soloDays === 1 ? 'day' : 'days'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {activeSlide === 'bestie' && summary.bestie && (
            <div className="wrapped-card">
              <span className="wrapped-kicker">YOUR WORKOUT BESTIE</span>
              {summary.bestie.isMutual && (
                <div className="wrapped-mutual-badge">
                  <SparkleStarIcon size={13} />
                  <span>It&apos;s mutual!</span>
                </div>
              )}
              <h2 className="wrapped-bestie-name">{summary.bestie.bestieName}</h2>
              <p className="wrapped-lead">{summary.bestie.message}</p>
            </div>
          )}

          {activeSlide === 'awards' && (
            <div className="wrapped-card">
              <span className="wrapped-kicker">{summary.year} GROUP AWARDS</span>
              {summary.myAward && (
                <div className="wrapped-my-award-box">
                  <span className="wrapped-my-award-eyebrow">YOUR AWARD</span>
                  <h2 className="wrapped-my-award-title">
                    {summary.myAward.title}
                  </h2>
                  <p className="wrapped-my-award-reason">
                    {summary.myAward.reason}
                  </p>
                </div>
              )}

              <div className="wrapped-awards-list wrapped-scroll-area">
                {summary.groupAwards
                  .filter((a) => a.memberId !== summary.memberId)
                  .map((award) => (
                    <div key={`${award.memberId}-${award.id}`} className="wrapped-award-row">
                      <div className="wrapped-award-row-top">
                        <span className="wrapped-award-member">
                          {award.memberName}
                        </span>
                        <span className="wrapped-award-tag">{award.title}</span>
                      </div>
                      <p className="wrapped-award-row-reason">{award.reason}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {activeSlide === 'dots' && (
            <div className="wrapped-card is-dots">
              <span className="wrapped-kicker">YEAR IN DOTS</span>
              <h2 className="wrapped-section-title">
                All {summary.yearDots.length} days of {summary.year}
              </h2>

              <div
                className="wrapped-dots-grid"
                role="img"
                aria-label={`${summary.year} workout grid showing ${summary.totalWorkouts} workout days`}
              >
                {dotsByMonth.map((cells, mIdx) => (
                  <div key={mIdx} className="wrapped-dots-month-row">
                    <span className="wrapped-dots-month-label">
                      {SHORT_MONTHS[mIdx]}
                    </span>
                    <div className="wrapped-dots-cells">
                      {cells.map((cell) => (
                        <span
                          key={cell.date}
                          className={`wrapped-dot is-${cell.state}`}
                          title={`${cell.date}: ${
                            cell.state === 'worked_out'
                              ? 'Worked out'
                              : cell.state === 'paused'
                              ? 'Paused'
                              : 'Rest / unlogged'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="wrapped-dots-legend">
                <span className="wrapped-dots-legend-item">
                  <span className="wrapped-dot is-worked_out" />
                  <span>Worked out</span>
                </span>
                <span className="wrapped-dots-legend-item">
                  <span className="wrapped-dot is-paused" />
                  <span>Paused</span>
                </span>
                <span className="wrapped-dots-legend-item">
                  <span className="wrapped-dot is-rest" />
                  <span>Rest / none</span>
                </span>
              </div>
            </div>
          )}

          {activeSlide === 'next_goal' && (
            <div className="wrapped-card wrapped-interactive">
              <span className="wrapped-kicker">LOOKING AHEAD</span>
              <h2 className="wrapped-section-title">Set your {nextYear} goal</h2>
              <p className="wrapped-lead">
                {summary.recommendation.customOnly
                  ? `Choose a custom target for ${nextYear}.`
                  : `You worked out ${summary.workoutPercent}% of active days in ${summary.year}. Pick a pace for ${nextYear}:`}
              </p>

              {!canEditNextYearGoalInWrapped ? (
                <div className="wrapped-stat-tile wrapped-single-tile">
                  <span className="wrapped-stat-value">
                    {existingNextGoal
                      ? describeGoal(existingNextGoal, nextYear)
                      : `No ${nextYear} goal set`}
                  </span>
                  <span className="wrapped-stat-label">
                    Goal changes after January 1 are made in Settings.
                  </span>
                </div>
              ) : pendingReplaceGoal ? (
                <div className="wrapped-goal-confirm-box">
                  <p className="wrapped-goal-confirm-text">
                    Replace your existing {nextYear} goal (
                    <strong>
                      {existingNextGoal
                        ? describeGoal(existingNextGoal, nextYear)
                        : ''}
                    </strong>
                    ) with{' '}
                    <strong>{describeGoal(pendingReplaceGoal, nextYear)}</strong>?
                  </p>
                  <div className="wrapped-goal-confirm-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={isSavingGoal}
                      onClick={() => attemptGoalSave(pendingReplaceGoal)}
                    >
                      {isSavingGoal ? 'Saving...' : 'Confirm Replacement'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={isSavingGoal}
                      onClick={() => setPendingReplaceGoal(null)}
                    >
                      Back
                    </button>
                  </div>
                </div>
              ) : (
                <div className="wrapped-goal-options wrapped-scroll-area">
                  {existingNextGoal && (
                    <button
                      type="button"
                      className="wrapped-goal-option is-stick"
                      disabled={isSavingGoal}
                      onClick={handleConfirmStick}
                    >
                      <div className="wrapped-goal-option-main">
                        <span className="wrapped-goal-option-title">
                          Stick with my goal
                        </span>
                        <span className="wrapped-goal-option-sub">
                          Keep {describeGoal(existingNextGoal, nextYear)}
                        </span>
                      </div>
                      <span className="wrapped-goal-option-pill">Current</span>
                    </button>
                  )}

                  {summary.recommendation.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="wrapped-goal-option"
                      disabled={isSavingGoal}
                      onClick={() =>
                        attemptGoalSave({ type: 'percent', value: opt.percent })
                      }
                    >
                      <div className="wrapped-goal-option-main">
                        <span className="wrapped-goal-option-title">
                          {opt.label}
                        </span>
                        <span className="wrapped-goal-option-sub">
                          {opt.targetDays} days in {nextYear}
                        </span>
                      </div>
                      <span className="wrapped-goal-option-pill">
                        {opt.percent}%
                      </span>
                    </button>
                  ))}

                  {!customMode ? (
                    <button
                      type="button"
                      className="wrapped-goal-option"
                      disabled={isSavingGoal}
                      onClick={() => setCustomMode(true)}
                    >
                      <div className="wrapped-goal-option-main">
                        <span className="wrapped-goal-option-title">Custom</span>
                        <span className="wrapped-goal-option-sub">
                          Enter your own % or workout days
                        </span>
                      </div>
                      <span className="wrapped-goal-option-pill">Edit</span>
                    </button>
                  ) : (
                    <div className="wrapped-custom-goal-card">
                      <div className="segmented-control" role="group" aria-label="Custom goal unit">
                        <button
                          type="button"
                          className={`segmented-btn ${
                            customType === 'percent' ? 'active' : ''
                          }`}
                          onClick={() => setCustomType('percent')}
                        >
                          Percent
                        </button>
                        <button
                          type="button"
                          className={`segmented-btn ${
                            customType === 'days' ? 'active' : ''
                          }`}
                          onClick={() => setCustomType('days')}
                        >
                          Days
                        </button>
                      </div>
                      <div className="wrapped-custom-input-row">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          className="input-field wrapped-custom-input"
                          value={customValueStr}
                          onChange={(e) => setCustomValueStr(e.target.value)}
                          aria-label={
                            customType === 'percent'
                              ? 'Custom percentage'
                              : 'Custom workout days'
                          }
                        />
                        <button
                          type="button"
                          className="btn-primary wrapped-custom-save-btn"
                          disabled={isSavingGoal || customError !== null}
                          onClick={() =>
                            attemptGoalSave({ type: customType, value: customNum })
                          }
                        >
                          {isSavingGoal ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                      {customError ? (
                        <p className="form-error wrapped-custom-msg">{customError}</p>
                      ) : (
                        customPreviewDays !== null && (
                          <p className="wrapped-custom-hint">
                            {customPreviewDays} workouts ({formatGoalHint(customType, customNum, nextYear)})
                          </p>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              {goalActionMsg && (
                <p className="wrapped-feedback is-success">{goalActionMsg}</p>
              )}
              {goalErrorMsg && <p className="form-error">{goalErrorMsg}</p>}
            </div>
          )}

          {activeSlide === 'note' && (
            <div className="wrapped-card wrapped-interactive">
              <span className="wrapped-kicker">NOTE TO NEXT YEAR</span>

              {noteStatus.incomingNote && (
                <div className="wrapped-incoming-note-box">
                  <span className="wrapped-incoming-note-label">
                    FROM YOUR PAST SELF
                  </span>
                  <p className="wrapped-incoming-note-text">
                    {noteStatus.incomingNote}
                  </p>
                </div>
              )}

              <h2 className="wrapped-section-title">
                A note for your {nextYear} Wrapped
              </h2>

              {noteStatus.hasNextYearNote && !isEditingExistingNote ? (
                <div className="wrapped-note-saved-box">
                  <p className="wrapped-lead">
                    Your note for {nextYear} Wrapped is tucked away until next year
                    opens.
                  </p>
                  <div className="wrapped-note-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setIsEditingExistingNote(true)}
                    >
                      Replace note
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={onClose}
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <textarea
                    className="input-field wrapped-note-textarea"
                    rows={4}
                    maxLength={500}
                    placeholder={`Write something to read in your ${nextYear} Wrapped...`}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    disabled={isSavingNote}
                  />
                  <p className="wrapped-note-privacy">
                    Stays hidden until your {nextYear} Wrapped. Because the group shares
                    one passcode, someone could switch to your profile with &ldquo;Not
                    you?&rdquo; to read it—skip anything sensitive.
                  </p>
                  {noteFeedback && (
                    <p className="wrapped-feedback is-success">{noteFeedback}</p>
                  )}
                  <div className="wrapped-note-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={isSavingNote}
                      onClick={onClose}
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={isSavingNote || noteText.trim().length === 0}
                      onClick={handleSaveNote}
                    >
                      {isSavingNote ? 'Saving...' : 'Save note'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </main>

        {/* Bottom navigation arrows */}
        <footer className="wrapped-footer">
          <button
            type="button"
            className="wrapped-nav-btn"
            onClick={goPrev}
            disabled={safeIndex === 0}
            aria-label="Previous slide"
          >
            <ChevronLeftIcon size={18} />
            <span>Back</span>
          </button>

          <span className="wrapped-step-counter">
            {safeIndex + 1} / {slides.length}
          </span>

          {safeIndex < slides.length - 1 ? (
            <button
              type="button"
              className="wrapped-nav-btn"
              onClick={goNext}
              aria-label="Next slide"
            >
              <span>Next</span>
              <ChevronRightIcon size={18} />
            </button>
          ) : (
            <button
              type="button"
              className="wrapped-nav-btn is-done"
              onClick={onClose}
            >
              <span>Finish</span>
            </button>
          )}
        </footer>
      </div>

      {/* Private Preview Rules & Numbers Diagnostics Table */}
      {showDiagnostics && (
        <div
          className="modal-backdrop wrapped-diag-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Wrapped rules and member numbers"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDiagnostics(false);
          }}
        >
          <div className="wrapped-diag-card">
            <div className="wrapped-diag-header">
              <h2>{summary.year} Rules &amp; Member Numbers</h2>
              <button
                type="button"
                className="wrapped-close-btn"
                onClick={() => setShowDiagnostics(false)}
                aria-label="Close table"
              >
                <XIcon size={18} />
              </button>
            </div>
            <p className="wrapped-diag-sub">
              Read-only breakdown of each active member&apos;s metrics, Personality, and
              Award.
            </p>
            <div className="wrapped-diag-table-wrap">
              <table className="wrapped-diag-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Workouts</th>
                    <th>Active %</th>
                    <th>Wknd %</th>
                    <th>Wk SD</th>
                    <th>4+ Run</th>
                    <th>CBacks</th>
                    <th>Longest Brk</th>
                    <th>Solo</th>
                    <th>Goal %</th>
                    <th>H1→H2</th>
                    <th>Bestie Picks</th>
                    <th>Goal Δ</th>
                    <th>Personality</th>
                    <th>Award</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.diagnostics.map((d) => (
                    <tr key={d.memberId}>
                      <td>{d.memberName}</td>
                      <td>{d.totalWorkouts}</td>
                      <td>{d.workoutPct}%</td>
                      <td>{d.weekendShare}%</td>
                      <td>{d.weeklyStdDev}</td>
                      <td>{d.streak4PlusWorkouts}</td>
                      <td>{d.comebacks7Plus5In14}</td>
                      <td>
                        {d.longestBreakDays}d ({d.bestComebackWorkouts}w)
                      </td>
                      <td>{d.soloMissions}</td>
                      <td>{d.goalRatio !== null ? `${d.goalRatio}%` : '—'}</td>
                      <td>
                        {d.h1ToH2Delta !== null
                          ? `${d.h1ToH2Delta >= 0 ? '+' : ''}${d.h1ToH2Delta}pt`
                          : '—'}
                      </td>
                      <td>{d.bestiePickedCount}</td>
                      <td>{d.collapsedGoalChanges}</td>
                      <td>{d.personalityTitle}</td>
                      <td title={d.awardReason}>{d.awardTitle}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatGoalHint(type: GoalType, value: number, year: number): string {
  const goal: Goal = { type, value };
  const target = computeWorkoutsTarget(goal, year, daysInYear(year));
  const pct = Math.round((target / daysInYear(year)) * 100);
  const perWeek = ((target / daysInYear(year)) * 7).toFixed(1);
  return `${pct}% · ~${perWeek} days/wk`;
}
