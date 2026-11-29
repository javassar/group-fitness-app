import { useState } from 'react';
import confetti from 'canvas-confetti';
import type { DayLog, DayStatus } from '../data/types';
import { formatDateLong, getCurrentWeekDates } from '../lib/dates';
import { CheckIcon, XIcon } from './Icons';

interface TodayCardProps {
  todayDate: string;
  currentStatus: DayStatus | null;
  savedNote: string | null;
  todayPlan?: string | null;
  memberLogs?: DayLog[];
  isSaving: boolean;
  onSave: (status: DayStatus, note: string | null) => Promise<void>;
  onClear: () => Promise<void>;
}

export function TodayCard({
  todayDate,
  currentStatus,
  savedNote,
  todayPlan = null,
  memberLogs = [],
  isSaving,
  onSave,
  onClear,
}: TodayCardProps) {
  const initialPrefill =
    currentStatus === null && savedNote === null && Boolean(todayPlan);
  const [note, setNote] = useState(
    savedNote ?? (initialPrefill ? todayPlan ?? '' : '')
  );
  const [isPrefilledFromPlan, setIsPrefilledFromPlan] = useState(initialPrefill);
  const [hasEditedNote, setHasEditedNote] = useState(false);

  const [prevSavedNote, setPrevSavedNote] = useState(savedNote);
  const [prevStatus, setPrevStatus] = useState(currentStatus);
  const [prevTodayPlan, setPrevTodayPlan] = useState(todayPlan);

  // Sync note when savedNote, status, or todayPlan changes externally
  if (
    savedNote !== prevSavedNote ||
    currentStatus !== prevStatus ||
    todayPlan !== prevTodayPlan
  ) {
    setPrevSavedNote(savedNote);
    setPrevStatus(currentStatus);
    setPrevTodayPlan(todayPlan);

    if (savedNote !== null) {
      setNote(savedNote);
      setIsPrefilledFromPlan(false);
      setHasEditedNote(false);
    } else if (currentStatus === null) {
      if (!hasEditedNote && todayPlan) {
        setNote(todayPlan);
        setIsPrefilledFromPlan(true);
      } else if (!hasEditedNote && !todayPlan) {
        setNote('');
        setIsPrefilledFromPlan(false);
      }
    } else if (currentStatus === 'no_workout' && isPrefilledFromPlan) {
      setNote('');
      setIsPrefilledFromPlan(false);
    }
  }

  const triggerCelebration = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(20);
      } catch {
        // Ignore if vibration is blocked or unsupported on the device
      }
    }
    try {
      confetti({
        particleCount: 50,
        spread: 70,
        origin: { y: 0.65 },
        colors: ['#AD2831', '#800E13', '#F5EBE6', '#D97706'],
        scalar: 0.9,
        ticks: 200,
        disableForReducedMotion: true,
      });
    } catch {
      // Ignore if confetti fails
    }
  };

  const handleStatusClick = async (status: DayStatus) => {
    if (isSaving) return;
    if (status === 'worked_out') {
      triggerCelebration();
      // If user previously logged rest without editing note, prefill from plan on workout switch
      let noteToSave = note.trim().slice(0, 200);
      if (
        noteToSave.length === 0 &&
        savedNote === null &&
        !hasEditedNote &&
        todayPlan
      ) {
        noteToSave = todayPlan.trim().slice(0, 200);
      }
      setIsPrefilledFromPlan(false);
      await onSave(status, noteToSave.length > 0 ? noteToSave : null);
      return;
    }

    // Do not prefill plan text when logging "No workout today"
    let noteToSave = note.trim().slice(0, 200);
    if (isPrefilledFromPlan) {
      noteToSave = '';
      setNote('');
      setIsPrefilledFromPlan(false);
    }
    await onSave(status, noteToSave.length > 0 ? noteToSave : null);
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
    if (currentStatus === null) {
      triggerCelebration();
    }
    setIsPrefilledFromPlan(false);
    await onSave(targetStatus, trimmedNote.length > 0 ? trimmedNote : null);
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
    setHasEditedNote(false);
    await onClear();
  };

  const weekDays = getCurrentWeekDates(todayDate);
  const logsMap = new Map(memberLogs.map((l) => [l.date, l.status]));

  return (
    <section className="today-card" aria-label="Today log card">
      <div className="today-card-header">
        <h2 className="today-date-label">{formatDateLong(todayDate)}</h2>
      </div>

      <div className="week-tracker" role="region" aria-label="Current week workout activity">
        {weekDays.map((day) => {
          const isToday = day.date === todayDate;
          const isFuture = day.date > todayDate;
          const dayStatus = isToday ? currentStatus : (logsMap.get(day.date) ?? null);
          const isCompleted = dayStatus === 'worked_out';

          let dotClass = 'is-missed';
          let statusText = 'Not logged';

          if (isCompleted) {
            dotClass = 'is-completed';
            statusText = 'Worked out';
          } else if (isFuture) {
            dotClass = 'is-future';
            statusText = 'Upcoming';
          } else if (dayStatus === 'no_workout') {
            dotClass = 'is-missed';
            statusText = 'Rest day';
          }

          if (isToday) {
            statusText += ' (Today)';
          }

          return (
            <div
              key={day.date}
              className={`week-day-col ${isToday ? 'is-today' : ''}`}
              title={`${day.dayName}: ${statusText}`}
              aria-label={`${day.dayName}: ${statusText}`}
            >
              <span
                className={`week-dot ${dotClass} ${isToday && isCompleted ? 'today-pulse' : ''}`}
                aria-hidden="true"
              />
              <span className="week-day-label">{day.label}</span>
            </div>
          );
        })}
      </div>

      {todayPlan && (
        <p className="today-plan-line">
          <span className="today-plan-label">Today&apos;s plan:</span> {todayPlan}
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
          <span className="btn-circle btn-workout-circle">
            <CheckIcon size={30} />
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
          </span>
          <span className="btn-choice-label">No workout today</span>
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
            placeholder="What did you do today? (optional)"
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
            Clear today's log
          </button>
        </div>
      )}
    </section>
  );
}
