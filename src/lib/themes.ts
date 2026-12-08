export type ThemeId = 'default' | 'rose' | 'volt';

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
    confettiColors: ['#AD2831', '#800E13', '#F5EBE6', '#D97706'],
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
    description: 'Warm blush and cream light mode',
    colorScheme: 'light',
    metaThemeColor: '#F9DCE3',
    confettiColors: ['#F4B8C8', '#EE9EB4', '#527962', '#D9B375'],
    preview: {
      bg: '#F9DCE3',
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
];

export function isValidThemeId(value: unknown): value is ThemeId {
  return value === 'default' || value === 'rose' || value === 'volt';
}

export function getThemeOption(theme: ThemeId): ThemeOption {
  return THEME_OPTIONS.find((option) => option.id === theme) ?? THEME_OPTIONS[0];
}

export function getThemeConfettiColors(theme: ThemeId): string[] {
  return [...getThemeOption(theme).confettiColors];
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
