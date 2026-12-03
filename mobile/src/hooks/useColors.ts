import { useMemo } from 'react';
import {
  OklahomeDarkColors,
  OklahomeLightColors,
  type ColorScheme,
} from '@/src/constants/colors';
import { useSmartHome } from '@/src/store/SmartHomeContext';

export function useColors(): ColorScheme {
  const { darkMode } = useSmartHome();
  return useMemo(() => (darkMode ? OklahomeDarkColors : OklahomeLightColors), [darkMode]);
}
