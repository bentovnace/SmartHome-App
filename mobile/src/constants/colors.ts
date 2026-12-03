export type ColorScheme = {
  primary: string;
  primaryLight: string;
  primaryPressed: string;
  navy: string;
  secondary: string;
  surface: string;
  surfaceAlt: string;
  background: string;
  textDark: string;
  textMuted: string;
  textLight: string;
  border: string;
  error: string;
  errorBg: string;
  warning: string;
  success: string;
  white: string;
  black: string;
  overlay: string;
};

export const OklahomeLightColors: ColorScheme = {
  primary: '#0BB5AD',
  primaryLight: '#E1F8F7',
  primaryPressed: '#08968F',
  navy: '#142B3B',
  secondary: '#4FA8C8',
  surface: '#FFFFFF',
  surfaceAlt: '#F4FBFB',
  background: '#EFF9F9',
  textDark: '#142B3B',
  textMuted: '#788B96',
  textLight: '#FFFFFF',
  border: '#DFEFEF',
  error: '#EF4444',
  errorBg: '#FEE2E2',
  warning: '#F59E0B',
  success: '#0BB5AD',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(20, 43, 59, 0.55)',
};

export const OklahomeDarkColors: ColorScheme = {
  primary: '#14CEC5',
  primaryLight: '#15343A',
  primaryPressed: '#0BB5AD',
  navy: '#0F2230',
  secondary: '#56B7D9',
  surface: '#162531',
  surfaceAlt: '#1B2D3B',
  background: '#0E1922',
  textDark: '#F1F7F9',
  textMuted: '#94AAB8',
  textLight: '#FFFFFF',
  border: '#243A4A',
  error: '#F87171',
  errorBg: '#3D1A1E',
  warning: '#FBBF24',
  success: '#14CEC5',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.72)',
};

export const AppColors = OklahomeLightColors;
