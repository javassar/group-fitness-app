export type ThemeId =
  | 'default'
  | 'rose'
  | 'volt'
  | 'ghibli'
  | 'matcha'
  | 'espresso'
  | 'celestial'
  | 'lavender'
  | 'paper'
  | 'tennis'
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
    name: 'Matcha & Cream',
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
    name: 'Espresso & Terracotta',
    description: 'Roasted mocha and desert clay',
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
    id: 'lavender',
    name: 'Frost & Lace',
    description: 'Pastel periwinkle & blush',
    colorScheme: 'light',
    metaThemeColor: '#DAE2F5',
    confettiColors: ['#4C72B8', '#6B93D6', '#D4869E', '#D4A24C'],
    preview: {
      bg: '#DAE2F5',
      card: '#FAFBFD',
      accent: '#9DB4E8',
      text: '#232E4D',
      status: '#2B6E5C',
    },
  },
  {
    id: 'paper',
    name: 'Paper & Ink',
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
    id: 'tennis',
    name: 'Retro Tennis Club',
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
    value === 'lavender' ||
    value === 'paper' ||
    value === 'tennis' ); 

}

export function getThemeOption(theme: ThemeId): ThemeOption {
  return THEME_OPTIONS.find((option) => option.id === theme) ?? THEME_OPTIONS[0];
}

export function getThemeConfettiColors(theme: ThemeId): string[] {
  return [...getThemeOption(theme).confettiColors];
}

export type CelebrationStyle = 'confetti' | 'sparkles' | 'snowflakes' | 'moons';

export function getThemeCelebrationStyle(theme: ThemeId): CelebrationStyle {
  if (theme === 'rose') return 'sparkles';
  if (theme === 'lavender') return 'snowflakes';
  if (theme === 'celestial') return 'moons';
  return 'confetti';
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

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', option.metaThemeColor);
  }
}
