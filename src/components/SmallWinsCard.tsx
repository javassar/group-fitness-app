import { useRef, useState } from 'react';
import type { WorkoutCelebrationInfo } from '../lib/goals';
import type { SmallWinsMode } from '../lib/storage';
import { useWorkoutCelebration } from '../lib/useWorkoutCelebration';
import { CelebrationOverlay } from './CelebrationOverlay';

interface SmallWinsCardProps {
  mode: SmallWinsMode;
  onSelectMode: (mode: SmallWinsMode) => void;
}

const SMALL_WINS_OPTIONS: ReadonlyArray<{
  value: SmallWinsMode;
  label: string;
  description: string;
}> = [
  {
    value: 'off',
    label: 'Off',
    description: 'Only major milestones (50, 100, 200, 300 & yearly goal).',
  },
  {
    value: 'less',
    label: 'Some',
    description:
      'Celebrates small wins like new best streaks, comebacks, getting back on track, pause returns, mid-milestones, and unusual 7-day weeks.',
  },
  {
    value: 'more',
    label: 'All',
    description:
      'Includes everything in Some, plus even smaller wins like personalized unusual streaks, plan streaks, monthly starts, and strong weeks.',
  },
];

interface SmallWinPreviewPreset {
  id: string;
  label: string;
  tier: 'Some' | 'All';
  info: WorkoutCelebrationInfo;
}

const PREVIEW_PRESETS: ReadonlyArray<SmallWinPreviewPreset> = [
  {
    id: 'best_streak',
    label: 'New best streak',
    tier: 'Some',
    info: {
      message: 'New best streak: 14 days!',
      subtitle: 'Longest streak this year',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:best_streak',
    },
  },
  {
    id: 'back_on_track',
    label: 'Back on track',
    tier: 'Some',
    info: {
      message: 'Back on track!',
      subtitle: 'Back ahead of your pace',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:back_on_track',
    },
  },
  {
    id: 'comeback',
    label: 'Strong comeback',
    tier: 'Some',
    info: {
      message: 'Strong comeback!',
      subtitle: '3 workouts in 5 days after time off',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:comeback',
    },
  },
  {
    id: 'pause_return',
    label: 'Pause return',
    tier: 'Some',
    info: {
      message: 'Welcome back!',
      subtitle: 'First workout back from pause',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:pause_return',
    },
  },
  {
    id: 'mid_milestone',
    label: '25th workout',
    tier: 'Some',
    info: {
      message: '25th workout of the year',
      subtitle: null,
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:mid_milestone',
    },
  },
  {
    id: 'perfect_week',
    label: 'Perfect week',
    tier: 'Some',
    info: {
      message: 'Perfect week!',
      subtitle: '7 days in a row',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:perfect_week',
    },
  },
  {
    id: 'unusual_streak',
    label: 'Unusual streak',
    tier: 'All',
    info: {
      message: '5 days in a row!',
      subtitle: 'Longer than your usual 3-day streak',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:unusual_streak',
    },
  },
  {
    id: 'plan_streak',
    label: 'Plan streak',
    tier: 'All',
    info: {
      message: 'Stuck to the plan!',
      subtitle: '3 planned workouts in a row',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:plan_streak',
    },
  },
  {
    id: 'month_first',
    label: 'Month kickoff',
    tier: 'All',
    info: {
      message: 'First workout of April!',
      subtitle: 'Strong start to the month',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:month_first',
    },
  },
  {
    id: 'strong_week',
    label: 'Big week',
    tier: 'All',
    info: {
      message: 'Big week!',
      subtitle: '4 workouts this week',
      goalTargetCount: null,
      goalUnitWord: null,
      isGoalCompletion: false,
      isFinalCountdown: false,
      smallWinId: 'preview:strong_week',
    },
  },
];

export function SmallWinsCard({ mode, onSelectMode }: SmallWinsCardProps) {
  const [showPreviews, setShowPreviews] = useState(false);
  const [lastPreviewId, setLastPreviewId] = useState<string | null>(null);
  const previewOriginRef = useRef<HTMLDivElement | null>(null);
  const { activeCelebration, runCelebration, cancelCelebration } =
    useWorkoutCelebration({ originRef: previewOriginRef });

  const activeOption =
    SMALL_WINS_OPTIONS.find((opt) => opt.value === mode) ?? SMALL_WINS_OPTIONS[0];

  const handlePreview = (preset: SmallWinPreviewPreset) => {
    cancelCelebration();
    setLastPreviewId(preset.id);
    runCelebration(preset.info, { skipHaptics: true });
  };

  return (
    <section className="settings-card" aria-label="Small Wins celebrations">
      <h2 className="settings-card-title">Small Wins</h2>
      <div className="settings-section-body" ref={previewOriginRef}>
        <p className="settings-explanation">
          Opt-in celebrations on Today when you log a workout, saved on this device.
        </p>

        <div
          className="small-wins-segmented"
          role="radiogroup"
          aria-label="Small Wins celebration level"
        >
          {SMALL_WINS_OPTIONS.map((opt) => {
            const isActive = opt.value === mode;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={isActive}
                className={`small-wins-option-btn${isActive ? ' is-active' : ''}`}
                onClick={() => onSelectMode(opt.value)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="settings-subtext">{activeOption.description}</p>

        <div className="small-wins-preview-toggle-row">
          <button
            type="button"
            className="btn-text-link small-wins-preview-toggle"
            onClick={() => setShowPreviews((prev) => !prev)}
            aria-expanded={showPreviews}
          >
            {showPreviews ? 'Hide celebration previews' : 'Preview celebrations'}
          </button>
        </div>

        {showPreviews && (
          <div className="small-wins-preview-panel">
            {(['Some', 'All'] as const).map((tier) => (
              <div key={tier} className="small-wins-preview-group">
                <span className="small-wins-preview-tier">{tier}</span>
                <div className="small-wins-preview-chips">
                  {PREVIEW_PRESETS.filter((p) => p.tier === tier).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`small-wins-preview-chip${
                        lastPreviewId === preset.id && activeCelebration ? ' is-playing' : ''
                      }`}
                      onClick={() => handlePreview(preset)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <CelebrationOverlay activeCelebration={activeCelebration} />
    </section>
  );
}
