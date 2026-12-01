export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'adc_theme_mode';

export const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  light: 'Sáng',
  dark: 'Tối',
  system: 'Hệ thống',
};

export function parseThemeMode(raw: unknown): ThemeMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return 'system';
}

export function resolveThemeMode(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function getThemeColorMeta(resolved: ResolvedTheme): string {
  return resolved === 'dark' ? '#0B1117' : '#F6F7F8';
}

export interface ChartThemePalette {
  gridStroke: string;
  axisTick: string;
  axisTickMuted: string;
  cursorFill: string;
  barTrackFill: string;
  barPrimary: string;
  barPeak: string;
  barEmpty: string;
}

export function getChartPalette(resolved: ResolvedTheme): ChartThemePalette {
  if (resolved === 'dark') {
    return {
      gridStroke: '#1e293b',
      axisTick: '#cbd5e1',
      axisTickMuted: '#94a3b8',
      cursorFill: 'rgba(30, 41, 59, 0.55)',
      barTrackFill: '#1a2430',
      barPrimary: '#14b8a6',
      barPeak: '#2dd4bf',
      barEmpty: '#334155',
    };
  }
  return {
    gridStroke: '#f1f5f9',
    axisTick: '#475569',
    axisTickMuted: '#64748b',
    cursorFill: '#f8fafc',
    barTrackFill: '#f8fafc',
    barPrimary: '#0d9488',
    barPeak: '#115e59',
    barEmpty: '#cbd5e1',
  };
}
