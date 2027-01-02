import type { SmallWinsMode } from '../lib/storage';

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

export function SmallWinsCard({ mode, onSelectMode }: SmallWinsCardProps) {
  const activeOption =
    SMALL_WINS_OPTIONS.find((opt) => opt.value === mode) ?? SMALL_WINS_OPTIONS[0];

  return (
    <section className="settings-card" aria-label="Small Wins celebrations">
      <h2 className="settings-card-title">Small Wins</h2>
      <div className="settings-section-body">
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
      </div>
    </section>
  );
}
