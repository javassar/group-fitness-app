import { describe, expect, it } from 'vitest';
import {
  evaluateMorningStreakRisk,
  type StreakGoalHistoryEntry,
} from './streakRisk.js';

function isoDays(startDate: string, count: number): string[] {
  const [y, m, d] = startDate.split('-').map(Number);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    out.push(`${yy}-${mm}-${dd}`);
  }
  return out;
}

describe('evaluateMorningStreakRisk', () => {
  it('returns false during Days 1-6 when no streak has started yet', () => {
    const history: StreakGoalHistoryEntry[] = [
      {
        oldGoal: null,
        newGoal: { type: 'percent', value: 75 },
        changedAt: '2027-01-01T08:00:00Z',
        effectiveDate: '2027-01-01',
      },
    ];
    const res = evaluateMorningStreakRisk({
      memberToday: '2027-01-07',
      workedOutDates: ['2027-01-01', '2027-01-02'],
      goalHistory: history,
      pauses: [],
    });
    expect(res).toEqual({ atRisk: false, currentStreakDays: 0 });
  });

  it('triggers when on_track yesterday and resting today drops behind, and skips when cushion survives rest', () => {
    const history: StreakGoalHistoryEntry[] = [
      {
        oldGoal: null,
        newGoal: { type: 'percent', value: 50 },
        changedAt: '2027-01-01T08:00:00Z',
        effectiveDate: '2027-01-01',
      },
    ];
    // 4/7 (57%) on track -> resting Jan 8 gives 4/8 = 50% (safe)
    const safeDay8 = evaluateMorningStreakRisk({
      memberToday: '2027-01-08',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
      goalHistory: history,
      pauses: [],
    });
    expect(safeDay8).toEqual({ atRisk: false, currentStreakDays: 7 });

    // 4/8 = 50% on Jan 8 -> resting Jan 9 gives 4/9 = 44.4% < 50% (at risk)
    const riskDay9 = evaluateMorningStreakRisk({
      memberToday: '2027-01-09',
      workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
      goalHistory: history,
      pauses: [],
    });
    expect(riskDay9).toEqual({ atRisk: true, currentStreakDays: 8 });
  });

  it('never fires when already behind, already worked out today, paused today, or goal already met', () => {
    const history: StreakGoalHistoryEntry[] = [
      {
        oldGoal: null,
        newGoal: { type: 'percent', value: 75 },
        changedAt: '2027-01-01T08:00:00Z',
        effectiveDate: '2027-01-01',
      },
    ];

    expect(
      evaluateMorningStreakRisk({
        memberToday: '2027-01-08',
        workedOutDates: ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
        goalHistory: history,
        pauses: [],
      })
    ).toEqual({ atRisk: false, currentStreakDays: 0 });

    const sixDays = isoDays('2027-01-01', 6);
    expect(
      evaluateMorningStreakRisk({
        memberToday: '2027-01-09',
        workedOutDates: sixDays,
        goalHistory: history,
        pauses: [],
      })
    ).toEqual({ atRisk: true, currentStreakDays: 8 });

    expect(
      evaluateMorningStreakRisk({
        memberToday: '2027-01-09',
        workedOutDates: sixDays,
        goalHistory: history,
        pauses: [{ startDate: '2027-01-09', endDate: null }],
      })
    ).toEqual({ atRisk: false, currentStreakDays: 0 });

    expect(
      evaluateMorningStreakRisk({
        memberToday: '2027-01-09',
        workedOutDates: [...sixDays, '2027-01-09'],
        goalHistory: history,
        pauses: [],
      })
    ).toEqual({ atRisk: false, currentStreakDays: 0 });

    expect(
      evaluateMorningStreakRisk({
        memberToday: '2027-01-09',
        workedOutDates: sixDays,
        goalHistory: [
          {
            oldGoal: null,
            newGoal: { type: 'days', value: 3 },
            changedAt: '2027-01-01T08:00:00Z',
            effectiveDate: '2027-01-01',
          },
        ],
        pauses: [],
      })
    ).toEqual({ atRisk: false, currentStreakDays: 8 });
  });
});
