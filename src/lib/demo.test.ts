import { describe, expect, it } from 'vitest';
import { isDemoQueryParam } from '../data';
import { DEMO_DEFAULT_MEMBER_ID, MockDataClient } from '../data/mockClient';
import { todayLocal } from './dates';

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
});
