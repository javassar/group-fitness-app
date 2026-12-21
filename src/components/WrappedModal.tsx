import { useEffect, useRef, useState } from 'react';
import type { Goal, GoalType, WrappedNoteStatus } from '../data/types';
import { daysInYear } from '../lib/dates';
import {
  computeWorkoutsTarget,
  describeGoal,
  validateGoalInput,
} from '../lib/goals';
import {
  formatMonthDay,
  type MemberWrappedSummary,
  type WrappedGoalSummary,
  type YearDotCell,
} from '../lib/wrapped';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CrownIcon,
  LockIcon,
  MailSealIcon,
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
  onSkipNextYearGoal?: () => void;
  onSaveWrappedNote: (note: string | null) => Promise<boolean>;
  onClose: () => void;
}

type SlideId =
  | 'cover'
  | 'phase_personal'
  | 'totals'
  | 'rhythm'
  | 'personality'
  | 'goal'
  | 'dots'
  | 'phase_group'
  | 'group'
  | 'bestie'
  | 'awards'
  | 'phase_ahead'
  | 'next_goal'
  | 'note'
  | 'recap';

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

const ABBREV_MAP: Record<string, string> = {
  January: 'Jan',
  February: 'Feb',
  March: 'Mar',
  April: 'Apr',
  May: 'May',
  June: 'Jun',
  July: 'Jul',
  August: 'Aug',
  September: 'Sep',
  October: 'Oct',
  November: 'Nov',
  December: 'Dec',
  Sunday: 'Sun',
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
};

function formatTieList(
  items: ReadonlyArray<string>,
  abbreviateOnThreePlus = false
): string {
  if (items.length === 0) return '—';
  const normalized =
    abbreviateOnThreePlus && items.length >= 3
      ? items.map((item) => ABBREV_MAP[item] ?? item.slice(0, 3))
      : [...items];
  if (normalized.length === 1) return normalized[0];
  if (normalized.length === 2) return `${normalized[0]} & ${normalized[1]}`;
  return `${normalized.slice(0, -1).join(', ')} & ${normalized[normalized.length - 1]}`;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function useCountUp(target: number, durationMs = 800, delayMs = 120): number {
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? target : 0
  );

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;
    const timeoutId = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / durationMs);
        // Cubic ease-out
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplayValue(Math.round(target * eased));
        if (t < 1) {
          rafId = window.requestAnimationFrame(tick);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [target, durationMs, delayMs]);

  return displayValue;
}

function formatGoalHint(type: GoalType, value: number, year: number): string {
  const goal: Goal = { type, value };
  const target = computeWorkoutsTarget(goal, year, daysInYear(year));
  const pct = Math.round((target / daysInYear(year)) * 100);
  const perWeek = ((target / daysInYear(year)) * 7).toFixed(1);
  return `${pct}% · ~${perWeek} days/wk`;
}

function goalsEqual(a: Goal | null | undefined, b: Goal | null | undefined): boolean {
  if (!a || !b) return false;
  return a.type === b.type && a.value === b.value;
}

function TotalsSlide({ summary }: { summary: MemberWrappedSummary }) {
  const countedWorkouts = useCountUp(summary.totalWorkouts, 820, 120);

  return (
    <div className="wrapped-card">
      <span className="wrapped-kicker">THE BIG PICTURE</span>
      <div className="wrapped-big-stat">
        <span className="wrapped-big-number is-tabular">{countedWorkouts}</span>
        <span className="wrapped-big-unit">
          workout{summary.totalWorkouts === 1 ? '' : 's'} in {summary.year}
        </span>
      </div>

      <div className="wrapped-stat-pair">
        <div className="wrapped-stat-tile wrapped-stagger-1">
          <span className="wrapped-stat-value">{summary.workoutPercent}%</span>
          <span className="wrapped-stat-label">
            of {summary.nonPausedDays} active days
          </span>
        </div>
        <div className="wrapped-stat-tile wrapped-stagger-2">
          <span className="wrapped-stat-value">{summary.avgDaysPerWeek}</span>
          <span className="wrapped-stat-label">avg days per week</span>
        </div>
      </div>
    </div>
  );
}

function RhythmSlide({
  summary,
  isFlipSideRevealed,
  onRevealFlipSide,
}: {
  summary: MemberWrappedSummary;
  isFlipSideRevealed: boolean;
  onRevealFlipSide: () => void;
}) {
  return (
    <div className="wrapped-card">
      <span className="wrapped-kicker">YOUR RHYTHM</span>
      <h2 className="wrapped-section-title">When you thrived</h2>

      <div className="wrapped-rhythm-grid">
        <div className="wrapped-rhythm-tile is-highlight wrapped-stagger-1">
          <span className="wrapped-tile-label">Best month</span>
          <span className="wrapped-tile-value">
            {formatTieList(summary.bestMonths, true)}
          </span>
          <span className="wrapped-tile-sub">
            {summary.bestMonthWorkouts}{' '}
            {summary.bestMonthWorkouts === 1 ? 'workout' : 'workouts'}
          </span>
        </div>

        <div className="wrapped-rhythm-tile is-highlight wrapped-stagger-2">
          <span className="wrapped-tile-label">Power day</span>
          <span className="wrapped-tile-value">
            {formatTieList(summary.powerDays, true)}
          </span>
          <span className="wrapped-tile-sub">
            {summary.powerDayPercent}% workout rate
          </span>
        </div>

        <div
          className={`wrapped-rhythm-flip-pair ${
            isFlipSideRevealed ? 'is-revealed' : 'is-veiled'
          }`}
        >
          <div className="wrapped-rhythm-tile wrapped-flip-tile">
            <span className="wrapped-tile-label">Quietest month</span>
            <span className="wrapped-tile-value">
              {formatTieList(summary.quietestMonths, true)}
            </span>
            <span className="wrapped-tile-sub">
              {summary.quietestMonthWorkouts}{' '}
              {summary.quietestMonthWorkouts === 1 ? 'workout' : 'workouts'}
            </span>
          </div>

          <div className="wrapped-rhythm-tile wrapped-flip-tile">
            <span className="wrapped-tile-label">Rest-leaning day</span>
            <span className="wrapped-tile-value">
              {formatTieList(summary.weakestDays, true)}
            </span>
            <span className="wrapped-tile-sub">
              {summary.weakestDayPercent}% workout rate
            </span>
          </div>

          {!isFlipSideRevealed && (
            <button
              type="button"
              className="wrapped-ink-veil wrapped-interactive"
              onClick={(e) => {
                e.stopPropagation();
                onRevealFlipSide();
              }}
            >
              <SparkleStarIcon size={16} className="wrapped-ink-veil-star" />
              <span className="wrapped-ink-veil-title">Tap to reveal flip side</span>
              <span className="wrapped-ink-veil-sub">
                Quietest month &amp; rest-leaning day
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PersonalitySlide({ summary }: { summary: MemberWrappedSummary }) {
  const [unlocked, setUnlocked] = useState(() => prefersReducedMotion());

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = window.setTimeout(() => {
      setUnlocked(true);
    }, 760);
    return () => window.clearTimeout(timer);
  }, []);

  if (!unlocked) {
    return (
      <div
        className="wrapped-card is-suspense"
        onClick={(e) => {
          e.stopPropagation();
          setUnlocked(true);
        }}
      >
        <span className="wrapped-kicker">WORKOUT PERSONALITY</span>
        <div className="wrapped-suspense-orb">
          <SparkleStarIcon size={28} />
        </div>
        <h2 className="wrapped-suspense-text">Reading your {summary.year} signature...</h2>
        <span className="wrapped-tap-hint">Tap to reveal</span>
      </div>
    );
  }

  return (
    <div className="wrapped-card is-archetype-revealed">
      <div className="wrapped-archetype-glow" aria-hidden="true" />
      <span className="wrapped-kicker">WORKOUT PERSONALITY</span>
      <div className="wrapped-personality-badge wrapped-stagger-1">
        <SparkleStarIcon size={18} />
        <span>YOUR ARCHETYPE</span>
      </div>
      <h2 className="wrapped-personality-title wrapped-archetype-title-reveal">
        {summary.personality.title}
      </h2>
      <p className="wrapped-lead wrapped-stagger-2">{summary.personality.description}</p>
      <div className="wrapped-stat-chip wrapped-stagger-3">
        {summary.personality.reasonStat}
      </div>
    </div>
  );
}

function GoalSlide({
  year,
  goalSummary,
  totalWorkouts,
}: {
  year: number;
  goalSummary: WrappedGoalSummary;
  totalWorkouts: number;
}) {
  const formattedHitDate = goalSummary.hitDate
    ? formatMonthDay(goalSummary.hitDate).toUpperCase()
    : null;

  return (
    <div className="wrapped-card">
      <span className="wrapped-kicker">YOUR {year} GOAL</span>
      <div
        className={`wrapped-goal-status-pill ${
          goalSummary.metFinalGoal ? 'is-met' : 'is-missed'
        }`}
      >
        {goalSummary.metFinalGoal && <CheckIcon size={14} />}
        <span>{goalSummary.metFinalGoal ? 'Goal Met' : 'Year Complete'}</span>
      </div>

      {/* Scannable high-contrast stat callouts */}
      <div className="wrapped-goal-spotlights">
        <div className="wrapped-goal-spotlight-chip">
          <span className="wrapped-goal-spotlight-value">
            {goalSummary.finalLabel}
          </span>
          <span className="wrapped-goal-spotlight-label">final target</span>
        </div>

        {goalSummary.metFinalGoal ? (
          <div className="wrapped-goal-spotlight-chip is-gold">
            <span className="wrapped-goal-spotlight-value">
              {goalSummary.alreadyMetAtSet
                ? 'MET EARLY'
                : formattedHitDate ?? `${goalSummary.finalGoalTarget}D`}
            </span>
            <span className="wrapped-goal-spotlight-label">
              {goalSummary.alreadyMetAtSet ? 'cleared at setup' : 'date achieved'}
            </span>
          </div>
        ) : (
          <div className="wrapped-goal-spotlight-chip">
            <span className="wrapped-goal-spotlight-value">
              {totalWorkouts}d
            </span>
            <span className="wrapped-goal-spotlight-label">
              {goalSummary.shortBy ?? 1} short of target
            </span>
          </div>
        )}
      </div>

      <p className="wrapped-goal-sentence">{goalSummary.headline}</p>

      {goalSummary.changeLine && (
        <p className="wrapped-goal-subline">{goalSummary.changeLine}</p>
      )}

      <div className="wrapped-stat-tile wrapped-single-tile wrapped-stagger-2">
        <span className="wrapped-stat-value">
          {goalSummary.longestOnTrackRun}{' '}
          {goalSummary.longestOnTrackRun === 1 ? 'day' : 'days'}
        </span>
        <span className="wrapped-stat-label">longest on-track run</span>
      </div>
    </div>
  );
}

function GroupSlide({ summary }: { summary: MemberWrappedSummary }) {
  const countedCombined = useCountUp(summary.combinedWorkouts, 760, 100);
  const needsScrollCue = summary.soloEntries.length > 5;

  return (
    <div className="wrapped-card">
      <span className="wrapped-kicker">YOU AND THE GROUP</span>
      <h2 className="wrapped-group-headline">
        Together you logged{' '}
        <span className="wrapped-inline-accent is-tabular">{countedCombined}</span>{' '}
        workouts.
      </h2>
      <p className="wrapped-lead">
        That&apos;s about {summary.combinedYearsEquivalent} years of daily workouts.
      </p>

      <div
        className={`wrapped-scroll-wrap ${needsScrollCue ? 'has-fade' : ''}`}
      >
        <div className="wrapped-solo-card wrapped-scroll-area">
          <div className="wrapped-solo-header">
            <span>SOLO MISSIONS</span>
            <span>Days only one trained</span>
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
    </div>
  );
}

function BestieSlide({
  bestie,
}: {
  bestie: NonNullable<MemberWrappedSummary['bestie']>;
}) {
  const [revealed, setRevealed] = useState(() => prefersReducedMotion());

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = window.setTimeout(() => setRevealed(true), 480);
    return () => window.clearTimeout(timer);
  }, []);

  if (!revealed) {
    return (
      <div
        className="wrapped-card is-suspense"
        onClick={(e) => {
          e.stopPropagation();
          setRevealed(true);
        }}
      >
        <span className="wrapped-kicker">YOUR WORKOUT BESTIE</span>
        <div className="wrapped-suspense-orb">
          <SparkleStarIcon size={26} />
        </div>
        <h2 className="wrapped-suspense-text">Scanning calendar overlap...</h2>
      </div>
    );
  }

  return (
    <div className="wrapped-card is-archetype-revealed">
      <div className="wrapped-archetype-glow" aria-hidden="true" />
      <span className="wrapped-kicker">YOUR WORKOUT BESTIE</span>
      {bestie.isMutual && (
        <div className="wrapped-mutual-badge wrapped-stagger-1">
          <SparkleStarIcon size={13} />
          <span>It&apos;s mutual!</span>
        </div>
      )}
      <h2 className="wrapped-bestie-name wrapped-archetype-title-reveal">
        {bestie.bestieName}
      </h2>
      <p className="wrapped-lead wrapped-stagger-2">{bestie.message}</p>
    </div>
  );
}

function AwardsSlide({ summary }: { summary: MemberWrappedSummary }) {
  const crewAwards = summary.groupAwards.filter(
    (a) => a.memberId !== summary.memberId
  );
  const needsScrollCue = crewAwards.length > 3;

  return (
    <div className="wrapped-card">
      <span className="wrapped-kicker">{summary.year} GROUP AWARDS</span>
      {summary.myAward && (
        <div className="wrapped-my-award-box wrapped-stagger-1">
          <span className="wrapped-my-award-eyebrow">YOUR AWARD</span>
          <h2 className="wrapped-my-award-title">{summary.myAward.title}</h2>
          <p className="wrapped-my-award-reason">{summary.myAward.reason}</p>
        </div>
      )}

      {crewAwards.length > 0 && (
        <div
          className={`wrapped-scroll-wrap ${needsScrollCue ? 'has-fade' : ''}`}
        >
          <div className="wrapped-awards-list wrapped-scroll-area">
            {crewAwards.map((award) => (
              <div
                key={`${award.memberId}-${award.id}`}
                className="wrapped-award-row"
              >
                <div className="wrapped-award-row-top">
                  <span className="wrapped-award-member">{award.memberName}</span>
                  <span className="wrapped-award-tag">{award.title}</span>
                </div>
                <p className="wrapped-award-row-reason">{award.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function WrappedModal({
  summary,
  isPreview,
  canEditNextYearGoalInWrapped,
  isSavingGoal,
  noteStatus,
  onSaveNextYearGoal,
  onStickWithGoal,
  onSkipNextYearGoal,
  onSaveWrappedNote,
  onClose,
}: WrappedModalProps) {
  const hasGroupSlides =
    summary.soloEntries.length >= 2 ||
    summary.bestie !== null ||
    summary.myAward !== null ||
    summary.groupAwards.length >= 2;

  const slides: SlideId[] = ['cover', 'phase_personal', 'totals', 'rhythm', 'personality'];
  if (summary.goalSummary) {
    slides.push('goal');
  }
  slides.push('dots');
  if (hasGroupSlides) {
    slides.push('phase_group');
    if (summary.soloEntries.length >= 2) {
      slides.push('group');
    }
    if (summary.bestie) {
      slides.push('bestie');
    }
    if (summary.myAward || summary.groupAwards.length >= 2) {
      slides.push('awards');
    }
  }
  slides.push('phase_ahead', 'next_goal', 'note', 'recap');

  const [slideIndex, setSlideIndex] = useState(0);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Per-visit reveal state for Slide 3 (Rhythm flip side)
  const [rhythmRevealed, setRhythmRevealed] = useState(false);

  // Next-year goal picker state
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customType, setCustomType] = useState<GoalType>('percent');
  const [customValueStr, setCustomValueStr] = useState(
    summary.recommendation.basePercent > 0
      ? String(summary.recommendation.basePercent)
      : '30'
  );
  const [undoGoal, setUndoGoal] = useState<Goal | null>(null);
  const [goalToastMsg, setGoalToastMsg] = useState<string | null>(null);
  const [goalErrorMsg, setGoalErrorMsg] = useState<string | null>(null);
  const [initialNextGoal] = useState<Goal | null>(() =>
    summary.recommendation.existingNextYearGoal
      ? { ...summary.recommendation.existingNextYearGoal }
      : null
  );

  // Note to next year state
  const [noteText, setNoteText] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [sealFlightPhase, setSealFlightPhase] = useState<'idle' | 'flying' | 'settled'>('idle');
  const [noteFeedback, setNoteFeedback] = useState<string | null>(null);
  const sealTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sealTimerRef.current !== null) {
        window.clearTimeout(sealTimerRef.current);
      }
    };
  }, []);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const safeIndex = Math.min(slideIndex, slides.length - 1);
  const activeSlide = slides[safeIndex];
  const nextYear = summary.recommendation.nextYear;
  const existingNextGoal = summary.recommendation.existingNextYearGoal;

  const goNext = () => {
    if (activeSlide === 'rhythm' && !rhythmRevealed) {
      setRhythmRevealed(true);
      return;
    }
    const nextIdx = Math.min(slides.length - 1, safeIndex + 1);
    if (slides[nextIdx] === 'rhythm') {
      setRhythmRevealed(false);
    }
    setSlideIndex(nextIdx);
  };

  const goPrev = () => {
    const prevIdx = Math.max(0, safeIndex - 1);
    if (slides[prevIdx] === 'rhythm') {
      setRhythmRevealed(false);
    }
    setSlideIndex(prevIdx);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showDiagnostics) {
        if (e.key === 'Escape') {
          setShowDiagnostics(false);
        }
        return;
      }
      if (showCustomModal) {
        if (e.key === 'Escape') {
          setShowCustomModal(false);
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

  const attemptImmediateGoalSave = async (goal: Goal) => {
    if (goalsEqual(existingNextGoal, goal)) {
      setGoalErrorMsg(null);
      setGoalToastMsg(`Kept ${describeGoal(goal, nextYear)}`);
      setUndoGoal(null);
      return true;
    }

    setGoalErrorMsg(null);
    const prev = existingNextGoal ? { ...existingNextGoal } : null;
    const ok = await onSaveNextYearGoal(goal);
    if (ok) {
      setUndoGoal(prev);
      setGoalToastMsg(`Updated to ${describeGoal(goal, nextYear)}`);
      return true;
    }
    setGoalErrorMsg('Could not save your goal. Please try again.');
    return false;
  };

  const handleUndoGoalChange = async () => {
    if (!undoGoal || isSavingGoal) return;
    const revertTarget = undoGoal;
    setGoalErrorMsg(null);
    const ok = await onSaveNextYearGoal(revertTarget);
    if (ok) {
      setUndoGoal(null);
      setGoalToastMsg(`Reverted to ${describeGoal(revertTarget, nextYear)}`);
    } else {
      setGoalErrorMsg('Could not undo goal change. Please try again.');
    }
  };

  const handleConfirmStick = async () => {
    setGoalErrorMsg(null);
    setUndoGoal(null);
    const ok = await onStickWithGoal();
    if (ok && existingNextGoal) {
      setGoalToastMsg(`Confirmed ${describeGoal(existingNextGoal, nextYear)}`);
      goNext();
    }
  };

  const handleSaveCustomGoal = async () => {
    if (customError !== null) return;
    const ok = await attemptImmediateGoalSave({ type: customType, value: customNum });
    if (ok) {
      setShowCustomModal(false);
    }
  };

  const handleSaveNote = async () => {
    setIsSavingNote(true);
    setNoteFeedback(null);
    const trimmed = noteText.trim();
    const ok = await onSaveWrappedNote(noteText);
    setIsSavingNote(false);
    if (ok) {
      if (trimmed.length > 0) {
        if (prefersReducedMotion()) {
          setSealFlightPhase('settled');
        } else {
          setSealFlightPhase('flying');
          if (sealTimerRef.current !== null) {
            window.clearTimeout(sealTimerRef.current);
          }
          sealTimerRef.current = window.setTimeout(() => {
            setSealFlightPhase('settled');
            sealTimerRef.current = null;
          }, 1250);
        }
      } else {
        setNoteFeedback('Note cleared.');
      }
    } else {
      setNoteFeedback('Could not save note. Please try again.');
    }
  };

  const existingMatchesPreset =
    existingNextGoal !== null &&
    existingNextGoal.type === 'percent' &&
    summary.recommendation.options.some((o) => o.percent === existingNextGoal.value);

  const showStickRow =
    initialNextGoal !== null && goalsEqual(existingNextGoal, initialNextGoal);

  const footerHidesNext = activeSlide === 'cover';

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

          {activeSlide === 'phase_personal' && (
            <div className="wrapped-card is-chapter">
              <span className="wrapped-chapter-num" aria-hidden="true">
                01
              </span>
              <div className="wrapped-chapter-orb" aria-hidden="true" />
              <span className="wrapped-kicker">PART ONE</span>
              <h2 className="wrapped-chapter-title">Just You</h2>
              <p className="wrapped-lead wrapped-stagger-1">
                First, let&apos;s unbox the rhythm, milestones, and habits you built
                day by day.
              </p>
              <span className="wrapped-tap-hint wrapped-stagger-2">
                Tap to continue
              </span>
            </div>
          )}

          {activeSlide === 'totals' && <TotalsSlide summary={summary} />}

          {activeSlide === 'rhythm' && (
            <RhythmSlide
              summary={summary}
              isFlipSideRevealed={rhythmRevealed}
              onRevealFlipSide={() => setRhythmRevealed(true)}
            />
          )}

          {activeSlide === 'personality' && (
            <PersonalitySlide summary={summary} />
          )}

          {activeSlide === 'goal' && summary.goalSummary && (
            <GoalSlide
              year={summary.year}
              goalSummary={summary.goalSummary}
              totalWorkouts={summary.totalWorkouts}
            />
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
                  <div
                    key={mIdx}
                    className="wrapped-dots-month-row"
                    style={{ animationDelay: `${mIdx * 32}ms` }}
                  >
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

          {activeSlide === 'phase_group' && (
            <div className="wrapped-card is-chapter">
              <span className="wrapped-chapter-num" aria-hidden="true">
                02
              </span>
              <div className="wrapped-chapter-orb" aria-hidden="true" />
              <span className="wrapped-kicker">PART TWO</span>
              <h2 className="wrapped-chapter-title">The Crew</h2>
              <p className="wrapped-lead wrapped-stagger-1">
                You didn&apos;t train in a vacuum. Here&apos;s how the whole group
                showed up together.
              </p>
              <span className="wrapped-tap-hint wrapped-stagger-2">
                Tap to continue
              </span>
            </div>
          )}

          {activeSlide === 'group' && <GroupSlide summary={summary} />}

          {activeSlide === 'bestie' && summary.bestie && (
            <BestieSlide bestie={summary.bestie} />
          )}

          {activeSlide === 'awards' && <AwardsSlide summary={summary} />}

          {activeSlide === 'phase_ahead' && (
            <div className="wrapped-card is-chapter">
              <span className="wrapped-chapter-num" aria-hidden="true">
                03
              </span>
              <div className="wrapped-chapter-orb" aria-hidden="true" />
              <span className="wrapped-kicker">PART THREE</span>
              <h2 className="wrapped-chapter-title">What&apos;s Next</h2>
              <p className="wrapped-lead wrapped-stagger-1">
                Lock in your {nextYear} pace and seal a note for your future self.
              </p>
              <span className="wrapped-tap-hint wrapped-stagger-2">
                Tap to continue
              </span>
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
              ) : (
                <div className="wrapped-goal-options wrapped-scroll-area">
                  {showStickRow && existingNextGoal && (
                    <button
                      type="button"
                      className="wrapped-goal-option is-stick is-selected"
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
                      <span className="wrapped-goal-option-pill is-active">
                        <CheckIcon size={12} />
                        <span>Current</span>
                      </span>
                    </button>
                  )}

                  {summary.recommendation.options.map((opt) => {
                    const isActive =
                      existingNextGoal?.type === 'percent' &&
                      existingNextGoal.value === opt.percent;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`wrapped-goal-option ${
                          isActive ? 'is-selected' : ''
                        }`}
                        disabled={isSavingGoal}
                        onClick={() =>
                          attemptImmediateGoalSave({
                            type: 'percent',
                            value: opt.percent,
                          })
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
                        <span
                          className={`wrapped-goal-option-pill ${
                            isActive ? 'is-active' : ''
                          }`}
                        >
                          {isActive && <CheckIcon size={12} />}
                          <span>{opt.percent}%</span>
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    className={`wrapped-goal-option ${
                      existingNextGoal && !existingMatchesPreset && !showStickRow
                        ? 'is-selected'
                        : ''
                    }`}
                    disabled={isSavingGoal}
                    onClick={() => {
                      if (existingNextGoal) {
                        setCustomType(existingNextGoal.type);
                        setCustomValueStr(String(existingNextGoal.value));
                      }
                      setShowCustomModal(true);
                    }}
                  >
                    <div className="wrapped-goal-option-main">
                      <span className="wrapped-goal-option-title">Custom</span>
                      <span className="wrapped-goal-option-sub">
                        {existingNextGoal && !existingMatchesPreset
                          ? `Current: ${describeGoal(existingNextGoal, nextYear)}`
                          : 'Enter your own % or workout days'}
                      </span>
                    </div>
                    <span
                      className={`wrapped-goal-option-pill ${
                        existingNextGoal && !existingMatchesPreset ? 'is-active' : ''
                      }`}
                    >
                      Edit
                    </span>
                  </button>

                  {!existingNextGoal && onSkipNextYearGoal && (
                    <button
                      type="button"
                      className="btn-text-link wrapped-goal-skip-btn"
                      disabled={isSavingGoal}
                      onClick={() => {
                        onSkipNextYearGoal();
                        goNext();
                      }}
                    >
                      Skip — no {nextYear} goal for now
                    </button>
                  )}
                </div>
              )}

              {goalToastMsg && (
                <div className="wrapped-inline-toast" role="status">
                  <span className="wrapped-inline-toast-text">
                    <CheckIcon size={14} />
                    <span>{goalToastMsg}</span>
                  </span>
                  {undoGoal && (
                    <button
                      type="button"
                      className="wrapped-inline-undo-btn"
                      disabled={isSavingGoal}
                      onClick={handleUndoGoalChange}
                    >
                      Undo
                    </button>
                  )}
                </div>
              )}
              {goalErrorMsg && <p className="form-error">{goalErrorMsg}</p>}
            </div>
          )}

          {activeSlide === 'note' && (
            <div
              className={`wrapped-card ${
                noteStatus.hasNextYearNote ? 'is-note-flight' : 'wrapped-interactive'
              }`}
            >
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

              {noteStatus.hasNextYearNote ? (
                <div className="wrapped-note-sealed-card">
                  {sealFlightPhase === 'flying' ? (
                    <div className="wrapped-owl-flight-wrap" aria-live="polite">
                      <div className="wrapped-owl-letter">
                        <div className="wrapped-seal-emblem is-winged">
                          <MailSealIcon size={32} />
                          <span className="wrapped-seal-lock-pip">
                            <LockIcon size={12} />
                          </span>
                        </div>
                        <SparkleStarIcon size={12} className="wrapped-owl-sparkle s1" />
                        <SparkleStarIcon size={10} className="wrapped-owl-sparkle s2" />
                        <SparkleStarIcon size={14} className="wrapped-owl-sparkle s3" />
                      </div>
                      <h3 className="wrapped-seal-title wrapped-flight-caption">
                        Sending to {nextYear}...
                      </h3>
                    </div>
                  ) : (
                    <>
                      <div className="wrapped-seal-emblem wrapped-stagger-1">
                        <MailSealIcon size={28} />
                        <span className="wrapped-seal-lock-pip">
                          <LockIcon size={11} />
                        </span>
                      </div>
                      <h3 className="wrapped-seal-title">Sealed for {nextYear}</h3>
                      <p className="wrapped-lead">
                        Your note is tucked away until your {nextYear} Wrapped opens.
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <h2 className="wrapped-section-title">
                    A note for your {nextYear} Wrapped
                  </h2>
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
                    Shared passcode—keep it light, nothing sensitive.
                  </p>
                  {noteFeedback && (
                    <p className="wrapped-feedback is-success">{noteFeedback}</p>
                  )}
                  <div className="wrapped-note-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={isSavingNote}
                      onClick={goNext}
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={isSavingNote || noteText.trim().length === 0}
                      onClick={handleSaveNote}
                    >
                      {isSavingNote ? 'Sealing...' : 'Save note'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeSlide === 'recap' && (
            <div className="wrapped-card is-poster">
              <div className="wrapped-poster-top">
                <span className="wrapped-poster-brand">
                  <SparkleStarIcon size={12} />
                  <span>{summary.year} WRAPPED</span>
                </span>
                <span className="wrapped-poster-member">{summary.memberName}</span>
              </div>

              <div className="wrapped-poster-hero">
                <span className="wrapped-poster-total is-tabular">
                  {summary.totalWorkouts}
                </span>
                <span className="wrapped-poster-total-label">
                  workout{summary.totalWorkouts === 1 ? '' : 's'} ·{' '}
                  {summary.workoutPercent}% active · {summary.avgDaysPerWeek}/wk
                </span>
              </div>

              <div className="wrapped-poster-grid">
                <div className="wrapped-poster-tile is-accent">
                  <span className="wrapped-tile-label">Archetype</span>
                  <span className="wrapped-poster-value">
                    {summary.personality.title}
                  </span>
                </div>

                <div className="wrapped-poster-tile is-accent">
                  <span className="wrapped-tile-label">
                    {summary.myAward ? 'Group Award' : 'Solo Missions'}
                  </span>
                  <span className="wrapped-poster-value">
                    {summary.myAward
                      ? summary.myAward.title
                      : `${
                          summary.soloEntries.find(
                            (e) => e.memberId === summary.memberId
                          )?.soloDays ?? 0
                        } solo days`}
                  </span>
                </div>

                <div className="wrapped-poster-tile">
                  <span className="wrapped-tile-label">Best Month</span>
                  <span className="wrapped-poster-value">
                    {formatTieList(summary.bestMonths, true)}
                  </span>
                  <span className="wrapped-poster-sub">
                    {summary.bestMonthWorkouts}{' '}
                    {summary.bestMonthWorkouts === 1 ? 'workout' : 'workouts'}
                  </span>
                </div>

                <div className="wrapped-poster-tile">
                  <span className="wrapped-tile-label">
                    {summary.bestie ? 'Workout Bestie' : 'Power Day'}
                  </span>
                  <span className="wrapped-poster-value">
                    {summary.bestie
                      ? summary.bestie.bestieName
                      : formatTieList(summary.powerDays, true)}
                  </span>
                  <span className="wrapped-poster-sub">
                    {summary.bestie
                      ? `${summary.bestie.sharedWorkoutDays} shared days`
                      : `${summary.powerDayPercent}% workout rate`}
                  </span>
                </div>
              </div>

              <div className="wrapped-poster-footer">
                <span>
                  {existingNextGoal
                    ? `${nextYear} Goal: ${describeGoal(existingNextGoal, nextYear)}`
                    : summary.goalSummary
                    ? `${summary.year} Goal: ${summary.goalSummary.finalLabel}${
                        summary.goalSummary.metFinalGoal ? ' ✓' : ''
                      }`
                    : `${summary.nonPausedDays} active days tracked`}
                </span>
                <span className="wrapped-poster-tag">Screenshot &amp; share</span>
              </div>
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

          {footerHidesNext ? (
            <span className="wrapped-footer-spacer" aria-hidden="true" />
          ) : safeIndex < slides.length - 1 ? (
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

      {/* Compact Custom Goal Modal Sheet */}
      {showCustomModal && (
        <div
          className="modal-backdrop wrapped-submodal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Custom ${nextYear} goal`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingGoal) {
              setShowCustomModal(false);
            }
          }}
        >
          <div className="wrapped-custom-sheet">
            <div className="wrapped-diag-header">
              <h2>Custom {nextYear} Goal</h2>
              <button
                type="button"
                className="wrapped-close-btn"
                onClick={() => setShowCustomModal(false)}
                disabled={isSavingGoal}
                aria-label="Close custom goal editor"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div
              className="segmented-control"
              role="group"
              aria-label="Custom goal unit"
            >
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
                autoFocus
                aria-label={
                  customType === 'percent'
                    ? 'Custom percentage'
                    : 'Custom workout days'
                }
              />
            </div>

            {customError ? (
              <p className="form-error wrapped-custom-msg">{customError}</p>
            ) : (
              customPreviewDays !== null && (
                <p className="wrapped-custom-hint">
                  {customPreviewDays} workouts (
                  {formatGoalHint(customType, customNum, nextYear)})
                </p>
              )
            )}

            <div className="wrapped-goal-confirm-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={isSavingGoal}
                onClick={() => setShowCustomModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={isSavingGoal || customError !== null}
                onClick={handleSaveCustomGoal}
              >
                {isSavingGoal ? 'Saving...' : 'Save goal'}
              </button>
            </div>
          </div>
        </div>
      )}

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
              Read-only breakdown of each active member&apos;s metrics, Personality,
              and Award.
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
                    <th>Plan Kept</th>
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
                      <td>
                        {d.planFollowThroughPct !== null
                          ? `${d.planFollowThroughPct}% (${d.plannedKeptDays}/${d.plannedDays})`
                          : '—'}
                      </td>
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
