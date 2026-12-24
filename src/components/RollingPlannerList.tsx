import { useState } from 'react';
import type { Plan, PlanRoutine } from '../data/types';
import { formatDateShort } from '../lib/dates';
import { formatPlanMonthDay, resolvePlanForDate } from '../lib/plans';
import { CheckIcon } from './Icons';
import { PlanDayEditor } from './PlanDayEditor';

interface RollingPlannerListProps {
  todayDate: string;
  currentYear: number;
  rollingDates: string[];
  myPlanEntries: ReadonlyMap<string, Plan>;
  myRoutines: ReadonlyArray<PlanRoutine>;
  myWorkedOutSet: ReadonlySet<string>;
  myPausedSet: ReadonlySet<string>;
  drafts?: Record<string, string>;
  onDraftChange?: (date: string, value: string) => void;
  onClearDraft?: (date: string) => void;
  onSavePlan: (date: string, text: string, isSkip?: boolean) => Promise<void>;
  onResetDay: (date: string) => Promise<void>;
  onSaveStatusChange?: (status: string | null) => void;
  onLoadMoreDays: () => void;
  isSelectingRange?: boolean;
  selectedRangeStart?: string | null;
  selectedRangeEnd?: string | null;
  onSelectRangeDate?: (date: string) => void;
}

interface RollingMonthGroup {
  monthKey: string;
  monthTitle: string;
  plannedCount: number;
  dates: string[];
}

/**
 * Month-grouped rolling planner ledger styled to match the History screen,
 * allowing tap-to-expand editing from today onward.
 */
export function RollingPlannerList({
  todayDate,
  currentYear,
  rollingDates,
  myPlanEntries,
  myRoutines,
  myWorkedOutSet,
  myPausedSet,
  drafts,
  onDraftChange,
  onClearDraft,
  onSavePlan,
  onResetDay,
  onSaveStatusChange,
  onLoadMoreDays,
  isSelectingRange = false,
  selectedRangeStart = null,
  selectedRangeEnd = null,
  onSelectRangeDate,
}: RollingPlannerListProps) {
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [prevSelectingRange, setPrevSelectingRange] = useState(isSelectingRange);

  if (isSelectingRange !== prevSelectingRange) {
    setPrevSelectingRange(isSelectingRange);
    if (isSelectingRange && expandedDate !== null) {
      setExpandedDate(null);
    }
  }

  const monthGroups: RollingMonthGroup[] = [];
  let currentGroup: RollingMonthGroup | null = null;

  for (const date of rollingDates) {
    const monthKey = date.slice(0, 7);
    if (!currentGroup || currentGroup.monthKey !== monthKey) {
      const [yStr, mStr] = monthKey.split('-');
      const yearNum = parseInt(yStr, 10);
      const monthNum = parseInt(mStr, 10);
      const monthTitle = new Date(Date.UTC(yearNum, monthNum - 1, 1))
        .toLocaleDateString('en-US', {
          timeZone: 'UTC',
          month: 'long',
          year: 'numeric',
        })
        .toUpperCase();

      currentGroup = {
        monthKey,
        monthTitle,
        plannedCount: 0,
        dates: [],
      };
      monthGroups.push(currentGroup);
    }

    const resolved = resolvePlanForDate(date, myPlanEntries, myRoutines);
    if (resolved.text) {
      currentGroup.plannedCount += 1;
    }
    currentGroup.dates.push(date);
  }

  const handleToggleDate = (date: string) => {
    if (date < todayDate) return;
    if (isSelectingRange) {
      onSelectRangeDate?.(date);
      return;
    }
    setExpandedDate((prev) => (prev === date ? null : date));
  };

  const lastDate = rollingDates[rollingDates.length - 1] ?? todayDate;

  return (
    <div className="planner-rolling-container" aria-label="My rolling workout plan">
      {monthGroups.map((group) => (
        <section
          key={group.monthKey}
          className="history-month-section"
          aria-label={group.monthTitle}
        >
          <div className="ledger-summary-header">
            <span className="ledger-summary-title">{group.monthTitle}</span>
            <span className="ledger-summary-sub">{group.plannedCount} planned</span>
          </div>

          <div className="history-ledger" role="list">
            {group.dates.map((date) => {
              const isPast = date < todayDate;
              const isBeforeYear = date < `${currentYear}-01-01`;
              const isToday = date === todayDate;
              const isExpanded = !isPast && !isSelectingRange && expandedDate === date;
              const isRangeStart =
                isSelectingRange && selectedRangeStart === date;
              const isRangeEnd =
                isSelectingRange && selectedRangeEnd === date;
              const isInRange =
                isSelectingRange &&
                selectedRangeStart !== null &&
                (selectedRangeEnd !== null
                  ? date >= selectedRangeStart && date <= selectedRangeEnd
                  : date === selectedRangeStart);
              const resolved = resolvePlanForDate(date, myPlanEntries, myRoutines);
              const isWorkedOut = !isBeforeYear && myWorkedOutSet.has(date);
              const isPaused = !isBeforeYear && !isWorkedOut && myPausedSet.has(date);
              const hasDraft = !isPast && drafts !== undefined && date in drafts;
              const draftText = hasDraft ? drafts[date] : undefined;
              const hasUnsavedDraft =
                draftText !== undefined && draftText !== (resolved.text ?? '');
              const collapsedPreviewText = hasUnsavedDraft
                ? draftText || 'Unsaved draft'
                : resolved.text;

              let dotClass = 'is-unlogged';
              if (isPast) {
                if (isWorkedOut) dotClass = 'is-logged';
                else if (isPaused) dotClass = 'is-paused';
              } else {
                if (resolved.text || isWorkedOut) dotClass = 'is-logged';
                else if (resolved.source === 'skip') dotClass = 'is-rest';
              }

              let sourceLabel = 'Empty';
              if (isPast) {
                if (isBeforeYear) sourceLabel = 'Prior year';
                else if (isWorkedOut) sourceLabel = 'Logged';
                else if (isPaused) sourceLabel = 'Paused';
                else if (resolved.source === 'skip') sourceLabel = 'Skipped';
                else if (resolved.text) sourceLabel = 'Planned';
              } else {
                if (resolved.source === 'routine') sourceLabel = 'Routine';
                else if (resolved.source === 'override') {
                  sourceLabel =
                    resolved.matchingRoutines.length > 0 ? 'Custom' : 'Planned';
                } else if (resolved.source === 'skip') sourceLabel = 'Skipped';
              }

              return (
                <div
                  key={date}
                  role="listitem"
                  className={`ledger-item-container${isExpanded ? ' is-expanded' : ''}${
                    isToday ? ' is-today-row' : ''
                  }${isPast ? ' is-past-row' : ''}${
                    isInRange ? ' is-range-selected' : ''
                  }${isRangeStart || isRangeEnd ? ' is-range-edge' : ''}`}
                >
                  <button
                    type="button"
                    className={`ledger-row ${isPast ? 'is-readonly' : 'is-interactive'}`}
                    disabled={isSelectingRange && isPast}
                    onClick={() => handleToggleDate(date)}
                    aria-expanded={!isPast && !isSelectingRange ? isExpanded : undefined}
                    aria-pressed={isSelectingRange && !isPast ? isInRange : undefined}
                    aria-label={`${formatDateShort(date)}: ${sourceLabel}${
                      resolved.text ? `, ${resolved.text}` : ''
                    }${isRangeStart ? ', start date' : ''}${isRangeEnd ? ', end date' : ''}`}
                  >
                    <div className="ledger-row-left">
                      <span className={`ledger-dot ${dotClass}`} aria-hidden="true" />
                      <span className="ledger-date">{formatDateShort(date)}</span>
                      {isToday && <span className="planner-today-tag">Today</span>}
                    </div>

                    <div className="ledger-row-right">
                      {isSelectingRange && isInRange && (
                        <span className="ledger-badge is-range-badge">
                          {isRangeStart && isRangeEnd
                            ? '1-day'
                            : isRangeStart
                              ? 'Start'
                              : isRangeEnd
                                ? 'End'
                                : 'In cycle'}
                        </span>
                      )}
                      {isPast ? (
                        <>
                          {isWorkedOut && (
                            <span className="ledger-badge is-logged">
                              <CheckIcon size={13} />
                              <span>Logged</span>
                            </span>
                          )}
                          {!isWorkedOut && isPaused && (
                            <span className="ledger-badge is-paused">PAUSED</span>
                          )}
                          {!isWorkedOut && !isPaused && resolved.source === 'skip' && (
                            <span className="ledger-badge is-rest">Skipped</span>
                          )}
                          {!isWorkedOut && !isPaused && resolved.source !== 'skip' && (
                            <span className="ledger-unlogged-dash">&mdash;</span>
                          )}
                        </>
                      ) : (
                        <div className="ledger-plan-badges">
                          {isToday && isWorkedOut && (
                            <span
                              className="planner-result-check"
                              title="Worked out today"
                              aria-label="Worked out today"
                            >
                              <CheckIcon size={11} />
                            </span>
                          )}
                          {resolved.source === 'routine' && (
                            <span className="ledger-badge is-routine">Routine</span>
                          )}
                          {resolved.source === 'override' &&
                            resolved.matchingRoutines.length > 0 && (
                              <span className="ledger-badge is-custom">Custom</span>
                            )}
                          {resolved.source === 'override' &&
                            resolved.matchingRoutines.length === 0 && (
                              <span className="ledger-badge is-planned">Planned</span>
                            )}
                          {resolved.source === 'skip' && (
                            <span className="ledger-badge is-rest">Skipped</span>
                          )}
                          {resolved.source === 'none' && !(isToday && isWorkedOut) && (
                            <span className="ledger-unlogged-dash">&mdash;</span>
                          )}
                        </div>
                      )}
                    </div>
                  </button>

                  {collapsedPreviewText && !isExpanded && (
                    <div
                      className={`ledger-row-plan${isPast ? '' : ' is-interactive'}`}
                      onClick={!isPast ? () => handleToggleDate(date) : undefined}
                    >
                      {collapsedPreviewText}
                    </div>
                  )}

                  {isExpanded && (
                    <PlanDayEditor
                      date={date}
                      resolved={resolved}
                      draft={draftText}
                      onDraftChange={
                        onDraftChange
                          ? (next) => onDraftChange(date, next)
                          : undefined
                      }
                      onClearDraft={
                        onClearDraft ? () => onClearDraft(date) : undefined
                      }
                      onSavePlan={onSavePlan}
                      onResetDay={onResetDay}
                      onSaveStatusChange={onSaveStatusChange}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <div className="planner-rolling-footer">
        <span className="planner-rolling-caption">
          Showing through {formatPlanMonthDay(lastDate)}
        </span>
        <button
          type="button"
          className="btn-secondary planner-load-more-btn"
          onClick={onLoadMoreDays}
        >
          Show next 30 days
        </button>
      </div>
    </div>
  );
}
