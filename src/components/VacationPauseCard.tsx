import { useState } from 'react';
import type { MemberPause, MemberPauseInput } from '../data/types';
import { parseDateParts } from '../lib/dates';

interface VacationPauseCardProps {
  year: number;
  todayDate: string;
  isPaused: boolean;
  pausedAt: string | null;
  pausedDaysCount: number;
  pauses: MemberPause[];
  isLoading: boolean;
  onTogglePause: () => Promise<void>;
  onSavePause?: (input: MemberPauseInput) => Promise<void>;
  onDeletePause?: (pauseId: number) => Promise<void>;
}

function formatPauseDate(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  });
}

function countInclusiveDays(startDate: string, endDate: string): number {
  const s = parseDateParts(startDate);
  const e = parseDateParts(endDate);
  const diff = Math.round(
    (Date.UTC(e.year, e.month - 1, e.day) - Date.UTC(s.year, s.month - 1, s.day)) /
      86400000
  );
  return Math.max(0, diff + 1);
}

export function VacationPauseCard({
  year,
  todayDate,
  isPaused,
  pausedAt,
  pausedDaysCount,
  pauses,
  isLoading,
  onTogglePause,
  onSavePause,
  onDeletePause,
}: VacationPauseCardProps) {
  const yearStart = `${year}-01-01`;
  const [editingPauseKey, setEditingPauseKey] = useState<'new' | number | null>(null);
  const [draftStart, setDraftStart] = useState(todayDate);
  const [draftEnd, setDraftEnd] = useState(todayDate);
  const [draftOngoing, setDraftOngoing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const yearPauses = [...pauses]
    .filter((p) => p.year === year)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  const openAddForm = () => {
    setFormError(null);
    setConfirmDeleteId(null);
    setEditingPauseKey('new');
    setDraftStart(todayDate);
    setDraftEnd(todayDate);
    setDraftOngoing(false);
  };

  const openEditForm = (pause: MemberPause) => {
    if (pause.id === undefined) return;
    setFormError(null);
    setConfirmDeleteId(null);
    setEditingPauseKey(pause.id);
    setDraftStart(pause.startDate);
    setDraftEnd(pause.endDate ?? todayDate);
    setDraftOngoing(pause.endDate === null);
  };

  const closeForm = () => {
    setEditingPauseKey(null);
    setFormError(null);
  };

  const handleSave = async () => {
    if (!onSavePause) return;
    if (!draftStart || draftStart < yearStart || draftStart > todayDate) {
      setFormError(`Start date must be between ${formatPauseDate(yearStart)} and today.`);
      return;
    }
    const effectiveEnd = draftOngoing ? null : draftEnd;
    if (effectiveEnd !== null) {
      if (!effectiveEnd || effectiveEnd < draftStart) {
        setFormError('End date cannot be before start date.');
        return;
      }
      if (effectiveEnd > todayDate) {
        setFormError('End date cannot be in the future.');
        return;
      }
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await onSavePause({
        id: typeof editingPauseKey === 'number' ? editingPauseKey : null,
        startDate: draftStart,
        endDate: effectiveEnd,
      });
      setEditingPauseKey(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (pauseId: number) => {
    if (!onDeletePause) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await onDeletePause(pauseId);
      setConfirmDeleteId(null);
      if (editingPauseKey === pauseId) {
        setEditingPauseKey(null);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const busy = isLoading || isSubmitting;

  return (
    <section className="settings-card" aria-label="Vacation or injury tracking pause">
      <h2 className="settings-card-title">Vacation / Ill Pause</h2>

      <div className="settings-section-body">
        <p className="settings-explanation">
          Freeze your tracking while away, sick, or injured.{' '}
          <strong>Paused days won&apos;t count as missed workouts</strong> and are removed
          from your year entirely, meaning{' '}
          <strong>they won&apos;t affect your % of days exercised or weekly pace</strong>{' '}
          (e.g., if you pause for 7 days, your year will be treated as 358 days instead of
          365.)
        </p>

        <div className="pause-card-status-block">
          <div className="pause-status-row">
            <span className="pause-status-label">Status:</span>
            {isPaused ? (
              <span className="pause-badge-active">
                Paused {pausedAt ? `since ${formatPauseDate(pausedAt)}` : ''}
              </span>
            ) : (
              <span className="pause-badge-inactive">Active</span>
            )}
          </div>

          {pausedDaysCount > 0 && (
            <p className="pause-days-summary">
              {pausedDaysCount} day{pausedDaysCount === 1 ? '' : 's'} paused so far this
              year.
            </p>
          )}
        </div>

        <div className="settings-btn-row">
          <button
            type="button"
            className={isPaused ? 'btn-secondary' : 'btn-primary'}
            disabled={busy}
            onClick={onTogglePause}
          >
            {isLoading
              ? 'Updating...'
              : isPaused
              ? 'Resume Accountability'
              : 'Pause Accountability'}
          </button>

          {onSavePause && editingPauseKey !== 'new' && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={openAddForm}
            >
              Add past pause
            </button>
          )}
        </div>

        {formError && editingPauseKey === null && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}

        {editingPauseKey === 'new' && (
          <div className="pause-editor-box" aria-label="Add pause dates">
            <div className="pause-editor-fields">
              <label className="pause-editor-field">
                <span>Start date</span>
                <input
                  type="date"
                  min={yearStart}
                  max={todayDate}
                  value={draftStart}
                  onChange={(e) => setDraftStart(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="pause-editor-field">
                <span>End date</span>
                <input
                  type="date"
                  min={draftStart || yearStart}
                  max={todayDate}
                  value={draftEnd}
                  onChange={(e) => setDraftEnd(e.target.value)}
                  disabled={busy || draftOngoing}
                />
              </label>
            </div>
            <label className="pause-ongoing-check">
              <input
                type="checkbox"
                checked={draftOngoing}
                onChange={(e) => setDraftOngoing(e.target.checked)}
                disabled={busy}
              />
              <span>Still paused (ongoing)</span>
            </label>
            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
            <div className="pause-editor-actions">
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={handleSave}
              >
                {isSubmitting ? 'Saving...' : 'Save pause'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={closeForm}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {yearPauses.length > 0 && (
          <div className="pause-history-block">
            <h3 className="settings-subsection-title">{year} pauses</h3>
            <ul className="pause-history-list">
              {yearPauses.map((pause, index) => {
                const isEditing =
                  pause.id !== undefined && editingPauseKey === pause.id;
                const isConfirmingDelete =
                  pause.id !== undefined && confirmDeleteId === pause.id;
                const dayCount = countInclusiveDays(
                  pause.startDate,
                  pause.endDate ?? todayDate
                );
                const rangeText =
                  pause.endDate === null
                    ? `${formatPauseDate(pause.startDate)} – ongoing`
                    : pause.endDate === pause.startDate
                    ? formatPauseDate(pause.startDate)
                    : `${formatPauseDate(pause.startDate)} – ${formatPauseDate(
                        pause.endDate
                      )}`;

                return (
                  <li
                    key={pause.id ?? `${pause.startDate}-${index}`}
                    className="pause-history-item"
                  >
                    {isEditing ? (
                      <div className="pause-editor-box">
                        <div className="pause-editor-fields">
                          <label className="pause-editor-field">
                            <span>Start date</span>
                            <input
                              type="date"
                              min={yearStart}
                              max={todayDate}
                              value={draftStart}
                              onChange={(e) => setDraftStart(e.target.value)}
                              disabled={busy}
                            />
                          </label>
                          <label className="pause-editor-field">
                            <span>End date</span>
                            <input
                              type="date"
                              min={draftStart || yearStart}
                              max={todayDate}
                              value={draftEnd}
                              onChange={(e) => setDraftEnd(e.target.value)}
                              disabled={busy || draftOngoing}
                            />
                          </label>
                        </div>
                        <label className="pause-ongoing-check">
                          <input
                            type="checkbox"
                            checked={draftOngoing}
                            onChange={(e) => setDraftOngoing(e.target.checked)}
                            disabled={busy}
                          />
                          <span>Still paused (ongoing)</span>
                        </label>
                        {formError && (
                          <p className="form-error" role="alert">
                            {formError}
                          </p>
                        )}
                        <div className="pause-editor-actions">
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={busy}
                            onClick={handleSave}
                          >
                            {isSubmitting ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busy}
                            onClick={closeForm}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pause-history-row">
                        <div className="pause-history-meta">
                          <span className="pause-history-range">{rangeText}</span>
                          <span className="pause-history-days">
                            {dayCount} day{dayCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        {pause.id !== undefined && (onSavePause || onDeletePause) && (
                          <div className="pause-history-actions">
                            {isConfirmingDelete && onDeletePause ? (
                              <>
                                <button
                                  type="button"
                                  className="btn-text-link is-danger"
                                  disabled={busy}
                                  onClick={() => handleDelete(pause.id!)}
                                >
                                  Remove
                                </button>
                                <button
                                  type="button"
                                  className="btn-text-link"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                {onSavePause && (
                                  <button
                                    type="button"
                                    className="btn-text-link"
                                    disabled={busy}
                                    onClick={() => openEditForm(pause)}
                                  >
                                    Edit
                                  </button>
                                )}
                                {onDeletePause && (
                                  <button
                                    type="button"
                                    className="btn-text-link"
                                    disabled={busy}
                                    onClick={() => {
                                      setEditingPauseKey(null);
                                      setFormError(null);
                                      setConfirmDeleteId(pause.id!);
                                    }}
                                  >
                                    Delete
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
