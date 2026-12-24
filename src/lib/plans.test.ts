import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockDataClient } from '../data/mockClient';
import type { Plan, PlanRoutine } from '../data/types';
import { todayLocal } from './dates';
import {
  addDays,
  buildCycleRoutineFromDates,
  buildCycleRoutineFromWeek,
  buildRoutinesFromWeek,
  computeCopyLastWeekUpdates,
  computePlanSaveAction,
  formatPlannerWeekHeading,
  formatRoutineScheduleSummary,
  formatRoutineSourceCaption,
  getEffectiveRoutineStartDate,
  getPlannerFetchRange,
  getPlannerWeekDates,
  getPlannerWeekDatesByOffset,
  getRollingPlannerDates,
  getRollingPlannerFetchRange,
  getRoutineDisplayStatus,
  getRoutineTextForDate,
  isRoutineActive,
  readPlannerViewMode,
  resolvePlanForDate,
  routineMatchesDate,
  savePlannerViewMode,
} from './plans';

describe('Planner date helpers', () => {
  it('addDays handles month and year boundaries cleanly', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-01-02', -3)).toBe('2026-12-30');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('getPlannerWeekDates and offset navigation return Sunday-to-Saturday for any week', () => {
    // Wed Nov 25, 2026 -> this week Sun Nov 22 .. Sat Nov 28
    const prev = getPlannerWeekDates('2026-11-25', 'prev');
    const cur = getPlannerWeekDates('2026-11-25', 'this');
    const next = getPlannerWeekDates('2026-11-25', 'next');
    const inSixWeeks = getPlannerWeekDatesByOffset('2026-11-25', 6);
    const threeWeeksAgo = getPlannerWeekDatesByOffset('2026-11-25', -3);

    expect(prev[0].date).toBe('2026-11-15');
    expect(prev[6].date).toBe('2026-11-21');
    expect(cur[0].date).toBe('2026-11-22');
    expect(cur[6].date).toBe('2026-11-28');
    expect(next[0].date).toBe('2026-11-29');
    expect(next[6].date).toBe('2026-12-05');
    expect(inSixWeeks[0].date).toBe('2027-01-03');
    expect(inSixWeeks[6].date).toBe('2027-01-09');
    expect(threeWeeksAgo[0].date).toBe('2026-11-01');
    expect(threeWeeksAgo[6].date).toBe('2026-11-07');

    expect(formatPlannerWeekHeading(cur, 0, '2026-11-25')).toEqual({
      title: 'This week',
      range: 'Nov 22 – 28',
    });
    expect(formatPlannerWeekHeading(next, 1, '2026-11-25')).toEqual({
      title: 'Next week',
      range: 'Nov 29 – Dec 5',
    });
    expect(formatPlannerWeekHeading(inSixWeeks, 6, '2026-11-25')).toEqual({
      title: 'In 6 weeks',
      range: 'Jan 3 – 9, 2027',
    });
  });

  it('getPlannerFetchRange spans two weeks before through two weeks after with timezone buffer', () => {
    const range = getPlannerFetchRange('2026-11-25');
    expect(range).toEqual({
      startDate: '2026-11-07',
      endDate: '2026-12-13',
    });
  });

  it('computeCopyLastWeekUpdates copies only onto empty editable days without overwriting', () => {
    const todayDate = '2026-11-25'; // Wednesday
    const prevWeek = getPlannerWeekDates(todayDate, 'prev'); // Nov 15..21
    const thisWeek = getPlannerWeekDates(todayDate, 'this'); // Nov 22..28

    const prevMap = new Map<string, string>([
      ['2026-11-15', 'yoga'], // Sun -> target Nov 22 (past, must NOT copy)
      ['2026-11-18', 'pilates'], // Wed -> target Nov 25 (today, empty -> SHOULD copy)
      ['2026-11-19', 'run'], // Thu -> target Nov 26 (future, already has 'lift' -> must NOT overwrite)
      ['2026-11-20', '   '], // Fri -> whitespace only -> must NOT copy
      ['2026-11-21', '5k'], // Sat -> target Nov 28 (future, empty -> SHOULD copy)
    ]);

    const existingMap = new Map<string, string>([['2026-11-26', 'lift']]);

    const updates = computeCopyLastWeekUpdates({
      targetWeekDates: thisWeek,
      previousWeekDates: prevWeek,
      todayDate,
      existingPlansByDate: existingMap,
      previousPlansByDate: prevMap,
    });

    expect(updates).toEqual([
      { date: '2026-11-25', text: 'pilates' },
      { date: '2026-11-28', text: '5k' },
    ]);
  });

  it('builds rolling planner date windows chronologically with optional past days', () => {
    const forward = getRollingPlannerDates('2026-12-19', 5, 0);
    expect(forward).toEqual([
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
    ]);

    const withPast = getRollingPlannerDates('2026-12-19', 3, 2);
    expect(withPast).toEqual([
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
    ]);

    expect(getRollingPlannerFetchRange('2026-12-19', 60, 14)).toEqual({
      startDate: '2026-12-04',
      endDate: '2027-02-17',
    });
  });

  it('persists and reads planner view mode safely from localStorage', () => {
    const store = new Map<string, string>();
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
        },
      },
    });
    try {
      expect(readPlannerViewMode()).toBe('week');
      savePlannerViewMode('rolling');
      expect(readPlannerViewMode()).toBe('rolling');
      savePlannerViewMode('week');
      expect(readPlannerViewMode()).toBe('week');
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
    }
  });

  it('computes plan save actions identically for routines, overrides, skips, and plain entries', () => {
    expect(
      computePlanSaveAction('Yoga', {
        routineText: 'Yoga',
        source: 'routine',
        text: 'Yoga',
      })
    ).toEqual({ kind: 'noop' });

    expect(
      computePlanSaveAction('', {
        routineText: 'Yoga',
        source: 'routine',
        text: 'Yoga',
      })
    ).toEqual({ kind: 'save', text: '', isSkip: true });

    expect(
      computePlanSaveAction('Yoga', {
        routineText: 'Yoga',
        source: 'override',
        text: '5k run',
      })
    ).toEqual({ kind: 'save', text: '', isSkip: false });

    expect(
      computePlanSaveAction('Pilates', {
        routineText: null,
        source: 'none',
        text: null,
      })
    ).toEqual({ kind: 'save', text: 'Pilates', isSkip: false });

    expect(
      computePlanSaveAction('', {
        routineText: null,
        source: 'none',
        text: null,
      })
    ).toEqual({ kind: 'noop' });
  });
});

describe('Repeating workout routines & single-day overrides', () => {
  it('matches weekly, biweekly, and monthly weekday-position rules accurately', () => {
    const weekly: PlanRoutine = {
      id: 'r1',
      memberId: 'm1',
      text: 'run',
      frequency: 'weekly',
      weekdays: [1, 3, 5],
      monthlyOrdinal: null,
      startDate: '2026-11-28',
      endDate: null,
      createdAt: '',
      updatedAt: '',
    };
    expect(routineMatchesDate(weekly, '2026-11-27')).toBe(false); // before startDate
    expect(routineMatchesDate(weekly, '2026-11-30')).toBe(true); // Mon
    expect(routineMatchesDate(weekly, '2026-12-01')).toBe(false); // Tue
    expect(routineMatchesDate(weekly, '2026-12-04')).toBe(true); // Fri

    // Biweekly anchored on week of Nov 22 (startDate Nov 28, Sat)
    const biweekly: PlanRoutine = {
      id: 'r2',
      memberId: 'm1',
      text: 'long run',
      frequency: 'biweekly',
      weekdays: [6],
      monthlyOrdinal: null,
      startDate: '2026-11-28',
      endDate: null,
      createdAt: '',
      updatedAt: '',
    };
    expect(routineMatchesDate(biweekly, '2026-11-28')).toBe(true); // Sat (on week)
    expect(routineMatchesDate(biweekly, '2026-12-05')).toBe(false); // Sat (off week)
    expect(routineMatchesDate(biweekly, '2026-12-12')).toBe(true); // Sat (on week)

    // Monthly: 1st Saturday
    const firstSat: PlanRoutine = {
      id: 'r3',
      memberId: 'm1',
      text: 'hike',
      frequency: 'monthly',
      weekdays: [6],
      monthlyOrdinal: 1,
      startDate: '2026-11-28',
      endDate: null,
      createdAt: '',
      updatedAt: '',
    };
    expect(routineMatchesDate(firstSat, '2026-12-05')).toBe(true); // 1st Sat of Dec 2026
    expect(routineMatchesDate(firstSat, '2026-12-12')).toBe(false); // 2nd Sat
    expect(routineMatchesDate(firstSat, '2027-01-02')).toBe(true); // 1st Sat of Jan 2027

    // Monthly: Last Monday (handles 5-Monday Nov 2026 vs 4-Monday Dec 2026)
    const lastMon: PlanRoutine = {
      id: 'r4',
      memberId: 'm1',
      text: 'yoga',
      frequency: 'monthly',
      weekdays: [1],
      monthlyOrdinal: -1,
      startDate: '2026-11-01',
      endDate: null,
      createdAt: '',
      updatedAt: '',
    };
    expect(routineMatchesDate(lastMon, '2026-11-23')).toBe(false); // 4th Mon (Nov 30 exists)
    expect(routineMatchesDate(lastMon, '2026-11-30')).toBe(true); // 5th/Last Mon of Nov
    expect(routineMatchesDate(lastMon, '2026-12-28')).toBe(true); // 4th/Last Mon of Dec
    expect(formatRoutineScheduleSummary(firstSat)).toBe('Monthly · 1st Saturday');
    expect(formatRoutineScheduleSummary(lastMon)).toBe('Monthly · Last Monday');
  });

  it('preserves biweekly parity when editing a routine during an off-week', () => {
    // Anchored week of Nov 22; edited on Wed Dec 2 (off-week) -> advances to Sun Dec 6
    expect(getEffectiveRoutineStartDate('2026-11-28', '2026-12-02', 'biweekly')).toBe(
      '2026-12-06'
    );
    // Edited on Tue Dec 8 (on-week) -> starts today Dec 8 (same Sun Dec 6 week)
    expect(getEffectiveRoutineStartDate('2026-11-28', '2026-12-08', 'biweekly')).toBe(
      '2026-12-08'
    );
  });

  it('resolves overrides, skips, and multi-routine days in priority order', () => {
    const routines: PlanRoutine[] = [
      {
        id: 'r1',
        memberId: 'm1',
        text: 'run',
        frequency: 'weekly',
        weekdays: [1, 3],
        monthlyOrdinal: null,
        startDate: '2026-11-28',
        endDate: null,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'r2',
        memberId: 'm1',
        text: 'core',
        frequency: 'weekly',
        weekdays: [3],
        monthlyOrdinal: null,
        startDate: '2026-11-28',
        endDate: null,
        createdAt: '',
        updatedAt: '',
      },
    ];
    const overrides = new Map<string, Plan>([
      ['2026-11-30', { memberId: 'm1', date: '2026-11-30', text: 'spin', isSkip: false, updatedAt: '' }],
      ['2026-12-07', { memberId: 'm1', date: '2026-12-07', text: '', isSkip: true, updatedAt: '' }],
    ]);

    expect(resolvePlanForDate('2026-12-02', overrides, routines)).toMatchObject({
      text: 'run, core',
      source: 'routine',
      routineText: 'run, core',
    });
    expect(resolvePlanForDate('2026-11-30', overrides, routines)).toMatchObject({
      text: 'spin',
      source: 'override',
      routineText: 'run',
    });
    expect(resolvePlanForDate('2026-12-07', overrides, routines)).toMatchObject({
      text: null,
      source: 'skip',
      routineText: 'run',
    });
    expect(resolvePlanForDate('2026-12-01', overrides, routines)).toMatchObject({
      text: null,
      source: 'none',
    });
  });

  it('buildRoutinesFromWeek groups matching workouts into weekday rules', () => {
    const weekDays = getPlannerWeekDatesByOffset('2026-11-28', 1); // Nov 29..Dec 5
    const resolvedTexts = new Map<string, string>([
      ['2026-11-30', 'run'],
      ['2026-12-02', 'run'],
      ['2026-12-04', 'run'],
      ['2026-12-05', 'yoga'],
    ]);
    const built = buildRoutinesFromWeek({
      weekDays,
      resolvedTextByDate: resolvedTexts,
      frequency: 'biweekly',
      startDate: '2026-11-29',
      todayDate: '2026-11-28',
    });

    expect(built.routines).toEqual([
      {
        text: 'run',
        frequency: 'biweekly',
        weekdays: [1, 3, 5],
        monthlyOrdinal: null,
        startDate: '2026-11-29',
      },
      {
        text: 'yoga',
        frequency: 'biweekly',
        weekdays: [6],
        monthlyOrdinal: null,
        startDate: '2026-11-29',
      },
    ]);
    expect(built.redundantDates).toEqual([
      '2026-11-30',
      '2026-12-02',
      '2026-12-04',
      '2026-12-05',
    ]);
  });
});

describe('MockDataClient plans & routines support', () => {
  it('reads seeded demo plans, edits/skips/deletes plans, and rejects past dates', async () => {
    const client = new MockDataClient('test');
    const today = todayLocal();
    const { startDate, endDate } = getPlannerFetchRange(today);

    const initial = await client.getPlans(startDate, endDate);
    expect(initial.some((p) => p.memberId === 'm-jackie' && p.date === today)).toBe(true);

    const tomorrow = addDays(today, 1);
    await client.setPlan('m-jackie', tomorrow, '  tempo run  ', false);
    const afterAdd = await client.getPlans(tomorrow, tomorrow);
    expect(afterAdd.find((p) => p.memberId === 'm-jackie')?.text).toBe('tempo run');

    // Skip tomorrow explicitly
    await client.setPlan('m-jackie', tomorrow, '', true);
    const afterSkip = await client.getPlans(tomorrow, tomorrow);
    expect(afterSkip.find((p) => p.memberId === 'm-jackie')?.isSkip).toBe(true);

    // Clear override / skip
    await client.setPlan('m-jackie', tomorrow, '   ', false);
    const afterDelete = await client.getPlans(tomorrow, tomorrow);
    expect(afterDelete.find((p) => p.memberId === 'm-jackie')).toBeUndefined();

    // Past dates are rejected
    const yesterday = addDays(today, -1);
    await expect(client.setPlan('m-jackie', yesterday, 'yoga')).rejects.toThrow(
      'past plans cannot be edited'
    );
  });

  it('creates, updates, deletes, and replaces routines in mock mode', async () => {
    const client = new MockDataClient('test');
    const today = todayLocal();

    const initialRoutines = await client.getPlanRoutines();
    expect(initialRoutines.length).toBeGreaterThan(0);

    const newId = await client.upsertPlanRoutine('m-jackie', {
      text: 'core',
      frequency: 'monthly',
      weekdays: [0],
      monthlyOrdinal: -1,
      startDate: today,
    });
    let all = await client.getPlanRoutines();
    expect(all.find((r) => r.id === newId)).toMatchObject({
      text: 'core',
      frequency: 'monthly',
      monthlyOrdinal: -1,
    });

    await client.upsertPlanRoutine('m-jackie', {
      id: newId,
      text: 'core+mobility',
      frequency: 'weekly',
      weekdays: [0, 3],
      monthlyOrdinal: null,
      startDate: today,
    });
    all = await client.getPlanRoutines();
    expect(all.find((r) => r.id === newId)?.text).toBe('core+mobility');

    await client.deletePlanRoutine('m-jackie', newId);
    all = await client.getPlanRoutines();
    expect(all.find((r) => r.id === newId)).toBeUndefined();

    const tomorrow = addDays(today, 1);
    await client.setPlan('m-jackie', tomorrow, 'swim', false);
    await client.replaceMemberRoutines(
      'm-jackie',
      [
        {
          text: 'swim',
          frequency: 'weekly',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          monthlyOrdinal: null,
          startDate: today,
        },
      ],
      true,
      [tomorrow]
    );
    const jackieRoutines = (await client.getPlanRoutines()).filter(
      (r) => r.memberId === 'm-jackie' && !r.isDeleted
    );
    const activeJackie = jackieRoutines.filter((r) => isRoutineActive(r, today));
    const inactiveJackie = jackieRoutines.filter((r) => !isRoutineActive(r, today));
    expect(activeJackie).toHaveLength(1);
    expect(activeJackie[0].text).toBe('swim');
    expect(inactiveJackie.length).toBeGreaterThanOrEqual(3);
    expect(
      resolvePlanForDate(today, new Map(), jackieRoutines).text
    ).toBe('swim');
    const plansTomorrow = await client.getPlans(tomorrow, tomorrow);
    expect(plansTomorrow.find((p) => p.memberId === 'm-jackie')).toBeUndefined();
  });

  it('returns getPlanRoutines sorted by memberId, createdAt, id to match Postgres', async () => {
    const client = new MockDataClient('test');
    const today = todayLocal();

    await client.upsertPlanRoutine('m-jackie', {
      text: 'second',
      frequency: 'weekly',
      weekdays: [2],
      monthlyOrdinal: null,
      startDate: today,
    });
    const sorted = await client.getPlanRoutines();
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const cmp =
        prev.memberId.localeCompare(curr.memberId) ||
        prev.createdAt.localeCompare(curr.createdAt) ||
        prev.id.localeCompare(curr.id);
      expect(cmp).toBeLessThanOrEqual(0);
    }
  });

  it('respects endDate cutoff in routineMatchesDate and isRoutineActive', () => {
    const ended: PlanRoutine = {
      id: 'r-ended',
      memberId: 'm1',
      text: 'upper body',
      frequency: 'weekly',
      weekdays: [1, 3],
      monthlyOrdinal: null,
      startDate: '2026-01-05',
      endDate: '2026-03-31',
      createdAt: '',
      updatedAt: '',
    };
    expect(routineMatchesDate(ended, '2026-03-30')).toBe(true); // Mon before cutoff
    expect(routineMatchesDate(ended, '2026-04-01')).toBe(false); // Wed after cutoff
    expect(isRoutineActive(ended, '2026-03-31')).toBe(true);
    expect(isRoutineActive(ended, '2026-04-01')).toBe(false);
  });

  describe('endDate history preservation across edits, deletes, and replacements', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('closes out past routine with endDate on edit/delete/replace while preserving history', async () => {
      vi.useFakeTimers();
      // Start on Wed Apr 1, 2026
      vi.setSystemTime(new Date(2026, 3, 1, 12, 0, 0));
      const client = new MockDataClient('test');

      const origId = await client.upsertPlanRoutine('m-jan', {
        text: 'upper body',
        frequency: 'weekly',
        weekdays: [1, 3], // Mon & Wed
        monthlyOrdinal: null,
        startDate: '2026-04-01',
      });

      // Advance to Mon May 4, 2026 and edit the routine to 'push day'
      vi.setSystemTime(new Date(2026, 4, 4, 12, 0, 0));
      const newId = await client.upsertPlanRoutine('m-jan', {
        id: origId,
        text: 'push day',
        frequency: 'weekly',
        weekdays: [1, 3],
        monthlyOrdinal: null,
        startDate: '2026-05-04',
      });

      expect(newId).not.toBe(origId);
      let janRoutines = (await client.getPlanRoutines()).filter(
        (r) => r.memberId === 'm-jan'
      );
      const oldVersion = janRoutines.find((r) => r.id === origId);
      const newVersion = janRoutines.find((r) => r.id === newId);
      expect(oldVersion?.endDate).toBe('2026-05-03');
      expect(newVersion?.startDate).toBe('2026-05-04');
      expect(newVersion?.endDate).toBeNull();
      expect(janRoutines.filter((r) => isRoutineActive(r, '2026-05-04'))).toHaveLength(1);

      // Past Wed Apr 15 resolves to 'upper body'; May 4 onward resolves to 'push day'
      expect(resolvePlanForDate('2026-04-15', new Map(), janRoutines).text).toBe('upper body');
      expect(resolvePlanForDate('2026-05-04', new Map(), janRoutines).text).toBe('push day');

      // Advance to Wed May 20, 2026 and delete the active routine
      vi.setSystemTime(new Date(2026, 4, 20, 12, 0, 0));
      await client.deletePlanRoutine('m-jan', newId);
      janRoutines = (await client.getPlanRoutines()).filter((r) => r.memberId === 'm-jan');
      const deletedVersion = janRoutines.find((r) => r.id === newId);
      expect(deletedVersion?.endDate).toBe('2026-05-19');
      expect(janRoutines.filter((r) => isRoutineActive(r, '2026-05-20'))).toHaveLength(0);
      expect(resolvePlanForDate('2026-05-18', new Map(), janRoutines).text).toBe('push day');
      expect(resolvePlanForDate('2026-05-20', new Map(), janRoutines).text).toBeNull();

      // Add a new routine on May 20, then advance to Jun 1 and replace existing routines
      await client.upsertPlanRoutine('m-jan', {
        text: 'kettlebells',
        frequency: 'weekly',
        weekdays: [5],
        monthlyOrdinal: null,
        startDate: '2026-05-20',
      });
      vi.setSystemTime(new Date(2026, 5, 1, 12, 0, 0));
      await client.replaceMemberRoutines(
        'm-jan',
        [
          {
            text: 'swim',
            frequency: 'weekly',
            weekdays: [2],
            monthlyOrdinal: null,
            startDate: '2026-06-01',
          },
        ],
        true,
        []
      );
      janRoutines = (await client.getPlanRoutines()).filter((r) => r.memberId === 'm-jan');
      expect(resolvePlanForDate('2026-05-22', new Map(), janRoutines).text).toBe('kettlebells');
      expect(resolvePlanForDate('2026-06-02', new Map(), janRoutines).text).toBe('swim');
      expect(janRoutines.filter((r) => isRoutineActive(r, '2026-06-01'))).toHaveLength(1);

      // 'kettlebells' was terminated (not deleted), so it stays visible as Not active in the library
      const terminatedKb = janRoutines.find((r) => r.text === 'kettlebells' && !r.isDeleted);
      expect(terminatedKb).toBeDefined();
      expect(getRoutineDisplayStatus(terminatedKb!, '2026-06-01')).toMatchObject({
        kind: 'inactive',
        label: 'Not active',
        isActive: false,
      });

      // Turn 'kettlebells' back on on Jul 1: creates a fresh active version without filling the Jun gap
      vi.setSystemTime(new Date(2026, 6, 1, 12, 0, 0));
      await client.setPlanRoutineActive('m-jan', terminatedKb!.id, true);
      janRoutines = (await client.getPlanRoutines()).filter((r) => r.memberId === 'm-jan');
      expect(resolvePlanForDate('2026-06-19', new Map(), janRoutines).text).toBeNull();
      expect(resolvePlanForDate('2026-07-03', new Map(), janRoutines).text).toBe('kettlebells');
      const visibleKb = janRoutines.filter((r) => r.text === 'kettlebells' && !r.isDeleted);
      expect(visibleKb).toHaveLength(1);
      expect(getRoutineDisplayStatus(visibleKb[0], '2026-07-01')).toMatchObject({
        kind: 'active',
        label: 'Active',
        isActive: true,
      });

      // Turn off and back on a same-day routine without losing it
      const sameDayId = await client.upsertPlanRoutine('m-jan', {
        text: 'mobility',
        frequency: 'weekly',
        weekdays: [3],
        monthlyOrdinal: null,
        startDate: '2026-07-01',
      });
      await client.setPlanRoutineActive('m-jan', sameDayId, false);
      janRoutines = (await client.getPlanRoutines()).filter((r) => r.memberId === 'm-jan');
      expect(resolvePlanForDate('2026-07-01', new Map(), janRoutines).text).toBeNull();
      const pausedMob = janRoutines.find((r) => r.id === sameDayId);
      expect(pausedMob?.isActive).toBe(false);
      expect(pausedMob?.isDeleted).toBe(false);

      await client.setPlanRoutineActive('m-jan', sameDayId, true);
      janRoutines = (await client.getPlanRoutines()).filter((r) => r.memberId === 'm-jan');
      expect(resolvePlanForDate('2026-07-01', new Map(), janRoutines).text).toBe('mobility');
    });

    it('computes status badges for active, off-week, upcoming, ending, and inactive routines', () => {
      expect(
        getRoutineDisplayStatus(
          {
            frequency: 'weekly',
            weekdays: [1],
            monthlyOrdinal: null,
            startDate: '2026-12-20',
            endDate: null,
            isActive: true,
            isDeleted: false,
          },
          '2026-12-23'
        )
      ).toEqual({ kind: 'active', label: 'Active', isActive: true });

      expect(
        getRoutineDisplayStatus(
          {
            frequency: 'biweekly',
            weekdays: [6],
            monthlyOrdinal: null,
            startDate: '2026-12-13',
            endDate: null,
            isActive: true,
            isDeleted: false,
          },
          '2026-12-23'
        )
      ).toEqual({ kind: 'off_week', label: 'Active · Off week', isActive: true });

      expect(
        getRoutineDisplayStatus(
          {
            frequency: 'weekly',
            weekdays: [1],
            monthlyOrdinal: null,
            startDate: '2026-12-27',
            endDate: null,
            isActive: true,
            isDeleted: false,
          },
          '2026-12-23'
        )
      ).toEqual({ kind: 'upcoming', label: 'Starts Dec 27', isActive: true });

      expect(
        getRoutineDisplayStatus(
          {
            frequency: 'weekly',
            weekdays: [1],
            monthlyOrdinal: null,
            startDate: '2026-12-01',
            endDate: '2026-12-26',
            isActive: true,
            isDeleted: false,
          },
          '2026-12-23'
        )
      ).toEqual({ kind: 'ending', label: 'Active · Ends Dec 26', isActive: true });
    });

    it('saves a full week (1..7) as one cycle routine preserving weekday alignment mid-week', () => {
      // Wed Dec 23, 2026 in week Sun Dec 20 .. Sat Dec 26
      const weekDays = getPlannerWeekDatesByOffset('2026-12-23', 0);
      const texts = new Map<string, string>(
        weekDays.map((d, idx) => [d.date, String(idx + 1)])
      );
      const { routine, redundantDates } = buildCycleRoutineFromWeek({
        name: '',
        weekDays,
        resolvedTextByDate: texts,
        frequency: 'weekly',
        startDate: '2026-12-23',
        todayDate: '2026-12-23',
      });

      expect(routine).toEqual({
        text: '7-day routine',
        frequency: 'cycle',
        weekdays: [],
        monthlyOrdinal: null,
        startDate: '2026-12-23',
        cycleDays: ['1', '2', '3', '4', '5', '6', '7'],
        anchorDate: '2026-12-20',
      });
      expect(redundantDates).toEqual([
        '2026-12-23',
        '2026-12-24',
        '2026-12-25',
        '2026-12-26',
      ]);

      const stored: PlanRoutine = {
        ...routine!,
        id: 'r-week',
        memberId: 'm-1',
        createdAt: '',
        updatedAt: '',
        endDate: null,
      };
      // Does not retroactively apply before startDate
      expect(getRoutineTextForDate(stored, '2026-12-22')).toBeNull();
      // Wed Dec 23 -> slot 3 ('4'), Sat Dec 26 -> slot 6 ('7'), Sun Dec 27 -> slot 0 ('1')
      expect(getRoutineTextForDate(stored, '2026-12-23')).toBe('4');
      expect(getRoutineTextForDate(stored, '2026-12-26')).toBe('7');
      expect(getRoutineTextForDate(stored, '2026-12-27')).toBe('1');
      expect(formatRoutineSourceCaption([stored])).toBe('Repeats weekly');
      expect(formatRoutineScheduleSummary(stored)).toContain('Every week · Sun: 1');
    });

    it('supports biweekly week routines and N-day rolling interval cycles with rest days', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-23T15:00:00Z'));

      // 3-day rolling interval: Push, Pull, Rest ('')
      const { routine: pplRoutine } = buildCycleRoutineFromDates({
        name: 'PPL Split',
        dates: ['2026-12-24', '2026-12-25', '2026-12-26'],
        resolvedTextByDate: new Map([
          ['2026-12-24', 'Push'],
          ['2026-12-25', 'Pull'],
        ]),
        todayDate: '2026-12-23',
      });
      expect(pplRoutine?.text).toBe('PPL Split');
      expect(pplRoutine?.cycleDays).toEqual(['Push', 'Pull', '']);

      // 9-day rolling interval
      const nineDates = Array.from({ length: 9 }, (_, i) => addDays('2026-12-24', i));
      const { routine: nineDayRoutine } = buildCycleRoutineFromDates({
        dates: nineDates,
        resolvedTextByDate: new Map([
          ['2026-12-24', 'Day A'],
          ['2026-12-28', 'Day E'],
        ]),
        todayDate: '2026-12-23',
      });
      expect(nineDayRoutine?.text).toBe('9-day routine');

      const client = new MockDataClient('test');
      await client.replaceMemberRoutines('m-jan', [pplRoutine!], true, [
        '2026-12-24',
        '2026-12-25',
        '2026-12-26',
      ]);
      const janRoutines = (await client.getPlanRoutines()).filter(
        (r) => r.memberId === 'm-jan' && !r.isDeleted && r.isActive !== false
      );
      expect(janRoutines).toHaveLength(1);
      expect(resolvePlanForDate('2026-12-24', new Map(), janRoutines).text).toBe('Push');
      expect(resolvePlanForDate('2026-12-25', new Map(), janRoutines).text).toBe('Pull');
      expect(resolvePlanForDate('2026-12-26', new Map(), janRoutines)).toMatchObject({
        text: null,
        source: 'none',
      });
      expect(resolvePlanForDate('2026-12-27', new Map(), janRoutines).text).toBe('Push');
      expect(formatRoutineSourceCaption(janRoutines)).toBe('Repeats every 3 days');

      // Biweekly week routine preserves off-week status badge
      const nextWeek = getPlannerWeekDatesByOffset('2026-12-23', 1); // Dec 27..Jan 2
      const { routine: biweeklyWeek } = buildCycleRoutineFromWeek({
        weekDays: nextWeek,
        resolvedTextByDate: new Map([[nextWeek[1].date, 'Legs']]),
        frequency: 'biweekly',
        startDate: nextWeek[0].date,
        todayDate: '2026-12-23',
      });
      const storedBiweekly: PlanRoutine = {
        ...biweeklyWeek!,
        id: 'r-bw',
        memberId: 'm-1',
        createdAt: '',
        updatedAt: '',
        endDate: null,
      };
      expect(getRoutineTextForDate(storedBiweekly, nextWeek[1].date)).toBe('Legs');
      expect(getRoutineTextForDate(storedBiweekly, addDays(nextWeek[1].date, 7))).toBeNull();
      expect(
        getRoutineTextForDate(storedBiweekly, addDays(nextWeek[1].date, 14))
      ).toBe('Legs');
      expect(formatRoutineSourceCaption([storedBiweekly])).toBe(
        'Repeats every 2 weeks'
      );
      expect(
        getRoutineDisplayStatus(storedBiweekly, addDays(nextWeek[1].date, 7)).kind
      ).toBe('off_week');
    });
  });
});
