import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type {
  GroupStatsRow,
  MemberPause,
  MemberWorkedOutDate,
  Plan,
  PlanRoutine,
  PlanRoutineInput,
} from '../data/types';
import { getDateRangeAscending } from '../lib/dates';
import { computeMemberYearAccounting } from '../lib/pauses';
import {
  DEFAULT_ROLLING_FORWARD_DAYS,
  MAX_CYCLE_DAYS,
  ROLLING_LOAD_STEP_DAYS,
  ROLLING_PAST_DAYS,
  computeCopyLastWeekUpdates,
  computePlanSaveAction,
  diffDatesDays,
  formatPlanMonthDay,
  formatPlannerWeekHeading,
  formatRoutineSourceCaption,
  getPlannerFetchRange,
  getPlannerWeekDatesByOffset,
  getRollingPlannerDates,
  getRollingPlannerFetchRange,
  isRoutineActive,
  readPlannerViewMode,
  resolvePlanForDate,
  savePlannerViewMode,
  type PlannerViewMode,
} from '../lib/plans';
import { compareGroupMembers, computeStats } from '../lib/stats';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '../components/Icons';
import {
  IntervalAsRoutineModal,
  RoutinesModal,
  WeekAsRoutineModal,
} from '../components/PlannerModals';
import { RollingPlannerList } from '../components/RollingPlannerList';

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
  planRoutines: PlanRoutine[];
  onSavePlan: (date: string, text: string, isSkip?: boolean) => Promise<void>;
  onEnsurePlanRange: (startDate: string, endDate: string) => Promise<void>;
  onSaveRoutine: (routine: PlanRoutineInput) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onSetRoutineActive: (routineId: string, isActive: boolean) => Promise<void>;
  onReplaceMemberRoutines: (
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates: string[]
  ) => Promise<void>;
  drafts?: Record<string, string>;
  onDraftsChange?: Dispatch<SetStateAction<Record<string, string>>>;
}

export function PlannerScreen({
  todayDate,
  currentYear,
  signedInMemberId,
  statsRows,
  workedOutDates,
  memberPauses,
  plans,
  planRoutines,
  onSavePlan,
  onEnsurePlanRange,
  onSaveRoutine,
  onDeleteRoutine,
  onSetRoutineActive,
  onReplaceMemberRoutines,
  drafts: draftsProp,
  onDraftsChange,
}: PlannerScreenProps) {
  const [scope, setScope] = useState<PlannerScope>('mine');
  const [viewMode, setViewMode] = useState<PlannerViewMode>(() => readPlannerViewMode());
  const [isModeMenuOpen, setIsModeMenuOpen] = useState(false);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [rollingForwardDays, setRollingForwardDays] = useState<number>(
    DEFAULT_ROLLING_FORWARD_DAYS
  );
  const [showPastDays, setShowPastDays] = useState<boolean>(false);
  const [localDrafts, setLocalDrafts] = useState<Record<string, string>>({});
  const drafts = draftsProp ?? localDrafts;
  const setDrafts = onDraftsChange ?? setLocalDrafts;
  const [saveNotice, setSaveNotice] = useState<string | null>(() =>
    Object.keys(drafts).length > 0 && readPlannerViewMode() === 'week'
      ? 'Unsaved draft'
      : null
  );
  const [isCopying, setIsCopying] = useState(false);
  const [showRoutinesModal, setShowRoutinesModal] = useState(false);
  const [showWeekRoutineModal, setShowWeekRoutineModal] = useState(false);
  const [isSelectingInterval, setIsSelectingInterval] = useState(false);
  const [intervalStart, setIntervalStart] = useState<string | null>(null);
  const [intervalEnd, setIntervalEnd] = useState<string | null>(null);
  const [intervalSelectionError, setIntervalSelectionError] = useState<string | null>(null);
  const [showIntervalRoutineModal, setShowIntervalRoutineModal] = useState(false);
  const [savingDates, setSavingDates] = useState<Set<string>>(() => new Set());

  const draftsRef = useRef(drafts);
  const setDraftsRef = useRef(setDrafts);

  const myPlanEntries = new Map<string, Plan>();
  for (const plan of plans) {
    if (plan.memberId === signedInMemberId) {
      myPlanEntries.set(plan.date, plan);
    }
  }
  const myPlanEntriesRef = useRef(myPlanEntries);

  const myRoutines = planRoutines.filter((r) => r.memberId === signedInMemberId);
  const activeRoutines = myRoutines.filter((r) => isRoutineActive(r, todayDate));
  const visibleRoutines = myRoutines
    .filter((r) => !r.isDeleted)
    .sort((a, b) => {
      const aActive = isRoutineActive(a, todayDate) ? 0 : 1;
      const bActive = isRoutineActive(b, todayDate) ? 0 : 1;
      return aActive - bActive;
    });
  const myRoutinesRef = useRef(myRoutines);

  const onSavePlanRef = useRef(onSavePlan);

  const dirtyDatesRef = useRef<Set<string>>(new Set(Object.keys(drafts)));
  const savingDatesRef = useRef<Set<string>>(new Set());
  const reFlushDatesRef = useRef<Set<string>>(new Set());
  const inFlightSavePromisesRef = useRef<Map<string, Promise<void>>>(new Map());
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const modeDropdownRef = useRef<HTMLDivElement | null>(null);

  // Load adjacent/distant weeks lazily whenever user navigates past the initial window
  useEffect(() => {
    const { startDate, endDate } = getPlannerFetchRange(todayDate, weekOffset);
    void onEnsurePlanRange(startDate, endDate);
  }, [todayDate, weekOffset, onEnsurePlanRange]);

  // Ensure plans are loaded across the rolling horizon when Rolling mode is active
  useEffect(() => {
    if (scope !== 'mine' || viewMode !== 'rolling') return;
    const { startDate, endDate } = getRollingPlannerFetchRange(
      todayDate,
      rollingForwardDays,
      showPastDays ? ROLLING_PAST_DAYS : 0
    );
    void onEnsurePlanRange(startDate, endDate);
  }, [
    scope,
    viewMode,
    todayDate,
    rollingForwardDays,
    showPastDays,
    onEnsurePlanRange,
  ]);

  const flushDate = useCallback(async (date: string) => {
    const existingTimer = timersRef.current.get(date);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(date);
    }

    if (!dirtyDatesRef.current.has(date)) {
      return;
    }

    if (savingDatesRef.current.has(date)) {
      reFlushDatesRef.current.add(date);
      const existingPromise = inFlightSavePromisesRef.current.get(date);
      if (existingPromise) {
        await existingPromise;
      }
      return;
    }

    savingDatesRef.current.add(date);
    setSavingDates(new Set(savingDatesRef.current));

    const saveTask = (async () => {
      try {
        while (dirtyDatesRef.current.has(date)) {
          reFlushDatesRef.current.delete(date);

          const draftVal = draftsRef.current[date];
          if (draftVal === undefined) {
            dirtyDatesRef.current.delete(date);
            break;
          }

          const resolved = resolvePlanForDate(
            date,
            myPlanEntriesRef.current,
            myRoutinesRef.current
          );

          const action = computePlanSaveAction(draftVal, resolved);
          if (action.kind === 'noop') {
            if (draftsRef.current[date] === draftVal) {
              dirtyDatesRef.current.delete(date);
              setDraftsRef.current((prev) => {
                if (prev[date] !== draftVal) return prev;
                const next = { ...prev };
                delete next[date];
                return next;
              });
            }
            break;
          }

          setSaveNotice('Saving...');
          try {
            await onSavePlanRef.current(date, action.text, action.isSkip);
            if (draftsRef.current[date] === draftVal) {
              dirtyDatesRef.current.delete(date);
              setDraftsRef.current((prev) => {
                if (prev[date] !== draftVal) return prev;
                const next = { ...prev };
                delete next[date];
                return next;
              });
            }
            setSaveNotice(reFlushDatesRef.current.has(date) ? 'Saving...' : 'Saved');
          } catch {
            setSaveNotice('Save failed');
            break;
          }

          if (!reFlushDatesRef.current.has(date)) {
            break;
          }
        }
      } finally {
        reFlushDatesRef.current.delete(date);
        savingDatesRef.current.delete(date);
        setSavingDates(new Set(savingDatesRef.current));
      }
    })();

    inFlightSavePromisesRef.current.set(date, saveTask);
    try {
      await saveTask;
    } finally {
      if (inFlightSavePromisesRef.current.get(date) === saveTask) {
        inFlightSavePromisesRef.current.delete(date);
      }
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
    setDraftsRef.current = setDrafts;
    myPlanEntriesRef.current = myPlanEntries;
    myRoutinesRef.current = myRoutines;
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

  useEffect(() => {
    if (!isModeMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        modeDropdownRef.current &&
        !modeDropdownRef.current.contains(event.target as Node)
      ) {
        setIsModeMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsModeMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModeMenuOpen]);

  const resetIntervalSelection = () => {
    setIsSelectingInterval(false);
    setIntervalStart(null);
    setIntervalEnd(null);
    setIntervalSelectionError(null);
    setShowIntervalRoutineModal(false);
  };

  const handleScopeChange = (nextScope: PlannerScope) => {
    flushAllPending();
    resetIntervalSelection();
    setIsModeMenuOpen(false);
    setScope(nextScope);
  };

  const handleViewModeChange = (nextMode: PlannerViewMode) => {
    setIsModeMenuOpen(false);
    if (nextMode === viewMode) return;
    flushAllPending();
    resetIntervalSelection();
    setViewMode(nextMode);
    savePlannerViewMode(nextMode);
    setSaveNotice(null);
  };

  const handleStepWeek = (nextOffset: number) => {
    flushAllPending();
    setWeekOffset(nextOffset);
    setSaveNotice(null);
  };

  const rollingDates =
    scope === 'mine' && viewMode === 'rolling'
      ? getRollingPlannerDates(
          todayDate,
          rollingForwardDays,
          showPastDays ? ROLLING_PAST_DAYS : 0
        )
      : [];

  const weekDays = getPlannerWeekDatesByOffset(todayDate, weekOffset);
  const weekHeading = formatPlannerWeekHeading(weekDays, weekOffset, todayDate);
  const editableDates = weekDays
    .filter((d) => d.date >= todayDate)
    .map((d) => d.date);

  const resolvedWeekTexts = new Map<string, string>();
  const manualWeekTexts = new Map<string, string>();
  for (const day of weekDays) {
    const resolved = resolvePlanForDate(day.date, myPlanEntries, myRoutines);
    const val = day.date in drafts ? drafts[day.date] : (resolved.text ?? '');
    const trimmed = val.trim();
    if (trimmed) {
      resolvedWeekTexts.set(day.date, trimmed);
      if (day.date in drafts || resolved.source !== 'routine') {
        manualWeekTexts.set(day.date, trimmed);
      }
    }
  }

  const intervalDates =
    intervalStart && intervalEnd && intervalEnd >= intervalStart
      ? getDateRangeAscending(intervalStart, intervalEnd)
      : [];
  const resolvedIntervalTexts = new Map<string, string>();
  for (const dateStr of intervalDates) {
    const resolved = resolvePlanForDate(dateStr, myPlanEntries, myRoutines);
    const val = dateStr in drafts ? drafts[dateStr] : (resolved.text ?? '');
    const trimmed = val.trim();
    if (trimmed) {
      resolvedIntervalTexts.set(dateStr, trimmed);
    }
  }

  const handleSelectIntervalDate = (date: string) => {
    if (date < todayDate) return;
    setIntervalSelectionError(null);
    if (!intervalStart || date < intervalStart) {
      setIntervalStart(date);
      setIntervalEnd(null);
      return;
    }
    const spanDays = diffDatesDays(intervalStart, date) + 1;
    if (spanDays > MAX_CYCLE_DAYS) {
      setIntervalSelectionError(
        `Please pick an interval of ${MAX_CYCLE_DAYS} days or fewer.`
      );
      return;
    }
    setIntervalEnd(date);
    setShowIntervalRoutineModal(true);
  };

  const handleRollingDraftChange = (date: string, nextValue: string) => {
    setDrafts((prev) => ({ ...prev, [date]: nextValue }));
  };

  const handleClearDraft = (date: string) => {
    const existingTimer = timersRef.current.get(date);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(date);
    }
    reFlushDatesRef.current.delete(date);
    dirtyDatesRef.current.delete(date);
    setDrafts((prev) => {
      if (!(date in prev)) return prev;
      const next = { ...prev };
      delete next[date];
      return next;
    });
  };

  const handleConfirmWeekRoutine = async (
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates: string[]
  ) => {
    const pendingWaits: Promise<void>[] = [];
    for (const date of redundantDates) {
      const timer = timersRef.current.get(date);
      if (timer) {
        clearTimeout(timer);
        timersRef.current.delete(date);
      }
      reFlushDatesRef.current.delete(date);
      const activeSave = inFlightSavePromisesRef.current.get(date);
      if (activeSave) {
        pendingWaits.push(activeSave);
      }
    }
    if (pendingWaits.length > 0) {
      await Promise.allSettled(pendingWaits);
    }

    await onReplaceMemberRoutines(routines, replaceExisting, redundantDates);

    if (redundantDates.length > 0) {
      for (const date of redundantDates) {
        dirtyDatesRef.current.delete(date);
        reFlushDatesRef.current.delete(date);
      }
      setDrafts((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const date of redundantDates) {
          if (date in next) {
            delete next[date];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  };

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

  const handleResetDay = async (date: string) => {
    if (savingDatesRef.current.has(date)) return;
    const existingTimer = timersRef.current.get(date);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(date);
    }
    reFlushDatesRef.current.delete(date);
    dirtyDatesRef.current.delete(date);
    setDrafts((prev) => {
      if (!(date in prev)) return prev;
      const next = { ...prev };
      delete next[date];
      return next;
    });

    savingDatesRef.current.add(date);
    setSavingDates(new Set(savingDatesRef.current));
    setSaveNotice('Saving...');
    try {
      await onSavePlan(date, '', false);
      setSaveNotice('Saved');
    } catch {
      setSaveNotice('Save failed');
    } finally {
      savingDatesRef.current.delete(date);
      setSavingDates(new Set(savingDatesRef.current));
    }
  };

  const handleCopyLastWeek = async () => {
    if (isCopying) return;
    flushAllPending();

    const prevWeekDays = getPlannerWeekDatesByOffset(todayDate, weekOffset - 1);

    const currentMap = new Map<string, string>();
    for (const day of weekDays) {
      const resolved = resolvePlanForDate(day.date, myPlanEntries, myRoutines);
      const val = day.date in drafts ? drafts[day.date] : (resolved.text ?? '');
      currentMap.set(day.date, val);
    }

    const prevMap = new Map<string, string>();
    for (const day of prevWeekDays) {
      const resolved = resolvePlanForDate(day.date, myPlanEntries, myRoutines);
      const val = day.date in drafts ? drafts[day.date] : (resolved.text ?? '');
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
      const results = await Promise.allSettled(
        updates.map((u) => onSavePlan(u.date, u.text, false))
      );
      const failCount = results.filter((r) => r.status === 'rejected').length;
      if (failCount === 0) {
        setSaveNotice('Saved');
      } else if (failCount < updates.length) {
        setSaveNotice('Partial save — tap Copy again');
      } else {
        setSaveNotice('Save failed');
      }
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

  const plansByMember = new Map<string, Map<string, Plan>>();
  for (const plan of plans) {
    let map = plansByMember.get(plan.memberId);
    if (!map) {
      map = new Map<string, Plan>();
      plansByMember.set(plan.memberId, map);
    }
    map.set(plan.date, plan);
  }

  const routinesByMember = new Map<string, PlanRoutine[]>();
  for (const routine of planRoutines) {
    let list = routinesByMember.get(routine.memberId);
    if (!list) {
      list = [];
      routinesByMember.set(routine.memberId, list);
    }
    list.push(routine);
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
    <div className="screen-content planner-screen">
      <div className="planner-header">
        <div className="planner-header-left">
          <h1 className="planner-title">Planner</h1>
          {scope === 'mine' && saveNotice && (
            <span className="planner-save-status" role="status" aria-live="polite">
              {saveNotice}
            </span>
          )}
        </div>

        {scope === 'mine' && (
          <div className="planner-mode-dropdown" ref={modeDropdownRef}>
            <button
              type="button"
              className={`planner-mode-trigger${isModeMenuOpen ? ' is-open' : ''}`}
              onClick={() => setIsModeMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={isModeMenuOpen}
              aria-label={`Planner view: ${
                viewMode === 'week' ? 'Week' : 'Rolling'
              }. Change view`}
            >
              <span>{viewMode === 'week' ? 'Week' : 'Rolling'}</span>
              <ChevronDownIcon size={14} className="planner-mode-chevron" />
            </button>

            {isModeMenuOpen && (
              <div
                className="planner-mode-popover"
                role="menu"
                aria-label="Planner view options"
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === 'week'}
                  className={`planner-mode-option${
                    viewMode === 'week' ? ' is-selected' : ''
                  }`}
                  onClick={() => handleViewModeChange('week')}
                >
                  <span className="planner-mode-option-text">
                    <span className="planner-mode-option-title">Weekly</span>
                    <span className="planner-mode-option-desc">
                      Fixed Sunday–Saturday grid
                    </span>
                  </span>
                  {viewMode === 'week' && (
                    <CheckIcon size={15} className="planner-mode-check" />
                  )}
                </button>

                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={viewMode === 'rolling'}
                  className={`planner-mode-option${
                    viewMode === 'rolling' ? ' is-selected' : ''
                  }`}
                  onClick={() => handleViewModeChange('rolling')}
                >
                  <span className="planner-mode-option-text">
                    <span className="planner-mode-option-title">Rolling</span>
                    <span className="planner-mode-option-desc">
                      Upcoming days starting today
                    </span>
                  </span>
                  {viewMode === 'rolling' && (
                    <CheckIcon size={15} className="planner-mode-check" />
                  )}
                </button>
              </div>
            )}
          </div>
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

        {scope === 'mine' && viewMode === 'rolling' ? (
          <div className="planner-rolling-toolbar">
            <button
              type="button"
              className="btn-secondary planner-action-btn"
              onClick={() => {
                flushAllPending();
                resetIntervalSelection();
                setShowRoutinesModal(true);
              }}
            >
              {activeRoutines.length > 0 ? `Routines (${activeRoutines.length})` : 'Routines'}
            </button>

            <button
              type="button"
              className={`btn-secondary planner-action-btn${
                isSelectingInterval ? ' is-active-selection' : ''
              }`}
              onClick={() => {
                flushAllPending();
                if (isSelectingInterval) {
                  resetIntervalSelection();
                } else {
                  setIntervalStart(null);
                  setIntervalEnd(null);
                  setIntervalSelectionError(null);
                  setIsSelectingInterval(true);
                }
              }}
            >
              {isSelectingInterval ? 'Cancel selection' : 'Select routine dates'}
            </button>

            <button
              type="button"
              className={`filter-pill-btn ${showPastDays ? 'is-active' : ''}`}
              onClick={() => setShowPastDays((prev) => !prev)}
              aria-pressed={showPastDays}
            >
              <span>Past {ROLLING_PAST_DAYS} days</span>
            </button>
          </div>
        ) : (
          <div className="planner-week-nav" aria-label="Week navigation">
            <button
              type="button"
              className="planner-week-arrow"
              aria-label="Previous week"
              onClick={() => handleStepWeek(weekOffset - 1)}
            >
              <ChevronLeftIcon size={18} />
            </button>

            <div className="planner-week-center">
              <span className="planner-week-title">{weekHeading.title}</span>
              <span className="planner-week-range">{weekHeading.range}</span>
            </div>

            {weekOffset !== 0 && (
              <button
                type="button"
                className="planner-today-jump"
                onClick={() => handleStepWeek(0)}
              >
                Today
              </button>
            )}

            <button
              type="button"
              className="planner-week-arrow"
              aria-label="Next week"
              onClick={() => handleStepWeek(weekOffset + 1)}
            >
              <ChevronRightIcon size={18} />
            </button>
          </div>
        )}
      </div>

      {scope === 'mine' && viewMode === 'rolling' && isSelectingInterval && (
        <div className="planner-range-banner" role="status" aria-live="polite">
          <div className="planner-range-banner-text">
            {!intervalStart ? (
              <span>Tap a start date (today or later) to begin your repeating routine.</span>
            ) : (
              <span>
                Start: <strong>{formatPlanMonthDay(intervalStart)}</strong> — tap an end date
                (same day for daily, or pick an earlier date to restart).
              </span>
            )}
            {intervalSelectionError && (
              <span className="planner-range-error">{intervalSelectionError}</span>
            )}
          </div>
          {intervalStart && (
            <button
              type="button"
              className="btn-text-link"
              onClick={() => {
                setIntervalStart(null);
                setIntervalEnd(null);
                setIntervalSelectionError(null);
              }}
            >
              Reset
            </button>
          )}
        </div>
      )}

      {scope === 'mine' && viewMode === 'rolling' ? (
        <RollingPlannerList
          todayDate={todayDate}
          currentYear={currentYear}
          rollingDates={rollingDates}
          myPlanEntries={myPlanEntries}
          myRoutines={myRoutines}
          myWorkedOutSet={myWorkedOutSet}
          myPausedSet={myPausedSet}
          drafts={drafts}
          isSelectingRange={isSelectingInterval}
          selectedRangeStart={intervalStart}
          selectedRangeEnd={intervalEnd}
          onSelectRangeDate={handleSelectIntervalDate}
          onDraftChange={handleRollingDraftChange}
          onClearDraft={handleClearDraft}
          onSavePlan={onSavePlan}
          onResetDay={handleResetDay}
          onSaveStatusChange={setSaveNotice}
          onLoadMoreDays={() =>
            setRollingForwardDays((prev) => prev + ROLLING_LOAD_STEP_DAYS)
          }
        />
      ) : scope === 'mine' ? (
        <>
          <div className="planner-mine-list" role="list" aria-label="My weekly plan">
            {weekDays.map((day) => {
              const isEditable = day.date >= todayDate;
              const isToday = day.date === todayDate;
              const editIdx = editableDates.indexOf(day.date);
              const isLastEditable = editIdx === editableDates.length - 1;

              const resolved = resolvePlanForDate(day.date, myPlanEntries, myRoutines);
              const value =
                day.date in drafts ? drafts[day.date] : (resolved.text ?? '');

              const isWorkedOut = myWorkedOutSet.has(day.date);
              const isPaused = !isWorkedOut && myPausedSet.has(day.date);
              const isBeforeYear = day.date < `${currentYear}-01-01`;

              const routineCaption =
                resolved.source === 'routine'
                  ? formatRoutineSourceCaption(resolved.matchingRoutines)
                  : null;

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
                        placeholder={
                          resolved.source === 'skip'
                            ? 'Skipped today'
                            : "What's the plan?"
                        }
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
                      {resolved.matchingRoutines.length > 0 && (
                        <div className="planner-input-sub">
                          {resolved.source === 'routine' && routineCaption && (
                            <span className="planner-source-note">{routineCaption}</span>
                          )}
                          {resolved.source === 'override' && (
                            <>
                              <span className="planner-source-note">This day only</span>
                              <button
                                type="button"
                                className="planner-reset-btn"
                                disabled={savingDates.has(day.date)}
                                onClick={() => {
                                  void handleResetDay(day.date);
                                }}
                              >
                                Reset
                              </button>
                            </>
                          )}
                          {resolved.source === 'skip' && (
                            <>
                              <span className="planner-source-note">Skipped</span>
                              <button
                                type="button"
                                className="planner-reset-btn"
                                disabled={savingDates.has(day.date)}
                                onClick={() => {
                                  void handleResetDay(day.date);
                                }}
                              >
                                Restore
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="planner-readonly-col">
                      <span className="planner-readonly-text">
                        {resolved.text ?? ''}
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
                      ) : isBeforeYear ? (
                        <span
                          className="stats-week-slot"
                          title="Prior year"
                          aria-label="Prior year"
                        >
                          <span className="stats-week-dot is-open" aria-hidden="true" />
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

          <div className="planner-actions-bar">
            <div className="planner-actions-group">
              <button
                type="button"
                className="btn-secondary planner-action-btn"
                onClick={() => {
                  flushAllPending();
                  setShowRoutinesModal(true);
                }}
              >
                {activeRoutines.length > 0 ? `Routines (${activeRoutines.length})` : 'Routines'}
              </button>
              <button
                type="button"
                className="btn-secondary planner-action-btn"
                disabled={resolvedWeekTexts.size === 0}
                onClick={() => {
                  flushAllPending();
                  setShowWeekRoutineModal(true);
                }}
              >
                Use week as routine
              </button>
            </div>

            {editableDates.length > 0 && (
              <button
                type="button"
                className="btn-secondary planner-copy-btn"
                onClick={() => {
                  void handleCopyLastWeek();
                }}
                disabled={isCopying}
              >
                {isCopying ? 'Copying...' : 'Copy last week'}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="planner-everyone-list" aria-label="Everyone's weekly plans">
          {orderedMembers.map(({ row }) => {
            const memberPlans = plansByMember.get(row.memberId) ?? new Map<string, Plan>();
            const memberRoutines = routinesByMember.get(row.memberId) ?? [];
            const isSignedIn = row.memberId === signedInMemberId;

            const plannedLines = weekDays
              .map((day, idx) => {
                const resolved = resolvePlanForDate(
                  day.date,
                  memberPlans,
                  memberRoutines
                );
                return {
                  date: day.date,
                  shortDay: SHORT_DAY_NAMES[idx],
                  text: resolved.text ?? '',
                };
              })
              .filter((item) => item.text.length > 0);

            return (
              <div
                key={row.memberId}
                className={`planner-member-card ${isSignedIn ? 'is-self' : ''}`}
              >
                <div className="planner-member-header">
                  <span className="planner-member-name">
                    {row.name}
                    {isSignedIn ? ' (You)' : ''}
                  </span>
                </div>

                {plannedLines.length === 0 ? (
                  <p className="planner-empty-note">No plans yet</p>
                ) : (
                  <ul className="planner-member-days">
                    {plannedLines.map((line) => (
                      <li key={line.date} className="planner-member-day-line">
                        <span className="planner-abbr">{line.shortDay}</span>
                        <span className="planner-member-plan-text">{line.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showRoutinesModal && (
        <RoutinesModal
          routines={visibleRoutines}
          todayDate={todayDate}
          viewedWeekDays={weekDays}
          weekOffset={weekOffset}
          onSaveRoutine={onSaveRoutine}
          onDeleteRoutine={onDeleteRoutine}
          onSetRoutineActive={onSetRoutineActive}
          onClose={() => setShowRoutinesModal(false)}
        />
      )}

      {showWeekRoutineModal && (
        <WeekAsRoutineModal
          weekDays={weekDays}
          resolvedTextByDate={resolvedWeekTexts}
          manualTextByDate={manualWeekTexts}
          todayDate={todayDate}
          weekOffset={weekOffset}
          existingRoutineCount={activeRoutines.length}
          onConfirm={handleConfirmWeekRoutine}
          onClose={() => setShowWeekRoutineModal(false)}
        />
      )}

      {showIntervalRoutineModal && intervalDates.length > 0 && (
        <IntervalAsRoutineModal
          dates={intervalDates}
          resolvedTextByDate={resolvedIntervalTexts}
          todayDate={todayDate}
          existingRoutineCount={activeRoutines.length}
          onConfirm={async (routines, replaceExisting, redundantDates) => {
            await handleConfirmWeekRoutine(routines, replaceExisting, redundantDates);
            resetIntervalSelection();
          }}
          onClose={() => {
            setShowIntervalRoutineModal(false);
            setIntervalEnd(null);
          }}
        />
      )}
    </div>
  );
}
