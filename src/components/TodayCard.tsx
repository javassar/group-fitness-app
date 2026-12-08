import { useState } from 'react';
import confetti from 'canvas-confetti';
import type { DayLog, DayStatus } from '../data/types';
import { formatDateLong, getCurrentWeekDates } from '../lib/dates';
import {
  getActiveThemeId,
  getThemeConfettiColors,
  isSparkleCelebrationTheme,
} from '../lib/themes';

const SPARKLE_STAR_PATH =
  'M50 0 Q59 41 100 50 Q59 59 50 100 Q41 59 0 50 Q41 41 50 0 Z';
const SPARKLE_DIAMOND_PATH = 'M50 4 L76 50 L50 96 L24 50 Z';

let cachedSparkleShapes: confetti.Shape[] | null = null;
let sparkleFireCount = 0;
let sparkleOverlayCanvas: HTMLCanvasElement | null = null;
let sparkleOverlayCannon: confetti.CreateTypes | null = null;

function getSparkleShapes(): confetti.Shape[] {
  if (cachedSparkleShapes) {
    return cachedSparkleShapes;
  }
  try {
    cachedSparkleShapes = [
      confetti.shapeFromPath({ path: SPARKLE_STAR_PATH }),
      confetti.shapeFromPath({ path: SPARKLE_STAR_PATH }),
      confetti.shapeFromPath({ path: SPARKLE_DIAMOND_PATH }),
    ];
    return cachedSparkleShapes;
  } catch {
    return ['star', 'circle'];
  }
}

function fireGlowSparkles(colors: string[]): void {
  if (typeof document === 'undefined') return;

  if (!sparkleOverlayCanvas || !sparkleOverlayCannon) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '100';
    canvas.style.filter =
      'drop-shadow(0 0 4px rgba(217, 107, 136, 0.5)) drop-shadow(0 0 8px rgba(217, 168, 78, 0.3))';
    sparkleOverlayCanvas = canvas;
    sparkleOverlayCannon = confetti.create(canvas, {
      resize: true,
      useWorker: false,
    });
  }

  if (!document.body.contains(sparkleOverlayCanvas)) {
    document.body.appendChild(sparkleOverlayCanvas);
  }

  const shapes = getSparkleShapes();
  sparkleFireCount += 2;
  const cleanup = () => {
    sparkleFireCount = Math.max(0, sparkleFireCount - 1);
    if (sparkleFireCount === 0 && sparkleOverlayCanvas && document.body.contains(sparkleOverlayCanvas)) {
      document.body.removeChild(sparkleOverlayCanvas);
    }
  };

  const p1 = sparkleOverlayCannon({
    particleCount: 28,
    spread: 75,
    startVelocity: 40,
    origin: { y: 0.65 },
    colors,
    shapes,
    scalar: 1.5,
    ticks: 220,
    disableForReducedMotion: true,
  });
  const p2 = sparkleOverlayCannon({
    particleCount: 18,
    spread: 60,
    startVelocity: 48,
    origin: { y: 0.65 },
    colors,
    shapes,
    scalar: 2.2,
    ticks: 235,
    disableForReducedMotion: true,
  });

  if (p1) p1.then(cleanup, cleanup);
  else cleanup();
  if (p2) p2.then(cleanup, cleanup);
  else cleanup();
}
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, XIcon } from './Icons';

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
  memberLogs?: DayLog[];
  isSaving: boolean;
  onSave: (status: DayStatus, note: string | null) => Promise<void>;
  onClear: () => Promise<void>;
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

  const triggerCelebration = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(20);
      } catch {
        // Ignore if vibration is blocked or unsupported on the device
      }
    }
    try {
      const activeTheme = getActiveThemeId();
      const colors = getThemeConfettiColors(activeTheme);
      if (isSparkleCelebrationTheme(activeTheme)) {
        fireGlowSparkles(colors);
      } else {
        confetti({
          particleCount: 50,
          spread: 70,
          origin: { y: 0.65 },
          colors,
          scalar: 0.9,
          ticks: 200,
          disableForReducedMotion: true,
        });
      }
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
        dayPlan
      ) {
        noteToSave = dayPlan.trim().slice(0, 200);
      }
      setIsPrefilledFromPlan(false);
      await onSave(status, noteToSave.length > 0 ? noteToSave : null);
      return;
    }

    // Do not prefill plan text when logging "No workout"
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
          const isBeforeYear = day.date < minDate;
          const isClickable = !isFuture && !isBeforeYear && !isSaving;
          const dayStatus = isSelected ? currentStatus : (logsMap.get(day.date) ?? null);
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
    </section>
  );
}
