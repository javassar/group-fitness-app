import { useEffect, useId, useState } from 'react';
import {
  buildSampleQuarterlySummary,
  type QuarterlyCheckInSummary,
  type QuarterSampleScenarioId,
  type QuarterWeeklyPoint,
} from '../lib/quarterly';

interface QuarterlyCheckInModalProps {
  summary: QuarterlyCheckInSummary;
  hasRealData?: boolean;
  onAdjustGoal?: () => void;
  onClose: () => void;
}

type QuarterCardId = 'snapshot' | 'rhythm' | 'patterns' | 'closing';

const CARD_NAV_LABELS: Record<QuarterCardId, string> = {
  snapshot: 'Snapshot',
  rhythm: 'Rhythm',
  patterns: 'Habits',
  closing: 'Next Up',
};

const PREVIEW_SCENARIOS: ReadonlyArray<{ id: QuarterSampleScenarioId; label: string }> = [
  { id: 'flex_50_q1', label: '50% Flex · Q1' },
  { id: 'weekdays_70_q2', label: '70% Routine · Q2' },
  { id: 'catchup_75_q2', label: '75% Catch-Up · Q2' },
  { id: 'high_90_q3', label: '90% Grit · Q3' },
  { id: 'mwf_q1', label: 'MWF · Q1' },
  { id: 'ten_day_q2', label: '10-Day · Q2' },
  { id: 'eod_q3', label: 'EOD · Q3' },
  { id: 'gentle', label: '1–4 Gentle' },
];

function QuarterPaceLineChart({
  series,
  goalTargetPct,
  goalLabel,
  trendNote,
}: {
  series: ReadonlyArray<QuarterWeeklyPoint>;
  goalTargetPct: number | null;
  goalLabel: string | null;
  trendNote: string;
}) {
  const gradId = useId();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  if (series.length < 2) {
    return null;
  }

  const W = 320;
  const H = 132;
  const PAD_L = 30;
  const PAD_R = 12;
  const PAD_T = 16;
  const PAD_B = 24;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xAt = (idx: number) =>
    series.length === 1
      ? PAD_L + plotW / 2
      : PAD_L + (idx / (series.length - 1)) * plotW;
  const yAt = (pct: number) =>
    PAD_T + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const coords = series.map((pt, idx) => ({
    x: xAt(idx),
    y: yAt(pt.ratePct),
    pt,
  }));

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = [
    `M ${coords[0].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)}`,
    ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
    `L ${coords[coords.length - 1].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)}`,
    'Z',
  ].join(' ');

  const midIdx = Math.floor((series.length - 1) / 2);
  const selected =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < coords.length
      ? coords[selectedIdx]
      : null;

  const goalY =
    goalTargetPct !== null ? yAt(Math.max(0, Math.min(100, goalTargetPct))) : null;
  const targetLegendText =
    goalTargetPct !== null
      ? goalLabel
        ? `${goalLabel} target`
        : `${goalTargetPct}% target`
      : null;

  return (
    <div className="quarter-chart-card">
      <div className="quarter-chart-header">
        <div className="quarter-chart-title-group">
          <span className="quarter-chart-title">Weekly pace</span>
          {targetLegendText && (
            <span className="quarter-chart-legend">
              <span className="quarter-chart-legend-dash" aria-hidden="true" />
              <span>{targetLegendText}</span>
            </span>
          )}
        </div>
        <span className="quarter-chart-note">
          {selected
            ? `Wk of ${selected.pt.label}: ${selected.pt.workouts}/${selected.pt.nonPausedDays} (${selected.pt.ratePct}%)`
            : trendNote}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="quarter-chart-svg"
        role="img"
        aria-label={`Weekly workout rate line graph across ${series.length} weeks`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent-bright)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--accent-bright)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines at 0%, 50%, 100% */}
        {[0, 50, 100].map((tick) => {
          const y = yAt(tick);
          return (
            <g key={tick}>
              <line
                x1={PAD_L}
                y1={y}
                x2={W - PAD_R}
                y2={y}
                className="quarter-chart-grid"
              />
              <text
                x={PAD_L - 6}
                y={y + 3.5}
                textAnchor="end"
                className="quarter-chart-axis-text"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {/* Dashed goal reference line (label sits cleanly in header legend to prevent overlaps) */}
        {goalY !== null && goalTargetPct !== null && (
          <line
            x1={PAD_L}
            y1={goalY}
            x2={W - PAD_R}
            y2={goalY}
            className="quarter-chart-goal-line"
          />
        )}

        {/* Shaded area + line */}
        <path d={areaPath} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          points={linePoints}
          className="quarter-chart-line"
        />

        {/* Data points */}
        {coords.map((c, idx) => {
          const isSelected = selectedIdx === idx;
          return (
            <g key={c.pt.weekIndex}>
              <circle
                cx={c.x}
                cy={c.y}
                r={isSelected ? 4.5 : 3}
                className={`quarter-chart-dot ${isSelected ? 'is-selected' : ''}`}
              />
              <circle
                cx={c.x}
                cy={c.y}
                r={11}
                fill="transparent"
                className="quarter-chart-hit"
                onClick={() =>
                  setSelectedIdx((prev) => (prev === idx ? null : idx))
                }
              />
            </g>
          );
        })}

        {/* Sparse clean x-axis dates (first / mid / last) */}
        <text
          x={coords[0].x}
          y={H - 5}
          textAnchor="start"
          className="quarter-chart-axis-text"
        >
          {coords[0].pt.label}
        </text>
        {series.length >= 5 && (
          <text
            x={coords[midIdx].x}
            y={H - 5}
            textAnchor="middle"
            className="quarter-chart-axis-text"
          >
            {coords[midIdx].pt.label}
          </text>
        )}
        <text
          x={coords[coords.length - 1].x}
          y={H - 5}
          textAnchor="end"
          className="quarter-chart-axis-text"
        >
          {coords[coords.length - 1].pt.label}
        </text>
      </svg>
    </div>
  );
}

export function QuarterlyCheckInModal({
  summary: initialSummary,
  hasRealData = true,
  onAdjustGoal,
  onClose,
}: QuarterlyCheckInModalProps) {
  const [step, setStep] = useState<number>(0);
  const [previewChoice, setPreviewChoice] = useState<'live' | QuarterSampleScenarioId>(() =>
    hasRealData ? 'live' : 'flex_50_q1'
  );

  const titleId = useId();
  const summary =
    initialSummary.isPreview && previewChoice !== 'live'
      ? buildSampleQuarterlySummary(
          previewChoice,
          initialSummary.year,
          initialSummary.memberName
        )
      : initialSummary;
  const isGentle = summary.eligibility === 'gentle';

  const cards: QuarterCardId[] = ['snapshot'];
  if (summary.rhythm || summary.dayExtremes) cards.push('rhythm');
  if (
    summary.recovery ||
    summary.momentum ||
    summary.loggingTiming ||
    summary.planner
  ) {
    cards.push('patterns');
  }
  cards.push('closing');
  const maxStep = Math.max(0, cards.length - 1);
  const safeStep = Math.min(step, maxStep);
  const currentCard = cards[safeStep];
  const prevCard = safeStep > 0 ? cards[safeStep - 1] : null;
  const nextCard = safeStep < maxStep ? cards[safeStep + 1] : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (!isGentle && e.key === 'ArrowRight' && safeStep < maxStep) {
        setStep((prev) => Math.min(maxStep, prev + 1));
      } else if (!isGentle && e.key === 'ArrowLeft' && safeStep > 0) {
        setStep((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, isGentle, safeStep, maxStep]);

  const kickerText = `${summary.label} CHECK-IN · ${summary.rangeLabel.toUpperCase()} ${summary.year}`;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card quarter-modal-card">
        <div className="quarter-modal-topbar">
          <div className="quarter-kicker-row">
            <span className="quarter-kicker">{kickerText}</span>
            {summary.isPreview && <span className="quarter-preview-pill">Preview</span>}
          </div>
          <button
            type="button"
            className="quarter-close-btn"
            onClick={onClose}
            aria-label="Close quarterly check-in"
          >
            ✕
          </button>
        </div>

        {initialSummary.isPreview && (
          <div
            className="quarter-preview-switcher"
            role="group"
            aria-label="Preview check-in scenario"
          >
            {hasRealData && (
              <button
                type="button"
                className={`quarter-preview-chip${
                  previewChoice === 'live' ? ' is-active' : ''
                }`}
                onClick={() => {
                  setPreviewChoice('live');
                  setStep(0);
                }}
              >
                Your Data
              </button>
            )}
            {PREVIEW_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className={`quarter-preview-chip${
                  previewChoice === sc.id ? ' is-active' : ''
                }`}
                onClick={() => {
                  setPreviewChoice(sc.id);
                  setStep(0);
                }}
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}

        {isGentle ? (
          <div className="quarter-gentle-body">
            <h2 id={titleId} className="quarter-modal-title">
              A fresh {summary.nextQuarterLabel} slate
            </h2>
            <p className="quarter-gentle-copy">
              Every logged day counts ({summary.quarterWorkouts}{' '}
              {summary.quarterWorkouts === 1 ? 'workout' : 'workouts'} in{' '}
              {summary.label}). {summary.nextQuarterLabel} is a clean chapter whenever
              you&apos;re ready.
            </p>
            {summary.goalPath && (
              <div className="quarter-goal-box">
                <div className="quarter-goal-box-header">
                  <span className="quarter-goal-title">{summary.goalPath.headline}</span>
                </div>
                <p className="quarter-goal-detail">{summary.goalPath.detail}</p>
                {summary.goalPath.canAdjustGoal && onAdjustGoal && (
                  <button
                    type="button"
                    className="btn-secondary quarter-adjust-btn"
                    onClick={onAdjustGoal}
                  >
                    Adjust {summary.year} goal
                  </button>
                )}
              </div>
            )}
            <button type="button" className="btn-primary quarter-primary-btn" onClick={onClose}>
              Back to Today
            </button>
          </div>
        ) : (
          <div className="quarter-step-body">
            {currentCard === 'snapshot' && (
              <>
                <div className="quarter-header-block">
                  <div className="quarter-title-block">
                    <h2 id={titleId} className="quarter-modal-title">
                      Your {summary.label} Snapshot
                    </h2>
                    {summary.prevQuarterComparison &&
                      summary.prevQuarterComparison.workoutsDelta <= 0 && (
                        <span className="quarter-delta-pill">
                          {summary.prevQuarterComparison.workoutsDelta}{' '}
                          workouts vs {summary.prevQuarterComparison.prevLabel}
                        </span>
                      )}
                  </div>
                  <p className="quarter-modal-subtitle">{summary.snapshotSubtitle}</p>
                </div>

                <div className="quarter-stats-row">
                  <div className="quarter-stat-cell">
                    <span className="quarter-stat-value">{summary.quarterWorkouts}</span>
                    <span className="quarter-stat-label">Workouts</span>
                  </div>
                  <div className="quarter-stat-cell">
                    <span className="quarter-stat-value">{summary.quarterPercent}%</span>
                    <span className="quarter-stat-label">Active days</span>
                  </div>
                  <div className="quarter-stat-cell">
                    <span className="quarter-stat-value">{summary.avgWorkoutsPerWeek}</span>
                    <span className="quarter-stat-label">Days / wk</span>
                  </div>
                </div>

                {summary.prevQuarterComparison &&
                  summary.prevQuarterComparison.workoutsDelta > 0 && (
                    <div className="quarter-delta-callout">
                      <div className="quarter-delta-callout-main">
                        <span className="quarter-delta-callout-value">
                          +{summary.prevQuarterComparison.workoutsDelta}{' '}
                          {summary.prevQuarterComparison.workoutsDelta === 1
                            ? 'workout'
                            : 'workouts'}{' '}
                          vs {summary.prevQuarterComparison.prevLabel}
                        </span>
                        <span className="quarter-delta-callout-context">
                          Up from {summary.prevQuarterComparison.prevWorkouts} in{' '}
                          {summary.prevQuarterComparison.prevLabel} to{' '}
                          {summary.quarterWorkouts} in {summary.label}
                        </span>
                      </div>
                      {summary.prevQuarterComparison.percentDeltaPts > 0 && (
                        <span className="quarter-delta-callout-badge">
                          +{summary.prevQuarterComparison.percentDeltaPts} pts
                        </span>
                      )}
                    </div>
                  )}

                <QuarterPaceLineChart
                  series={summary.weeklySeries}
                  goalTargetPct={summary.goalPath?.goalTargetPct ?? null}
                  goalLabel={summary.goalPath?.goalLabel ?? null}
                  trendNote={summary.trendNote}
                />
              </>
            )}

            {currentCard === 'rhythm' && (
              <>
                <h2 id={titleId} className="quarter-modal-title">
                  Routine Rhythm
                </h2>

                {summary.rhythm && (
                  <div className="quarter-rhythm-box">
                    <div className="quarter-rhythm-top">
                      <span className="quarter-rhythm-eyebrow">
                        {summary.rhythm.eyebrow}
                      </span>
                      <span className="quarter-rhythm-badge">
                        {summary.rhythm.displayLabel}
                      </span>
                    </div>
                    <p className="quarter-rhythm-detail">{summary.rhythm.detail}</p>
                  </div>
                )}

                {summary.dayExtremes && (
                  <div className="quarter-day-balance-block">
                    <span className="quarter-insight-label">Day Balance</span>
                    <div
                      className="quarter-week-strip"
                      role="img"
                      aria-label={summary.dayExtremes.summaryText}
                    >
                      {summary.dayExtremes.weekdayRates.map((day) => (
                        <div
                          key={day.dow}
                          className={`quarter-week-col is-${day.role}`}
                        >
                          <div className="quarter-week-bar-track">
                            <span
                              className="quarter-week-bar-fill"
                              style={{ height: `${Math.max(8, day.ratePct)}%` }}
                            />
                          </div>
                          <span className="quarter-week-pct">{day.ratePct}%</span>
                          <span className="quarter-week-letter">{day.letter}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {currentCard === 'patterns' && (
              <>
                <div className="quarter-header-block">
                  <h2 id={titleId} className="quarter-modal-title">
                    Personal Habits
                  </h2>
                  <p className="quarter-modal-subtitle">
                    A closer look at how your routine came together this quarter.
                  </p>
                </div>

                <div className="quarter-habits-grid">
                  {summary.recovery && (
                    <div className="quarter-habit-tile">
                      <span className="quarter-habit-label">Bounce-Back</span>
                      <span className="quarter-habit-value">
                        {summary.recovery.valueText}
                      </span>
                      <span className="quarter-habit-caption">
                        {summary.recovery.contextText}
                      </span>
                    </div>
                  )}

                  {summary.momentum && (
                    <div className="quarter-habit-tile">
                      <span className="quarter-habit-label">Peak Month</span>
                      <span className="quarter-habit-value">
                        {summary.momentum.valueText}
                      </span>
                      <span className="quarter-habit-caption">
                        {summary.momentum.contextText}
                      </span>
                    </div>
                  )}

                  {summary.loggingTiming && (
                    <div className="quarter-habit-tile">
                      <span className="quarter-habit-label">Same-Day Logs</span>
                      <span className="quarter-habit-value">
                        {summary.loggingTiming.valueText}
                      </span>
                      <span className="quarter-habit-caption">
                        {summary.loggingTiming.contextText}
                      </span>
                    </div>
                  )}

                  {summary.planner && (
                    <div className="quarter-habit-tile">
                      <span className="quarter-habit-label">Planner</span>
                      <span className="quarter-habit-value">
                        {summary.planner.valueText}
                      </span>
                      <span className="quarter-habit-caption">
                        {summary.planner.contextText}
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}

            {currentCard === 'closing' && (
              <>
                <div className="quarter-header-block">
                  <h2 id={titleId} className="quarter-modal-title">
                    {summary.closing.title}
                  </h2>
                  <p className="quarter-modal-subtitle">{summary.closing.subtitle}</p>
                </div>

                {summary.goalPath ? (
                  <>
                    <div className={`quarter-goal-box is-${summary.goalPath.status}`}>
                      <span className="quarter-goal-title">{summary.goalPath.headline}</span>
                      <p className="quarter-goal-detail">{summary.goalPath.detail}</p>
                      {summary.goalPath.canAdjustGoal && onAdjustGoal && (
                        <button
                          type="button"
                          className="btn-secondary quarter-adjust-btn"
                          onClick={onAdjustGoal}
                        >
                          Adjust {summary.year} goal
                        </button>
                      )}
                    </div>

                    <div className="quarter-stats-row is-two-col">
                      <div className="quarter-stat-cell">
                        <span className="quarter-stat-value">
                          {summary.goalPath.workoutsSoFar} / {summary.goalPath.workoutsGoal}
                        </span>
                        <span className="quarter-stat-label">
                          {summary.goalPath.workoutsNeeded === 0
                            ? 'Goal complete'
                            : `${summary.goalPath.workoutsNeeded} more to go`}
                        </span>
                      </div>
                      <div className="quarter-stat-cell">
                        <span className="quarter-stat-value">
                          {summary.goalPath.status === 'unfeasible'
                            ? `~${summary.goalPath.maxFinishPct}%`
                            : summary.goalPath.workoutsNeeded === 0
                            ? '0/wk'
                            : summary.goalPath.paceRequired !== null
                            ? `~${summary.goalPath.paceRequired.toFixed(1)}/wk`
                            : '-'}
                        </span>
                        <span className="quarter-stat-label">
                          {summary.goalPath.status === 'unfeasible'
                            ? `Max finish (${summary.goalPath.daysRemaining}d left)`
                            : `Over ${summary.goalPath.daysRemaining} days left`}
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="quarter-goal-box quarter-closing-card">
                    <span className="quarter-goal-title">{summary.closing.headline}</span>
                    <p className="quarter-goal-detail">{summary.closing.body}</p>
                  </div>
                )}
              </>
            )}

            <div className="quarter-nav-row">
              {prevCard ? (
                <button
                  type="button"
                  className="btn-secondary quarter-back-btn"
                  onClick={() => setStep((prev) => Math.max(0, prev - 1))}
                >
                  &larr; {CARD_NAV_LABELS[prevCard]}
                </button>
              ) : (
                <span className="quarter-nav-spacer" aria-hidden="true" />
              )}

              <div className="quarter-step-dots" aria-hidden="true">
                {cards.map((cardId, idx) => (
                  <span
                    key={cardId}
                    className={`quarter-step-dot${idx === safeStep ? ' is-active' : ''}`}
                  />
                ))}
              </div>

              {nextCard ? (
                <button
                  type="button"
                  className="btn-primary quarter-primary-btn"
                  onClick={() => setStep((prev) => Math.min(maxStep, prev + 1))}
                >
                  {CARD_NAV_LABELS[nextCard]} &rarr;
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary quarter-primary-btn"
                  onClick={onClose}
                >
                  Done
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
