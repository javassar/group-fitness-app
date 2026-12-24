import { useState } from 'react';
import type {
  MonthlyOrdinal,
  PlanRoutine,
  PlanRoutineInput,
  RoutineFrequency,
} from '../data/types';
import type { WeekDayInfo } from '../lib/dates';
import {
  addDays,
  buildCycleRoutineFromDates,
  buildCycleRoutineFromWeek,
  formatMonthlyOrdinal,
  formatPlanMonthDay,
  formatRoutineScheduleSummary,
  getDefaultCycleRoutineName,
  getEffectiveRoutineStartDate,
  getOrdinalOfDateInMonth,
  getRoutineDisplayStatus,
  getSundayOfWeek,
  getWeekday,
  MAX_CYCLE_DAYS,
} from '../lib/plans';

const DAY_PILLS = [
  { dow: 0, short: 'S', label: 'Sunday' },
  { dow: 1, short: 'M', label: 'Monday' },
  { dow: 2, short: 'T', label: 'Tuesday' },
  { dow: 3, short: 'W', label: 'Wednesday' },
  { dow: 4, short: 'T', label: 'Thursday' },
  { dow: 5, short: 'F', label: 'Friday' },
  { dow: 6, short: 'S', label: 'Saturday' },
] as const;

const LONG_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const ORDINAL_OPTIONS: MonthlyOrdinal[] = [1, 2, 3, 4, -1];

interface RoutinesModalProps {
  routines: PlanRoutine[];
  todayDate: string;
  viewedWeekDays: WeekDayInfo[];
  weekOffset: number;
  onSaveRoutine: (input: PlanRoutineInput) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onSetRoutineActive: (routineId: string, isActive: boolean) => Promise<void>;
  onClose: () => void;
}

export function RoutinesModal({
  routines,
  todayDate,
  viewedWeekDays,
  weekOffset,
  onSaveRoutine,
  onDeleteRoutine,
  onSetRoutineActive,
  onClose,
}: RoutinesModalProps) {
  const [editingRoutine, setEditingRoutine] = useState<PlanRoutine | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [text, setText] = useState('');
  const [frequency, setFrequency] = useState<RoutineFrequency>('weekly');
  const [weekdays, setWeekdays] = useState<number[]>([getWeekday(todayDate)]);
  const [monthlyWeekday, setMonthlyWeekday] = useState<number>(getWeekday(todayDate));
  const [monthlyOrdinal, setMonthlyOrdinal] = useState<MonthlyOrdinal>(
    getOrdinalOfDateInMonth(todayDate)
  );
  const [biweeklyStart, setBiweeklyStart] = useState<string>(todayDate);
  const [cycleDaysDraft, setCycleDaysDraft] = useState<string[]>([]);
  const [cycleAnchorDate, setCycleAnchorDate] = useState<string>(todayDate);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const thisSunday = getSundayOfWeek(todayDate);
  const nextSunday = addDays(thisSunday, 7);
  const viewedSunday = viewedWeekDays[0]?.date ?? thisSunday;

  const openCreateForm = () => {
    setEditingRoutine(null);
    setIsCreating(true);
    setText('');
    setFrequency('weekly');
    setWeekdays([getWeekday(todayDate)]);
    setMonthlyWeekday(getWeekday(todayDate));
    setMonthlyOrdinal(getOrdinalOfDateInMonth(todayDate));
    setBiweeklyStart(weekOffset >= 1 ? viewedSunday : todayDate);
    setCycleDaysDraft([]);
    setCycleAnchorDate(todayDate);
    setFormError(null);
  };

  const openEditForm = (routine: PlanRoutine) => {
    setIsCreating(false);
    setEditingRoutine(routine);
    setText(routine.text);
    setFrequency(routine.frequency);
    setWeekdays([...routine.weekdays]);
    setMonthlyWeekday(routine.weekdays[0] ?? getWeekday(todayDate));
    setMonthlyOrdinal(routine.monthlyOrdinal ?? 1);
    setBiweeklyStart(
      getEffectiveRoutineStartDate(routine.startDate, todayDate, routine.frequency)
    );
    setCycleDaysDraft(routine.cycleDays ? [...routine.cycleDays] : []);
    setCycleAnchorDate(routine.anchorDate ?? routine.startDate);
    setFormError(null);
  };

  const closeForm = () => {
    setIsCreating(false);
    setEditingRoutine(null);
    setFormError(null);
  };

  const toggleWeekday = (dow: number) => {
    setWeekdays((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow].sort((a, b) => a - b)
    );
  };

  const handleSave = async () => {
    if (frequency === 'cycle') {
      const cleanedSlots = cycleDaysDraft.map((s) => s.trim().slice(0, 200));
      if (cleanedSlots.length === 0 || !cleanedSlots.some((s) => s.length > 0)) {
        setFormError('Enter a workout on at least one day in the cycle.');
        return;
      }
      const cleanTitle =
        text.trim().slice(0, 200) || getDefaultCycleRoutineName(cleanedSlots.length);
      const effectiveStart = editingRoutine
        ? editingRoutine.startDate >= todayDate
          ? editingRoutine.startDate
          : todayDate
        : todayDate;

      setIsSubmitting(true);
      setFormError(null);
      try {
        await onSaveRoutine({
          id: editingRoutine?.id ?? null,
          text: cleanTitle,
          frequency: 'cycle',
          weekdays: [],
          monthlyOrdinal: null,
          startDate: effectiveStart,
          cycleDays: cleanedSlots,
          anchorDate:
            cycleAnchorDate <= effectiveStart ? cycleAnchorDate : effectiveStart,
        });
        closeForm();
      } catch {
        setFormError('Could not save routine. Try again.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const cleaned = text.trim().slice(0, 200);
    if (!cleaned) {
      setFormError('Enter a workout name first.');
      return;
    }
    if (frequency !== 'monthly' && weekdays.length === 0) {
      setFormError('Select at least one day of the week.');
      return;
    }

    const startDate =
      frequency === 'biweekly'
        ? biweeklyStart
        : editingRoutine
          ? getEffectiveRoutineStartDate(editingRoutine.startDate, todayDate, frequency)
          : todayDate;

    setIsSubmitting(true);
    setFormError(null);
    try {
      await onSaveRoutine({
        id: editingRoutine?.id ?? null,
        text: cleaned,
        frequency,
        weekdays: frequency === 'monthly' ? [monthlyWeekday] : weekdays,
        monthlyOrdinal: frequency === 'monthly' ? monthlyOrdinal : null,
        startDate,
      });
      closeForm();
    } catch {
      setFormError('Could not save routine. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (routineId: string) => {
    setIsSubmitting(true);
    setFormError(null);
    try {
      await onDeleteRoutine(routineId);
      if (editingRoutine?.id === routineId) {
        closeForm();
      }
    } catch {
      setFormError('Could not delete routine. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (routineId: string, isActive: boolean) => {
    setIsSubmitting(true);
    setFormError(null);
    try {
      await onSetRoutineActive(routineId, isActive);
    } catch {
      setFormError('Could not update routine status. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isFormOpen = isCreating || editingRoutine !== null;

  const biweeklyChoices: { label: string; value: string }[] = [
    { label: 'This week', value: todayDate },
    { label: 'Next week', value: nextSunday },
  ];
  if (weekOffset > 1 && viewedSunday !== nextSunday) {
    biweeklyChoices.push({
      label: `Week of ${formatPlanMonthDay(viewedSunday)}`,
      value: viewedSunday,
    });
  }
  if (
    editingRoutine &&
    editingRoutine.frequency === 'biweekly' &&
    !biweeklyChoices.some((c) => c.value === biweeklyStart)
  ) {
    biweeklyChoices.unshift({
      label: `Keep schedule (${formatPlanMonthDay(biweeklyStart)})`,
      value: biweeklyStart,
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card planner-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="routines-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="routines-modal-title" className="modal-title">
          {isFormOpen
            ? editingRoutine
              ? 'Edit routine'
              : 'New repeating workout'
            : 'Repeating routines'}
        </h2>

        {!isFormOpen ? (
          <>
            {routines.length === 0 ? (
              <p className="modal-body">
                No repeating workouts yet. Set workouts to repeat every week, every 2 weeks,
                or every month—future weeks fill in automatically, and you can still edit or
                skip any individual day.
              </p>
            ) : (
              <div className="routine-list" role="list">
                {routines.map((routine) => {
                  const status = getRoutineDisplayStatus(routine, todayDate);
                  return (
                    <div
                      key={routine.id}
                      className={`routine-item${status.isActive ? '' : ' is-inactive'}`}
                      role="listitem"
                    >
                      <div className="routine-item-info">
                        <div className="routine-item-title-row">
                          <span className="routine-item-text">{routine.text}</span>
                          <span className={`routine-status-badge is-${status.kind}`}>
                            {status.label}
                          </span>
                        </div>
                        <span className="routine-item-meta">
                          {formatRoutineScheduleSummary(routine)}
                        </span>
                      </div>
                      <div className="routine-item-actions">
                        {status.isActive ? (
                          <>
                            <button
                              type="button"
                              className="btn-text-link"
                              onClick={() => openEditForm(routine)}
                              disabled={isSubmitting}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-text-link"
                              onClick={() => {
                                void handleToggleActive(routine.id, false);
                              }}
                              disabled={isSubmitting}
                            >
                              Turn off
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn-text-link routine-activate-link"
                            onClick={() => {
                              void handleToggleActive(routine.id, true);
                            }}
                            disabled={isSubmitting}
                          >
                            Turn on
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-text-link routine-delete-link"
                          onClick={() => {
                            void handleDelete(routine.id);
                          }}
                          disabled={isSubmitting}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {formError && <p className="form-error">{formError}</p>}

            <div className="planner-modal-footer">
              <button type="button" className="btn-primary" onClick={openCreateForm}>
                Add routine
              </button>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Done
              </button>
            </div>
          </>
        ) : (
          <div className="routine-form">
            {frequency === 'cycle' ? (
              <>
                <div className="routine-field">
                  <label htmlFor="routine-cycle-name-input" className="routine-label">
                    Routine name (optional)
                  </label>
                  <input
                    id="routine-cycle-name-input"
                    type="text"
                    className="planner-input"
                    placeholder={getDefaultCycleRoutineName(cycleDaysDraft.length || 1)}
                    maxLength={200}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    autoFocus
                  />
                </div>

                <div className="routine-field">
                  <div className="routine-cycle-header">
                    <span className="routine-label">
                      Cycle days ({cycleDaysDraft.length}{' '}
                      {cycleDaysDraft.length === 1 ? 'day' : 'days'})
                    </span>
                    {cycleDaysDraft.length < MAX_CYCLE_DAYS && (
                      <button
                        type="button"
                        className="btn-text-link"
                        onClick={() => setCycleDaysDraft((prev) => [...prev, ''])}
                      >
                        + Add day
                      </button>
                    )}
                  </div>
                  <div className="routine-cycle-editor-list">
                    {cycleDaysDraft.map((slotVal, idx) => {
                      const isSundayAligned =
                        (cycleDaysDraft.length === 7 || cycleDaysDraft.length === 14) &&
                        getWeekday(cycleAnchorDate) === 0;
                      const slotLabel = isSundayAligned
                        ? cycleDaysDraft.length === 14
                          ? `${idx < 7 ? 'Wk 1' : 'Wk 2'} · ${LONG_WEEKDAYS[idx % 7].slice(0, 3)}`
                          : LONG_WEEKDAYS[idx]
                        : `Day ${idx + 1}`;
                      return (
                        <div key={idx} className="routine-cycle-slot-row">
                          <span className="routine-cycle-slot-label">{slotLabel}</span>
                          <input
                            type="text"
                            className="planner-input routine-cycle-slot-input"
                            placeholder="Rest (leave blank)"
                            maxLength={200}
                            value={slotVal}
                            aria-label={slotLabel}
                            onChange={(e) => {
                              const next = e.target.value;
                              setCycleDaysDraft((prev) =>
                                prev.map((v, i) => (i === idx ? next : v))
                              );
                            }}
                          />
                          {cycleDaysDraft.length > 1 && (
                            <button
                              type="button"
                              className="btn-text-link routine-delete-link"
                              aria-label={`Remove ${slotLabel}`}
                              onClick={() =>
                                setCycleDaysDraft((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="routine-field">
                  <label htmlFor="routine-text-input" className="routine-label">
                    Workout
                  </label>
                  <input
                    id="routine-text-input"
                    type="text"
                    className="planner-input"
                    placeholder="e.g. run+lift, yoga, 5k"
                    maxLength={200}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    autoFocus
                  />
                </div>

                <div className="routine-field">
                  <span className="routine-label">Repeats</span>
                  <div className="segmented-control" role="group" aria-label="Repeat frequency">
                    {(
                      [
                        ['weekly', 'Weekly'],
                        ['biweekly', 'Every 2 wks'],
                        ['monthly', 'Monthly'],
                      ] as const
                    ).map(([freq, label]) => (
                      <button
                        key={freq}
                        type="button"
                        className={`segmented-btn ${frequency === freq ? 'active' : ''}`}
                        onClick={() => setFrequency(freq)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {frequency !== 'monthly' ? (
                  <>
                    <div className="routine-field">
                      <span className="routine-label">Days</span>
                      <div className="weekday-pill-row" role="group" aria-label="Days of week">
                        {DAY_PILLS.map((pill) => {
                          const active = weekdays.includes(pill.dow);
                          return (
                            <button
                              key={pill.dow}
                              type="button"
                              className={`weekday-pill ${active ? 'active' : ''}`}
                              aria-label={pill.label}
                              aria-pressed={active}
                              onClick={() => toggleWeekday(pill.dow)}
                            >
                              {pill.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {frequency === 'biweekly' && (
                      <div className="routine-field">
                        <span className="routine-label">Starting week</span>
                        <div className="routine-choice-row">
                          {biweeklyChoices.map((choice) => (
                            <button
                              key={choice.value}
                              type="button"
                              className={`routine-chip-btn ${
                                biweeklyStart === choice.value ? 'active' : ''
                              }`}
                              onClick={() => setBiweeklyStart(choice.value)}
                            >
                              {choice.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="routine-field">
                      <span className="routine-label">Which week of the month</span>
                      <div className="routine-choice-row" role="group" aria-label="Week of month">
                        {ORDINAL_OPTIONS.map((ord) => (
                          <button
                            key={ord}
                            type="button"
                            className={`routine-chip-btn ${
                              monthlyOrdinal === ord ? 'active' : ''
                            }`}
                            onClick={() => setMonthlyOrdinal(ord)}
                          >
                            {formatMonthlyOrdinal(ord)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="routine-field">
                      <span className="routine-label">Day of week</span>
                      <div className="weekday-pill-row" role="group" aria-label="Day of week">
                        {DAY_PILLS.map((pill) => {
                          const active = monthlyWeekday === pill.dow;
                          return (
                            <button
                              key={pill.dow}
                              type="button"
                              className={`weekday-pill ${active ? 'active' : ''}`}
                              aria-label={pill.label}
                              aria-pressed={active}
                              onClick={() => setMonthlyWeekday(pill.dow)}
                            >
                              {pill.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <p className="routine-preview">
                      Repeats on the {formatMonthlyOrdinal(monthlyOrdinal)}{' '}
                      {LONG_WEEKDAYS[monthlyWeekday]} of every month
                    </p>
                  </>
                )}
              </>
            )}

            {formError && <p className="form-error">{formError}</p>}

            <div className="planner-modal-footer">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  void handleSave();
                }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : 'Save routine'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={closeForm}
                disabled={isSubmitting}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface WeekAsRoutineModalProps {
  weekDays: WeekDayInfo[];
  resolvedTextByDate: Map<string, string>;
  manualTextByDate?: Map<string, string>;
  todayDate: string;
  weekOffset: number;
  existingRoutineCount: number;
  onConfirm: (
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates: string[]
  ) => Promise<void>;
  onClose: () => void;
}

export function WeekAsRoutineModal({
  weekDays,
  resolvedTextByDate,
  manualTextByDate,
  todayDate,
  weekOffset,
  existingRoutineCount,
  onConfirm,
  onClose,
}: WeekAsRoutineModalProps) {
  const [routineName, setRoutineName] = useState('');
  const [frequency, setFrequency] = useState<'weekly' | 'biweekly'>('weekly');
  const [replaceExisting, setReplaceExisting] = useState(existingRoutineCount > 0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const viewedSunday = weekDays[0]?.date ?? todayDate;
  const startDate =
    weekOffset >= 1 && viewedSunday > todayDate
      ? viewedSunday
      : todayDate;

  const sourceTextByDate =
    existingRoutineCount > 0 && !replaceExisting && manualTextByDate
      ? manualTextByDate
      : resolvedTextByDate;

  const { routine, redundantDates } = buildCycleRoutineFromWeek({
    name: routineName,
    weekDays,
    resolvedTextByDate: sourceTextByDate,
    frequency,
    startDate,
    todayDate,
  });

  const handleConfirm = async () => {
    if (!routine) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await onConfirm([routine], replaceExisting, redundantDates);
      onClose();
    } catch {
      setError('Could not save week as routine. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card planner-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="week-routine-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="week-routine-title" className="modal-title">
          Use this week as a routine
        </h2>

        <div className="routine-field">
          <label htmlFor="week-routine-name-input" className="routine-label">
            Routine name (optional)
          </label>
          <input
            id="week-routine-name-input"
            type="text"
            className="planner-input"
            placeholder={frequency === 'biweekly' ? 'Every 2 weeks routine' : '7-day routine'}
            maxLength={200}
            value={routineName}
            onChange={(e) => setRoutineName(e.target.value)}
          />
        </div>

        <div className="routine-field">
          <span className="routine-label">How often</span>
          <div className="segmented-control" role="group" aria-label="Routine repeat">
            <button
              type="button"
              className={`segmented-btn ${frequency === 'weekly' ? 'active' : ''}`}
              onClick={() => setFrequency('weekly')}
            >
              Every week
            </button>
            <button
              type="button"
              className={`segmented-btn ${frequency === 'biweekly' ? 'active' : ''}`}
              onClick={() => setFrequency('biweekly')}
            >
              Every 2 weeks
            </button>
          </div>
        </div>

        <div className="routine-preview-list">
          {routine ? (
            <div className="routine-preview-row">
              <span className="routine-item-text">{routine.text}</span>
              <span className="routine-item-meta">
                {frequency === 'biweekly'
                  ? 'Saves as 1 routine · repeats every 2 weeks'
                  : 'Saves as 1 weekly routine · blank days stay rest'}
              </span>
              <div className="routine-cycle-preview-grid">
                {weekDays.map((day, idx) => {
                  const slot = (sourceTextByDate.get(day.date) ?? '').trim();
                  return (
                    <div key={day.date} className="routine-cycle-preview-chip">
                      <span className="routine-cycle-chip-day">
                        {LONG_WEEKDAYS[idx].slice(0, 3)}
                      </span>
                      <span
                        className={`routine-cycle-chip-val${slot ? '' : ' is-rest'}`}
                      >
                        {slot || 'Rest'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="planner-source-note">
              No custom days left to add as a new routine.
            </p>
          )}
        </div>

        {existingRoutineCount > 0 && (
          <label className="routine-checkbox-row">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            <span>
              Terminate my {existingRoutineCount} existing{' '}
              {existingRoutineCount === 1 ? 'routine' : 'routines'}
            </span>
          </label>
        )}

        <p className="modal-body">
          Applies starting {formatPlanMonthDay(startDate)} onward. Past days will not change,
          and you can still edit or skip any single future date.
        </p>

        {error && <p className="form-error">{error}</p>}

        <div className="planner-modal-footer">
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              void handleConfirm();
            }}
            disabled={isSubmitting || !routine}
          >
            {isSubmitting ? 'Saving...' : 'Save routine'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

interface IntervalAsRoutineModalProps {
  dates: string[];
  resolvedTextByDate: Map<string, string>;
  todayDate: string;
  existingRoutineCount: number;
  onConfirm: (
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates: string[]
  ) => Promise<void>;
  onClose: () => void;
}

export function IntervalAsRoutineModal({
  dates,
  resolvedTextByDate,
  todayDate,
  existingRoutineCount,
  onConfirm,
  onClose,
}: IntervalAsRoutineModalProps) {
  const [routineName, setRoutineName] = useState('');
  const [slotTexts, setSlotTexts] = useState<string[]>(() =>
    dates.map((d) => (resolvedTextByDate.get(d) ?? '').trim())
  );
  const [replaceExisting, setReplaceExisting] = useState(existingRoutineCount > 0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const editedTextMap = new Map<string, string>();
  dates.forEach((d, idx) => {
    editedTextMap.set(d, slotTexts[idx] ?? '');
  });

  const { routine, redundantDates } = buildCycleRoutineFromDates({
    name: routineName,
    dates,
    resolvedTextByDate: editedTextMap,
    todayDate,
  });

  const startDate = dates[0] ?? todayDate;
  const endDate = dates[dates.length - 1] ?? startDate;
  const cycleLen = dates.length;

  const handleConfirm = async () => {
    if (!routine) {
      setError('Add at least one workout in the selected days.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await onConfirm([routine], replaceExisting, redundantDates);
      onClose();
    } catch {
      setError('Could not save interval as routine. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card planner-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="interval-routine-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="interval-routine-title" className="modal-title">
          Repeat {cycleLen}-day interval
        </h2>

        <p className="routine-preview">
          {cycleLen === 1
            ? `${formatPlanMonthDay(startDate)} · repeats every day`
            : `${formatPlanMonthDay(startDate)} – ${formatPlanMonthDay(endDate)} · repeats every ${cycleLen} days`}
        </p>

        <div className="routine-field">
          <label htmlFor="interval-routine-name-input" className="routine-label">
            Routine name (optional)
          </label>
          <input
            id="interval-routine-name-input"
            type="text"
            className="planner-input"
            placeholder={getDefaultCycleRoutineName(cycleLen)}
            maxLength={200}
            value={routineName}
            onChange={(e) => setRoutineName(e.target.value)}
          />
        </div>

        <div className="routine-field">
          <span className="routine-label">Days in cycle</span>
          <div className="routine-cycle-editor-list">
            {dates.map((dateStr, idx) => (
              <div key={dateStr} className="routine-cycle-slot-row">
                <span className="routine-cycle-slot-label">
                  Day {idx + 1} · {formatPlanMonthDay(dateStr)}
                </span>
                <input
                  type="text"
                  className="planner-input routine-cycle-slot-input"
                  placeholder="Rest (leave blank)"
                  maxLength={200}
                  value={slotTexts[idx] ?? ''}
                  aria-label={`Day ${idx + 1} (${formatPlanMonthDay(dateStr)})`}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSlotTexts((prev) => prev.map((v, i) => (i === idx ? next : v)));
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {existingRoutineCount > 0 && (
          <label className="routine-checkbox-row">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            <span>
              Terminate my {existingRoutineCount} existing{' '}
              {existingRoutineCount === 1 ? 'routine' : 'routines'}
            </span>
          </label>
        )}

        <p className="modal-body">
          Applies starting {formatPlanMonthDay(startDate)} onward. Blank days inside the
          interval repeat as rest days, and you can still edit or skip any single date.
        </p>

        {error && <p className="form-error">{error}</p>}

        <div className="planner-modal-footer">
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              void handleConfirm();
            }}
            disabled={isSubmitting || !routine}
          >
            {isSubmitting ? 'Saving...' : 'Save routine'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
