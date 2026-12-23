import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ActiveCelebration } from '../lib/useWorkoutCelebration';
import {
  DumbbellIcon,
  LightningIcon,
  SparkleStarIcon,
  StarCrestIcon,
  TrophyIcon,
} from './Icons';

function RibbonCounter({ target, unitWord }: { target: number; unitWord: string }) {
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

export function CelebrationOverlay({
  activeCelebration,
}: {
  activeCelebration: ActiveCelebration | null;
}) {
  if (!activeCelebration || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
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
              <SparkleStarIcon className="celebration-corner-sparkle is-tl" size={15} />
              <SparkleStarIcon className="celebration-corner-sparkle is-tr" size={13} />
              <SparkleStarIcon className="celebration-corner-sparkle is-bl" size={12} />
              <SparkleStarIcon className="celebration-corner-sparkle is-br" size={16} />
            </>
          )}

          <div
            className={`celebration-text-hero${
              activeCelebration.isGoalCompletion ? '' : ' is-countdown'
            }${activeCelebration.isFinalCountdown ? ' is-final-countdown' : ''}`}
          >
            <div className="celebration-ribbon-title-row">
              {activeCelebration.isGoalCompletion && (
                <StarCrestIcon className="celebration-crest" size={26} />
              )}
              <span className="celebration-ribbon-title">{activeCelebration.text}</span>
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
  );
}
