import {
  CHRISTMAS_SCROLLING_BACKGROUND,
  CHRISTMAS_TRANSPARENT_HEADER,
  resolveChristmasBackgroundUrl,
} from './christmasBackground';

export type ThemeId =
  | 'default'
  | 'rose'
  | 'volt'
  | 'ghibli'
  | 'matcha'
  | 'espresso'
  | 'celestial'
  | 'paper'
  | 'countryclub'
  | 'valentines'
  | 'americana'
  | 'halloween'
  | 'thanksgiving'
  | 'christmas'
  | 'lavender'
  | 'newyears'
  | 'birthday'
;

export interface ThemePreviewPalette {
  bg: string;
  card: string;
  accent: string;
  text: string;
  status: string;
}

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  colorScheme: 'dark' | 'light';
  metaThemeColor: string;
  confettiColors: [string, string, string, string];
  preview: ThemePreviewPalette;
  hiddenFromPicker?: boolean;
}

export const DEFAULT_THEME: ThemeId = 'default';

export const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: 'default',
    name: 'Medieval Warrior',
    description: 'Deep oxblood and burgundy',
    colorScheme: 'dark',
    metaThemeColor: '#120809',
    confettiColors: ['#AD2831', '#800E13', '#F5EBE6', '#E8C167'],
    preview: {
      bg: '#120809',
      card: '#1E0B0F',
      accent: '#AD2831',
      text: '#F5EBE6',
      status: '#7ED49E',
    },
  },
  {
    id: 'rose',
    name: 'The Girlies',
    description: 'Rose petal and cream light mode',
    colorScheme: 'light',
    metaThemeColor: '#F9DCE3', //#F9DCE3 was previous color
    confettiColors: ['#D96B88', '#EE95AE', '#ffdede', '#9E4B5D'],
    preview: {
      bg: '#753d4b',
      card: '#FFF9FA',
      accent: '#EE9EB4',
      text: '#5C3A45',
      status: '#527962',
    },
  },
  {
    id: 'volt',
    name: 'Middle School Boy',
    description: 'Charcoal gray and neon volt',
    colorScheme: 'dark',
    metaThemeColor: '#18181B',
    confettiColors: ['#BFFF00', '#00F0FF', '#E6E633', '#FFFFFF'],
    preview: {
      bg: '#18181B',
      card: '#28282B',
      accent: '#BFFF00',
      text: '#FFFFFF',
      status: '#00F0FF',
    },
  },

  {
    id: 'ghibli',
    name: 'Studio Ghibli',
    description: 'Sky blue, meadow & Ponyo red',
    colorScheme: 'light',
    metaThemeColor: '#CCE0ED',
    confettiColors: ['#488B58', '#E0A23B', '#D95240', '#FDF8EC'],
    preview: {
      bg: '#CCE0ED',
      card: '#FDF8EC',
      accent: '#488B58',
      text: '#23332E',
      status: '#D95240',
    },
  },
  {
    id: 'matcha',
    name: 'Chic Matcha-llenial',
    description: 'Warm neutrals and green accents',
    colorScheme: 'light',
    metaThemeColor: '#EFECE4',
    confettiColors: ['#6F8F62', '#2E6B47', '#9CB491', '#FAF8F3'],
    preview: {
      bg: '#EFECE4',
      card: '#FAF8F3',
      accent: '#6F8F62',
      text: '#2D312B',
      status: '#2E6B47',
    },
  },

  {
    
    id: 'espresso',
    name: 'Coffeehouse',
    description: 'Roasted mocha and desert terracotta',
    colorScheme: 'dark',
    metaThemeColor: '#1C1512',
    confettiColors: ['#D47555', '#7AA36F', '#F5EDE6', '#A8968A'],
    preview: {
      bg: '#1C1512',
      card: '#2A201B',
      accent: '#D47555',
      text: '#F5EDE6',
      status: '#7AA36F',
    },
  },
  {
    id: 'celestial',
    name: 'Midnight Celestial',
    description: 'Indigo twilight and antique gold',
    colorScheme: 'dark',
    metaThemeColor: '#121629',
    confettiColors: ['#D9B467', '#5FB38E', '#9BA3C2', '#F4F1EA'],
    preview: {
      bg: '#121629',
      card: '#1C223D',
      accent: '#D9B467',
      text: '#F4F1EA',
      status: '#5FB38E',
    },
  },
  {
    id: 'paper',
    name: 'New York Times',
    description: 'Crisp newsprint and editorial ink',
    colorScheme: 'light',
    metaThemeColor: '#EAE7E1',
    confettiColors: ['#1A1A1A', '#246B3B', '#666666', '#FFFFFF'],
    preview: {
      bg: '#EAE7E1',
      card: '#FFFFFF',
      accent: '#1A1A1A',
      text: '#1A1A1A',
      status: '#246B3B',
    },
  },
  {
    id: 'countryclub',
    name: 'Retro Country Club',
    description: 'Chalk white, forest green & gold',
    colorScheme: 'light',
    metaThemeColor: '#F3F1EC',
    confettiColors: ['#1B4D3E', '#D4A359', '#1F7A4C', '#FFFFFF'],
    preview: {
      bg: '#F3F1EC',
      card: '#FFFFFF',
      accent: '#1B4D3E',
      text: '#1A2E26',
      status: '#1F7A4C',
    },
  },

  {
    id: 'valentines',
    name: `Valentine's Day`,
    description: 'Reds, pinks, creams, lace & hearts',
    colorScheme: 'light',
    metaThemeColor: '#F8DCE3',
    confettiColors: ['#C93452', '#EE8CA3', '#9E2B44', '#D99B78'],
    preview: {
      bg: '#F8DCE3',
      card: '#FFFBF7',
      accent: '#C93452',
      text: '#4A1C2A',
      status: '#2E6F52',
    },
  },

  {
    id: 'americana',
    name: 'Fourth of July',
    description: 'Vintage Americana cream, cherry, and navy',
    colorScheme: 'light',
    metaThemeColor: '#F3EFE6',
    confettiColors: ['#C93B42', '#1E3668', '#5A82C8', '#D9A441'],
    preview: {
      bg: '#F3EFE6',
      card: '#FFFFFF',
      accent: '#1E3668',
      text: '#1B2D52',
      status: '#1F7347',
    },
  },
  {
    id: 'halloween',
    name: 'Halloween',
    description: 'Raven plum, cobwebs & jack-o-lantern',
    colorScheme: 'dark',
    metaThemeColor: '#14111A',
    confettiColors: ['#E86F2C', '#B5A6DB', '#E0A43B', '#49B87E'],
    preview: {
      bg: '#14111A',
      card: '#211C2B',
      accent: '#E86F2C',
      text: '#F5F0E6',
      status: '#49B87E',
    },
  },
  {
    id: 'thanksgiving',
    name: 'Thanksgiving',
    description: 'Roasted chestnut, butter cream & golden acorns',
    colorScheme: 'dark',
    metaThemeColor: '#3A1F13',
    confettiColors: ['#C85A28', '#D49129', '#A62B2B', '#854122'],
    preview: {
      bg: '#3A1F13',
      card: '#FFFBF3',
      accent: '#C85A28',
      text: '#2D160A',
      status: '#3B7347',
    },
  },

  {
    id: 'lavender',
    name: 'Winter Snowfall',
    description: 'Frosted blue & winter white',
    colorScheme: 'light',
    metaThemeColor: '#DAE2F5',
    confettiColors: ['#4C72B8', '#6B93D6', '#f2f5ff', '#d7d4ff'],
    preview: {
      bg: '#DAE2F5',
      card: '#FAFBFD',
      accent: '#9DB4E8',
      text: '#232E4D',
      status: '#2B6E5C',
    },
  },
  {
    id: 'christmas',
    name: 'Old Christmas',
    description: 'Balsam pine, ivory cream & cranberry',
    colorScheme: 'dark',
    metaThemeColor: '#14261C',
    confettiColors: ['#D4A84F', '#B8293D', '#1E6B43', '#FAF6EE'],
    preview: {
      bg: '#14261C',
      card: '#FAF6EE',
      accent: '#B8293D',
      text: '#182B20',
      status: '#1E6B43',
    },
  },
  {
    id: 'newyears',
    name: 'New Years Art Deco',
    description: 'Dancing with the Stars Glam',
    colorScheme: 'dark',
    metaThemeColor: '#0B0B0E',
    confettiColors: ['#DFB864', '#F5E2B3', '#D4D0C8', '#B89346'],
    preview: {
      bg: '#0B0B0E',
      card: '#191920',
      accent: '#F5DC93',
      text: '#FAF6EC',
      status: '#4CC38A',
    },
  },
  {
    id: 'birthday',
    name: 'Birthday Bash',
    description: 'Pastel rainbow, warm cream & gold',
    colorScheme: 'light',
    metaThemeColor: '#FFF5E6',
    confettiColors: ['#F2B5C4', '#F7E396', '#A9CFE0', '#C9B3DC'],
    preview: {
      bg: '#FFF5E6',
      card: '#FFFFFF',
      accent: '#9E1946',
      text: '#2A1D2E',
      status: '#1F7A5A',
    },
    hiddenFromPicker: true,
  },
];

export function isValidThemeId(value: unknown): value is ThemeId {
  return (
    value === 'default' ||
    value === 'rose' ||
    value === 'volt' ||
    value === 'ghibli' ||
    value === 'matcha' ||
    value === 'espresso' ||
    value === 'celestial' ||
    value === 'paper' ||
    value === 'countryclub' ||
    value === 'valentines' ||
    value === 'americana' ||
    value === 'halloween' ||
    value === 'thanksgiving' ||
    value === 'lavender' ||
    value === 'christmas' ||
    value === 'newyears' ||
    value === 'birthday'
  );
}

export const SEASONAL_THEME_IDS: readonly ThemeId[] = [
  'valentines',
  'americana',
  'halloween',
  'thanksgiving',
  'lavender',
  'christmas',
  'newyears',
];

export function getThemeOption(theme: ThemeId): ThemeOption {
  return THEME_OPTIONS.find((option) => option.id === theme) ?? THEME_OPTIONS[0];
}

export function getGroupedThemeOptions(): {
  primary: ThemeOption[];
  seasonal: ThemeOption[];
} {
  const seasonalSet = new Set<ThemeId>(SEASONAL_THEME_IDS);
  return {
    primary: THEME_OPTIONS.filter(
      (option) => !option.hiddenFromPicker && !seasonalSet.has(option.id)
    ),
    seasonal: SEASONAL_THEME_IDS.map((id) => getThemeOption(id)),
  };
}

export function getThemeConfettiColors(theme: ThemeId): string[] {
  return [...getThemeOption(theme).confettiColors];
}

export type CelebrationStyle =
  | 'confetti'
  | 'sparkles'
  | 'snowflakes'
  | 'moons'
  | 'valentines'
  | 'americana'
  | 'halloween'
  | 'thanksgiving'
  | 'christmas'
  | 'newyears'
  | 'birthday';

export function getThemeCelebrationStyle(theme: ThemeId): CelebrationStyle {
  if (theme === 'rose') return 'sparkles';
  if (theme === 'lavender') return 'snowflakes';
  if (theme === 'celestial') return 'moons';
  if (theme === 'valentines') return 'valentines';
  if (theme === 'christmas') return 'christmas';
  if (theme === 'halloween') return 'halloween';
  if (theme === 'thanksgiving') return 'thanksgiving';
  if (theme === 'americana') return 'americana';
  if (theme === 'newyears') return 'newyears';
  if (theme === 'birthday') return 'birthday';
  return 'confetti';
}

export interface MemberBirthday {
  month: number; // 1..12
  day: number; // 1..31
}

export interface BirthdayMemberIdentity {
  id?: string;
  name?: string;
}

// Birthdays mapped by lowercase first name / nickname (plus mock member IDs)
// so each user only gets the Birthday theme on their own signed-in device.
const MEMBER_BIRTHDAYS_BY_NAME: Readonly<Record<string, MemberBirthday>> = {
  jean: { month: 10, day: 9 },
  jeannie: { month: 10, day: 9 },
  jackie: { month: 4, day: 6 },
  gray: { month: 7, day: 22 },
  jan: { month: 1, day: 4 },
  jannah: { month: 1, day: 4 },
  audrey: { month: 4, day: 17 },
  jack: { month: 1, day: 29 },
  joie: { month: 12, day: 20 },
};

const MEMBER_BIRTHDAYS_BY_MOCK_ID: Readonly<Record<string, MemberBirthday>> = {
  'm-jeannie': { month: 10, day: 9 },
  'm-jackie': { month: 4, day: 6 },
  'm-gray': { month: 7, day: 22 },
  'm-jan': { month: 1, day: 4 },
  'm-audrey': { month: 4, day: 17 },
  'm-jack': { month: 1, day: 29 },
  'm-joie': { month: 12, day: 20 },
};

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getMemberBirthday(
  member: BirthdayMemberIdentity | null | undefined
): MemberBirthday | null {
  if (!member) return null;
  const normalizedName = member.name?.trim().toLowerCase() ?? '';
  if (normalizedName && normalizedName in MEMBER_BIRTHDAYS_BY_NAME) {
    return MEMBER_BIRTHDAYS_BY_NAME[normalizedName];
  }
  if (member.id && member.id in MEMBER_BIRTHDAYS_BY_MOCK_ID) {
    return MEMBER_BIRTHDAYS_BY_MOCK_ID[member.id];
  }
  return null;
}

/**
 * Returns the one-day birthday theme override if the signed-in member has a
 * birthday on `now`'s local calendar date, or null otherwise.
 */
export function getBirthdayThemeOverride(
  member: BirthdayMemberIdentity | null | undefined,
  now: Date = new Date()
): HolidayThemeOverride | null {
  const birthday = getMemberBirthday(member);
  if (!birthday) return null;

  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const effectiveDay =
    birthday.month === 2 && birthday.day === 29 && !isLeapYear(year)
      ? 28
      : birthday.day;

  if (month !== birthday.month || day !== effectiveDay) {
    return null;
  }

  const keyIdentity = (member?.id ?? member?.name ?? 'user')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');

  return {
    key: `${year}-birthday-${keyIdentity}`,
    label: 'Birthday',
    theme: 'birthday',
  };
}

export interface HolidayThemeOverride {
  key: string;
  label: string;
  theme: ThemeId;
}

export interface HolidayOffer extends HolidayThemeOverride {
  endLabel: string;
}

/** Returns the day-of-month (1-31) for US Thanksgiving (4th Thursday of November). */
export function getThanksgivingDay(year: number): number {
  const nov1Weekday = new Date(year, 10, 1).getDay();
  return 1 + ((4 - nov1Weekday + 7) % 7) + 21;
}

/**
 * Returns the seasonal holiday theme override for a given local date,
 * or null on regular days.
 */
export function getHolidayThemeOverride(now: Date = new Date()): HolidayThemeOverride | null {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  if (month === 2 && day === 14) {
    return { key: `${year}-valentines`, label: "Valentine's Day", theme: 'valentines' };
  }

  if (month === 7 && day === 4) {
    return { key: `${year}-americana`, label: 'Fourth of July', theme: 'americana' };
  }

  if (month === 10 && (day === 30 || day === 31)) {
    return { key: `${year}-halloween`, label: 'Halloween', theme: 'halloween' };
  }

  if (month === 11 && day === getThanksgivingDay(year)) {
    return { key: `${year}-thanksgiving`, label: 'Thanksgiving', theme: 'thanksgiving' };
  }

  if (month === 12 && (day === 24 || day === 25)) {
    return { key: `${year}-christmas`, label: 'Christmas', theme: 'christmas' };
  }

  if ((month === 12 && day === 31) || (month === 1 && day === 1)) {
    // Keep Dec 31 and Jan 1 under the same occurrence key (named after New Year's Day).
    const newYearsYear = month === 12 ? year + 1 : year;
    return { key: `${newYearsYear}-newyears`, label: "New Year's", theme: 'newyears' };
  }

  return null;
}

/**
 * Returns an upcoming holiday early opt-in offer from the start of its month
 * until the day auto-takeover begins.
 */
export function getUpcomingHolidayOffer(now: Date = new Date()): HolidayOffer | null {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  if (month === 2 && day >= 1 && day < 14) {
    return {
      key: `${year}-valentines`,
      label: "Valentine's Day",
      endLabel: "Valentine's Day",
      theme: 'valentines',
    };
  }

  if (month === 7 && day >= 1 && day < 4) {
    return {
      key: `${year}-americana`,
      label: 'Fourth of July',
      endLabel: 'July 4',
      theme: 'americana',
    };
  }

  if (month === 10 && day >= 1 && day < 30) {
    return {
      key: `${year}-halloween`,
      label: 'Halloween',
      endLabel: 'Oct 31',
      theme: 'halloween',
    };
  }

  if (month === 11 && day >= 1 && day < getThanksgivingDay(year)) {
    return {
      key: `${year}-thanksgiving`,
      label: 'Thanksgiving',
      endLabel: 'Thanksgiving Day',
      theme: 'thanksgiving',
    };
  }

  if (month === 12 && day >= 1 && day < 24) {
    return {
      key: `${year}-christmas`,
      label: 'Christmas',
      endLabel: 'Christmas Day',
      theme: 'christmas',
    };
  }

  if (month === 12 && day >= 26 && day <= 30) {
    return {
      key: `${year}-lavender`,
      label: 'Winter Snowfall',
      endLabel: 'Dec 30',
      theme: 'lavender',
    };
  }

  return null;
}

export function isSparkleCelebrationTheme(theme: ThemeId): boolean {
  return theme === 'rose';
}

export function getActiveThemeId(): ThemeId {
  if (typeof document === 'undefined') {
    return DEFAULT_THEME;
  }
  const attr = document.documentElement.dataset.theme;
  return isValidThemeId(attr) ? attr : DEFAULT_THEME;
}

export function applyTheme(theme: ThemeId): void {
  if (typeof document === 'undefined') {
    return;
  }
  const option = getThemeOption(theme);
  document.documentElement.dataset.theme = option.id;
  document.documentElement.style.colorScheme = option.colorScheme;
  document.documentElement.style.backgroundColor = option.metaThemeColor;

  if (option.id === 'christmas' && CHRISTMAS_TRANSPARENT_HEADER) {
    document.documentElement.dataset.christmasHeader = 'transparent';
  } else {
    delete document.documentElement.dataset.christmasHeader;
  }

  if (option.id === 'christmas' && CHRISTMAS_SCROLLING_BACKGROUND) {
    document.documentElement.dataset.christmasBgScroll = 'repeat';
  } else {
    delete document.documentElement.dataset.christmasBgScroll;
  }

  if (typeof document.documentElement.style.setProperty === 'function') {
    const bgUrl = option.id === 'christmas' ? resolveChristmasBackgroundUrl() : 'none';
    if (bgUrl !== 'none') {
      document.documentElement.style.setProperty('--christmas-bg-image', bgUrl);
    } else {
      document.documentElement.style.removeProperty('--christmas-bg-image');
    }
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const prevContent =
      typeof metaTheme.getAttribute === 'function'
        ? metaTheme.getAttribute('content')
        : null;
    metaTheme.setAttribute('content', option.metaThemeColor);
    if (
      prevContent !== option.metaThemeColor &&
      typeof document.createElement === 'function' &&
      typeof metaTheme.replaceWith === 'function'
    ) {
      const freshMeta = document.createElement('meta');
      freshMeta.name = 'theme-color';
      freshMeta.content = option.metaThemeColor;
      metaTheme.replaceWith(freshMeta);
    }
  }
}
