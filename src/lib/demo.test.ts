import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDemoPresetQueryParam, isDemoQueryParam } from '../data';
import { DEMO_DEFAULT_MEMBER_ID, MockDataClient } from '../data/mockClient';
import { todayLocal } from './dates';
import { computeMemberYearAccounting } from './pauses';
import { computeStats } from './stats';
import { computeYearWrapped, type GroupYearLog } from './wrapped';

describe('isDemoQueryParam', () => {
  it('returns true for ?demo=1 and ?demo=true (case-insensitive)', () => {
    expect(isDemoQueryParam('?demo=1')).toBe(true);
    expect(isDemoQueryParam('?demo=true')).toBe(true);
    expect(isDemoQueryParam('?foo=bar&demo=TRUE')).toBe(true);
  });

  it('returns false when demo query param is absent or another value', () => {
    expect(isDemoQueryParam('')).toBe(false);
    expect(isDemoQueryParam('?demo=0')).toBe(false);
    expect(isDemoQueryParam('?demo=false')).toBe(false);
    expect(isDemoQueryParam('?tab=history')).toBe(false);
  });
});

describe('MockDataClient public demo mode', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses fictional placeholder names instead of real group names when useFictionalNames is true', async () => {
    const client = new MockDataClient('test', { useFictionalNames: true });
    const members = await client.listMembers();
    const names = members.map((m) => m.name);

    expect(names).toEqual(['Alex', 'Casey', 'Jordan', 'Morgan', 'Riley', 'Sam', 'Taylor']);
    expect(names).not.toContain('Jackie');
    expect(names).not.toContain('Audrey');

    const defaultMember = members.find((m) => m.id === DEMO_DEFAULT_MEMBER_ID);
    expect(defaultMember?.name).toBe('Taylor');

    const changes = await client.getGoalChanges(2026);
    expect(changes.some((c) => c.memberName === 'Taylor')).toBe(true);
    expect(changes.some((c) => c.memberName === 'Jackie')).toBe(false);
  });

  it('seeds a goal for the pre-selected default demo member in 2026 and leaves 2027 open for post-Wrapped setup', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));

    const client2026 = new MockDataClient('test', { useFictionalNames: true });
    const goals2026 = await client2026.getGoals(parseInt(todayLocal().slice(0, 4), 10));
    expect(goals2026.find((g) => g.memberId === DEMO_DEFAULT_MEMBER_ID)).toBeDefined();

    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    const client2027 = new MockDataClient('test', { useFictionalNames: true });
    const goals2027 = await client2027.getGoals(2027);
    expect(goals2027.find((g) => g.memberId === DEMO_DEFAULT_MEMBER_ID)).toBeUndefined();
    expect(goals2027.find((g) => g.memberId === 'm-audrey')).toBeDefined();
    // Morgan (m-jeannie) keeps her 222 workouts from 2026 in 2027 demo mode too.
    const stats2026 = await client2027.getGroupStats(2026);
    expect(stats2026.find((s) => s.memberId === 'm-jeannie')?.workedOutBeforeToday).toBe(222);
  });

  it('parses demoPreset query parameter safely', () => {
    expect(getDemoPresetQueryParam('')).toBe('default');
    expect(getDemoPresetQueryParam('?demo=1')).toBe('default');
    expect(getDemoPresetQueryParam('?demo=1&demoPreset=high')).toBe('high');
    expect(getDemoPresetQueryParam('?demo=1&demoPreset=HIGH')).toBe('high');
    expect(getDemoPresetQueryParam('?demo=1&demoPreset=realistic')).toBe('realistic');
    expect(getDemoPresetQueryParam('?demo=1&demoPreset=unknown')).toBe('default');
  });
});

describe('MockDataClient high-activity demo preset', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives all 7 members >= 35% and at least 2 members >= 75% in both live 2026 stats and full-year Wrapped', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));

    const client = new MockDataClient('test', {
      useFictionalNames: true,
      preset: 'high',
    });
    const year = 2026;
    const [members, rows, workedOutDates, pauses, goals] = await Promise.all([
      client.listMembers(),
      client.getGroupStats(year),
      client.getGroupWorkedOutDates(year),
      client.getMemberPauses(year),
      client.getGoals(year),
    ]);

    expect(members).toHaveLength(7);

    const percents = rows.map((row) => {
      const accounting = computeMemberYearAccounting({
        year,
        memberId: row.memberId,
        memberToday: row.memberToday,
        todayStatus: row.todayStatus,
        workedOutDates: workedOutDates
          .filter((d) => d.memberId === row.memberId)
          .map((d) => d.logDate),
        memberPauses: pauses,
      });
      return {
        name: row.name,
        percent: computeStats(year, row, accounting).percent ?? 0,
      };
    });

    for (const item of percents) {
      expect(item.percent, `${item.name} YTD percent`).toBeGreaterThanOrEqual(0.35);
    }
    expect(percents.filter((p) => p.percent >= 0.75).length).toBeGreaterThanOrEqual(2);

    // Check full-year 2026 Wrapped (e.g. ?demo=1&demoPreset=high&demoDate=2027-01-01)
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    const wrappedClient = new MockDataClient('test', {
      useFictionalNames: true,
      preset: 'high',
    });
    const perMemberLogs = await Promise.all(
      members.map(async (m) => ({
        memberId: m.id,
        logs: await wrappedClient.getMemberLogs(m.id, 2026),
      }))
    );
    const yearLogs: GroupYearLog[] = [];
    for (const entry of perMemberLogs) {
      for (const l of entry.logs) {
        yearLogs.push({ memberId: entry.memberId, logDate: l.date, status: l.status });
      }
    }
    const [goals2026, history2026, pauses2026] = await Promise.all([
      wrappedClient.getGoals(2026),
      wrappedClient.getGoalHistory(2026),
      wrappedClient.getMemberPauses(2026),
    ]);
    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: DEMO_DEFAULT_MEMBER_ID,
      members,
      yearLogs,
      memberGoals: goals2026,
      goalHistory: history2026,
      memberPauses: pauses2026,
    });

    expect(wrapped).not.toBeNull();
    expect(wrapped!.diagnostics).toHaveLength(7);
    for (const diag of wrapped!.diagnostics) {
      expect(diag.workoutPct, `${diag.memberName} 2026 Wrapped %`).toBeGreaterThanOrEqual(35);
    }
    expect(wrapped!.diagnostics.filter((d) => d.workoutPct >= 75).length).toBeGreaterThanOrEqual(2);
    expect(goals.length).toBeGreaterThanOrEqual(7);
  });
});

describe('MockDataClient realistic demo preset', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives all 7 members >= 35%, at least 2 members >= 75%, and >= 2 heavy planner users in 2026 Wrapped', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));

    const client = new MockDataClient('test', {
      useFictionalNames: true,
      preset: 'realistic',
    });
    const year = 2026;
    const [members, rows, workedOutDates, pauses] = await Promise.all([
      client.listMembers(),
      client.getGroupStats(year),
      client.getGroupWorkedOutDates(year),
      client.getMemberPauses(year),
    ]);
    const percents = rows.map((row) => {
      const accounting = computeMemberYearAccounting({
        year,
        memberId: row.memberId,
        memberToday: row.memberToday,
        todayStatus: row.todayStatus,
        workedOutDates: workedOutDates
          .filter((d) => d.memberId === row.memberId)
          .map((d) => d.logDate),
        memberPauses: pauses,
      });
      return {
        name: row.name,
        percent: computeStats(year, row, accounting).percent ?? 0,
      };
    });

    for (const item of percents) {
      expect(item.percent, `${item.name} YTD percent`).toBeGreaterThanOrEqual(0.35);
    }
    expect(percents.filter((p) => p.percent >= 0.75).length).toBeGreaterThanOrEqual(2);

    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
    const wrappedClient = new MockDataClient('test', {
      useFictionalNames: true,
      preset: 'realistic',
    });
    const [yearLogs, goals2026, history2026, pauses2026, plans2026, routines2026] = await Promise.all([
      wrappedClient.getGroupYearLogs(2026),
      wrappedClient.getGoals(2026),
      wrappedClient.getGoalHistory(2026),
      wrappedClient.getMemberPauses(2026),
      wrappedClient.getPlans('2026-01-01', '2026-12-31'),
      wrappedClient.getPlanRoutines(),
    ]);
    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: DEMO_DEFAULT_MEMBER_ID,
      members,
      yearLogs,
      memberGoals: goals2026,
      goalHistory: history2026,
      memberPauses: pauses2026,
      plans: plans2026,
      planRoutines: routines2026,
    });

    expect(wrapped).not.toBeNull();
    for (const d of wrapped!.diagnostics) {
      expect(d.workoutPct, `${d.memberName} Wrapped %`).toBeGreaterThanOrEqual(35);
    }
    expect(wrapped!.diagnostics.filter((d) => d.workoutPct >= 75).length).toBeGreaterThanOrEqual(2);
    expect(wrapped!.diagnostics.filter((d) => d.plannedDays >= 100).length).toBeGreaterThanOrEqual(2);
  });

  it('carries active pauses across Dec 31 -> Jan 1 and preserves Jan 1 goal effectiveDate on Jan 2+ confirm', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-12-28T12:00:00Z'));

    const client = new MockDataClient('test', { useFictionalNames: true });
    const members = await client.listMembers();
    const targetMember = members.find((m) => m.id === 'm-jackie') ?? members[0];

    await client.setMemberPause(targetMember.id, 2027, true);
    await client.setGoal(targetMember.id, 2028, { type: 'percent', value: 45 });

    // Advance into leap year 2028 on Jan 5
    vi.setSystemTime(new Date('2028-01-05T12:00:00Z'));

    const pauses2028BeforeResume = await client.getMemberPauses(2028);
    const activeCarry = pauses2028BeforeResume.find(
      (p) => p.memberId === targetMember.id && p.endDate === null
    );
    expect(activeCarry).toBeDefined();
    expect(activeCarry?.startDate).toBe('2028-01-01');

    // Resume on Jan 5 -> 2027 closes Dec 31, 2028 closes Jan 4
    await client.setMemberPause(targetMember.id, 2028, false);
    const pauses2027AfterResume = await client.getMemberPauses(2027);
    const pauses2028AfterResume = await client.getMemberPauses(2028);
    expect(
      pauses2027AfterResume.some(
        (p) => p.memberId === targetMember.id && p.endDate === '2027-12-31'
      )
    ).toBe(true);
    expect(
      pauses2028AfterResume.some(
        (p) =>
          p.memberId === targetMember.id &&
          p.startDate === '2028-01-01' &&
          p.endDate === '2028-01-04'
      )
    ).toBe(true);

    // Confirming Dec 2027 goal on Jan 5, 2028 pins effectiveDate back to 2028-01-01 with 0 changes
    await client.setGoal(targetMember.id, 2028, { type: 'percent', value: 45 });
    const goalsAfterConfirm = await client.getGoals(2028);
    const historyAfterConfirm = await client.getGoalHistory(2028);
    const initial2028 = historyAfterConfirm.find(
      (h) => h.memberId === targetMember.id && h.oldGoal === null
    );
    expect(
      goalsAfterConfirm.find((g) => g.memberId === targetMember.id)?.changeCount
    ).toBe(0);
    expect(initial2028?.effectiveDate).toBe('2028-01-01');

    // Subsequent edit later in 2028 records a real goal change
    vi.setSystemTime(new Date('2028-02-01T12:00:00Z'));
    await client.setGoal(targetMember.id, 2028, { type: 'percent', value: 50 });
    const goalsAfterEdit = await client.getGoals(2028);
    expect(
      goalsAfterEdit.find((g) => g.memberId === targetMember.id)?.changeCount
    ).toBe(1);
  });

  it('preserves loggedSameDay on later note-only edits and recomputes on status changes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));

    const client = new MockDataClient('test', { useFictionalNames: true });
    const targetMemberId = 'm-jackie';

    // Log Dec 20 on Dec 20 -> same day = true
    await client.setDayLog(targetMemberId, '2026-12-20', 'worked_out', null);
    let logs = await client.getGroupYearLogs(2026);
    const initialLoggedLocalAt = logs.find(
      (l) => l.memberId === targetMemberId && l.logDate === '2026-12-20'
    )?.loggedLocalAt;
    expect(initialLoggedLocalAt).toBeTruthy();

    // Move to Dec 22 and edit only the note -> keeps loggedSameDay = true and preserves loggedLocalAt
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
    await client.setDayLog(targetMemberId, '2026-12-20', 'worked_out', 'Leg day');
    logs = await client.getGroupYearLogs(2026);
    const afterNoteEdit = logs.find(
      (l) => l.memberId === targetMemberId && l.logDate === '2026-12-20'
    );
    expect(afterNoteEdit?.loggedSameDay).toBe(true);
    expect(afterNoteEdit?.loggedLocalAt).toBe(initialLoggedLocalAt);

    // Change status on Dec 22 -> recomputes loggedSameDay = false and updates loggedLocalAt
    await client.setDayLog(targetMemberId, '2026-12-20', 'no_workout', 'Actually rested');
    logs = await client.getGroupYearLogs(2026);
    const afterStatusChange = logs.find(
      (l) => l.memberId === targetMemberId && l.logDate === '2026-12-20'
    );
    expect(afterStatusChange?.loggedSameDay).toBe(false);
    expect(afterStatusChange?.loggedLocalAt).not.toBe(initialLoggedLocalAt);
  });
});
