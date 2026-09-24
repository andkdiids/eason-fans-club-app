import { useColorScheme } from 'react-native'
import { darkColors, lightColors, type AppColors } from '@/src/theme/colors'
import { spacing } from '@/src/theme/spacing'
import { typography } from '@/src/theme/typography'
import { radius } from '@/src/theme/radius'

export type AppTheme = {
  colors: AppColors
  spacing: typeof spacing
  typography: typeof typography
  radius: typeof radius
  isDark: boolean
}

export function useAppTheme(): AppTheme {
  const isDark = useColorScheme() === 'dark'
  return {
    colors: isDark ? darkColors : lightColors,
    spacing,
    typography,
    radius,
    isDark,
  }
}
