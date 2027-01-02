import { describe, expect, it, vi } from 'vitest';
import { SupabaseDataClient } from './supabaseClient';

describe('SupabaseDataClient paginated RPC queries', () => {
  it('pages getGroupYearLogs, getGroupWorkedOutDates, and getPlans past the 1,000-row PostgREST cap', async () => {
    const fakeRows = Array.from({ length: 1250 }, (_, idx) => ({
      member_id: idx < 600 ? 'm-1' : 'm-jackie',
      log_date: `2026-01-${String((idx % 28) + 1).padStart(2, '0')}`,
      status: 'worked_out',
      logged_same_day: true,
      logged_local_at: `2026-01-${String((idx % 28) + 1).padStart(2, '0')}T08:00:00.000000`,
    }));

    const rangeCalls: Array<[number, number]> = [];
    const client = new SupabaseDataClient(
      'https://example.supabase.co',
      'anon-key',
      'secret'
    );

    const rpcMock = vi.fn(() => ({
      range: vi.fn(async (from: number, to: number) => {
        rangeCalls.push([from, to]);
        return {
          data: fakeRows.slice(from, to + 1),
          error: null,
        };
      }),
    }));

    (client as unknown as { client: { rpc: typeof rpcMock } }).client = {
      rpc: rpcMock,
    };

    const logs = await client.getGroupYearLogs(2026);
    expect(logs).toHaveLength(1250);
    expect(logs[0].loggedLocalAt).toBe('2026-01-01T08:00:00.000000');
    expect(logs.filter((l) => l.memberId === 'm-jackie')).toHaveLength(650);
    expect(rangeCalls).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ]);

    rangeCalls.length = 0;
    const workedDates = await client.getGroupWorkedOutDates(2026);
    expect(workedDates).toHaveLength(1250);
    expect(rangeCalls).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ]);
  });

  it('pages getPlanRoutines past the 1,000-row PostgREST cap', async () => {
    const fakeRoutines = Array.from({ length: 1120 }, (_, idx) => ({
      id: `r-${idx}`,
      member_id: 'm-1',
      text: `Routine ${idx}`,
      frequency: 'weekly',
      weekdays: [1, 3],
      monthly_ordinal: null,
      start_date: '2026-01-01',
      end_date: null,
      cycle_days: null,
      anchor_date: null,
      is_active: true,
      is_deleted: false,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }));

    const rangeCalls: Array<[number, number]> = [];
    const client = new SupabaseDataClient(
      'https://example.supabase.co',
      'anon-key',
      'secret'
    );

    const rpcMock = vi.fn(() => ({
      range: vi.fn(async (from: number, to: number) => {
        rangeCalls.push([from, to]);
        return {
          data: fakeRoutines.slice(from, to + 1),
          error: null,
        };
      }),
    }));

    (client as unknown as { client: { rpc: typeof rpcMock } }).client = {
      rpc: rpcMock,
    };

    const routines = await client.getPlanRoutines();
    expect(routines).toHaveLength(1120);
    expect(rangeCalls).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ]);
  });
});
