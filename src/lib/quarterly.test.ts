import { describe, expect, it } from 'vitest';
import { getDateRangeAscending } from './dates';
import {
  buildSampleQuarterlySummary,
  computeQuarterlyCheckIn,
  getActiveQuarterWindow,
} from './quarterly';
import { getQuarterPreviewQueryParam } from './storage';
import type { GroupYearLog } from './wrapped';

describe('getActiveQuarterWindow & query param preview', () => {
  it('opens Q1 (Apr), Q2 (Jul), and Q3 (Oct) cleanly and returns null in Jan-Mar unless previewed', () => {
    expect(getActiveQuarterWindow('2027-02-15')).toBeNull();

    const apr3 = getActiveQuarterWindow('2027-04-03');
    expect(apr3).toMatchObject({
      year: 2027,
      quarter: 1,
      label: 'Q1',
      quarterStart: '2027-01-01',
      quarterEnd: '2027-03-31',
      isAutoOpenWindow: true,
      isBannerWindow: true,
      isPreview: false,
    });

    // Apr 20: missed initial 14-day auto-open window, still shows Today banner through Apr 30
    const apr20 = getActiveQuarterWindow('2027-04-20');
    expect(apr20).toMatchObject({
      quarter: 1,
      isAutoOpenWindow: false,
      isBannerWindow: true,
    });

    // May 15: banner expired, still available in Settings until Jun 30
    const may15 = getActiveQuarterWindow('2027-05-15');
    expect(may15).toMatchObject({
      quarter: 1,
      isAutoOpenWindow: false,
      isBannerWindow: false,
    });

    expect(getActiveQuarterWindow('2027-07-02')?.quarter).toBe(2);
    expect(getActiveQuarterWindow('2027-10-08')?.quarter).toBe(3);

    expect(getQuarterPreviewQueryParam('?quarterPreview=1')).toBe('auto');
    expect(getQuarterPreviewQueryParam('?quarterPreview=Q2')).toBe(2);
    expect(getQuarterPreviewQueryParam('?quarterPreview=q3')).toBe(3);
    expect(getActiveQuarterWindow('2027-01-20', 'auto')).toMatchObject({
      quarter: 1,
      evalEnd: '2027-01-20',
      isPreview: true,
    });
  });
});

describe('computeQuarterlyCheckIn', () => {
  const q1Dates = getDateRangeAscending('2027-01-01', '2027-03-31');

  it('enforces the anti-demotivation guardrail for 0 and 1-4 workouts', () => {
    const none = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'm1',
      memberName: 'Alex',
      yearLogs: [],
      memberGoal: { type: 'percent', value: 50 },
    });
    expect(none.eligibility).toBe('none');

    const gentleLogs: GroupYearLog[] = [
      { memberId: 'm1', logDate: '2027-01-05', status: 'worked_out' },
      { memberId: 'm1', logDate: '2027-02-14', status: 'worked_out' },
      { memberId: 'm1', logDate: '2027-03-20', status: 'worked_out' },
    ];
    const gentle = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'm1',
      memberName: 'Alex',
      yearLogs: gentleLogs,
      memberGoal: { type: 'percent', value: 50 },
    });
    expect(gentle.eligibility).toBe('gentle');
    expect(gentle.rhythm).toBeNull();
    expect(gentle.dayExtremes).toBeNull();
    expect(gentle.goalPath?.status).toBe('behind_reachable');
  });

  it('detects weekly MWF rhythm across pauses plus neutral strongest/rested days and optional planner reality check', () => {
    const logs: GroupYearLog[] = [];
    const pauses = [
      { id: 1, memberId: 'm1', year: 2027, startDate: '2027-02-01', endDate: '2027-02-07' },
    ];

    // Train Mon (1), Wed (3), Fri (5) every non-paused week in Q1
    for (const d of q1Dates) {
      if (d >= '2027-02-01' && d <= '2027-02-07') continue;
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      const isMWF = dow === 1 || dow === 3 || dow === 5;
      logs.push({
        memberId: 'm1',
        logDate: d,
        status: isMWF ? 'worked_out' : 'no_workout',
        loggedSameDay: true,
        loggedLocalAt: `${d}T07:45:00`,
      });
    }

    const plans = q1Dates
      .filter((d) => {
        const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
        return dow === 1 || dow === 3 || dow === 5;
      })
      .map((d) => ({
        memberId: 'm1',
        date: d,
        text: 'Lift',
        isSkip: false,
        updatedAt: '2027-01-01T00:00:00Z',
      }));

    const summary = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'm1',
      memberName: 'Alex',
      yearLogs: logs,
      memberGoal: { type: 'percent', value: 40 },
      memberPauses: pauses,
      plans,
    });

    expect(summary.eligibility).toBe('full');
    expect(summary.rhythm?.kind).toBe('weekly');
    expect(summary.rhythm?.label).toBe('Weekly rhythm (Mon, Wed & Fri)');
    expect(summary.rhythm?.expectedWorkoutAdherencePct).toBe(100);
    expect(summary.rhythm?.expectedRestAdherencePct).toBe(100);
    expect(summary.dayExtremes?.summaryText).toContain('Strongest:');
    expect(summary.dayExtremes?.summaryText).toContain('Most rested:');
    expect(summary.loggingTiming?.loggedPct).toBe(100);
    expect(summary.loggingTiming?.sameDayPct).toBe(100);
    expect(summary.planner?.keptPct).toBe(100);
    expect(summary.weeklySeries.length).toBeGreaterThanOrEqual(11);
  });

  it('detects repeating non-weekly cycles including every-other-day (2d) and 9-on/1-off (10d)', () => {
    // 1. Every other day across Q1 (ignoring 7-day calendar week boundaries)
    const eodLogs: GroupYearLog[] = q1Dates.map((d, idx) => ({
      memberId: 'eod',
      logDate: d,
      status: idx % 2 === 0 ? 'worked_out' : 'no_workout',
    }));
    const eodSummary = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'eod',
      memberName: 'EOD',
      yearLogs: eodLogs,
      memberGoal: null,
    });
    expect(eodSummary.rhythm?.kind).toBe('every_other_day');
    expect(eodSummary.rhythm?.cycleLengthDays).toBe(2);
    expect(eodSummary.planner).toBeNull(); // no planner usage -> completely omitted

    // 2. 10-day cycle: 9 days on, rest every 10th day
    const tenDayLogs: GroupYearLog[] = q1Dates.map((d, idx) => ({
      memberId: 'ten',
      logDate: d,
      status: idx % 10 === 9 ? 'no_workout' : 'worked_out',
    }));
    const tenSummary = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'ten',
      memberName: 'Ten',
      yearLogs: tenDayLogs,
      memberGoal: { type: 'percent', value: 85 },
    });
    expect(tenSummary.rhythm?.kind).toBe('cycle');
    expect(tenSummary.rhythm?.cycleLengthDays).toBe(10);
    expect(tenSummary.rhythm?.label).toBe('10-day cycle (9 on, 1 off)');
    expect(tenSummary.rhythm?.expectedRestAdherencePct).toBe(100);
    expect(tenSummary.goalPath?.status).toBe('on_pace');

    // 3. Irregular high-variance schedule stays "Flexible rhythm" rather than inventing a false pattern
    let seed = 42;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const randomLogs: GroupYearLog[] = q1Dates.map((d) => ({
      memberId: 'flex',
      logDate: d,
      status: rand() < 0.55 ? 'worked_out' : 'no_workout',
    }));
    const flexSummary = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'flex',
      memberName: 'Flex',
      yearLogs: randomLogs,
      memberGoal: null,
    });
    expect(flexSummary.rhythm?.kind).toBe('flexible');
  });

  it('frames unfeasible goals constructively with max achievable % and computes Q2 vs Q1 deltas', () => {
    const logs: GroupYearLog[] = [
      // Q1: 60 workouts
      ...q1Dates.slice(0, 60).map((d) => ({
        memberId: 'u1',
        logDate: d,
        status: 'worked_out' as const,
      })),
      // Q2 (Apr 1..Jun 30): 70 workouts
      ...getDateRangeAscending('2027-04-01', '2027-06-30')
        .slice(0, 70)
        .map((d) => ({
          memberId: 'u1',
          logDate: d,
          status: 'worked_out' as const,
        })),
    ];

    const q2 = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 2,
      todayDate: '2027-07-02',
      memberId: 'u1',
      memberName: 'Sam',
      yearLogs: logs,
      memberGoal: { type: 'percent', value: 90 }, // needs 329, only 182 days left + 130 done = 312 max
    });

    expect(q2.prevQuarterComparison).toMatchObject({
      prevLabel: 'Q1',
      prevWorkouts: 60,
      workoutsDelta: 10,
    });
    expect(q2.goalPath?.status).toBe('unfeasible');
    expect(q2.goalPath?.canAdjustGoal).toBe(true);
    expect(q2.goalPath?.maxFinishPct).toBe(Math.round(((130 + 183) / 365) * 100));
  });

  it('builds deterministic interactive sample summaries for Q1, Q2, Q3, and Gentle previews', () => {
    const mwfQ1 = buildSampleQuarterlySummary('mwf_q1', 2027, 'Jackie');
    expect(mwfQ1.eligibility).toBe('full');
    expect(mwfQ1.isPreview).toBe(true);
    expect(mwfQ1.rhythm?.kind).toBe('weekly');
    expect(mwfQ1.rhythm?.detail).toBe(
      'You showed up on those days every week, with steady rest days in between.'
    );
    expect(mwfQ1.planner?.keptPct).toBe(100);

    const tenQ2 = buildSampleQuarterlySummary('ten_day_q2', 2027, 'Jackie');
    expect(tenQ2.quarter).toBe(2);
    expect(tenQ2.rhythm?.cycleLengthDays).toBe(10);
    expect(tenQ2.prevQuarterComparison).not.toBeNull();
    expect(tenQ2.goalPath?.status).toBe('behind_reachable');
    expect(tenQ2.goalPath?.headline).toBe('Right on the doorstep of 80%');
    expect(tenQ2.goalPath?.detail).toContain('2 workouts shy of 80% pace');

    const eodQ3 = buildSampleQuarterlySummary('eod_q3', 2027, 'Jackie');
    expect(eodQ3.quarter).toBe(3);
    expect(eodQ3.rhythm?.kind).toBe('every_other_day');
    expect(eodQ3.goalPath?.status).toBe('unfeasible');
    expect(eodQ3.snapshotSubtitle).toBe(
      '46 workouts in the books. Consistent!'
    );
    expect(eodQ3.goalPath?.headline).toBe('Every workout still lifts your finish');
    expect(eodQ3.goalPath?.detail).toContain('Staying in your groove');
    expect(eodQ3.rhythm?.detail).toContain('balancing workout days and rest in between');
    expect(eodQ3.loggingTiming?.contextText).toBe('Showed up to check in every day');
    expect(eodQ3.planner).toBeNull();
    expect(eodQ3.closing.title).toBe('On to Q4');
    expect(eodQ3.closing.body).toContain('Q3');

    const gentle = buildSampleQuarterlySummary('gentle', 2027, 'Jackie');
    expect(gentle.eligibility).toBe('gentle');
    expect(gentle.quarterWorkouts).toBe(3);
    expect(gentle.goalPath?.detail).toBe(
      'A few steady weeks from here will put your 45% goal comfortably back within reach.'
    );

    const flex50 = buildSampleQuarterlySummary('flex_50_q1', 2027, 'Jackie');
    expect(flex50.eligibility).toBe('full');
    expect(flex50.rhythm?.kind).toBe('flexible');
    expect(flex50.goalPath?.goalTargetPct).toBe(50);
    expect(flex50.goalPath?.status).toBe('on_pace');
    expect(flex50.loggingTiming?.sameDayPct).toBeLessThan(75);
    expect(flex50.planner).toBeNull();

    const weekdays70 = buildSampleQuarterlySummary('weekdays_70_q2', 2027, 'Jackie');
    expect(weekdays70.eligibility).toBe('full');
    expect(weekdays70.rhythm?.kind).toBe('weekly');
    expect(weekdays70.goalPath?.goalTargetPct).toBe(70);
    expect(weekdays70.goalPath?.status).toBe('on_pace');
    expect(weekdays70.prevQuarterComparison?.workoutsDelta).toBeGreaterThan(0);
    expect(weekdays70.planner).not.toBeNull();

    const catchup75 = buildSampleQuarterlySummary('catchup_75_q2', 2027, 'Jackie');
    expect(catchup75.eligibility).toBe('full');
    expect(catchup75.goalPath?.goalTargetPct).toBe(75);
    expect(catchup75.goalPath?.status).toBe('behind_reachable');
    expect(catchup75.prevQuarterComparison?.workoutsDelta).toBeGreaterThan(0);
    expect(catchup75.loggingTiming?.loggedPct).toBeLessThan(80);

    const high90 = buildSampleQuarterlySummary('high_90_q3', 2027, 'Jackie');
    expect(high90.eligibility).toBe('full');
    expect(high90.rhythm?.kind).toBe('near_daily');
    expect(high90.goalPath?.goalTargetPct).toBe(90);
    expect(high90.goalPath?.status).toBe('on_pace');
    expect(high90.prevQuarterComparison?.workoutsDelta).toBeGreaterThan(0);
  });

  it('celebrates consistent same-day logging and nudges unlogged or heavily backlogged quarters', () => {
    // 1. Lots of unlogged days (only 45 of 90 logged -> 50% logged -> nudge)
    const sparseLogs: GroupYearLog[] = q1Dates.slice(0, 45).map((d, i) => ({
      memberId: 'sparse',
      logDate: d,
      status: i % 2 === 0 ? 'worked_out' : 'no_workout',
      loggedSameDay: true,
    }));
    const sparseSummary = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'sparse',
      memberName: 'Sparse',
      yearLogs: sparseLogs,
      memberGoal: null,
    });
    expect(sparseSummary.loggingTiming?.loggedPct).toBe(50);
    expect(sparseSummary.loggingTiming?.unloggedDays).toBe(45);
    expect(sparseSummary.loggingTiming?.valueText).toBe('50%');
    expect(sparseSummary.loggingTiming?.contextText).toBe(
      '45d unlogged · daily check-ins help'
    );

    // 2. Full logs (100% logged) but heavily backlogged (40% on time -> nudge)
    const backlogLogs: GroupYearLog[] = q1Dates.map((d, i) => ({
      memberId: 'backlog',
      logDate: d,
      status: i % 3 === 0 ? 'worked_out' : 'no_workout',
      loggedSameDay: i < 36,
    }));
    const backlogSummary = computeQuarterlyCheckIn({
      year: 2027,
      quarter: 1,
      todayDate: '2027-04-02',
      memberId: 'backlog',
      memberName: 'Backlog',
      yearLogs: backlogLogs,
      memberGoal: null,
    });
    expect(backlogSummary.loggingTiming?.loggedPct).toBe(100);
    expect(backlogSummary.loggingTiming?.sameDayPct).toBe(40);
    expect(backlogSummary.loggingTiming?.valueText).toBe('40%');
    expect(backlogSummary.loggingTiming?.contextText).toBe('Logged live (60% late)');
  });
});
