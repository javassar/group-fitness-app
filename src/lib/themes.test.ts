import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getStoredTheme, setStoredTheme } from './storage';
import {
  applyTheme,
  DEFAULT_THEME,
  getActiveThemeId,
  getThemeCelebrationStyle,
  getThemeConfettiColors,
  getThemeOption,
  isSparkleCelebrationTheme,
  isValidThemeId,
  THEME_OPTIONS,
} from './themes';

describe('themes metadata and helpers', () => {
  it('defines all ten expected themes with valid palettes', () => {
    const ids = THEME_OPTIONS.map((t) => t.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ids)).toEqual(
      new Set([
        'default',
        'rose',
        'volt',
        'ghibli',
        'matcha',
        'espresso',
        'celestial',
        'lavender',
        'paper',
        'tennis',
      ])
    );
    expect(getThemeOption('rose').colorScheme).toBe('light');
    expect(getThemeOption('matcha').colorScheme).toBe('light');
    expect(getThemeOption('tennis').colorScheme).toBe('light');
    expect(getThemeOption('lavender').colorScheme).toBe('light');
    expect(getThemeOption('paper').colorScheme).toBe('light');
    expect(getThemeOption('ghibli').colorScheme).toBe('light');
    expect(getThemeOption('default').colorScheme).toBe('dark');
    expect(getThemeOption('volt').colorScheme).toBe('dark');
    expect(getThemeOption('celestial').colorScheme).toBe('dark');
    expect(getThemeOption('espresso').colorScheme).toBe('dark');
    expect(getThemeConfettiColors('volt')).toEqual(['#BFFF00', '#00F0FF', '#E6E633', '#FFFFFF']);
    expect(getThemeConfettiColors('matcha')).not.toContain('#C4573B');
    expect(getThemeConfettiColors('lavender')).not.toContain('#C24354');
    expect(getThemeConfettiColors('paper')).not.toContain('#C9342B');
    expect(getThemeConfettiColors('ghibli')).not.toContain('#9E2B3B');
    expect(getThemeConfettiColors('rose')).toEqual(['#D96B88', '#EE95AE', '#D9A84E', '#9E4B5D']);
    expect(getThemeConfettiColors('rose')).not.toContain('#FFF9FA');
    expect(getThemeConfettiColors('rose')).not.toContain('#C44558');
    expect(getThemeConfettiColors('lavender')).toEqual(['#4C72B8', '#6B93D6', '#D4869E', '#D4A24C']);
    expect(isSparkleCelebrationTheme('rose')).toBe(true);
    expect(isSparkleCelebrationTheme('default')).toBe(false);
    expect(isSparkleCelebrationTheme('ghibli')).toBe(false);
    expect(getThemeCelebrationStyle('rose')).toBe('sparkles');
    expect(getThemeCelebrationStyle('lavender')).toBe('snowflakes');
    expect(getThemeCelebrationStyle('celestial')).toBe('moons');
    expect(getThemeCelebrationStyle('default')).toBe('confetti');
  });

  it('validates theme ids strictly', () => {
    expect(isValidThemeId('default')).toBe(true);
    expect(isValidThemeId('rose')).toBe(true);
    expect(isValidThemeId('volt')).toBe(true);
    expect(isValidThemeId('matcha')).toBe(true);
    expect(isValidThemeId('celestial')).toBe(true);
    expect(isValidThemeId('tennis')).toBe(true);
    expect(isValidThemeId('lavender')).toBe(true);
    expect(isValidThemeId('espresso')).toBe(true);
    expect(isValidThemeId('paper')).toBe(true);
    expect(isValidThemeId('ghibli')).toBe(true);
    expect(isValidThemeId('ghibli2')).toBe(false);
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
    setStoredTheme('matcha');
    expect(getStoredTheme()).toBe('matcha');
    setStoredTheme('paper');
    expect(getStoredTheme()).toBe('paper');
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

    applyTheme('matcha');
    expect(mockDataset.theme).toBe('matcha');
    expect(mockStyle.colorScheme).toBe('light');
    expect(mockMetaContent).toBe('#EFECE4');
    expect(getActiveThemeId()).toBe('matcha');

    applyTheme('celestial');
    expect(mockDataset.theme).toBe('celestial');
    expect(mockStyle.colorScheme).toBe('dark');
    expect(mockMetaContent).toBe('#121629');
    expect(getActiveThemeId()).toBe('celestial');

    applyTheme('lavender');
    expect(mockDataset.theme).toBe('lavender');
    expect(mockStyle.colorScheme).toBe('light');
    expect(mockMetaContent).toBe('#DAE2F5');
    expect(getActiveThemeId()).toBe('lavender');

    applyTheme('paper');
    expect(mockDataset.theme).toBe('paper');
    expect(mockStyle.colorScheme).toBe('light');
    expect(mockMetaContent).toBe('#EAE7E1');
    expect(getActiveThemeId()).toBe('paper');

    applyTheme('ghibli');
    expect(mockDataset.theme).toBe('ghibli');
    expect(mockStyle.colorScheme).toBe('light');
    expect(mockMetaContent).toBe('#CCE0ED');
    expect(getActiveThemeId()).toBe('ghibli');
  });
});
