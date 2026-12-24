import { describe, expect, it } from 'vitest';
import { shouldFireCelebrationBursts } from './useWorkoutCelebration';

describe('shouldFireCelebrationBursts', () => {
  it('fires bursts on routine logs when suppressRoutineBursts is false', () => {
    expect(
      shouldFireCelebrationBursts({
        isGoalCompletion: false,
        hasOverlayMessage: false,
        suppressRoutineBursts: false,
      })
    ).toBe(true);
  });

  it('skips routine bursts when suppressRoutineBursts is true (History backfills)', () => {
    expect(
      shouldFireCelebrationBursts({
        isGoalCompletion: false,
        hasOverlayMessage: false,
        suppressRoutineBursts: true,
      })
    ).toBe(false);
  });

  it('still fires bursts on milestones or goal completion when suppressRoutineBursts is true', () => {
    expect(
      shouldFireCelebrationBursts({
        isGoalCompletion: false,
        hasOverlayMessage: true,
        suppressRoutineBursts: true,
      })
    ).toBe(true);
    expect(
      shouldFireCelebrationBursts({
        isGoalCompletion: true,
        hasOverlayMessage: true,
        suppressRoutineBursts: true,
      })
    ).toBe(true);
    expect(
      shouldFireCelebrationBursts({
        isGoalCompletion: true,
        hasOverlayMessage: false,
        suppressRoutineBursts: true,
      })
    ).toBe(true);
  });
});
