import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { DayLog, DayStatus } from '../data/types';
import { formatDateLong, getCurrentWeekDates } from '../lib/dates';
import type { WorkoutCelebrationInfo } from '../lib/goals';
import { CelebrationOverlay } from './CelebrationOverlay';
import { useWorkoutCelebration } from '../lib/useWorkoutCelebration';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  XIcon,
} from './Icons';

export interface TodayCardCelebrationHandle {
  replayGoalCelebration: (info: WorkoutCelebrationInfo) => void;
  clearCelebration: () => void;
}

interface TodayCardProps {
  todayDate: string;
  minDate: string;
  selectedDate: string;
  canGoPrev: boolean;
  canGoNext: boolean;
  onPrevDay: () => void;
  onNextDay: () => void;
  onSelectDate: (date: string) => void;
  currentStatus: DayStatus | null;
  savedNote: string | null;
  dayPlan?: string | null;
  celebrationInfo?: WorkoutCelebrationInfo | null;
  goalMet?: boolean;
  celebrationHandleRef?: RefObject<TodayCardCelebrationHandle | null>;
  onGoalCompleted?: () => void;
  onCelebrationCancelled?: () => void;
  onSmallWinTriggered?: (winId: string) => void;
  memberLogs?: DayLog[];
  isSaving: boolean;
  onSave: (status: DayStatus, note: string | null) => Promise<boolean | void>;
  onClear: () => Promise<boolean | void>;
}

export function TodayCard({
  todayDate,
  minDate,
  selectedDate,
  canGoPrev,
  canGoNext,
  onPrevDay,
  onNextDay,
  onSelectDate,
  currentStatus,
  savedNote,
  dayPlan = null,
  celebrationInfo = null,
  goalMet = false,
  celebrationHandleRef,
  onGoalCompleted,
  onCelebrationCancelled,
  onSmallWinTriggered,
  memberLogs = [],
  isSaving,
  onSave,
  onClear,
}: TodayCardProps) {
  const isToday = selectedDate === todayDate;
  const initialPrefill =
    currentStatus === null && savedNote === null && Boolean(dayPlan);
  const [note, setNote] = useState(
    savedNote ?? (initialPrefill ? dayPlan ?? '' : '')
  );
  const [isPrefilledFromPlan, setIsPrefilledFromPlan] = useState(initialPrefill);
  const [hasEditedNote, setHasEditedNote] = useState(false);

  const [prevSelectedDate, setPrevSelectedDate] = useState(selectedDate);
  const [prevSavedNote, setPrevSavedNote] = useState(savedNote);
  const [prevStatus, setPrevStatus] = useState(currentStatus);
  const [prevDayPlan, setPrevDayPlan] = useState(dayPlan);
  const [prevGoalMet, setPrevGoalMet] = useState(goalMet);
  const workoutCircleRef = useRef<HTMLSpanElement | null>(null);
  const {
    activeCelebration,
    runCelebration,
    cancelCelebration,
    dismissGoalCompletionOverlay,
  } = useWorkoutCelebration({
    originRef: workoutCircleRef,
    onGoalCompleted,
    onCelebrationCancelled,
  });

  if (goalMet !== prevGoalMet) {
    setPrevGoalMet(goalMet);
    if (!goalMet && activeCelebration?.isGoalCompletion) {
      dismissGoalCompletionOverlay();
    }
  }

  // Reset draft note state when switching days, or sync when saved data changes externally
  if (selectedDate !== prevSelectedDate) {
    setPrevSelectedDate(selectedDate);
    setPrevSavedNote(savedNote);
    setPrevStatus(currentStatus);
    setPrevDayPlan(dayPlan);

    const nextPrefill =
      currentStatus === null && savedNote === null && Boolean(dayPlan);
    setNote(savedNote ?? (nextPrefill ? dayPlan ?? '' : ''));
    setIsPrefilledFromPlan(nextPrefill);
    setHasEditedNote(false);
  } else if (
    savedNote !== prevSavedNote ||
    currentStatus !== prevStatus ||
    dayPlan !== prevDayPlan
  ) {
    setPrevSavedNote(savedNote);
    setPrevStatus(currentStatus);
    setPrevDayPlan(dayPlan);

    if (savedNote !== null) {
      setNote(savedNote);
      setIsPrefilledFromPlan(false);
      setHasEditedNote(false);
    } else if (currentStatus === null) {
      if (!hasEditedNote && dayPlan) {
        setNote(dayPlan);
        setIsPrefilledFromPlan(true);
      } else if (!hasEditedNote && !dayPlan) {
        setNote('');
        setIsPrefilledFromPlan(false);
      }
    } else if (currentStatus === 'no_workout' && isPrefilledFromPlan) {
      setNote('');
      setIsPrefilledFromPlan(false);
    }
  }

  const runCelebrationRef = useRef(runCelebration);
  const cancelCelebrationRef = useRef(cancelCelebration);
  useEffect(() => {
    runCelebrationRef.current = runCelebration;
    cancelCelebrationRef.current = cancelCelebration;
  });

  useImperativeHandle(
    celebrationHandleRef,
    () => ({
      replayGoalCelebration: (info: WorkoutCelebrationInfo) => {
        runCelebrationRef.current(info, { skipHaptics: true });
      },
      clearCelebration: () => {
        cancelCelebrationRef.current();
      },
    }),
    []
  );

  const handleStatusClick = async (status: DayStatus) => {
    if (isSaving) return;
    if (status === 'worked_out') {
      const pendingCelebration = celebrationInfo;
      // If user previously logged rest without editing note, prefill from plan on workout switch
      let noteToSave = note.trim().slice(0, 200);
      if (
        noteToSave.length === 0 &&
        savedNote === null &&
        !hasEditedNote &&
        dayPlan
      ) {
        noteToSave = dayPlan.trim().slice(0, 200);
      }
      const ok =
        (await onSave(status, noteToSave.length > 0 ? noteToSave : null)) !== false;
      if (ok) {
        setIsPrefilledFromPlan(false);
        runCelebrationRef.current(pendingCelebration);
        if (pendingCelebration?.smallWinId) {
          onSmallWinTriggered?.(pendingCelebration.smallWinId);
        }
      }
      return;
    }

    // Do not prefill plan text when logging "No workout"
    cancelCelebration();
    const noteToSave = isPrefilledFromPlan ? '' : note.trim().slice(0, 200);
    const ok =
      (await onSave(status, noteToSave.length > 0 ? noteToSave : null)) !== false;
    if (ok && isPrefilledFromPlan) {
      setNote('');
      setIsPrefilledFromPlan(false);
    }
  };

  const trimmedNote = note.trim().slice(0, 200);
  const currentSaved = (savedNote ?? '').trim();
  const isDirty = trimmedNote !== currentSaved;

  // Can save note if:
  // 1. Status is already set and note has changed from what was saved (including clearing), OR
  // 2. Status is not set yet, but user has typed/prefilled a note (will save as 'worked_out')
  const canSaveNote =
    !isSaving &&
    ((currentStatus !== null && isDirty) ||
      (currentStatus === null && trimmedNote.length > 0));

  const handleSaveNote = async () => {
    if (!canSaveNote) return;
    const targetStatus: DayStatus = currentStatus ?? 'worked_out';
    const shouldCelebrate = currentStatus === null;
    const pendingCelebration = celebrationInfo;
    const ok =
      (await onSave(targetStatus, trimmedNote.length > 0 ? trimmedNote : null)) !== false;
    if (ok) {
      setIsPrefilledFromPlan(false);
      if (shouldCelebrate) {
        runCelebrationRef.current(pendingCelebration);
        if (pendingCelebration?.smallWinId) {
          onSmallWinTriggered?.(pendingCelebration.smallWinId);
        }
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveNote();
    }
  };

  let saveButtonLabel = 'Save';
  let isSavedState = false;
  if (isSaving) {
    saveButtonLabel = 'Saving';
  } else if (currentStatus !== null && !isDirty && savedNote !== null) {
    saveButtonLabel = 'Saved';
    isSavedState = true;
  }

  const handleClear = async () => {
    if (isSaving) return;
    cancelCelebration();
    const ok = (await onClear()) !== false;
    if (ok) {
      setHasEditedNote(false);
    }
  };

  const weekDays = getCurrentWeekDates(selectedDate);
  const logsMap = new Map(memberLogs.map((l) => [l.date, l.status]));

  return (
    <section
      className="today-card"
      aria-label={isToday ? 'Today log card' : `Log card for ${formatDateLong(selectedDate)}`}
    >
      <div className="today-card-header">
        <button
          type="button"
          className="today-date-arrow"
          onClick={onPrevDay}
          disabled={!canGoPrev || isSaving}
          aria-label="Previous day"
        >
          <ChevronLeftIcon size={18} />
        </button>
        <h2 className="today-date-label">{formatDateLong(selectedDate)}</h2>
        <button
          type="button"
          className="today-date-arrow"
          onClick={onNextDay}
          disabled={!canGoNext || isSaving}
          aria-label="Next day"
        >
          <ChevronRightIcon size={18} />
        </button>
      </div>

      <div
        className="week-tracker"
        role="region"
        aria-label={isToday ? 'Current week workout activity' : 'Selected week workout activity'}
      >
        {weekDays.map((day) => {
          const isSelected = day.date === selectedDate;
          const isRealToday = day.date === todayDate;
          const isFuture = day.date > todayDate;
          const selectedYearStart = `${selectedDate.slice(0, 4)}-01-01`;
          const isBeforeYear = day.date < minDate || day.date < selectedYearStart;
          const isClickable = !isFuture && !isBeforeYear && !isSaving;
          const dayStatus = isSelected ? currentStatus : (logsMap.get(day.date) ?? null);
          const isCompleted = !isBeforeYear && dayStatus === 'worked_out';

          let dotClass = isRealToday ? 'is-future' : 'is-missed';
          let statusText = 'Not logged';

          if (isBeforeYear) {
            dotClass = 'is-future';
            statusText = 'Prior year';
          } else if (isCompleted) {
            dotClass = 'is-completed';
            statusText = 'Worked out';
          } else if (isFuture) {
            dotClass = 'is-future';
            statusText = 'Upcoming';
          } else if (dayStatus === 'no_workout') {
            dotClass = 'is-rest';
            statusText = 'Rest day';
          }

          if (isRealToday) {
            statusText += ' (Today)';
          } else if (isSelected) {
            statusText += ' (Selected)';
          }

          return (
            <button
              key={day.date}
              type="button"
              className={`week-day-col ${isSelected ? 'is-selected' : ''} ${isRealToday ? 'is-today' : ''}`}
              onClick={() => onSelectDate(day.date)}
              disabled={!isClickable}
              title={`${day.dayName}: ${statusText}`}
              aria-label={`${day.dayName}: ${statusText}`}
              aria-current={isSelected ? 'date' : undefined}
            >
              <span
                className={`week-dot ${dotClass} ${isSelected && isCompleted ? 'today-pulse' : ''}`}
                aria-hidden="true"
              />
              <span className="week-day-label">{day.label}</span>
            </button>
          );
        })}
      </div>

      {dayPlan && (
        <p className="today-plan-line">
          <span className="today-plan-label">
            {isToday ? "Today's plan:" : 'Plan:'}
          </span>{' '}
          {dayPlan}
        </p>
      )}

      <div className="today-actions">
        <button
          type="button"
          className={`btn-choice btn-workout ${currentStatus === 'worked_out' ? 'is-selected' : ''}`}
          onClick={() => handleStatusClick('worked_out')}
          disabled={isSaving}
          aria-pressed={currentStatus === 'worked_out'}
        >
          <span ref={workoutCircleRef} className="btn-circle btn-workout-circle">
            <CheckIcon size={30} />
            <span className="candy-stamp" aria-hidden="true">
              <span>WORKED</span>
              <span>OUT</span>
            </span>
          </span>
          <span className="btn-choice-label">Worked out</span>
        </button>

        <button
          type="button"
          className={`btn-choice btn-no-workout ${currentStatus === 'no_workout' ? 'is-selected' : ''}`}
          onClick={() => handleStatusClick('no_workout')}
          disabled={isSaving}
          aria-pressed={currentStatus === 'no_workout'}
        >
          <span className="btn-circle btn-no-workout-circle">
            <XIcon size={30} />
            <span className="candy-stamp" aria-hidden="true">
              <span>NO WORKOUT</span>
              {isToday && <span>TODAY</span>}
            </span>
          </span>
          <span className="btn-choice-label">
            {isToday ? 'No workout today' : 'No workout'}
          </span>
        </button>
      </div>

      <div className="today-note-block">
        <div className="note-input-container">
          <label htmlFor="today-note-input" className="sr-only">
            What did you do? (optional)
          </label>
          <input
            id="today-note-input"
            type="text"
            className="note-input"
            placeholder={
              isToday ? 'What did you do today? (optional)' : 'What did you do? (optional)'
            }
            maxLength={200}
            value={note}
            onFocus={(e) => {
              if (isPrefilledFromPlan) {
                e.currentTarget.select();
              }
            }}
            onChange={(e) => {
              setNote(e.target.value);
              setHasEditedNote(true);
              setIsPrefilledFromPlan(false);
            }}
            onKeyDown={handleKeyDown}
            disabled={isSaving}
          />
          <button
            type="button"
            className={`btn-note-save ${isSavedState ? 'is-saved' : ''}`}
            onClick={handleSaveNote}
            disabled={!canSaveNote}
            aria-label={saveButtonLabel}
          >
            {saveButtonLabel}
          </button>
        </div>
        {isPrefilledFromPlan && (
          <p className="today-plan-caption">From your plan</p>
        )}
      </div>

      {currentStatus !== null && (
        <div className="today-clear-container">
          <button
            type="button"
            className="btn-clear-text"
            onClick={handleClear}
            disabled={isSaving}
          >
            {isToday ? "Clear today's log" : 'Clear log'}
          </button>
        </div>
      )}

      <CelebrationOverlay activeCelebration={activeCelebration} />
    </section>
  );
}
