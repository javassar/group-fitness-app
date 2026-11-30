import type { DataClient } from './types';
import { MockDataClient } from './mockClient';
import { SupabaseDataClient } from './supabaseClient';

export function isMockMode(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const useMock = import.meta.env.VITE_USE_MOCK;
  return useMock === 'true' || !url || !anonKey;
}

export function isDemoQueryParam(search?: string): boolean {
  const query =
    search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (!query) return false;
  const value = new URLSearchParams(query).get('demo')?.toLowerCase();
  return value === '1' || value === 'true';
}

export function createDataClient(
  passcode: string,
  options?: { forceDemo?: boolean }
): DataClient {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (options?.forceDemo || isMockMode()) {
    return new MockDataClient(passcode, { useFictionalNames: true });
  }

  return new SupabaseDataClient(url, anonKey, passcode);
}
