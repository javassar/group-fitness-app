// Safe localStorage access helpers.
// All storage calls are wrapped in try/catch blocks so the app does not crash
// if localStorage is blocked by private browsing mode or storage quotas.

import { DEFAULT_THEME, isValidThemeId, type ThemeId } from './themes';

const KEY_PASSCODE = 'gfa.passcode';
const KEY_MEMBER_ID = 'gfa.memberId';
const KEY_DEMO_MODE = 'gfa.demoMode';
const KEY_DEMO_MEMBER_ID = 'gfa.demoMemberId';
const KEY_INSTALL_HINT_DISMISSED = 'gfa.installHintDismissed';
const KEY_THEME = 'gfa.theme';

export function getStoredPasscode(): string | null {
  try {
    return localStorage.getItem(KEY_PASSCODE);
  } catch {
    return null;
  }
}

export function setStoredPasscode(passcode: string): void {
  try {
    localStorage.setItem(KEY_PASSCODE, passcode);
  } catch {
    // Ignore storage errors if private mode disables writes
  }
}

export function clearStoredPasscode(): void {
  try {
    localStorage.removeItem(KEY_PASSCODE);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredMemberId(): string | null {
  try {
    return localStorage.getItem(KEY_MEMBER_ID);
  } catch {
    return null;
  }
}

export function setStoredMemberId(memberId: string): void {
  try {
    localStorage.setItem(KEY_MEMBER_ID, memberId);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredMemberId(): void {
  try {
    localStorage.removeItem(KEY_MEMBER_ID);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllAuth(): void {
  clearStoredPasscode();
  clearStoredMemberId();
}

export function getStoredInstallHintDismissed(): boolean {
  try {
    return localStorage.getItem(KEY_INSTALL_HINT_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setStoredInstallHintDismissed(): void {
  try {
    localStorage.setItem(KEY_INSTALL_HINT_DISMISSED, '1');
  } catch {
    // Ignore storage errors
  }
}

export function getStoredDemoMode(): boolean {
  try {
    return localStorage.getItem(KEY_DEMO_MODE) === '1';
  } catch {
    return false;
  }
}

export function setStoredDemoMode(): void {
  try {
    localStorage.setItem(KEY_DEMO_MODE, '1');
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredDemoMode(): void {
  try {
    localStorage.removeItem(KEY_DEMO_MODE);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredDemoMemberId(): string | null {
  try {
    return localStorage.getItem(KEY_DEMO_MEMBER_ID);
  } catch {
    return null;
  }
}

export function setStoredDemoMemberId(memberId: string): void {
  try {
    localStorage.setItem(KEY_DEMO_MEMBER_ID, memberId);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredDemoMemberId(): void {
  try {
    localStorage.removeItem(KEY_DEMO_MEMBER_ID);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(KEY_THEME);
    return isValidThemeId(raw) ? raw : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function setStoredTheme(theme: ThemeId): void {
  try {
    localStorage.setItem(KEY_THEME, theme);
  } catch {
    // Ignore storage errors
  }
}
