import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  GroupStatsRow,
  MemberPause,
  MemberWorkedOutDate,
  Plan,
} from '../data/types';
import { computeMemberYearAccounting } from '../lib/pauses';
import {
  computeCopyLastWeekUpdates,
  formatPlanMonthDay,
  getPlannerWeekDates,
  type PlannerWeekChoice,
} from '../lib/plans';
import { compareGroupMembers, computeStats } from '../lib/stats';
import { CheckIcon } from '../components/Icons';

type PlannerScope = 'mine' | 'everyone';

const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

interface PlannerScreenProps {
  todayDate: string;
  currentYear: number;
  signedInMemberId: string;
  statsRows: GroupStatsRow[];
  workedOutDates: MemberWorkedOutDate[];
  memberPauses: MemberPause[];
  plans: Plan[];
  onSavePlan: (date: string, text: string) => Promise<void>;
}

export function PlannerScreen({
  todayDate,
  currentYear,
  signedInMemberId,
  statsRows,
  workedOutDates,
  memberPauses,
  plans,
  onSavePlan,
}: PlannerScreenProps) {
  const [scope, setScope] = useState<PlannerScope>('mine');
  const [weekChoice, setWeekChoice] = useState<PlannerWeekChoice>('this');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isCopying, setIsCopying] = useState(false);

  const draftsRef = useRef(drafts);

  const savedByDate = new Map<string, string>();
  for (const plan of plans) {
    if (plan.memberId === signedInMemberId) {
      savedByDate.set(plan.date, plan.text);
    }
  }
  const savedByDateRef = useRef(savedByDate);

  const onSavePlanRef = useRef(onSavePlan);

  const dirtyDatesRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const flushDate = useCallback(async (date: string) => {
    const existingTimer = timersRef.current.get(date);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(date);
    }

    if (!dirtyDatesRef.current.has(date)) {
      return;
    }

    const draftVal = draftsRef.current[date];
    if (draftVal === undefined) {
      dirtyDatesRef.current.delete(date);
      return;
    }

    const cleanedDraft = draftVal.trim().slice(0, 200);
    const savedVal = (savedByDateRef.current.get(date) ?? '').trim();

    if (cleanedDraft === savedVal) {
      dirtyDatesRef.current.delete(date);
      setDrafts((prev) => {
        if (!(date in prev)) return prev;
        const next = { ...prev };
        delete next[date];
        return next;
      });
      return;
    }

    setSaveNotice('Saving...');
    try {
      await onSavePlanRef.current(date, cleanedDraft);
      // Only clear dirty flag if user has not typed something newer while saving
      if (draftsRef.current[date] === draftVal) {
        dirtyDatesRef.current.delete(date);
        setDrafts((prev) => {
          if (prev[date] !== draftVal) return prev;
          const next = { ...prev };
          delete next[date];
          return next;
        });
      }
      setSaveNotice('Saved');
    } catch {
      setSaveNotice('Save failed');
    }
  }, []);

  const flushAllPending = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      clearTimeout(timer);
    }
    timersRef.current.clear();

    const datesToFlush = Array.from(dirtyDatesRef.current);
    for (const date of datesToFlush) {
      void flushDate(date);
    }
  }, [flushDate]);

  const flushAllRef = useRef(flushAllPending);

  useEffect(() => {
    draftsRef.current = drafts;
    savedByDateRef.current = savedByDate;
    onSavePlanRef.current = onSavePlan;
    flushAllRef.current = flushAllPending;
  });

  // Flush pending edits when app goes to background or when user switches tabs (unmount)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAllRef.current();
      }
    };
    const handlePageHide = () => {
      flushAllRef.current();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      flushAllRef.current();
    };
  }, []);

  const handleScopeChange = (nextScope: PlannerScope) => {
    flushAllPending();
    setScope(nextScope);
  };

  const handleWeekChange = (nextWeek: PlannerWeekChoice) => {
    flushAllPending();
    setWeekChoice(nextWeek);
    setSaveNotice(null);
  };

  const weekDays = getPlannerWeekDates(todayDate, weekChoice);
  const editableDates = weekDays
    .filter((d) => d.date >= todayDate)
    .map((d) => d.date);

  const handleDraftChange = (date: string, nextValue: string) => {
    dirtyDatesRef.current.add(date);
    setDrafts((prev) => ({ ...prev, [date]: nextValue }));
    setSaveNotice(null);

    const existingTimer = timersRef.current.get(date);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const timer = setTimeout(() => {
      void flushDate(date);
    }, 800);
    timersRef.current.set(date, timer);
  };

  const handleCopyLastWeek = async () => {
    if (isCopying) return;
    flushAllPending();

    const prevWeekDays = getPlannerWeekDates(
      todayDate,
      weekChoice === 'this' ? 'prev' : 'this'
    );

    const currentMap = new Map<string, string>();
    for (const day of weekDays) {
      const val = day.date in drafts ? drafts[day.date] : (savedByDate.get(day.date) ?? '');
      currentMap.set(day.date, val);
    }

    const prevMap = new Map<string, string>();
    for (const day of prevWeekDays) {
      const val = day.date in drafts ? drafts[day.date] : (savedByDate.get(day.date) ?? '');
      prevMap.set(day.date, val);
    }

    const updates = computeCopyLastWeekUpdates({
      targetWeekDates: weekDays,
      previousWeekDates: prevWeekDays,
      todayDate,
      existingPlansByDate: currentMap,
      previousPlansByDate: prevMap,
    });

    if (updates.length === 0) {
      setSaveNotice('Nothing empty to copy');
      return;
    }

    setIsCopying(true);
    setSaveNotice('Saving...');
    try {
      await Promise.all(updates.map((u) => onSavePlan(u.date, u.text)));
      setSaveNotice('Saved');
    } catch {
      setSaveNotice('Save failed');
    } finally {
      setIsCopying(false);
    }
  };

  // Signed-in member's past-day workout and pause sets for quiet result indicators
  const myWorkedOutSet = new Set(
    workedOutDates
      .filter((d) => d.memberId === signedInMemberId)
      .map((d) => d.logDate)
  );
  const myAccounting = computeMemberYearAccounting({
    year: currentYear,
    memberId: signedInMemberId,
    memberToday: todayDate,
    todayStatus: null,
    workedOutDates: myWorkedOutSet,
    memberPauses,
  });
  const myPausedSet = new Set(myAccounting.rawPausedDates);

  // Build Everyone view member cards in exact group-overview order
  const workedOutByMember = new Map<string, Set<string>>();
  for (const item of workedOutDates) {
    let set = workedOutByMember.get(item.memberId);
    if (!set) {
      set = new Set<string>();
      workedOutByMember.set(item.memberId, set);
    }
    set.add(item.logDate);
  }

  const plansByMember = new Map<string, Map<string, string>>();
  for (const plan of plans) {
    let map = plansByMember.get(plan.memberId);
    if (!map) {
      map = new Map<string, string>();
      plansByMember.set(plan.memberId, map);
    }
    map.set(plan.date, plan.text);
  }

  const orderedMembers = statsRows
    .map((row) => {
      const accounting = computeMemberYearAccounting({
        year: currentYear,
        memberId: row.memberId,
        memberToday: row.memberToday,
        todayStatus: row.todayStatus,
        workedOutDates: workedOutByMember.get(row.memberId) ?? [],
        memberPauses,
      });
      return {
        row,
        stats: computeStats(currentYear, row, accounting),
      };
    })
    .sort((a, b) => compareGroupMembers(a, b, signedInMemberId));

  return (
    <div className="screen-content">
      <div className="planner-header">
        <h1 className="planner-title">Planner</h1>
        {scope === 'mine' && saveNotice && (
          <span className="planner-save-status" role="status" aria-live="polite">
            {saveNotice}
          </span>
        )}
      </div>

      <div className="planner-controls">
        <div className="segmented-control" role="group" aria-label="Plan visibility">
          <button
            type="button"
            className={`segmented-btn ${scope === 'mine' ? 'active' : ''}`}
            onClick={() => handleScopeChange('mine')}
          >
            Mine
          </button>
          <button
            type="button"
            className={`segmented-btn ${scope === 'everyone' ? 'active' : ''}`}
            onClick={() => handleScopeChange('everyone')}
          >
            Everyone
          </button>
        </div>

        <div className="segmented-control" role="group" aria-label="Week selection">
          <button
            type="button"
            className={`segmented-btn ${weekChoice === 'this' ? 'active' : ''}`}
            onClick={() => handleWeekChange('this')}
          >
            This week
          </button>
          <button
            type="button"
            className={`segmented-btn ${weekChoice === 'next' ? 'active' : ''}`}
            onClick={() => handleWeekChange('next')}
          >
            Next week
          </button>
        </div>
      </div>

      {scope === 'mine' ? (
        <>
          <div className="planner-mine-list" role="list" aria-label="My weekly plan">
            {weekDays.map((day) => {
              const isEditable = day.date >= todayDate;
              const isToday = day.date === todayDate;
              const editIdx = editableDates.indexOf(day.date);
              const isLastEditable = editIdx === editableDates.length - 1;
              const savedText = savedByDate.get(day.date) ?? '';
              const value = day.date in drafts ? drafts[day.date] : savedText;

              const isWorkedOut = myWorkedOutSet.has(day.date);
              const isPaused = !isWorkedOut && myPausedSet.has(day.date);

              return (
                <div
                  key={day.date}
                  role="listitem"
                  className={`planner-row ${isToday ? 'is-today' : ''} ${
                    !isEditable ? 'is-past' : ''
                  }`}
                >
                  <div className="planner-day-col">
                    <span className="planner-day-name">{day.dayName}</span>
                    <span className="planner-day-date">
                      <span>{formatPlanMonthDay(day.date)}</span>
                      {isToday && <span className="planner-today-tag">Today</span>}
                    </span>
                  </div>

                  {isEditable ? (
                    <div className="planner-input-col">
                      <label htmlFor={`plan-input-${day.date}`} className="sr-only">
                        Plan for {day.dayName}, {formatPlanMonthDay(day.date)}
                      </label>
                      <input
                        ref={(el) => {
                          inputRefs.current[day.date] = el;
                        }}
                        id={`plan-input-${day.date}`}
                        type="text"
                        className="planner-input"
                        placeholder="What's the plan?"
                        maxLength={200}
                        enterKeyHint={isLastEditable ? 'done' : 'next'}
                        value={value}
                        onChange={(e) => handleDraftChange(day.date, e.target.value)}
                        onBlur={() => {
                          void flushDate(day.date);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const nextDate = editableDates[editIdx + 1];
                            if (nextDate) {
                              inputRefs.current[nextDate]?.focus();
                            } else {
                              e.currentTarget.blur();
                            }
                          }
                        }}
                      />
                    </div>
                  ) : (
                    <div className="planner-readonly-col">
                      <span className="planner-readonly-text">
                        {savedText || ''}
                      </span>
                      {isWorkedOut ? (
                        <span
                          className="planner-result-check"
                          title="Worked out"
                          aria-label="Worked out"
                        >
                          <CheckIcon size={11} />
                        </span>
                      ) : isPaused ? (
                        <span
                          className="stats-week-slot"
                          title="Paused"
                          aria-label="Paused"
                        >
                          <span className="stats-week-dot is-paused" aria-hidden="true" />
                        </span>
                      ) : (
                        <span
                          className="stats-week-slot"
                          title="No workout"
                          aria-label="No workout"
                        >
                          <span className="stats-week-dot is-open" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="planner-copy-row">
            <button
              type="button"
              className="btn-secondary planner-copy-btn"
              onClick={handleCopyLastWeek}
              disabled={isCopying}
            >
              {isCopying ? 'Copying...' : 'Copy last week'}
            </button>
          </div>
        </>
      ) : (
        <div className="planner-everyone-list" role="region" aria-label="Group weekly plans">
          {orderedMembers.map(({ row }) => {
            const isSelf = row.memberId === signedInMemberId;
            const memberPlans = plansByMember.get(row.memberId);
            const hasAnyPlan = weekDays.some((day) => {
              const txt =
                isSelf && day.date in drafts
                  ? drafts[day.date]
                  : (memberPlans?.get(day.date) ?? '');
              return txt.trim().length > 0;
            });

            return (
              <section key={row.memberId} className={`planner-member-card ${isSelf ? 'is-self' : ''}`}>
                <div className="planner-member-header">
                  <span className="stats-name">{row.name}</span>
                  {isSelf && <span className="stats-you-badge">YOU</span>}
                </div>

                {!hasAnyPlan ? (
                  <p className="planner-empty-note">No plans yet</p>
                ) : (
                  <ul className="planner-member-days">
                    {weekDays.map((day, idx) => {
                      const planText =
                        isSelf && day.date in drafts
                          ? drafts[day.date].trim()
                          : (memberPlans?.get(day.date) ?? '');
                      return (
                        <li key={day.date} className="planner-member-day-line">
                          <span className="planner-abbr">{SHORT_DAY_NAMES[idx]}</span>
                          <span className="planner-member-plan-text">{planText}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
