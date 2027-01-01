import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dismissHolidayOfferPrompt,
  getActiveHolidayOfferPrompt,
  getStoredTheme,
  resolveEffectiveTheme,
  saveUserThemeChoice,
  setEarlyHolidayOptIn,
  setStoredTheme,
} from './storage';
import { resolveChristmasBackgroundUrl } from './christmasBackground';
import {
  applyTheme,
  DEFAULT_THEME,
  getActiveThemeId,
  getBirthdayThemeOverride,
  getGroupedThemeOptions,
  getHolidayThemeOverride,
  getMemberBirthday,
  getThemeCelebrationStyle,
  getThemeConfettiColors,
  getThemeOption,
  getUpcomingHolidayOffer,
  isSparkleCelebrationTheme,
  isValidThemeId,
  THEME_OPTIONS,
} from './themes';

describe('themes metadata and helpers', () => {
  it('defines all seventeen expected themes with valid palettes', () => {
    const ids = THEME_OPTIONS.map((t) => t.id);
    expect(ids).toHaveLength(17);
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
        'countryclub',
        'valentines',
        'halloween',
        'christmas',
        'thanksgiving',
        'americana',
        'newyears',
        'birthday',
      ])
    );
    expect(getThemeOption('birthday').colorScheme).toBe('light');
    expect(getThemeOption('birthday').hiddenFromPicker).toBe(true);
    expect(getThemeCelebrationStyle('birthday')).toBe('birthday');
    const grouped = getGroupedThemeOptions();
    expect(
      [...grouped.primary, ...grouped.seasonal].some((o) => o.id === 'birthday')
    ).toBe(false);
    expect(getThemeOption('rose').colorScheme).toBe('light');
    expect(getThemeOption('matcha').colorScheme).toBe('light');
    expect(getThemeOption('countryclub').colorScheme).toBe('light');
    expect(getThemeOption('lavender').colorScheme).toBe('light');
    expect(getThemeOption('paper').colorScheme).toBe('light');
    expect(getThemeOption('ghibli').colorScheme).toBe('light');
    expect(getThemeOption('thanksgiving').colorScheme).toBe('dark');
    expect(getThemeOption('americana').colorScheme).toBe('light');
    expect(getThemeOption('default').colorScheme).toBe('dark');
    expect(getThemeOption('volt').colorScheme).toBe('dark');
    expect(getThemeOption('celestial').colorScheme).toBe('dark');
    expect(getThemeOption('espresso').colorScheme).toBe('dark');
    expect(getThemeOption('christmas').colorScheme).toBe('dark');
    expect(getThemeOption('newyears').colorScheme).toBe('dark');
    expect(getThemeConfettiColors('volt')).toEqual(['#BFFF00', '#00F0FF', '#E6E633', '#FFFFFF']);
    expect(getThemeConfettiColors('matcha')).not.toContain('#C4573B');
    expect(getThemeConfettiColors('lavender')).not.toContain('#C24354');
    expect(getThemeConfettiColors('paper')).not.toContain('#C9342B');
    expect(getThemeConfettiColors('ghibli')).not.toContain('#9E2B3B');
    expect(getThemeConfettiColors('rose')).toEqual(['#D96B88', '#EE95AE', '#ffdede', '#9E4B5D']);
    expect(getThemeConfettiColors('rose')).not.toContain('#FFF9FA');
    expect(getThemeConfettiColors('rose')).not.toContain('#C44558');
    expect(getThemeConfettiColors('lavender')).toEqual(['#4C72B8', '#6B93D6', '#f2f5ff', '#d7d4ff']);
    expect(isSparkleCelebrationTheme('rose')).toBe(true);
    expect(isSparkleCelebrationTheme('default')).toBe(false);
    expect(isSparkleCelebrationTheme('ghibli')).toBe(false);
    expect(getThemeCelebrationStyle('rose')).toBe('sparkles');
    expect(getThemeCelebrationStyle('lavender')).toBe('snowflakes');
    expect(getThemeCelebrationStyle('celestial')).toBe('moons');
    expect(getThemeCelebrationStyle('default')).toBe('confetti');
  });

  it('defines the six seasonal holiday themes with expected color schemes, palettes, and celebrations', () => {
    expect(getThemeOption('valentines').colorScheme).toBe('light');
    expect(getThemeOption('christmas').colorScheme).toBe('dark');
    expect(getThemeOption('halloween').colorScheme).toBe('dark');
    expect(getThemeOption('thanksgiving').colorScheme).toBe('dark');
    expect(getThemeOption('americana').colorScheme).toBe('light');
    expect(getThemeOption('newyears').colorScheme).toBe('dark');

    expect(getThemeCelebrationStyle('valentines')).toBe('valentines');
    expect(getThemeCelebrationStyle('christmas')).toBe('christmas');
    expect(getThemeCelebrationStyle('halloween')).toBe('halloween');
    expect(getThemeCelebrationStyle('thanksgiving')).toBe('thanksgiving');
    expect(getThemeCelebrationStyle('americana')).toBe('americana');
    expect(getThemeCelebrationStyle('newyears')).toBe('newyears');

    expect(getThemeConfettiColors('valentines')).toEqual(['#C93452', '#EE8CA3', '#9E2B44', '#D99B78']);
    expect(getThemeConfettiColors('christmas')).toEqual(['#D4A84F', '#B8293D', '#1E6B43', '#FAF6EE']);
    expect(getThemeConfettiColors('halloween')).toEqual(['#E86F2C', '#B5A6DB', '#E0A43B', '#49B87E']);
    expect(getThemeConfettiColors('thanksgiving')).toEqual(['#C85A28', '#D49129', '#A62B2B', '#854122']);
    expect(getThemeConfettiColors('americana')).toEqual(['#C93B42', '#1E3668', '#5A82C8', '#D9A441']);
    expect(getThemeConfettiColors('newyears')).toEqual(['#DFB864', '#F5E2B3', '#D4D0C8', '#B89346']);
  });

  it('groups seasonal themes separately in calendar order', () => {
    const { primary, seasonal } = getGroupedThemeOptions();
    expect(seasonal.map((t) => t.id)).toEqual([
      'valentines',
      'americana',
      'halloween',
      'thanksgiving',
      'lavender',
      'christmas',
      'newyears',
    ]);
    expect(primary).toHaveLength(9);
    const primaryIds = new Set(primary.map((t) => t.id));
    for (const s of seasonal) {
      expect(primaryIds.has(s.id)).toBe(false);
    }
    expect(primary.length + seasonal.length).toBe(
      THEME_OPTIONS.filter((t) => !t.hiddenFromPicker).length
    );
  });

  it('validates theme ids strictly', () => {
    expect(isValidThemeId('birthday')).toBe(true);
    expect(isValidThemeId('default')).toBe(true);
    expect(isValidThemeId('rose')).toBe(true);
    expect(isValidThemeId('volt')).toBe(true);
    expect(isValidThemeId('matcha')).toBe(true);
    expect(isValidThemeId('celestial')).toBe(true);
    expect(isValidThemeId('countryclub')).toBe(true);
    expect(isValidThemeId('valentines')).toBe(true);
    expect(isValidThemeId('lavender')).toBe(true);
    expect(isValidThemeId('espresso')).toBe(true);
    expect(isValidThemeId('paper')).toBe(true);
    expect(isValidThemeId('ghibli')).toBe(true);
    expect(isValidThemeId('christmas')).toBe(true);
    expect(isValidThemeId('thanksgiving')).toBe(true);
    expect(isValidThemeId('americana')).toBe(true);
    expect(isValidThemeId('halloween')).toBe(true);
    expect(isValidThemeId('newyears')).toBe(true);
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

    applyTheme('christmas');
    expect(mockDataset.theme).toBe('christmas');
    expect(mockDataset.christmasHeader).toBe('transparent');
    expect(mockDataset.christmasBgScroll).toBeUndefined();
    expect(mockStyle.colorScheme).toBe('dark');
    expect(mockMetaContent).toBe('#14261C');
    expect(getActiveThemeId()).toBe('christmas');

    applyTheme('thanksgiving');
    expect(mockDataset.theme).toBe('thanksgiving');
    expect(mockStyle.colorScheme).toBe('dark');
    expect(mockMetaContent).toBe('#3A1F13');
    expect(getActiveThemeId()).toBe('thanksgiving');

    applyTheme('americana');
    expect(mockDataset.theme).toBe('americana');
    expect(mockStyle.colorScheme).toBe('light');
    expect(mockMetaContent).toBe('#F3EFE6');
    expect(getActiveThemeId()).toBe('americana');

    applyTheme('newyears');
    expect(mockDataset.theme).toBe('newyears');
    expect(mockStyle.colorScheme).toBe('dark');
    expect(mockMetaContent).toBe('#0B0B0E');
    expect(getActiveThemeId()).toBe('newyears');

    applyTheme('halloween');
    expect(mockDataset.theme).toBe('halloween');
    expect(mockStyle.colorScheme).toBe('dark');
    expect(mockMetaContent).toBe('#14111A');
    expect(getActiveThemeId()).toBe('halloween');

    applyTheme('valentines');
    expect(mockDataset.theme).toBe('valentines');
    expect(mockStyle.colorScheme).toBe('light');
    expect(mockMetaContent).toBe('#F8DCE3');
    expect(getActiveThemeId()).toBe('valentines');
  });

  it('overrides user theme on requested holidays and restores their saved theme afterward', () => {
    expect(getHolidayThemeOverride(new Date(2026, 1, 13))).toBeNull();
    expect(getHolidayThemeOverride(new Date(2026, 1, 14))).toEqual({
      key: '2026-valentines',
      label: "Valentine's Day",
      theme: 'valentines',
    });
    expect(getHolidayThemeOverride(new Date(2026, 1, 15))).toBeNull();

    expect(getHolidayThemeOverride(new Date(2026, 6, 3))).toBeNull();
    expect(getHolidayThemeOverride(new Date(2026, 6, 4))).toEqual({
      key: '2026-americana',
      label: 'Fourth of July',
      theme: 'americana',
    });
    expect(getHolidayThemeOverride(new Date(2026, 6, 5))).toBeNull();

    // Oct 30 (day before Halloween) and Oct 31 share one occurrence key.
    expect(getHolidayThemeOverride(new Date(2026, 9, 29))).toBeNull();
    expect(getHolidayThemeOverride(new Date(2026, 9, 30))).toEqual({
      key: '2026-halloween',
      label: 'Halloween',
      theme: 'halloween',
    });
    expect(getHolidayThemeOverride(new Date(2026, 9, 31))).toEqual({
      key: '2026-halloween',
      label: 'Halloween',
      theme: 'halloween',
    });
    expect(getHolidayThemeOverride(new Date(2026, 10, 1))).toBeNull();

    // Thanksgiving is the 4th Thursday in November (Nov 27 in 2025, Nov 26 in 2026).
    expect(getHolidayThemeOverride(new Date(2025, 10, 27))).toEqual({
      key: '2025-thanksgiving',
      label: 'Thanksgiving',
      theme: 'thanksgiving',
    });
    expect(getHolidayThemeOverride(new Date(2026, 10, 25))).toBeNull();
    expect(getHolidayThemeOverride(new Date(2026, 10, 26))).toEqual({
      key: '2026-thanksgiving',
      label: 'Thanksgiving',
      theme: 'thanksgiving',
    });
    expect(getHolidayThemeOverride(new Date(2026, 10, 27))).toBeNull();

    // Christmas Eve and Christmas Day share one occurrence key.
    expect(getHolidayThemeOverride(new Date(2026, 11, 23))).toBeNull();
    expect(getHolidayThemeOverride(new Date(2026, 11, 24))).toEqual({
      key: '2026-christmas',
      label: 'Christmas',
      theme: 'christmas',
    });
    expect(getHolidayThemeOverride(new Date(2026, 11, 25))).toEqual({
      key: '2026-christmas',
      label: 'Christmas',
      theme: 'christmas',
    });

    // Winter Snowfall (Dec 26-30) is voluntary only and never forces a takeover.
    expect(getHolidayThemeOverride(new Date(2026, 11, 26))).toBeNull();
    expect(getHolidayThemeOverride(new Date(2026, 11, 30))).toBeNull();

    // New Year's Eve and New Year's Day share one occurrence key across Dec 31 -> Jan 1.
    expect(getHolidayThemeOverride(new Date(2026, 11, 31))).toEqual({
      key: '2027-newyears',
      label: "New Year's",
      theme: 'newyears',
    });
    expect(getHolidayThemeOverride(new Date(2027, 0, 1))).toEqual({
      key: '2027-newyears',
      label: "New Year's",
      theme: 'newyears',
    });
    expect(getHolidayThemeOverride(new Date(2027, 0, 2))).toBeNull();

    setStoredTheme('rose');
    expect(resolveEffectiveTheme(new Date(2026, 11, 24))).toBe('christmas');
    expect(resolveEffectiveTheme(new Date(2026, 11, 25))).toBe('christmas');
    expect(resolveEffectiveTheme(new Date(2026, 11, 26))).toBe('rose');
    expect(resolveEffectiveTheme(new Date(2026, 11, 30))).toBe('rose');
    expect(resolveEffectiveTheme(new Date(2026, 11, 31))).toBe('newyears');
    expect(resolveEffectiveTheme(new Date(2027, 0, 1))).toBe('newyears');
    // Newcomers without prior workout history do not auto-trigger the New Year's theme.
    expect(
      resolveEffectiveTheme(new Date(2026, 11, 31), { allowNewYearsOverride: false })
    ).toBe('rose');
    expect(
      resolveEffectiveTheme(new Date(2027, 0, 1), { allowNewYearsOverride: false })
    ).toBe('rose');
    expect(resolveEffectiveTheme(new Date(2027, 0, 2))).toBe('rose');

    // Manual opt-out persists through both Christmas days without blocking next year.
    expect(saveUserThemeChoice('ghibli', new Date(2026, 11, 24))).toBe('ghibli');
    expect(resolveEffectiveTheme(new Date(2026, 11, 24))).toBe('ghibli');
    expect(resolveEffectiveTheme(new Date(2026, 11, 25))).toBe('ghibli');
    expect(resolveEffectiveTheme(new Date(2026, 11, 26))).toBe('ghibli');
    expect(resolveEffectiveTheme(new Date(2027, 11, 24))).toBe('christmas');

    // Re-selecting the active holiday theme clears dismissal while keeping saved preference.
    setStoredTheme('rose');
    expect(saveUserThemeChoice('ghibli', new Date(2026, 11, 24))).toBe('ghibli');
    expect(saveUserThemeChoice('christmas', new Date(2026, 11, 24))).toBe('christmas');
    expect(resolveEffectiveTheme(new Date(2026, 11, 24))).toBe('christmas');
    expect(resolveEffectiveTheme(new Date(2027, 0, 2))).toBe('ghibli');
  });

  it('offers monthly early opt-in that stays active until the holiday ends while keeping auto-takeover on dismissal', () => {
    expect(getUpcomingHolidayOffer(new Date(2026, 0, 31))).toBeNull();
    expect(getUpcomingHolidayOffer(new Date(2026, 1, 1))).toMatchObject({
      key: '2026-valentines',
      theme: 'valentines',
    });
    expect(getUpcomingHolidayOffer(new Date(2026, 1, 13))).toMatchObject({
      key: '2026-valentines',
      theme: 'valentines',
    });
    expect(getUpcomingHolidayOffer(new Date(2026, 1, 14))).toBeNull();

    // Valentine early opt-in stays on through Feb 14 and reverts Feb 15.
    setStoredTheme('rose');
    const feb1 = new Date(2026, 1, 1);
    const febOffer = getActiveHolidayOfferPrompt(feb1);
    expect(febOffer?.key).toBe('2026-valentines');
    setEarlyHolidayOptIn(febOffer!.key, true);
    expect(resolveEffectiveTheme(feb1)).toBe('valentines');
    expect(resolveEffectiveTheme(new Date(2026, 1, 14))).toBe('valentines');
    expect(resolveEffectiveTheme(new Date(2026, 1, 15))).toBe('rose');

    expect(getUpcomingHolidayOffer(new Date(2026, 5, 30))).toBeNull();
    expect(getUpcomingHolidayOffer(new Date(2026, 6, 1))).toMatchObject({
      key: '2026-americana',
      theme: 'americana',
    });
    expect(getUpcomingHolidayOffer(new Date(2026, 6, 4))).toBeNull();

    expect(getUpcomingHolidayOffer(new Date(2026, 9, 1))).toMatchObject({
      key: '2026-halloween',
      theme: 'halloween',
    });
    expect(getUpcomingHolidayOffer(new Date(2026, 9, 29))).toMatchObject({
      key: '2026-halloween',
      theme: 'halloween',
    });
    expect(getUpcomingHolidayOffer(new Date(2026, 9, 30))).toBeNull();

    // Thanksgiving offer ends once Thanksgiving finishes (Nov 27 restores base theme, not Nov 30).
    setStoredTheme('rose');
    const nov1 = new Date(2026, 10, 1);
    const novOffer = getActiveHolidayOfferPrompt(nov1);
    expect(novOffer).toMatchObject({ key: '2026-thanksgiving', theme: 'thanksgiving' });
    setEarlyHolidayOptIn(novOffer!.key, true);
    expect(resolveEffectiveTheme(nov1)).toBe('thanksgiving');
    expect(resolveEffectiveTheme(new Date(2026, 10, 26))).toBe('thanksgiving');
    expect(resolveEffectiveTheme(new Date(2026, 10, 27))).toBe('rose');
    expect(resolveEffectiveTheme(new Date(2026, 10, 30))).toBe('rose');

    // Christmas early opt-in lasts Dec 1-25; Dec 26 restores base theme and offers Winter Snowfall voluntarily.
    const dec1 = new Date(2026, 11, 1);
    const decOffer = getActiveHolidayOfferPrompt(dec1);
    expect(decOffer).toMatchObject({ key: '2026-christmas', theme: 'christmas' });
    setEarlyHolidayOptIn(decOffer!.key, true);
    expect(resolveEffectiveTheme(dec1)).toBe('christmas');
    expect(resolveEffectiveTheme(new Date(2026, 11, 25))).toBe('christmas');
    expect(resolveEffectiveTheme(new Date(2026, 11, 26))).toBe('rose');

    const winterOffer = getActiveHolidayOfferPrompt(new Date(2026, 11, 26));
    expect(winterOffer).toMatchObject({
      key: '2026-lavender',
      label: 'Winter Snowfall',
      endLabel: 'Dec 30',
      theme: 'lavender',
    });
    setEarlyHolidayOptIn(winterOffer!.key, true);
    expect(resolveEffectiveTheme(new Date(2026, 11, 26))).toBe('lavender');
    expect(resolveEffectiveTheme(new Date(2026, 11, 30))).toBe('lavender');
    expect(resolveEffectiveTheme(new Date(2027, 0, 2))).toBe('rose');

    // Dismissing the early prompt keeps the regular theme now, but still auto-activates on the holiday.
    const oct1 = new Date(2026, 9, 1);
    const octOffer = getActiveHolidayOfferPrompt(oct1);
    expect(octOffer?.key).toBe('2026-halloween');
    dismissHolidayOfferPrompt(octOffer!.key);
    expect(getActiveHolidayOfferPrompt(oct1)).toBeNull();
    expect(resolveEffectiveTheme(oct1)).toBe('rose');
    expect(resolveEffectiveTheme(new Date(2026, 9, 30))).toBe('halloween');
    expect(resolveEffectiveTheme(new Date(2026, 9, 31))).toBe('halloween');
  });

  it('resolves optional Christmas background filenames from christmas_background folders cleanly', () => {
    const mockModules = {
      '../../images/christmas_background/plaid.jpg': { default: '/assets/plaid.jpg' },
      '../images/christmas_background/Trees.PNG': { default: '/assets/Trees.PNG' },
    };

    expect(resolveChristmasBackgroundUrl('', mockModules)).toBe('none');
    expect(resolveChristmasBackgroundUrl('plaid.jpg', mockModules)).toBe('url("/assets/plaid.jpg")');
    expect(resolveChristmasBackgroundUrl('trees.png', mockModules)).toBe('url("/assets/Trees.PNG")');
    expect(resolveChristmasBackgroundUrl('missing.jpg', mockModules)).toBe('none');
  });

  it('activates Birthday theme only on the matching member device and restores saved theme afterward', () => {
    const members = [
      { id: 'u1', name: 'Jeannie', month: 10, day: 9 },
      { id: 'u2', name: 'Jackie', month: 4, day: 6 },
      { id: 'u3', name: 'Gray', month: 7, day: 22 },
      { id: 'u4', name: 'Jannah', month: 1, day: 4 },
      { id: 'u5', name: 'Audrey', month: 4, day: 17 },
      { id: 'u6', name: 'Jack', month: 1, day: 29 },
      { id: 'u7', name: 'Joie', month: 12, day: 20 },
    ];

    setStoredTheme('matcha');

    for (const member of members) {
      const bday = new Date(2026, member.month - 1, member.day);
      expect(getMemberBirthday(member)).toEqual({ month: member.month, day: member.day });
      expect(getBirthdayThemeOverride(member, bday)?.theme).toBe('birthday');
      expect(
        resolveEffectiveTheme(bday, { signedInMember: member })
      ).toBe('birthday');

      // Other group members do NOT get the Birthday theme on someone else's birthday
      for (const other of members) {
        if (other.id === member.id) continue;
        expect(getBirthdayThemeOverride(other, bday)).toBeNull();
        expect(
          resolveEffectiveTheme(bday, { signedInMember: other })
        ).toBe('matcha');
      }
    }

    // Alias support ('Jean' -> Oct 9, 'Jan' -> Jan 4)
    expect(getBirthdayThemeOverride({ name: 'Jean' }, new Date(2026, 9, 9))?.theme).toBe(
      'birthday'
    );
    expect(getBirthdayThemeOverride({ name: 'Jan' }, new Date(2026, 0, 4))?.theme).toBe(
      'birthday'
    );

    // Day before and day after Joie's birthday stay on saved theme (and switching away persists cleanly)
    expect(
      resolveEffectiveTheme(new Date(2026, 11, 19), { signedInMember: { id: 'u7', name: 'Joie' } })
    ).toBe('matcha');
    expect(
      resolveEffectiveTheme(new Date(2026, 11, 21), { signedInMember: { id: 'u7', name: 'Joie' } })
    ).toBe('matcha');

    // Early holiday opt-in does not override opting out of Birthday back to a regular theme
    setEarlyHolidayOptIn('2026-christmas', true);
    expect(
      resolveEffectiveTheme(new Date(2026, 11, 20), { signedInMember: { id: 'u7', name: 'Joie' } })
    ).toBe('birthday');
    saveUserThemeChoice('paper', new Date(2026, 11, 20), {
      signedInMember: { id: 'u7', name: 'Joie' },
    });
    expect(
      resolveEffectiveTheme(new Date(2026, 11, 20), { signedInMember: { id: 'u7', name: 'Joie' } })
    ).toBe('paper');
    expect(
      resolveEffectiveTheme(new Date(2026, 11, 21), { signedInMember: { id: 'u7', name: 'Joie' } })
    ).toBe('paper');
  });

  it('replaces meta theme-color node and syncs root backgroundColor when theme-color changes', () => {
    let activeContent = '#DAE2F5';
    const replaceWith = vi.fn((node: { name: string; content: string }) => {
      activeContent = node.content;
    });
    const rootStyle: Record<string, string> = { colorScheme: '' };

    vi.stubGlobal('document', {
      documentElement: {
        dataset: {},
        style: rootStyle,
      },
      querySelector: (selector: string) =>
        selector === 'meta[name="theme-color"]'
          ? {
              getAttribute: (name: string) => (name === 'content' ? activeContent : null),
              setAttribute: (name: string, value: string) => {
                if (name === 'content') activeContent = value;
              },
              replaceWith,
            }
          : null,
      createElement: () => ({ name: '', content: '' }),
    });

    applyTheme('newyears');
    expect(rootStyle.backgroundColor).toBe('#0B0B0E');
    expect(activeContent).toBe('#0B0B0E');
    expect(replaceWith).toHaveBeenCalledTimes(1);

    // Re-applying the same theme-color does not unnecessarily recreate the meta tag.
    applyTheme('newyears');
    expect(replaceWith).toHaveBeenCalledTimes(1);
  });
});
