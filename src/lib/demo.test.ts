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
  it('uses fictional placeholder names instead of real group names when useFictionalNames is true', async () => {
    const client = new MockDataClient('test', { useFictionalNames: true });
    const members = await client.listMembers();
    const names = members.map((m) => m.name);

    expect(names).toEqual(['Alex', 'Casey', 'Jordan', 'Morgan', 'Riley', 'Sam', 'Taylor']);
    expect(names).not.toContain('Jackie');
    expect(names).not.toContain('Audrey');

    const defaultMember = members.find((m) => m.id === DEMO_DEFAULT_MEMBER_ID);
    expect(defaultMember?.name).toBe('Taylor');

    const currentYear = parseInt(todayLocal().slice(0, 4), 10);
    const changes = await client.getGoalChanges(currentYear);
    expect(changes.some((c) => c.memberName === 'Taylor')).toBe(true);
    expect(changes.some((c) => c.memberName === 'Jackie')).toBe(false);
  });

  it('seeds a goal for the pre-selected default demo member so Demo Mode lands on Today', async () => {
    const client = new MockDataClient('test', { useFictionalNames: true });
    const currentYear = parseInt(todayLocal().slice(0, 4), 10);
    const goals = await client.getGoals(currentYear);
    const defaultGoal = goals.find((g) => g.memberId === DEMO_DEFAULT_MEMBER_ID);

    expect(defaultGoal).toBeDefined();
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
});
