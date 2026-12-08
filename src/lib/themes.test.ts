import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getStoredTheme, setStoredTheme } from './storage';
import {
  applyTheme,
  DEFAULT_THEME,
  getActiveThemeId,
  getThemeConfettiColors,
  getThemeOption,
  isValidThemeId,
  THEME_OPTIONS,
} from './themes';

describe('themes metadata and helpers', () => {
  it('defines the three expected themes with valid palettes', () => {
    expect(THEME_OPTIONS.map((t) => t.id)).toEqual(['default', 'rose', 'volt']);
    expect(getThemeOption('rose').colorScheme).toBe('light');
    expect(getThemeOption('default').colorScheme).toBe('dark');
    expect(getThemeOption('volt').colorScheme).toBe('dark');
    expect(getThemeConfettiColors('volt')).toEqual(['#BFFF00', '#00F0FF', '#E6E633', '#FFFFFF']);
  });

  it('validates theme ids strictly', () => {
    expect(isValidThemeId('default')).toBe(true);
    expect(isValidThemeId('rose')).toBe(true);
    expect(isValidThemeId('volt')).toBe(true);
    expect(isValidThemeId('light')).toBe(false);
    expect(isValidThemeId(null)).toBe(false);
    expect(isValidThemeId(undefined)).toBe(false);
  });
});

describe('theme storage and DOM application', () => {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };

  let mockDataset: Record<string, string>;
  let mockStyle: { colorScheme: string };
  let mockMetaContent: string;

  beforeEach(() => {
    store.clear();
    mockDataset = {};
    mockStyle = { colorScheme: '' };
    mockMetaContent = '#120809';

    vi.stubGlobal('localStorage', mockLocalStorage);
    vi.stubGlobal('document', {
      documentElement: {
        dataset: mockDataset,
        style: mockStyle,
      },
      querySelector: (selector: string) => {
        if (selector === 'meta[name="theme-color"]') {
          return {
            setAttribute: (name: string, value: string) => {
              if (name === 'content') mockMetaContent = value;
            },
          };
        }
        return null;
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('falls back to default theme when storage is empty or invalid', () => {
    expect(getStoredTheme()).toBe(DEFAULT_THEME);
    store.set('gfa.theme', 'unknown-theme');
    expect(getStoredTheme()).toBe(DEFAULT_THEME);
  });

  it('persists and reads back valid theme selections', () => {
    setStoredTheme('rose');
    expect(getStoredTheme()).toBe('rose');
    setStoredTheme('volt');
    expect(getStoredTheme()).toBe('volt');
  });

  it('handles localStorage errors gracefully without throwing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });

    expect(getStoredTheme()).toBe(DEFAULT_THEME);
    expect(() => setStoredTheme('rose')).not.toThrow();
  });

  it('applies data-theme, colorScheme, and meta theme-color on document', () => {
    applyTheme('rose');
    expect(mockDataset.theme).toBe('rose');
    expect(mockStyle.colorScheme).toBe('light');
    expect(mockMetaContent).toBe('#F9DCE3');
    expect(getActiveThemeId()).toBe('rose');

    applyTheme('volt');
    expect(mockDataset.theme).toBe('volt');
    expect(mockStyle.colorScheme).toBe('dark');
    expect(mockMetaContent).toBe('#18181B');
    expect(getActiveThemeId()).toBe('volt');
  });
});
