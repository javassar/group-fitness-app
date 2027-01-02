import { useEffect, useRef, useState, type CSSProperties } from 'react';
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
  type WrappedAward,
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
  TrophyIcon,
  XIcon,
} from './Icons';
import {
  AwardDoodle,
  CoverEmblem,
  FavoriteBestieDoodle,
  FlameSparkIcon,
  FloatingKettlebell,
  NoteEmblem,
  PersonalityDoodle,
  WrappedDoodleGallery,
} from './WrappedDoodles';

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
  | 'wrap_outro'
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

const AMBIENT_PARTICLES = [
  { left: '12%', top: '18%', size: 4, delay: '0s', duration: '9s' },
  { left: '84%', top: '14%', size: 3, delay: '1.4s', duration: '11s' },
  { left: '26%', top: '42%', size: 3, delay: '2.8s', duration: '10s' },
  { left: '74%', top: '38%', size: 5, delay: '0.6s', duration: '12s' },
  { left: '16%', top: '76%', size: 3, delay: '3.2s', duration: '9.5s' },
  { left: '88%', top: '72%', size: 4, delay: '1.9s', duration: '10.5s' },
  { left: '48%', top: '24%', size: 2.5, delay: '4.1s', duration: '11.5s' },
  { left: '62%', top: '82%', size: 3.5, delay: '2.1s', duration: '9s' },
] as const;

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

function useCountUp(target: number, durationMs = 820, delayMs = 120): number {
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
  return `${pct}%, ~${perWeek} days/wk`;
}

function goalsEqual(a: Goal | null | undefined, b: Goal | null | undefined): boolean {
  if (!a || !b) return false;
  return a.type === b.type && a.value === b.value;
}

function TotalsSlide({ summary }: { summary: MemberWrappedSummary }) {
  const countedWorkouts = useCountUp(summary.totalWorkouts, 820, 120);

  return (
    <div className="wrapped-scene is-totals">
      <span className="wrapped-kicker is-white">THE BIG PICTURE</span>
      <div className="wrapped-hero-stat-block">
        <span className="wrapped-hero-count is-tabular">{countedWorkouts}</span>
        <span className="wrapped-hero-unit">
          workout{summary.totalWorkouts === 1 ? '' : 's'} in {summary.year}
        </span>
      </div>

      <div className="wrapped-kettlebell-row">
        <FloatingKettlebell
          value={`${summary.workoutPercent}%`}
          label={`of ${summary.nonPausedDays} days`}
          delayClass="wrapped-kettle-spring-1"
        />
        <FloatingKettlebell
          value={String(summary.avgDaysPerWeek)}
          label="days / wk"
          delayClass="wrapped-kettle-spring-2"
        />
      </div>
    </div>
  );
}

const FULL_YEAR_FIRE_EMBERS = [
  { x: '-62px', rise: '-54px', size: 6, delay: '0s', dur: '1.35s' },
  { x: '-44px', rise: '-74px', size: 5, delay: '0.28s', dur: '1.5s' },
  { x: '-26px', rise: '-66px', size: 7, delay: '0.12s', dur: '1.25s' },
  { x: '-10px', rise: '-84px', size: 5, delay: '0.52s', dur: '1.45s' },
  { x: '8px', rise: '-76px', size: 6, delay: '0.18s', dur: '1.3s' },
  { x: '24px', rise: '-64px', size: 5, delay: '0.68s', dur: '1.55s' },
  { x: '42px', rise: '-78px', size: 7, delay: '0.35s', dur: '1.4s' },
  { x: '60px', rise: '-56px', size: 5, delay: '0.08s', dur: '1.35s' },
  { x: '-52px', rise: '-44px', size: 4, delay: '0.82s', dur: '1.2s' },
  { x: '16px', rise: '-92px', size: 4, delay: '0.46s', dur: '1.6s' },
  { x: '-18px', rise: '-90px', size: 4.5, delay: '0.94s', dur: '1.5s' },
  { x: '50px', rise: '-46px', size: 4, delay: '0.76s', dur: '1.25s' },
] as const;

function RhythmSlide({
  summary,
  isFlipSideRevealed,
  onRevealFlipSide,
}: {
  summary: MemberWrappedSummary;
  isFlipSideRevealed: boolean;
  onRevealFlipSide: () => void;
}) {
  const [streakRevealed, setStreakRevealed] = useState(() =>
    prefersReducedMotion()
  );
  const longestOnTrackRun = summary.goalSummary?.longestOnTrackRun ?? null;
  const isFullYearStreak =
    summary.goalSummary?.isFullYearOnTrackStreak ?? false;
  const isFireStreak =
    longestOnTrackRun !== null &&
    (isFullYearStreak || longestOnTrackRun >= 100);
  const { isMonthSteady, isWeekdaySteady } = summary;
  const hasFlipSide = !isMonthSteady || !isWeekdaySteady;
  const bestMonthsManyTies = !isMonthSteady && summary.bestMonths.length >= 4;
  const quietMonthsManyTies = !isMonthSteady && summary.quietestMonths.length >= 4;
  const powerDaysManyTies = !isWeekdaySteady && summary.powerDays.length >= 4;
  const weakDaysManyTies = !isWeekdaySteady && summary.weakestDays.length >= 4;

  const monthlySteadyRange =
    summary.quietestMonthWorkouts === summary.bestMonthWorkouts
      ? `${summary.bestMonthWorkouts} ${
          summary.bestMonthWorkouts === 1 ? 'workout' : 'workouts'
        } a month`
      : `${summary.quietestMonthWorkouts}–${summary.bestMonthWorkouts} workouts a month`;

  const weeklySteadyRange =
    summary.weakestDayPercent === summary.powerDayPercent
      ? `${summary.powerDayPercent}% across the week`
      : `${summary.weakestDayPercent}%–${summary.powerDayPercent}% across the week`;

  const veilSubtext =
    !isMonthSteady && !isWeekdaySteady
      ? 'Quietest month(s) & rest-leaning day(s)'
      : !isMonthSteady
      ? 'Quietest month(s)'
      : 'Rest-leaning day(s)';

  return (
    <div className="wrapped-scene is-rhythm">
      <span className="wrapped-kicker">YOUR RHYTHM</span>
      <h2 className="wrapped-section-title">When you thrived</h2>

      <div
        className={`wrapped-crosshair-grid ${
          !hasFlipSide ? 'is-steady-both' : ''
        }`}
      >
        <span className="wrapped-crosshair-v" aria-hidden="true" />

        <div
          className={`wrapped-quadrant is-highlight wrapped-stagger-1 ${
            bestMonthsManyTies ? 'is-many-ties' : ''
          }`}
        >
          <span className="wrapped-tile-label">
            {isMonthSteady ? 'Monthly rhythm' : 'Best month(s)'}
          </span>
          <span className="wrapped-quadrant-value">
            {isMonthSteady
              ? 'Steady all year'
              : formatTieList(summary.bestMonths, true)}
          </span>
          <span className="wrapped-tile-sub">
            {isMonthSteady
              ? monthlySteadyRange
              : `${summary.bestMonthWorkouts} ${
                  summary.bestMonthWorkouts === 1 ? 'workout' : 'workouts'
                }`}
          </span>
        </div>

        <div
          className={`wrapped-quadrant is-highlight wrapped-stagger-2 ${
            powerDaysManyTies ? 'is-many-ties' : ''
          }`}
        >
          <span className="wrapped-tile-label">
            {isWeekdaySteady ? 'Weekly rhythm' : 'Power day(s)'}
          </span>
          <span className="wrapped-quadrant-value">
            {isWeekdaySteady
              ? 'Any day works'
              : formatTieList(summary.powerDays, true)}
          </span>
          <span className="wrapped-tile-sub">
            {isWeekdaySteady
              ? weeklySteadyRange
              : `${summary.powerDayPercent}% workout rate`}
          </span>
        </div>

        {hasFlipSide && (
          <div
            className={`wrapped-rhythm-flip-pair is-open-quadrants ${
              isFlipSideRevealed ? 'is-revealed' : 'is-veiled'
            }`}
          >
            <span className="wrapped-crosshair-h" aria-hidden="true" />

            {!isMonthSteady ? (
              <div
                className={`wrapped-quadrant wrapped-flip-tile ${
                  quietMonthsManyTies ? 'is-many-ties' : ''
                }`}
              >
                <span className="wrapped-tile-label">Quietest month(s)</span>
                <span className="wrapped-quadrant-value">
                  {formatTieList(summary.quietestMonths, true)}
                </span>
                <span className="wrapped-tile-sub">
                  {summary.quietestMonthWorkouts}{' '}
                  {summary.quietestMonthWorkouts === 1 ? 'workout' : 'workouts'}
                </span>
              </div>
            ) : (
              <div className="wrapped-quadrant is-placeholder" aria-hidden="true" />
            )}

            {!isWeekdaySteady ? (
              <div
                className={`wrapped-quadrant wrapped-flip-tile ${
                  weakDaysManyTies ? 'is-many-ties' : ''
                }`}
              >
                <span className="wrapped-tile-label">Rest-leaning day(s)</span>
                <span className="wrapped-quadrant-value">
                  {formatTieList(summary.weakestDays, true)}
                </span>
                <span className="wrapped-tile-sub">
                  {summary.weakestDayPercent}% workout rate
                </span>
              </div>
            ) : (
              <div className="wrapped-quadrant is-placeholder" aria-hidden="true" />
            )}

            {!isFlipSideRevealed && (
              <button
                type="button"
                className="wrapped-ink-veil is-seamless wrapped-interactive"
                onClick={(e) => {
                  e.stopPropagation();
                  onRevealFlipSide();
                }}
              >
                <SparkleStarIcon size={16} className="wrapped-ink-veil-star" />
                <span className="wrapped-ink-veil-title">Tap to reveal flip side</span>
                <span className="wrapped-ink-veil-sub">{veilSubtext}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {longestOnTrackRun !== null &&
        (!streakRevealed ? (
          <button
            type="button"
            className="wrapped-run-reveal-pill is-locked wrapped-interactive wrapped-stagger-2"
            onClick={(e) => {
              e.stopPropagation();
              setStreakRevealed(true);
            }}
          >
            <SparkleStarIcon size={14} className="wrapped-run-spark-icon" />
            <span>Tap to reveal longest on-track streak</span>
          </button>
        ) : isFireStreak ? (
          <div
            className="wrapped-fire-streak-stage"
            role="status"
            aria-live="polite"
          >
            <div className="wrapped-fire-aura" aria-hidden="true" />
            <div className="wrapped-fire-flames-crown" aria-hidden="true">
              <span className="wrapped-fire-tongue t1" />
              <span className="wrapped-fire-tongue t2" />
              <span className="wrapped-fire-tongue t3" />
              <span className="wrapped-fire-tongue t4" />
              <span className="wrapped-fire-tongue t5" />
            </div>
            <div className="wrapped-fire-embers" aria-hidden="true">
              {FULL_YEAR_FIRE_EMBERS.map((ember, idx) => (
                <span
                  key={idx}
                  className="wrapped-fire-ember"
                  style={
                    {
                      '--ember-x': ember.x,
                      '--ember-rise': ember.rise,
                      '--ember-size': `${ember.size}px`,
                      '--ember-delay': ember.delay,
                      '--ember-dur': ember.dur,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
            <div className="wrapped-run-reveal-pill is-unlocked is-full-year-fire">
              <FlameSparkIcon className="wrapped-run-flame-icon is-blazing" />
              <div className="wrapped-run-unlocked-text is-centered">
                <span className="wrapped-run-kicker">
                  {isFullYearStreak ? 'ON TRACK ALL YEAR' : 'LONGEST ON-TRACK STREAK'}
                </span>
                <span className="wrapped-run-value">
                  {longestOnTrackRun} {longestOnTrackRun === 1 ? 'DAY' : 'DAYS'}
                </span>
              </div>
              <FlameSparkIcon className="wrapped-run-flame-icon is-blazing is-mirrored" />
            </div>
          </div>
        ) : (
          <div
            className="wrapped-run-reveal-pill is-unlocked"
            role="status"
            aria-live="polite"
          >
            <FlameSparkIcon className="wrapped-run-flame-icon" />
            <div className="wrapped-run-unlocked-text">
              <span className="wrapped-run-kicker">LONGEST ON-TRACK STREAK</span>
              <span className="wrapped-run-value">
                {longestOnTrackRun} {longestOnTrackRun === 1 ? 'DAY' : 'DAYS'}
              </span>
            </div>
          </div>
        ))}
    </div>
  );
}

function PersonalitySlide({
  summary,
  revealed,
  onReveal,
}: {
  summary: MemberWrappedSummary;
  revealed: boolean;
  onReveal: () => void;
}) {
  useEffect(() => {
    if (revealed || prefersReducedMotion()) return;
    const timer = window.setTimeout(() => {
      onReveal();
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [revealed, onReveal]);

  if (!revealed) {
    return (
      <div
        className="wrapped-scene is-suspense wrapped-interactive"
        onClick={(e) => {
          e.stopPropagation();
          onReveal();
        }}
      >
        <span className="wrapped-kicker">WORKOUT PERSONALITY</span>
        <div className="wrapped-suspense-orb">
          <SparkleStarIcon size={28} />
        </div>
        <h2 className="wrapped-suspense-text wrapped-suspense-shimmer">
          Reading your personality...
        </h2>
        <div className="wrapped-suspense-meter" aria-hidden="true">
          <span className="wrapped-suspense-meter-fill" />
        </div>
      </div>
    );
  }

  return (
    <div className="wrapped-scene is-archetype-revealed">
      <div className="wrapped-archetype-glow" aria-hidden="true" />
      <span className="wrapped-kicker">WORKOUT PERSONALITY</span>
      <PersonalityDoodle personalityId={summary.personality.id} />
      <h2 className="wrapped-personality-title wrapped-archetype-title-reveal">
        {summary.personality.title}
      </h2>
      <p className="wrapped-lead wrapped-stagger-2">{summary.personality.description}</p>
      <p className="wrapped-open-stat-line wrapped-stagger-3">
        {summary.personality.reasonStat}
      </p>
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
  const [ringProgress, setRingProgress] = useState(() =>
    prefersReducedMotion() ? Math.min(1, goalSummary.goalRatio) : 0
  );

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const target = Math.min(1, Math.max(0.04, goalSummary.goalRatio));
    const timer = window.setTimeout(() => {
      setRingProgress(target);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [goalSummary.goalRatio]);

  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ringProgress);
  const formattedHitDate = goalSummary.hitDate
    ? formatMonthDay(goalSummary.hitDate)
    : null;

  const milestoneEyebrow = goalSummary.metFinalGoal
    ? goalSummary.alreadyMetAtSet || !formattedHitDate
      ? 'STATUS'
      : 'GOAL MET ON'
    : `SHORT BY ${goalSummary.shortBy ?? 0} ${
        goalSummary.shortBy === 1 ? 'DAY' : 'DAYS'
      }`;

  const milestoneValue = goalSummary.metFinalGoal
    ? goalSummary.alreadyMetAtSet
      ? 'Met Early'
      : formattedHitDate ?? 'Goal Met'
    : `${totalWorkouts} ${totalWorkouts === 1 ? 'day' : 'days'} logged`;

  return (
    <div className="wrapped-scene is-goal">
      <span className="wrapped-kicker">YOUR {year} GOAL</span>

      <div className="wrapped-goal-ring-block">
        <div className="wrapped-goal-ring-wrap">
          <svg viewBox="0 0 180 180" className="wrapped-goal-ring-svg" aria-hidden="true">
            <circle
              cx="90"
              cy="90"
              r={radius}
              className="wrapped-goal-ring-track"
            />
            <circle
              cx="90"
              cy="90"
              r={radius}
              className={`wrapped-goal-ring-fill ${
                goalSummary.metFinalGoal ? 'is-met' : ''
              }`}
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="wrapped-goal-ring-center">
            <span className="wrapped-goal-ring-of">You reached</span>
            <span className="wrapped-goal-ring-primary is-tabular">
              {Math.round(goalSummary.goalRatio * 100)}%
            </span>
            <span className="wrapped-goal-ring-of">of your goal</span>
            <span className="wrapped-goal-ring-days is-tabular">
              {totalWorkouts} / {goalSummary.finalGoalTarget}{' '}
              {goalSummary.finalGoalTarget === 1 ? 'day' : 'days'}
              {!goalSummary.changeLine && goalSummary.finalGoal.type === 'percent' && (
                <span className="wrapped-goal-ring-pct">
                  {' '}
                  · {goalSummary.finalGoal.value}%
                </span>
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="wrapped-goal-story">
        <div className="wrapped-goal-hero-group wrapped-goal-stagger-1">
          <span className="wrapped-goal-hero-eyebrow">{milestoneEyebrow}</span>
          <h2
            className={`wrapped-goal-hero-stat ${
              goalSummary.metFinalGoal ? 'is-gold' : ''
            }`}
          >
            {milestoneValue}
          </h2>
        </div>

        {goalSummary.changeLine && (
          <p className="wrapped-goal-takeaway wrapped-goal-stagger-2">
            {goalSummary.changeLine}
          </p>
        )}
      </div>
    </div>
  );
}

function GroupSlide({ summary }: { summary: MemberWrappedSummary }) {
  const countedCombined = useCountUp(summary.combinedWorkouts, 760, 100);
  const hasSoloAdventurerAward = summary.groupAwards.some(
    (award) => award.id === 'solo_adventurer'
  );
  const showSoloMissionsTable = !hasSoloAdventurerAward;
  const bookends = summary.yearBookendsFacts;
  const hasExtraContent = showSoloMissionsTable || Boolean(bookends);
  const needsScrollCue =
    showSoloMissionsTable &&
    (summary.soloEntries.length > (bookends ? 5 : 8) || Boolean(bookends));

  return (
    <div
      className={`wrapped-scene is-group ${
        hasExtraContent ? '' : 'is-solo-hidden'
      }`}
    >
      <span className="wrapped-kicker">YOU AND THE GROUP</span>
      <h2 className="wrapped-group-headline">
        Together you logged{' '}
        <span className="wrapped-count-reserve is-tabular">
          <span className="wrapped-count-sizer" aria-hidden="true">
            {summary.combinedWorkouts}
          </span>
          <span className="wrapped-count-live wrapped-inline-accent">
            {countedCombined}
          </span>
        </span>{' '}
        workouts.
      </h2>
      <p className="wrapped-lead">
        That&apos;s about {summary.combinedYearsEquivalent} years of daily workouts.
      </p>

      {hasExtraContent && (
        <>
          <div className="wrapped-hairline-divider" />

          <div className={`wrapped-scroll-wrap ${needsScrollCue ? 'has-fade' : ''}`}>
            <div className="wrapped-solo-open wrapped-scroll-area">
              {showSoloMissionsTable && (
                <>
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
                </>
              )}

              {bookends && (
                <div
                  className={`wrapped-bookends-section ${
                    showSoloMissionsTable ? 'has-top-gap' : ''
                  }`}
                >
                  <div className="wrapped-solo-header">
                    <span>YEAR BOOKENDS</span>
                    <span>First &amp; last workouts</span>
                  </div>
                  <ul className="wrapped-solo-list">
                    <li
                      className={`wrapped-solo-row wrapped-bookend-row ${
                        bookends.firstWorkout.memberIds.includes(summary.memberId)
                          ? 'is-self'
                          : ''
                      }`}
                    >
                      <span className="wrapped-bookend-left">
                        <span className="wrapped-bookend-tag">Rise and Grind</span>
                        <span className="wrapped-solo-name">
                          {bookends.firstWorkout.memberName}
                        </span>
                      </span>
                      <span className="wrapped-solo-count">
                        {bookends.firstWorkout.displayTime}
                      </span>
                    </li>
                    <li
                      className={`wrapped-solo-row wrapped-bookend-row ${
                        bookends.lastWorkout.memberIds.includes(summary.memberId)
                          ? 'is-self'
                          : ''
                      }`}
                    >
                      <span className="wrapped-bookend-left">
                        <span className="wrapped-bookend-tag">Caboose</span>
                        <span className="wrapped-solo-name">
                          {bookends.lastWorkout.memberName}
                        </span>
                      </span>
                      <span className="wrapped-solo-count">
                        {bookends.lastWorkout.displayTime}
                      </span>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function BestieSlide({
  bestie,
  revealed,
  onReveal,
}: {
  bestie: NonNullable<MemberWrappedSummary['bestie']>;
  revealed: boolean;
  onReveal: () => void;
}) {
  useEffect(() => {
    if (revealed || prefersReducedMotion()) return;
    const timer = window.setTimeout(() => onReveal(), 7000);
    return () => window.clearTimeout(timer);
  }, [revealed, onReveal]);

  if (!revealed) {
    return (
      <div
        className="wrapped-scene is-suspense wrapped-interactive"
        onClick={(e) => {
          e.stopPropagation();
          onReveal();
        }}
      >
        <span className="wrapped-kicker">YOUR WORKOUT BESTIE</span>
        <div className="wrapped-suspense-orb">
          <SparkleStarIcon size={26} />
        </div>
        <h2 className="wrapped-suspense-text wrapped-suspense-shimmer">
          Matching your calendar with the group...
        </h2>
        <div className="wrapped-suspense-meter" aria-hidden="true">
          <span className="wrapped-suspense-meter-fill" />
        </div>
      </div>
    );
  }

  return (
    <div className="wrapped-scene is-archetype-revealed">
      <div className="wrapped-archetype-glow" aria-hidden="true" />
      <span className="wrapped-kicker">YOUR WORKOUT BESTIE</span>
      <FavoriteBestieDoodle />
      {bestie.isMutual && (
        <div className="wrapped-mutual-tag wrapped-stagger-1">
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

function AwardsSlide({
  year,
  signedInMemberId,
  spotlights,
  introDone,
  spotlightIdx,
  showAllAwards,
  onStartAwards,
  onToggleShowAll,
}: {
  year: number;
  signedInMemberId: string;
  spotlights: WrappedAward[];
  introDone: boolean;
  spotlightIdx: number;
  showAllAwards: boolean;
  onStartAwards: () => void;
  onToggleShowAll: () => void;
}) {
  const currentAward = spotlights[Math.min(spotlightIdx, Math.max(0, spotlights.length - 1))];
  const isUserFinale = currentAward?.memberId === signedInMemberId;
  const userAwards = spotlights.filter((a) => a.memberId === signedInMemberId);
  const userAwardIdx =
    isUserFinale && currentAward ? userAwards.indexOf(currentAward) : -1;
  const userFinaleKicker =
    userAwards.length > 1 && userAwardIdx >= 0
      ? userAwardIdx === userAwards.length - 1
        ? `YOUR AWARD ${userAwardIdx + 1} OF ${userAwards.length} · FINALE`
        : `YOUR AWARD ${userAwardIdx + 1} OF ${userAwards.length}`
      : 'YOUR AWARD · FINALE';
  const needsScrollCue = spotlights.length > 4;

  if (!introDone && !showAllAwards) {
    return (
      <div
        className="wrapped-scene is-awards-intro"
        onClick={(e) => {
          e.stopPropagation();
          onStartAwards();
        }}
      >
        <div className="wrapped-awards-intro-trophies" aria-hidden="true">
          <span className="wrapped-trophy-float is-side is-left">
            <TrophyIcon size={30} />
          </span>
          <span className="wrapped-trophy-float is-center">
            <TrophyIcon size={44} />
          </span>
          <span className="wrapped-trophy-float is-side is-right">
            <TrophyIcon size={30} />
          </span>
        </div>
        <span className="wrapped-kicker">{year} GROUP HIGHLIGHTS</span>
        <h2 className="wrapped-chapter-title wrapped-awards-intro-title">
          Time for Group Awards
        </h2>
        <p className="wrapped-lead wrapped-stagger-1">
          Celebrating the standout moments from your crew this year.
        </p>
      </div>
    );
  }

  if (showAllAwards) {
    return (
      <div className="wrapped-scene is-awards-all">
        <div className="wrapped-awards-top-bar">
          <span className="wrapped-kicker">{year} GROUP AWARDS</span>
          <button
            type="button"
            className="wrapped-view-all-pill wrapped-interactive"
            onClick={(e) => {
              e.stopPropagation();
              onToggleShowAll();
            }}
          >
            Spotlight
          </button>
        </div>

        <div className={`wrapped-scroll-wrap ${needsScrollCue ? 'has-fade' : ''}`}>
          <div className="wrapped-awards-list wrapped-scroll-area">
            {spotlights.map((award) => {
              const isSelf = award.memberId === signedInMemberId;
              return (
                <div
                  key={`${award.memberId}-${award.id}`}
                  className={`wrapped-award-row is-open ${isSelf ? 'is-self' : ''}`}
                >
                  <div className="wrapped-award-row-top">
                    <span className="wrapped-award-member">
                      {award.memberName}
                      {isSelf ? ' (You)' : ''}
                    </span>
                    <span className="wrapped-award-tag">{award.title}</span>
                  </div>
                  <p className="wrapped-award-row-reason">{award.reason}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div key={`${currentAward?.memberId}-${currentAward?.id}`} className="wrapped-scene is-award-spotlight">
      <div className="wrapped-awards-top-bar">
        <span className="wrapped-kicker">
          {isUserFinale
            ? userFinaleKicker
            : `AWARD ${spotlightIdx + 1} OF ${spotlights.length}`}
        </span>
        {spotlights.length > 1 && (
          <button
            type="button"
            className="wrapped-view-all-pill wrapped-interactive"
            onClick={(e) => {
              e.stopPropagation();
              onToggleShowAll();
            }}
          >
            View all
          </button>
        )}
      </div>

      {currentAward && (
        <div className="wrapped-spotlight-body">
          <AwardDoodle awardId={currentAward.id} />
          <span className="wrapped-award-recipient wrapped-stagger-1">
            {currentAward.memberName}
          </span>
          <h2 className="wrapped-award-hero-title wrapped-archetype-title-reveal">
            {currentAward.title}
          </h2>
          <p className="wrapped-lead wrapped-stagger-2">{currentAward.reason}</p>
        </div>
      )}
    </div>
  );
}

function RecapSlide({
  summary,
  existingNextGoal,
  nextYear,
}: {
  summary: MemberWrappedSummary;
  existingNextGoal: Goal | null;
  nextYear: number;
}) {
  return (
    <div className="wrapped-scene is-poster-editorial">
      <div className="wrapped-poster-halo" aria-hidden="true" />
      <div className="wrapped-poster-editorial-top">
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

      <div className="wrapped-poster-editorial-grid">
        <span className="wrapped-crosshair-v" aria-hidden="true" />
        <span className="wrapped-crosshair-h" aria-hidden="true" />

        <div className="wrapped-poster-cell is-accent">
          <span className="wrapped-tile-label">Archetype</span>
          <span className="wrapped-poster-value">{summary.personality.title}</span>
        </div>

        <div className="wrapped-poster-cell is-accent">
          <span className="wrapped-tile-label">
            {summary.soloEntries.length < 2
              ? 'Tracked Days'
              : summary.myAwards.length > 1
              ? 'Group Awards'
              : summary.myAward
              ? 'Group Award'
              : 'Solo Missions'}
          </span>
          <span className="wrapped-poster-value">
            {summary.soloEntries.length < 2
              ? `${summary.nonPausedDays} days`
              : summary.myAwards.length > 0
              ? summary.myAwards.map((a) => a.title).join(' & ')
              : `${
                  summary.soloEntries.find(
                    (e) => e.memberId === summary.memberId
                  )?.soloDays ?? 0
                } solo days`}
          </span>
        </div>

        <div className="wrapped-poster-cell">
          <span className="wrapped-tile-label">
            {summary.isMonthSteady ? 'Monthly Rhythm' : 'Best Month(s)'}
          </span>
          <span className="wrapped-poster-value">
            {summary.isMonthSteady
              ? 'Steady'
              : formatTieList(summary.bestMonths, true)}
          </span>
          <span className="wrapped-poster-sub">
            {summary.isMonthSteady
              ? summary.quietestMonthWorkouts === summary.bestMonthWorkouts
                ? `${summary.bestMonthWorkouts} / mo`
                : `${summary.quietestMonthWorkouts}–${summary.bestMonthWorkouts} / mo`
              : `${summary.bestMonthWorkouts} ${
                  summary.bestMonthWorkouts === 1 ? 'workout' : 'workouts'
                }`}
          </span>
        </div>

        <div className="wrapped-poster-cell">
          <span className="wrapped-tile-label">
            {summary.bestie
              ? 'Workout Bestie'
              : summary.isWeekdaySteady
              ? 'Weekly Rhythm'
              : 'Power Day(s)'}
          </span>
          <span className="wrapped-poster-value">
            {summary.bestie
              ? summary.bestie.bestieName
              : summary.isWeekdaySteady
              ? 'Any day'
              : formatTieList(summary.powerDays, true)}
          </span>
          <span className="wrapped-poster-sub">
            {summary.bestie
              ? summary.bestie.matchType === 'schedule'
                ? `${summary.bestie.sharedWorkoutDays} ${
                    summary.bestie.sharedWorkoutDays === 1
                      ? 'shared day'
                      : 'shared days'
                  }`
                : summary.bestie.bestieWorkoutPercent ===
                  summary.workoutPercent
                ? `Both ${summary.workoutPercent}% active`
                : `${summary.bestie.bestieWorkoutPercent}% vs your ${summary.workoutPercent}%`
              : summary.isWeekdaySteady
              ? summary.weakestDayPercent === summary.powerDayPercent
                ? `${summary.powerDayPercent}% rate`
                : `${summary.weakestDayPercent}%–${summary.powerDayPercent}%`
              : `${summary.powerDayPercent}% workout rate`}
          </span>
        </div>
      </div>

      <div className="wrapped-poster-editorial-footer">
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
  );
}

export function WrappedModal({
  summary,
  todayDate,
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
  const hasGroupSlides = summary.soloEntries.length >= 2;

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
  slides.push('phase_ahead', 'next_goal', 'note', 'wrap_outro', 'recap');

  // Build spotlight awards queue: crew first, signed-in member's award(s) as the finale
  const crewSpotlights = summary.groupAwards.filter(
    (a) => a.memberId !== summary.memberId
  );
  const awardSpotlights: WrappedAward[] = [
    ...crewSpotlights,
    ...summary.myAwards,
  ];

  const [slideIndex, setSlideIndex] = useState(0);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [diagTab, setDiagTab] = useState<'numbers' | 'animations'>('numbers');

  const hasRhythmFlipSide = !summary.isMonthSteady || !summary.isWeekdaySteady;

  // Slide-specific interactive states
  const [rhythmRevealed, setRhythmRevealed] = useState(() => !hasRhythmFlipSide);
  const [personalityRevealed, setPersonalityRevealed] = useState(() =>
    prefersReducedMotion()
  );
  const [bestieRevealed, setBestieRevealed] = useState(() => prefersReducedMotion());
  const [awardsIntroDone, setAwardsIntroDone] = useState(false);
  const [awardSpotlightIdx, setAwardSpotlightIdx] = useState(0);
  const [showAllAwards, setShowAllAwards] = useState(false);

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

  const [viewportHeightPx, setViewportHeightPx] = useState<number | null>(() =>
    typeof window !== 'undefined' && window.visualViewport
      ? Math.round(window.visualViewport.height)
      : null
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncHeight = () => {
      setViewportHeightPx(Math.round(vv.height));
    };
    syncHeight();
    vv.addEventListener('resize', syncHeight);
    vv.addEventListener('scroll', syncHeight);
    return () => {
      vv.removeEventListener('resize', syncHeight);
      vv.removeEventListener('scroll', syncHeight);
    };
  }, []);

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
    if (activeSlide === 'rhythm' && hasRhythmFlipSide && !rhythmRevealed) {
      setRhythmRevealed(true);
      return;
    }
    if (activeSlide === 'personality' && !personalityRevealed) {
      setPersonalityRevealed(true);
      return;
    }
    if (activeSlide === 'bestie' && !bestieRevealed) {
      setBestieRevealed(true);
      return;
    }
    if (activeSlide === 'awards' && !showAllAwards) {
      if (!awardsIntroDone) {
        setAwardsIntroDone(true);
        return;
      }
      if (awardSpotlightIdx < awardSpotlights.length - 1) {
        setAwardSpotlightIdx((idx) => idx + 1);
        return;
      }
    }
    const nextIdx = Math.min(slides.length - 1, safeIndex + 1);
    if (slides[nextIdx] === 'rhythm') {
      setRhythmRevealed(!hasRhythmFlipSide);
    }
    if (slides[nextIdx] === 'personality') {
      setPersonalityRevealed(prefersReducedMotion());
    }
    if (slides[nextIdx] === 'bestie') {
      setBestieRevealed(prefersReducedMotion());
    }
    if (slides[nextIdx] === 'awards') {
      setAwardsIntroDone(false);
      setAwardSpotlightIdx(0);
      setShowAllAwards(false);
    }
    setSlideIndex(nextIdx);
  };

  const goPrev = () => {
    if (activeSlide === 'awards' && !showAllAwards) {
      if (awardSpotlightIdx > 0) {
        setAwardSpotlightIdx((idx) => idx - 1);
        return;
      }
      if (awardsIntroDone) {
        setAwardsIntroDone(false);
        return;
      }
    }
    const prevIdx = Math.max(0, safeIndex - 1);
    if (slides[prevIdx] === 'rhythm') {
      setRhythmRevealed(!hasRhythmFlipSide);
    }
    if (slides[prevIdx] === 'personality') {
      setPersonalityRevealed(true);
    }
    if (slides[prevIdx] === 'bestie') {
      setBestieRevealed(true);
    }
    if (slides[prevIdx] === 'awards') {
      setShowAllAwards(false);
      setAwardsIntroDone(true);
      setAwardSpotlightIdx(Math.max(0, awardSpotlights.length - 1));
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

  const isCustomSelected =
    existingNextGoal !== null && !existingMatchesPreset && !showStickRow;

  const footerHidesNext = activeSlide === 'cover';
  const stageKey =
    activeSlide === 'personality'
      ? `personality-${personalityRevealed ? 'open' : 'read'}`
      : activeSlide === 'bestie'
      ? `bestie-${bestieRevealed ? 'open' : 'read'}`
      : activeSlide;

  return (
    <div
      className="wrapped-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${summary.year} Wrapped`}
      style={
        viewportHeightPx !== null
          ? ({
              '--wrapped-viewport-height': `${viewportHeightPx}px`,
            } as CSSProperties)
          : undefined
      }
    >
      {/* Atmospheric animated full-screen canvas layers */}
      <div className="wrapped-ambient-glows" aria-hidden="true">
        <div className="wrapped-glow-orb is-amber" />
        <div className="wrapped-glow-orb is-crimson" />
      </div>
      <div className="wrapped-ambient-particles" aria-hidden="true">
        {AMBIENT_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="wrapped-ambient-speck"
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>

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

        {/* Active slide stage (open canvas without boxed frame except final Recap poster) */}
        <main key={stageKey} className="wrapped-stage">
          {activeSlide === 'cover' && (
            <div className="wrapped-scene is-cover">
              <div className="wrapped-cover-glow" aria-hidden="true" />
              <span className="wrapped-cover-watermark" aria-hidden="true">
                {summary.year}
              </span>
              <svg
                viewBox="0 0 320 320"
                className="wrapped-cover-orbit-svg"
                aria-hidden="true"
              >
                <circle
                  cx="160"
                  cy="160"
                  r="142"
                  fill="none"
                  stroke="#E2C15A"
                  strokeOpacity="0.16"
                  strokeWidth="1"
                  strokeDasharray="10 12"
                  className="wrapped-cover-ring-outer"
                />
                <circle
                  cx="160"
                  cy="160"
                  r="106"
                  fill="none"
                  stroke="#E2C15A"
                  strokeOpacity="0.12"
                  strokeWidth="0.9"
                  className="wrapped-cover-ring-inner"
                />
                <path
                  d="M52 160 A108 108 0 0 1 112 63"
                  fill="none"
                  stroke="#E2C15A"
                  strokeOpacity="0.3"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  className="wrapped-cover-ring-outer"
                />
              </svg>
              <SparkleStarIcon
                size={13}
                className="wrapped-cover-sparkle c1"
              />
              <SparkleStarIcon
                size={10}
                className="wrapped-cover-sparkle c2"
              />
              <SparkleStarIcon
                size={12}
                className="wrapped-cover-sparkle c3"
              />
              <SparkleStarIcon
                size={9}
                className="wrapped-cover-sparkle c4"
              />

              <div className="wrapped-cover-emblem">
                <CoverEmblem />
              </div>
              <span className="wrapped-kicker wrapped-stagger-1">
                YOUR YEAR IN REVIEW
              </span>
              <h1 className="wrapped-hero-title wrapped-stagger-2">
                {summary.memberName}&apos;s {summary.year}
              </h1>
              <p className="wrapped-lead wrapped-stagger-3">
                Every workout, rhythm shift, milestone, and group moment from{' '}
                {summary.year} in one story.
              </p>
              <button
                type="button"
                className="wrapped-start-pill-btn wrapped-stagger-4"
                onClick={goNext}
              >
                <span>Start Wrapped</span>
                <span className="wrapped-start-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
          )}

          {activeSlide === 'phase_personal' && (
            <div className="wrapped-scene is-chapter">
              <span className="wrapped-chapter-watermark" aria-hidden="true">
                01
              </span>
              <span className="wrapped-kicker">PART ONE</span>
              <h2 className="wrapped-chapter-title">Your Year</h2>
              <p className="wrapped-lead wrapped-stagger-1">
                A look back at your workouts, habits, and highlights from{' '}
                {summary.year}.
              </p>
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
            <PersonalitySlide
              summary={summary}
              revealed={personalityRevealed}
              onReveal={() => setPersonalityRevealed(true)}
            />
          )}

          {activeSlide === 'goal' && summary.goalSummary && (
            <GoalSlide
              year={summary.year}
              goalSummary={summary.goalSummary}
              totalWorkouts={summary.totalWorkouts}
            />
          )}

          {activeSlide === 'dots' && (
            <div className="wrapped-scene is-dots">
              <span className="wrapped-kicker">YEAR IN DOTS</span>
              <h2 className="wrapped-section-title">
                All {summary.yearDots.length} days of {summary.year}
              </h2>

              <div
                className="wrapped-dots-grid is-open"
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
            <div className="wrapped-scene is-chapter">
              <span className="wrapped-chapter-watermark" aria-hidden="true">
                02
              </span>
              <span className="wrapped-kicker">PART TWO</span>
              <h2 className="wrapped-chapter-title">Your Group</h2>
              <p className="wrapped-lead wrapped-stagger-1">
                You didn&apos;t train in a vacuum. Here&apos;s how the whole group
                showed up together.
              </p>
            </div>
          )}

          {activeSlide === 'group' && <GroupSlide summary={summary} />}

          {activeSlide === 'bestie' && summary.bestie && (
            <BestieSlide
              bestie={summary.bestie}
              revealed={bestieRevealed}
              onReveal={() => setBestieRevealed(true)}
            />
          )}

          {activeSlide === 'awards' && (
            <AwardsSlide
              year={summary.year}
              signedInMemberId={summary.memberId}
              spotlights={awardSpotlights}
              introDone={awardsIntroDone}
              spotlightIdx={awardSpotlightIdx}
              showAllAwards={showAllAwards}
              onStartAwards={() => setAwardsIntroDone(true)}
              onToggleShowAll={() => setShowAllAwards((prev) => !prev)}
            />
          )}

          {activeSlide === 'phase_ahead' && (
            <div className="wrapped-scene is-chapter">
              <span className="wrapped-chapter-watermark" aria-hidden="true">
                03
              </span>
              <span className="wrapped-kicker">PART THREE</span>
              <h2 className="wrapped-chapter-title">What&apos;s Next</h2>
              <p className="wrapped-lead wrapped-stagger-1">
                Lock in your {nextYear} pace and optionally seal a note for your
                future self.
              </p>
            </div>
          )}

          {activeSlide === 'next_goal' && (
            <div className="wrapped-scene is-next-goal wrapped-interactive">
              <span className="wrapped-kicker">LOOKING AHEAD</span>
              <h2 className="wrapped-section-title">Set your {nextYear} goal</h2>
              <p className="wrapped-lead wrapped-next-goal-lead">
                {summary.recommendation.customOnly
                  ? `Choose a custom target for ${nextYear}.`
                  : `You hit ${summary.workoutPercent}% in ${summary.year}. Pick your pace:`}
              </p>

              {!canEditNextYearGoalInWrapped ? (
                <div className="wrapped-readonly-goal">
                  <span className="wrapped-readonly-goal-value">
                    {existingNextGoal
                      ? describeGoal(existingNextGoal, nextYear)
                      : `No ${nextYear} goal set`}
                  </span>
                  <span className="wrapped-stat-label">
                    {todayDate < `${summary.year}-12-18`
                      ? `Goal selection for ${nextYear} opens in late December.`
                      : 'Goal changes after January 1 are made in Settings.'}
                  </span>
                </div>
              ) : (
                <div className="wrapped-goal-options is-open wrapped-scroll-area">
                  {showStickRow && existingNextGoal && (
                    <>
                      <p className="wrapped-existing-goal-callout">
                        You already have a {nextYear} goal set.
                      </p>
                      <button
                        type="button"
                        className="wrapped-goal-option is-open is-stick is-selected"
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
                        <span className="wrapped-goal-option-pill is-gold is-active">
                          <CheckIcon size={12} />
                          <span>Current</span>
                        </span>
                      </button>
                    </>
                  )}

                  {summary.recommendation.options.map((opt) => {
                    const isActive =
                      existingNextGoal?.type === 'percent' &&
                      existingNextGoal.value === opt.percent;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`wrapped-goal-option is-open ${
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
                    className={`wrapped-goal-option is-open ${
                      isCustomSelected ? 'is-selected' : ''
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
                        {isCustomSelected && existingNextGoal
                          ? `Current: ${describeGoal(existingNextGoal, nextYear)}`
                          : 'Enter your own % or workout days'}
                      </span>
                    </div>
                    <span
                      className={
                        isCustomSelected
                          ? 'wrapped-goal-option-pill is-active'
                          : 'wrapped-goal-custom-action'
                      }
                    >
                      <span>Edit</span>
                      {!isCustomSelected && <ChevronRightIcon size={14} />}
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
                      Skip, no {nextYear} goal for now
                    </button>
                  )}
                </div>
              )}

              {goalToastMsg && (
                <div className="wrapped-inline-toast" role="status">
                  <CheckIcon size={13} className="wrapped-inline-toast-icon" />
                  <span className="wrapped-inline-toast-text">{goalToastMsg}</span>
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
              className={`wrapped-scene is-note ${
                noteStatus.hasNextYearNote ? 'is-note-flight' : 'wrapped-interactive'
              }`}
            >
              <div className="wrapped-cover-glow" aria-hidden="true" />
              <span className="wrapped-note-watermark" aria-hidden="true">
                {nextYear}
              </span>
              <SparkleStarIcon
                size={12}
                className="wrapped-cover-sparkle c1"
              />
              <SparkleStarIcon
                size={10}
                className="wrapped-cover-sparkle c2"
              />
              <SparkleStarIcon
                size={11}
                className="wrapped-cover-sparkle c4"
              />

              <div className="wrapped-cover-emblem">
                <NoteEmblem />
              </div>

              {noteStatus.incomingNote && (
                <div className="wrapped-incoming-note-open">
                  <span className="wrapped-incoming-note-label">
                    FROM YOUR PAST SELF
                  </span>
                  <p className="wrapped-incoming-note-text">
                    &ldquo;{noteStatus.incomingNote}&rdquo;
                  </p>
                </div>
              )}

              {noteStatus.hasNextYearNote ? (
                <div className="wrapped-note-sealed-open">
                  {sealFlightPhase === 'flying' ? (
                    <div className="wrapped-owl-flight-wrap" aria-live="polite">
                      <div className="wrapped-owl-letter">
                        <div className="wrapped-seal-emblem is-winged">
                          <MailSealIcon size={34} />
                          <span className="wrapped-seal-lock-pip">
                            <LockIcon size={12} />
                          </span>
                        </div>
                        <SparkleStarIcon size={14} className="wrapped-owl-sparkle s1" />
                        <SparkleStarIcon size={11} className="wrapped-owl-sparkle s2" />
                        <SparkleStarIcon size={15} className="wrapped-owl-sparkle s3" />
                      </div>
                      <h3 className="wrapped-seal-title wrapped-flight-caption">
                        Sending to {nextYear}...
                      </h3>
                    </div>
                  ) : (
                    <>
                      <div className="wrapped-seal-emblem wrapped-stagger-1">
                        <MailSealIcon size={30} />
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
                    A note to future you
                  </h2>
                  <div className="wrapped-note-keepsake">
                    <span className="wrapped-note-to-stamp">
                      To: {nextYear} Me
                    </span>
                    <textarea
                      className="wrapped-note-textarea is-open"
                      rows={4}
                      maxLength={500}
                      placeholder="Drop a thought, goal, or reminder..."
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      onFocus={(e) => {
                        const el = e.currentTarget;
                        window.setTimeout(() => {
                          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                        }, 160);
                      }}
                      disabled={isSavingNote}
                    />
                  </div>
                  <p className="wrapped-note-privacy">
                    Shared passcode, keep it light, nothing sensitive.
                  </p>
                  {noteFeedback && (
                    <p className="wrapped-feedback is-success">{noteFeedback}</p>
                  )}
                  <div className="wrapped-note-cta-stack">
                    <button
                      type="button"
                      className={`wrapped-note-save-pill ${
                        noteText.trim().length > 0 && !isSavingNote ? 'is-ready' : ''
                      }`}
                      disabled={isSavingNote || noteText.trim().length === 0}
                      onClick={handleSaveNote}
                    >
                      <span>{isSavingNote ? 'Sealing...' : 'Save note'}</span>
                      {!isSavingNote && (
                        <span className="wrapped-start-arrow" aria-hidden="true">
                          →
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="wrapped-note-skip-link"
                      disabled={isSavingNote}
                      onClick={goNext}
                    >
                      Skip for now
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeSlide === 'wrap_outro' && (
            <div className="wrapped-scene is-recap-intro">
              <div className="wrapped-poster-halo" aria-hidden="true" />
              <SparkleStarIcon size={20} className="wrapped-recap-intro-star" />
              <h2 className="wrapped-chapter-title">That&apos;s a wrap.</h2>
              <p className="wrapped-recap-intro-year wrapped-stagger-2">
                Same time next year?
              </p>
            </div>
          )}

          {activeSlide === 'recap' && (
            <RecapSlide
              summary={summary}
              existingNextGoal={existingNextGoal}
              nextYear={nextYear}
            />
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
              <h2>
                {diagTab === 'animations'
                  ? 'Wrapped Animations Gallery'
                  : `${summary.year} Rules & Member Numbers`}
              </h2>
              <div className="wrapped-diag-header-actions">
                <div className="wrapped-diag-tabs" role="tablist" aria-label="Preview view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={diagTab === 'numbers'}
                    className={`wrapped-diag-tab ${diagTab === 'numbers' ? 'is-active' : ''}`}
                    onClick={() => setDiagTab('numbers')}
                  >
                    Numbers
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={diagTab === 'animations'}
                    className={`wrapped-diag-tab ${diagTab === 'animations' ? 'is-active' : ''}`}
                    onClick={() => setDiagTab('animations')}
                  >
                    Animations
                  </button>
                </div>
                <button
                  type="button"
                  className="wrapped-close-btn"
                  onClick={() => setShowDiagnostics(false)}
                  aria-label="Close table"
                >
                  <XIcon size={18} />
                </button>
              </div>
            </div>
            {diagTab === 'animations' ? (
              <div className="wrapped-diag-table-wrap">
                <WrappedDoodleGallery embedded />
              </div>
            ) : (
              <>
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
                        <th>Same-Day</th>
                        <th>1st/Last</th>
                        <th>Plan Kept</th>
                        <th>Goal Δ</th>
                        <th>Wks %</th>
                        <th>Final Goal</th>
                        <th>Hit Date</th>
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
                          <td>{d.sameDayLogs}</td>
                          <td>{d.lineLeaderDays}/{d.nightOwlDays}</td>
                          <td>
                            {d.planFollowThroughPct !== null
                              ? `${d.planFollowThroughPct}% (${d.plannedKeptDays}/${d.plannedDays})`
                              : '—'}
                          </td>
                          <td>{d.collapsedGoalChanges}</td>
                          <td>
                            {d.activeWeeksPct !== null ? `${d.activeWeeksPct}%` : '—'}
                          </td>
                          <td>
                            {d.finalGoalPct !== null ? `${d.finalGoalPct}%` : '—'}
                          </td>
                          <td>{d.goalHitDate ?? '—'}</td>
                          <td>{d.personalityTitle}</td>
                          <td title={d.awardReason}>{d.awardTitle}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
