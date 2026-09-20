import { useColorScheme } from 'react-native'
import { darkColors, lightColors, type AppColors } from '@/src/theme/colors'
import { spacing } from '@/src/theme/spacing'
import { typography } from '@/src/theme/typography'

export type AppTheme = {
  colors: AppColors
  spacing: typeof spacing
  typography: typeof typography
  isDark: boolean
}

export function useAppTheme(): AppTheme {
  const isDark = useColorScheme() === 'dark'
  return {
    colors: isDark ? darkColors : lightColors,
    spacing,
    typography,
    isDark,
  }
}
