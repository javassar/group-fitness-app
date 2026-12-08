import { useState } from 'react';
import confetti from 'canvas-confetti';
import type { DayLog, DayStatus } from '../data/types';
import { formatDateLong, getCurrentWeekDates } from '../lib/dates';
import {
  getActiveThemeId,
  getThemeCelebrationStyle,
  getThemeConfettiColors,
} from '../lib/themes';

const SPARKLE_STAR_PATH =
  'M50 0 Q59 41 100 50 Q59 59 50 100 Q41 59 0 50 Q41 41 50 0 Z';
const SPARKLE_DIAMOND_PATH = 'M50 4 L76 50 L50 96 L24 50 Z';
const SNOWFLAKE_CRYSTAL_PATH =
  'M43 37.9 L45.8 26.4 L37.3 18.5 L38.3 13.9 L46.3 20.2 L50 2 L53.7 20.2 L61.7 13.9 L62.7 18.5 L54.2 26.4 L57 37.9 L68.4 34.6 L70.9 23.2 L75.4 21.8 L74 31.9 L91.6 26 L77.6 38.3 L87.2 42.1 L83.7 45.3 L72.6 41.8 L64 50 L72.6 58.2 L83.7 54.7 L87.2 57.9 L77.6 61.7 L91.6 74 L74 68.1 L75.4 78.2 L70.9 76.8 L68.4 65.4 L57 62.1 L54.2 73.6 L62.7 81.5 L61.7 86.1 L53.7 79.8 L50 98 L46.3 79.8 L38.3 86.1 L37.3 81.5 L45.8 73.6 L43 62.1 L31.6 65.4 L29.1 76.8 L24.6 78.2 L26 68.1 L8.4 74 L22.4 61.7 L12.8 57.9 L16.3 54.7 L27.4 58.2 L36 50 L27.4 41.8 L16.3 45.3 L12.8 42.1 L22.4 38.3 L8.4 26 L26 31.9 L24.6 21.8 L29.1 23.2 L31.6 34.6 Z';
const CRESCENT_MOON_PATH =
  'M68 6 C34 10 14 30 14 50 C14 70 34 90 68 94 C44 82 36 66 36 50 C36 34 44 18 68 6 Z';
const FIVE_POINT_STAR_PATH =
  'M50 2 L61.8 33.8 L95.7 35.2 L69 56.2 L78.2 88.8 L50 70 L21.8 88.8 L31 56.2 L4.3 35.2 L38.2 33.8 Z';
const PEPPERMINT_SWIRL_PATH =
  'M50 4 C75.4 4 96 24.6 96 50 C96 75.4 75.4 96 50 96 C24.6 96 4 75.4 4 50 C4 24.6 24.6 4 50 4 Z M50 13 C29.6 13 13 29.6 13 50 C13 70.4 29.6 87 50 87 C70.4 87 87 70.4 87 50 C87 29.6 70.4 13 50 13 Z M50 50 C46 34 48 20 52 12 C64 13 74 18 81 27 C67 31 56 39 50 50 Z M50 50 C66 46 80 48 88 52 C87 64 82 74 73 81 C69 67 61 56 50 50 Z M50 50 C54 66 52 80 48 88 C36 87 26 82 19 73 C33 69 44 61 50 50 Z M50 50 C34 54 20 52 12 48 C13 36 18 26 27 19 C31 33 39 44 50 50 Z M50 41 C55 41 59 45 59 50 C59 55 55 59 50 59 C45 59 41 55 41 50 C41 45 45 41 50 41 Z';
const MAPLE_LEAF_PATH =
  'M50 4 L56 26 L68 22 L63 38 L86 30 L78 44 L94 50 L74 60 L78 70 L55 66 L53 96 L47 96 L45 66 L22 70 L26 60 L6 50 L22 44 L14 30 L37 38 L32 22 L44 26 Z';
const OAK_LEAF_PATH =
  'M50 4 C56 4 62 12 60 20 C68 18 76 24 72 34 C82 36 86 46 76 54 C82 62 76 74 64 72 C62 78 56 80 53 78 L53 96 L47 96 L47 78 C44 80 38 78 36 72 C24 74 18 62 24 54 C14 46 18 36 28 34 C24 24 32 18 40 20 C38 12 44 4 50 4 Z';
const FIREWORK_BURST_PATH =
  'M50 2 L55.4 37.1 L83.9 16.1 L62.9 44.6 L98 50 L62.9 55.4 L83.9 83.9 L55.4 62.9 L50 98 L44.6 62.9 L16.1 83.9 L37.1 55.4 L2 50 L37.1 44.6 L16.1 16.1 L44.6 37.1 Z';
const HOLLOW_BUBBLE_PATH =
  'M50 6 C74.3 6 94 25.7 94 50 C94 74.3 74.3 94 50 94 C25.7 94 6 74.3 6 50 C6 25.7 25.7 6 50 6 Z M50 22 C34.5 22 22 34.5 22 50 C22 65.5 34.5 78 50 78 C65.5 78 78 65.5 78 50 C78 34.5 65.5 22 50 22 Z';
const SOLID_BUBBLE_PATH =
  'M50 14 C69.9 14 86 30.1 86 50 C86 69.9 69.9 86 50 86 C30.1 86 14 69.9 14 50 C14 30.1 30.1 14 50 14 Z';

type CustomCelebrationKey =
  | 'sparkles'
  | 'snowflakes'
  | 'moons'
  | 'christmas'
  | 'thanksgiving'
  | 'americana'
  | 'newyears';

interface BurstConfig {
  particleCount: number;
  spread: number;
  startVelocity: number;
  scalar: number;
  ticks: number;
  origin?: { x?: number; y: number };
  gravity?: number;
}

interface CelebrationPreset {
  filter: string;
  shapePaths: readonly string[];
  bursts: ReadonlyArray<BurstConfig>;
}

const DEFAULT_BURSTS: CelebrationPreset['bursts'] = [
  { particleCount: 28, spread: 75, startVelocity: 40, scalar: 1.5, ticks: 220 },
  { particleCount: 18, spread: 60, startVelocity: 48, scalar: 2.2, ticks: 235 },
];

const CELEBRATION_PRESETS: Record<CustomCelebrationKey, CelebrationPreset> = {
  sparkles: {
    filter:
      'drop-shadow(0 0 4px rgba(217, 107, 136, 0.5)) drop-shadow(0 0 8px rgba(217, 168, 78, 0.3))',
    shapePaths: [SPARKLE_STAR_PATH, SPARKLE_STAR_PATH, SPARKLE_DIAMOND_PATH],
    bursts: DEFAULT_BURSTS,
  },
  snowflakes: {
    filter:
      'drop-shadow(0 0 4px rgba(76, 114, 184, 0.45)) drop-shadow(0 0 8px rgba(212, 162, 76, 0.25))',
    shapePaths: [SNOWFLAKE_CRYSTAL_PATH, SNOWFLAKE_CRYSTAL_PATH, SPARKLE_STAR_PATH],
    bursts: DEFAULT_BURSTS,
  },
  moons: {
    filter:
      'drop-shadow(0 0 4px rgba(217, 180, 103, 0.55)) drop-shadow(0 0 8px rgba(155, 163, 194, 0.25))',
    shapePaths: [CRESCENT_MOON_PATH],
    bursts: [
      { particleCount: 38, spread: 80, startVelocity: 38, scalar: 1.0, ticks: 220 },
      { particleCount: 26, spread: 65, startVelocity: 46, scalar: 1.3, ticks: 235 },
    ],
  },
  christmas: {
    filter:
      'drop-shadow(0 0 4px rgba(212, 168, 79, 0.5)) drop-shadow(0 0 8px rgba(184, 41, 61, 0.28))',
    shapePaths: [FIVE_POINT_STAR_PATH, FIVE_POINT_STAR_PATH, PEPPERMINT_SWIRL_PATH],
    bursts: DEFAULT_BURSTS,
  },
  thanksgiving: {
    filter: 'drop-shadow(0 2px 4px rgba(122, 68, 42, 0.28))',
    shapePaths: [MAPLE_LEAF_PATH, OAK_LEAF_PATH],
    bursts: [
      {
        particleCount: 28,
        spread: 85,
        startVelocity: 32,
        origin: { y: 0.55 },
        gravity: 0.72,
        scalar: 1.5,
        ticks: 250,
      },
      {
        particleCount: 18,
        spread: 70,
        startVelocity: 38,
        origin: { y: 0.55 },
        gravity: 0.75,
        scalar: 2.0,
        ticks: 260,
      },
    ],
  },
  americana: {
    filter:
      'drop-shadow(0 0 4px rgba(217, 164, 65, 0.45)) drop-shadow(0 0 7px rgba(201, 59, 66, 0.28))',
    shapePaths: [FIREWORK_BURST_PATH, FIVE_POINT_STAR_PATH],
    bursts: DEFAULT_BURSTS,
  },
  newyears: {
    filter:
      'drop-shadow(0 0 5px rgba(223, 184, 100, 0.55)) drop-shadow(0 0 10px rgba(245, 226, 179, 0.35))',
    shapePaths: [HOLLOW_BUBBLE_PATH, SOLID_BUBBLE_PATH, SPARKLE_STAR_PATH],
    bursts: [
      {
        particleCount: 30,
        spread: 75,
        startVelocity: 44,
        origin: { y: 0.72 },
        gravity: 0.65,
        scalar: 1.45,
        ticks: 230,
      },
      {
        particleCount: 20,
        spread: 60,
        startVelocity: 50,
        origin: { y: 0.72 },
        gravity: 0.7,
        scalar: 2.0,
        ticks: 245,
      },
    ],
  },
};

const cachedCustomShapes: Partial<Record<CustomCelebrationKey, confetti.Shape[]>> = {};
let customFireCount = 0;
let customOverlayCanvas: HTMLCanvasElement | null = null;
let customOverlayCannon: confetti.CreateTypes | null = null;

function getCustomShapes(style: CustomCelebrationKey): confetti.Shape[] {
  const existing = cachedCustomShapes[style];
  if (existing) {
    return existing;
  }
  try {
    const shapes = CELEBRATION_PRESETS[style].shapePaths.map((path) =>
      confetti.shapeFromPath({ path }),
    );
    cachedCustomShapes[style] = shapes;
    return shapes;
  } catch {
    return ['star', 'circle'];
  }
}

function fireGlowCelebration(style: CustomCelebrationKey, colors: string[]): void {
  if (typeof document === 'undefined') return;

  if (!customOverlayCanvas || !customOverlayCannon) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '100';
    customOverlayCanvas = canvas;
    customOverlayCannon = confetti.create(canvas, {
      resize: true,
      useWorker: false,
    });
  }

  const preset = CELEBRATION_PRESETS[style];
  customOverlayCanvas.style.filter = preset.filter;

  if (!document.body.contains(customOverlayCanvas)) {
    document.body.appendChild(customOverlayCanvas);
  }

  const shapes = getCustomShapes(style);
  customFireCount += preset.bursts.length;
  const cleanup = () => {
    customFireCount = Math.max(0, customFireCount - 1);
    if (customFireCount === 0 && customOverlayCanvas && document.body.contains(customOverlayCanvas)) {
      document.body.removeChild(customOverlayCanvas);
    }
  };

  for (const burst of preset.bursts) {
    const promise = customOverlayCannon({
      origin: { y: 0.65 },
      ...burst,
      colors,
      shapes,
      disableForReducedMotion: true,
    });
    if (promise) promise.then(cleanup, cleanup);
    else cleanup();
  }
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
      const style = getThemeCelebrationStyle(activeTheme);
      if (style !== 'confetti') {
        fireGlowCelebration(style, colors);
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
