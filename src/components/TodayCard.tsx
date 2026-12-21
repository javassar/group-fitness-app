import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import type { DayLog, DayStatus } from '../data/types';
import { formatDateLong, getCurrentWeekDates } from '../lib/dates';
import type { WorkoutCelebrationInfo } from '../lib/goals';
import {
  getActiveThemeId,
  getThemeCelebrationStyle,
  getThemeConfettiColors,
} from '../lib/themes';
import { fireSparkleBurst } from '../lib/sparkleBurst';
import { fireGhostBurst, fireHeartBurst } from '../lib/ghostBurst';

const SPARKLE_STAR_PATH =
  'M50 0 Q59 41 100 50 Q59 59 50 100 Q41 59 0 50 Q41 41 50 0 Z';
const CRESCENT_MOON_PATH =
  'M68 6 C34 10 14 30 14 50 C14 70 34 90 68 94 C44 82 36 66 36 50 C36 34 44 18 68 6 Z';
const FIVE_POINT_STAR_PATH =
  'M50 2 L61.8 33.8 L95.7 35.2 L69 56.2 L78.2 88.8 L50 70 L21.8 88.8 L31 56.2 L4.3 35.2 L38.2 33.8 Z';
const PEPPERMINT_SWIRL_PATH =
  'M50 4 C75.4 4 96 24.6 96 50 C96 75.4 75.4 96 50 96 C24.6 96 4 75.4 4 50 C4 24.6 24.6 4 50 4 Z M50 13 C29.6 13 13 29.6 13 50 C13 70.4 29.6 87 50 87 C70.4 87 87 70.4 87 50 C87 29.6 70.4 13 50 13 Z M50 50 C46 34 48 20 52 12 C64 13 74 18 81 27 C67 31 56 39 50 50 Z M50 50 C66 46 80 48 88 52 C87 64 82 74 73 81 C69 67 61 56 50 50 Z M50 50 C54 66 52 80 48 88 C36 87 26 82 19 73 C33 69 44 61 50 50 Z M50 50 C34 54 20 52 12 48 C13 36 18 26 27 19 C31 33 39 44 50 50 Z M50 41 C55 41 59 45 59 50 C59 55 55 59 50 59 C45 59 41 55 41 50 C41 45 45 41 50 41 Z';
const FIREWORK_BURST_PATH =
  'M50 2 L55.4 37.1 L83.9 16.1 L62.9 44.6 L98 50 L62.9 55.4 L83.9 83.9 L55.4 62.9 L50 98 L44.6 62.9 L16.1 83.9 L37.1 55.4 L2 50 L37.1 44.6 L16.1 16.1 L44.6 37.1 Z';
const HOLLOW_BUBBLE_PATH =
  'M50 6 C74.3 6 94 25.7 94 50 C94 74.3 74.3 94 50 94 C25.7 94 6 74.3 6 50 C6 25.7 25.7 6 50 6 Z M50 22 C34.5 22 22 34.5 22 50 C22 65.5 34.5 78 50 78 C65.5 78 78 65.5 78 50 C78 34.5 65.5 22 50 22 Z';
const SOLID_BUBBLE_PATH =
  'M50 14 C69.9 14 86 30.1 86 50 C86 69.9 69.9 86 50 86 C30.1 86 14 69.9 14 50 C14 30.1 30.1 14 50 14 Z';

type CustomCelebrationKey =
  | 'moons'
  | 'christmas'
  | 'americana'
  | 'newyears';

interface BurstConfig {
  particleCount: number;
  spread: number;
  angle?: number;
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

interface OverlayCanvasState {
  fireCount: number;
  canvas: HTMLCanvasElement | null;
  cannon: confetti.CreateTypes | null;
}

const customOverlayState: OverlayCanvasState = {
  fireCount: 0,
  canvas: null,
  cannon: null,
};

const goalOverlayState: OverlayCanvasState = {
  fireCount: 0,
  canvas: null,
  cannon: null,
};

function fireOnOverlayCanvas(
  state: OverlayCanvasState,
  burstOptionsList: ReadonlyArray<confetti.Options>,
  filter = ''
): void {
  if (typeof document === 'undefined' || burstOptionsList.length === 0) return;

  if (!state.canvas || !state.cannon) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '220';
    state.canvas = canvas;
    state.cannon = confetti.create(canvas, {
      resize: true,
      useWorker: false,
    });
  }

  state.canvas.style.filter = filter;

  if (!document.body.contains(state.canvas)) {
    document.body.appendChild(state.canvas);
  }

  state.fireCount += burstOptionsList.length;
  const cleanup = () => {
    state.fireCount = Math.max(0, state.fireCount - 1);
    if (
      state.fireCount === 0 &&
      state.canvas &&
      document.body.contains(state.canvas)
    ) {
      document.body.removeChild(state.canvas);
    }
  };

  for (const options of burstOptionsList) {
    const promise = state.cannon(options);
    if (promise) promise.then(cleanup, cleanup);
    else cleanup();
  }
}

const cachedCustomShapes: Partial<Record<CustomCelebrationKey, confetti.Shape[]>> = {};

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

function fireGlowCelebration(
  style: CustomCelebrationKey,
  colors: string[],
  customBursts?: ReadonlyArray<Partial<BurstConfig>>
): void {
  const preset = CELEBRATION_PRESETS[style];
  const shapes = getCustomShapes(style);
  const burstsToFire: ReadonlyArray<BurstConfig> = customBursts
    ? customBursts.map((override) => ({
        ...preset.bursts[0],
        ...override,
      }))
    : preset.bursts;

  fireOnOverlayCanvas(
    customOverlayState,
    burstsToFire.map((burst) => ({
      origin: { y: 0.65 },
      ...burst,
      colors,
      shapes,
      disableForReducedMotion: true,
    })),
    preset.filter
  );
}
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DumbbellIcon,
  LightningIcon,
  SparkleStarIcon,
  StarCrestIcon,
  TrophyIcon,
  XIcon,
} from './Icons';

export interface TodayCardCelebrationHandle {
  replayGoalCelebration: (info: WorkoutCelebrationInfo) => void;
  clearCelebration: () => void;
}

interface RibbonCounterProps {
  target: number;
  unitWord: string;
}

function RibbonCounter({ target, unitWord }: RibbonCounterProps) {
  const [count, setCount] = useState(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return target;
    }
    return 0;
  });
  const [hasLanded, setHasLanded] = useState(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return true;
    }
    return target <= 0;
  });

  useEffect(() => {
    if (target <= 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const delayMs = 2600;
    const durationMs = 2200;
    let rafId = 0;
    const startAt = performance.now() + delayMs;

    const tick = (now: number) => {
      if (now < startAt) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const raw = Math.min(1, (now - startAt) / durationMs);
      const eased = 1 - Math.pow(1 - raw, 3);
      const nextVal = Math.round(eased * target);
      setCount(nextVal);

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setCount(target);
        setHasLanded(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target]);

  return (
    <span className="celebration-ribbon-subtitle">
      <span className={`celebration-count-num${hasLanded ? ' is-landed' : ''}`}>
        {count}
      </span>{' '}
      / {target} {unitWord}
    </span>
  );
}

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
  celebrationInfo?: WorkoutCelebrationInfo | null;
  goalMet?: boolean;
  celebrationHandleRef?: RefObject<TodayCardCelebrationHandle | null>;
  onGoalCompleted?: () => void;
  onCelebrationCancelled?: () => void;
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
  celebrationInfo = null,
  goalMet = false,
  celebrationHandleRef,
  onGoalCompleted,
  onCelebrationCancelled,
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
  const [prevGoalMet, setPrevGoalMet] = useState(goalMet);
  const workoutCircleRef = useRef<HTMLSpanElement | null>(null);
  const [activeCelebration, setActiveCelebration] = useState<{
    id: number;
    text: string;
    subtitle: string | null;
    goalTargetCount: number | null;
    goalUnitWord: string | null;
    isGoalCompletion: boolean;
    isFinalCountdown: boolean;
  } | null>(null);
  const celebrationSeqRef = useRef(0);
  const celebrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finaleTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  if (goalMet !== prevGoalMet) {
    setPrevGoalMet(goalMet);
    if (!goalMet && activeCelebration?.isGoalCompletion) {
      setActiveCelebration(null);
    }
  }

  useEffect(() => {
    return () => {
      if (celebrationTimerRef.current !== null) {
        clearTimeout(celebrationTimerRef.current);
      }
      for (const t of finaleTimersRef.current) {
        clearTimeout(t);
      }
      finaleTimersRef.current = [];
    };
  }, []);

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

  const clearPendingCelebrationTimers = () => {
    if (celebrationTimerRef.current !== null) {
      clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = null;
    }
    for (const t of finaleTimersRef.current) {
      clearTimeout(t);
    }
    finaleTimersRef.current = [];
  };

  const cancelCelebration = () => {
    clearPendingCelebrationTimers();
    setActiveCelebration(null);
    onCelebrationCancelled?.();
  };

  const runCelebration = (
    info: WorkoutCelebrationInfo | null,
    options: { skipHaptics?: boolean } = {}
  ) => {
    const isGoalCompletion = Boolean(info?.isGoalCompletion);
    const isFinalCountdown = Boolean(info?.isFinalCountdown);
    const hasOverlayMessage = Boolean(info?.message);

    clearPendingCelebrationTimers();

    if (info?.message) {
      celebrationSeqRef.current += 1;
      setActiveCelebration({
        id: celebrationSeqRef.current,
        text: info.message,
        subtitle: info.subtitle,
        goalTargetCount: info.goalTargetCount,
        goalUnitWord: info.goalUnitWord,
        isGoalCompletion,
        isFinalCountdown,
      });
      celebrationTimerRef.current = setTimeout(() => {
        setActiveCelebration(null);
        celebrationTimerRef.current = null;
      }, isGoalCompletion ? 10250 : 2400);
    } else {
      setActiveCelebration(null);
    }

    if (isGoalCompletion) {
      onGoalCompleted?.();
    }

    if (
      !options.skipHaptics &&
      typeof navigator !== 'undefined' &&
      'vibrate' in navigator
    ) {
      try {
        navigator.vibrate(isGoalCompletion ? [20, 40, 25] : 20);
      } catch {
        // Ignore if vibration is blocked or unsupported on the device
      }
    }
    try {
      const activeTheme = getActiveThemeId();
      const baseColors = getThemeConfettiColors(activeTheme);
      const colors = isGoalCompletion
        ? [...baseColors, '#F5D061', '#FFF3C4']
        : baseColors;
      const style = getThemeCelebrationStyle(activeTheme);

      const isParticleHelperTheme =
        style === 'sparkles' ||
        style === 'snowflakes' ||
        style === 'thanksgiving' ||
        style === 'halloween' ||
        style === 'valentines';

      const fireBurst = (
        originOverride?: { x: number; y: number },
        wave: 'center' | 'climax' | 'encoreLeft' | 'encoreRight' | 'encoreTop' = 'center'
      ) => {
        if (isParticleHelperTheme) {
          const rect = workoutCircleRef.current?.getBoundingClientRect();
          const origin =
            originOverride ??
            (rect
              ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
              : undefined);
          if (style === 'halloween') {
            fireGhostBurst(origin);
          } else if (style === 'valentines') {
            fireHeartBurst(colors, origin);
          } else if (style === 'thanksgiving') {
            fireSparkleBurst(colors, origin, 'harvest');
          } else {
            fireSparkleBurst(
              colors,
              origin,
              style === 'snowflakes' ? 'snowflake' : 'sparkle'
            );
          }
          return;
        }

        if (style !== 'confetti') {
          if (wave === 'climax') {
            fireGlowCelebration(style, colors, [
              { particleCount: 22, angle: 58, spread: 60, origin: { x: 0.1, y: 0.66 } },
              { particleCount: 22, angle: 122, spread: 60, origin: { x: 0.9, y: 0.66 } },
            ]);
          } else if (wave === 'encoreLeft') {
            fireGlowCelebration(style, colors, [
              { particleCount: 26, angle: 310, spread: 75, origin: { x: 0.15, y: 0.18 } },
            ]);
          } else if (wave === 'encoreRight') {
            fireGlowCelebration(style, colors, [
              { particleCount: 26, angle: 230, spread: 75, origin: { x: 0.85, y: 0.18 } },
            ]);
          } else if (wave === 'encoreTop') {
            fireGlowCelebration(style, colors, [
              { particleCount: 24, angle: 290, spread: 90, origin: { x: 0.25, y: 0.1 } },
              { particleCount: 24, angle: 250, spread: 90, origin: { x: 0.75, y: 0.1 } },
            ]);
          } else {
            fireGlowCelebration(style, colors);
          }
          return;
        }

        if (wave === 'climax') {
          fireOnOverlayCanvas(goalOverlayState, [
            {
              particleCount: 38,
              angle: 55,
              spread: 64,
              origin: { x: 0.1, y: 0.66 },
              colors,
              scalar: 1,
              ticks: 210,
              disableForReducedMotion: true,
            },
            {
              particleCount: 38,
              angle: 125,
              spread: 64,
              origin: { x: 0.9, y: 0.66 },
              colors,
              scalar: 1,
              ticks: 210,
              disableForReducedMotion: true,
            },
          ]);
        } else if (wave === 'encoreLeft') {
          fireOnOverlayCanvas(goalOverlayState, [
            {
              particleCount: 44,
              angle: 312,
              spread: 80,
              startVelocity: 42,
              origin: { x: 0.12, y: 0.18 },
              colors,
              scalar: 1.05,
              ticks: 210,
              disableForReducedMotion: true,
            },
          ]);
        } else if (wave === 'encoreRight') {
          fireOnOverlayCanvas(goalOverlayState, [
            {
              particleCount: 44,
              angle: 228,
              spread: 80,
              startVelocity: 42,
              origin: { x: 0.88, y: 0.18 },
              colors,
              scalar: 1.05,
              ticks: 210,
              disableForReducedMotion: true,
            },
          ]);
        } else if (wave === 'encoreTop') {
          fireOnOverlayCanvas(goalOverlayState, [
            {
              particleCount: 45,
              angle: 285,
              spread: 100,
              startVelocity: 45,
              origin: { x: 0.25, y: 0.12 },
              colors,
              scalar: 1.1,
              ticks: 220,
              disableForReducedMotion: true,
            },
            {
              particleCount: 45,
              angle: 255,
              spread: 100,
              startVelocity: 45,
              origin: { x: 0.75, y: 0.12 },
              colors,
              scalar: 1.1,
              ticks: 220,
              disableForReducedMotion: true,
            },
          ]);
        } else if (isGoalCompletion || hasOverlayMessage) {
          fireOnOverlayCanvas(goalOverlayState, [
            {
              particleCount: isGoalCompletion ? 65 : 50,
              spread: isGoalCompletion ? 85 : 70,
              origin: { y: 0.65 },
              colors,
              scalar: isGoalCompletion ? 1 : 0.9,
              ticks: isGoalCompletion ? 220 : 200,
              disableForReducedMotion: true,
            },
          ]);
        } else {
          confetti({
            particleCount: 50,
            spread: 70,
            origin: { y: 0.65 },
            colors,
            scalar: 0.9,
            ticks: 200,
            zIndex: 100,
            disableForReducedMotion: true,
          });
        }
      };

      if (isGoalCompletion) {
        for (const t of finaleTimersRef.current) {
          clearTimeout(t);
        }
        finaleTimersRef.current = [];

        const scheduleBurst = (delayMs: number, run: () => void) => {
          const timer = setTimeout(() => {
            finaleTimersRef.current = finaleTimersRef.current.filter((t) => t !== timer);
            if (
              typeof window !== 'undefined' &&
              window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
            ) {
              return;
            }
            run();
          }, delayMs);
          finaleTimersRef.current.push(timer);
        };

        // Hold confetti through the lingering blackout & spotlight swivel, firing as the beam reveals the text (~2.08s)
        scheduleBurst(2080, () => {
          fireBurst();
        });

        // Climax side-cannons fire 250ms after the count-up lands (2600ms + 2200ms = 4800ms)
        scheduleBurst(5050, () => {
          if (isParticleHelperTheme) {
            const w = typeof window !== 'undefined' ? window.innerWidth : 390;
            const h = typeof window !== 'undefined' ? window.innerHeight : 844;
            fireBurst({ x: w * 0.14, y: h * 0.64 }, 'climax');
            fireBurst({ x: w * 0.86, y: h * 0.64 }, 'climax');
          } else {
            fireBurst(undefined, 'climax');
          }
        });

        // Final Encore 3-shot confetti volley (7.40s, 7.75s, 8.10s)
        scheduleBurst(7400, () => {
          if (isParticleHelperTheme) {
            const w = typeof window !== 'undefined' ? window.innerWidth : 390;
            const h = typeof window !== 'undefined' ? window.innerHeight : 844;
            fireBurst({ x: w * 0.16, y: h * 0.2 }, 'encoreLeft');
          } else {
            fireBurst(undefined, 'encoreLeft');
          }
        });
        scheduleBurst(7750, () => {
          if (isParticleHelperTheme) {
            const w = typeof window !== 'undefined' ? window.innerWidth : 390;
            const h = typeof window !== 'undefined' ? window.innerHeight : 844;
            fireBurst({ x: w * 0.84, y: h * 0.2 }, 'encoreRight');
          } else {
            fireBurst(undefined, 'encoreRight');
          }
        });
        scheduleBurst(8100, () => {
          if (isParticleHelperTheme) {
            const w = typeof window !== 'undefined' ? window.innerWidth : 390;
            const h = typeof window !== 'undefined' ? window.innerHeight : 844;
            fireBurst({ x: w * 0.28, y: h * 0.16 }, 'encoreTop');
            fireBurst({ x: w * 0.72, y: h * 0.16 }, 'encoreTop');
          } else {
            fireBurst(undefined, 'encoreTop');
          }
        });
      } else {
        fireBurst();
      }
    } catch {
      // Ignore if confetti fails
    }
  };

  const runCelebrationRef = useRef(runCelebration);
  const cancelCelebrationRef = useRef(cancelCelebration);
  useEffect(() => {
    runCelebrationRef.current = runCelebration;
    cancelCelebrationRef.current = cancelCelebration;
  });

  useImperativeHandle(
    celebrationHandleRef,
    () => ({
      replayGoalCelebration: (info: WorkoutCelebrationInfo) => {
        runCelebrationRef.current(info, { skipHaptics: true });
      },
      clearCelebration: () => {
        cancelCelebrationRef.current();
      },
    }),
    []
  );

  const triggerCelebration = () => {
    runCelebration(celebrationInfo);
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
    cancelCelebration();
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
    cancelCelebration();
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
          const isCompleted = !isBeforeYear && dayStatus === 'worked_out';

          let dotClass = 'is-missed';
          let statusText = 'Not logged';

          if (isBeforeYear) {
            dotClass = 'is-future';
            statusText = 'Prior year';
          } else if (isCompleted) {
            dotClass = 'is-completed';
            statusText = 'Worked out';
          } else if (isFuture) {
            dotClass = 'is-future';
            statusText = 'Upcoming';
          } else if (dayStatus === 'no_workout') {
            dotClass = 'is-rest';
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
          <span ref={workoutCircleRef} className="btn-circle btn-workout-circle">
            <CheckIcon size={30} />
            <span className="candy-stamp" aria-hidden="true">
              <span>WORKED</span>
              <span>OUT</span>
            </span>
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
            <span className="candy-stamp" aria-hidden="true">
              <span>NO WORKOUT</span>
              {isToday && <span>TODAY</span>}
            </span>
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

      {activeCelebration &&
        typeof document !== 'undefined' &&
        createPortal(
          <div key={activeCelebration.id} aria-live="polite">
            <div
              className={`celebration-scrim${
                activeCelebration.isGoalCompletion ? ' is-blackout' : ' is-countdown'
              }`}
              aria-hidden="true"
            />
            {activeCelebration.isGoalCompletion && (
              <div className="celebration-spotlight-rig" aria-hidden="true">
                <div className="celebration-spotlight-cone" />
                <div className="celebration-spotlight-cone-left" />
                <div className="celebration-spotlight-cone-right" />
                <div className="celebration-spotlight-pool" />
              </div>
            )}
            <div className="celebration-fullscreen-layer">
              <div
                className={`celebration-fullscreen-stage${
                  activeCelebration.isGoalCompletion ? '' : ' is-countdown'
                }`}
              >
                <div
                  className={`celebration-ribbon-halo${
                    activeCelebration.isGoalCompletion ? '' : ' is-countdown'
                  }`}
                  aria-hidden="true"
                />
                {activeCelebration.isGoalCompletion && (
                  <>
                    <SparkleStarIcon
                      className="celebration-corner-sparkle is-tl"
                      size={15}
                    />
                    <SparkleStarIcon
                      className="celebration-corner-sparkle is-tr"
                      size={13}
                    />
                    <SparkleStarIcon
                      className="celebration-corner-sparkle is-bl"
                      size={12}
                    />
                    <SparkleStarIcon
                      className="celebration-corner-sparkle is-br"
                      size={16}
                    />
                  </>
                )}

                <div
                  className={`celebration-text-hero${
                    activeCelebration.isGoalCompletion ? '' : ' is-countdown'
                  }${
                    activeCelebration.isFinalCountdown ? ' is-final-countdown' : ''
                  }`}
                >
                  <div className="celebration-ribbon-title-row">
                    {activeCelebration.isGoalCompletion && (
                      <StarCrestIcon className="celebration-crest" size={26} />
                    )}
                    <span className="celebration-ribbon-title">
                      {activeCelebration.text}
                    </span>
                    {activeCelebration.isGoalCompletion && (
                      <StarCrestIcon className="celebration-crest" size={26} />
                    )}
                  </div>
                  {activeCelebration.goalTargetCount !== null &&
                  activeCelebration.goalUnitWord ? (
                    <RibbonCounter
                      target={activeCelebration.goalTargetCount}
                      unitWord={activeCelebration.goalUnitWord}
                    />
                  ) : (
                    activeCelebration.subtitle && (
                      <span className="celebration-ribbon-subtitle">
                        {activeCelebration.subtitle}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
            {activeCelebration.isGoalCompletion && (
              <>
                <div className="celebration-spiral-layer" aria-hidden="true">
                  <div className="celebration-spiral-track is-t1">
                    <div className="celebration-spiral-orbit is-cw">
                      <DumbbellIcon className="celebration-spiral-prop is-gold" size={34} />
                    </div>
                  </div>
                  <div className="celebration-spiral-track is-t2">
                    <div className="celebration-spiral-orbit is-ccw">
                      <TrophyIcon className="celebration-spiral-prop is-accent" size={32} />
                    </div>
                  </div>
                  <div className="celebration-spiral-track is-t3">
                    <div className="celebration-spiral-orbit is-cw-fast">
                      <StarCrestIcon className="celebration-spiral-prop is-white" size={28} />
                    </div>
                  </div>
                  <div className="celebration-spiral-track is-t4">
                    <div className="celebration-spiral-orbit is-ccw-fast">
                      <LightningIcon className="celebration-spiral-prop is-gold" size={30} />
                    </div>
                  </div>
                  <div className="celebration-spiral-track is-t5">
                    <div className="celebration-spiral-orbit is-cw">
                      <TrophyIcon className="celebration-spiral-prop is-gold" size={28} />
                    </div>
                  </div>
                  <div className="celebration-spiral-track is-t6">
                    <div className="celebration-spiral-orbit is-ccw">
                      <DumbbellIcon className="celebration-spiral-prop is-white" size={30} />
                    </div>
                  </div>
                  <div className="celebration-spiral-track is-t7">
                    <div className="celebration-spiral-orbit is-cw-fast">
                      <SparkleStarIcon className="celebration-spiral-prop is-accent" size={26} />
                    </div>
                  </div>
                  <div className="celebration-spiral-track is-t8">
                    <div className="celebration-spiral-orbit is-ccw-fast">
                      <LightningIcon className="celebration-spiral-prop is-white" size={26} />
                    </div>
                  </div>
                </div>
                <div className="celebration-chaos-layer" aria-hidden="true">
                  <div className="celebration-chaos-item is-c1">
                    <TrophyIcon className="celebration-spiral-prop is-gold" size={38} />
                  </div>
                  <div className="celebration-chaos-item is-c2">
                    <DumbbellIcon className="celebration-spiral-prop is-accent" size={40} />
                  </div>
                  <div className="celebration-chaos-item is-c3">
                    <LightningIcon className="celebration-spiral-prop is-gold" size={36} />
                  </div>
                  <div className="celebration-chaos-item is-c4">
                    <StarCrestIcon className="celebration-spiral-prop is-white" size={34} />
                  </div>
                  <div className="celebration-chaos-item is-c5">
                    <DumbbellIcon className="celebration-spiral-prop is-white" size={38} />
                  </div>
                  <div className="celebration-chaos-item is-c6">
                    <TrophyIcon className="celebration-spiral-prop is-accent" size={36} />
                  </div>
                  <div className="celebration-chaos-item is-c7">
                    <SparkleStarIcon className="celebration-spiral-prop is-gold" size={32} />
                  </div>
                  <div className="celebration-chaos-item is-c8">
                    <LightningIcon className="celebration-spiral-prop is-white" size={34} />
                  </div>
                </div>
                <div className="celebration-sweep-layer" aria-hidden="true">
                  <SparkleStarIcon className="celebration-sweep-sparkle is-s1" size={11} />
                  <SparkleStarIcon className="celebration-sweep-sparkle is-s2" size={14} />
                  <SparkleStarIcon className="celebration-sweep-sparkle is-s3" size={10} />
                  <SparkleStarIcon className="celebration-sweep-sparkle is-s4" size={15} />
                  <SparkleStarIcon className="celebration-sweep-sparkle is-s5" size={12} />
                  <SparkleStarIcon className="celebration-sweep-sparkle is-s6" size={13} />
                  <SparkleStarIcon className="celebration-sweep-sparkle is-s7" size={10} />
                </div>
              </>
            )}
          </div>,
          document.body
        )}
    </section>
  );
}
