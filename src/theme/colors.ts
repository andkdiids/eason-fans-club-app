export const lightColors = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: '#F7F7F7',
  text: '#171717',
  textMuted: '#737373',
  border: '#E5E7EB',
  accent: '#2F80C8',
  accentSoft: '#EEF5FA',
  danger: '#B33A3A',
  success: '#3C795B',
  overlay: 'rgba(17, 24, 39, 0.14)',
  modalScrim: 'rgba(0, 0, 0, 0.16)',
  mediaOverlayText: '#FFFFFF',
  mediaOverlayMuted: 'rgba(255, 255, 255, 0.88)',
} as const

export const darkColors = {
  background: '#121212',
  surface: '#181818',
  surfaceMuted: '#20201E',
  text: '#F3F3F1',
  textMuted: '#A8A8A3',
  border: '#2B2B28',
  accent: '#E48A67',
  accentSoft: '#332A25',
  danger: '#F08B8B',
  success: '#8DCEA9',
  overlay: 'rgba(245, 240, 232, 0.10)',
  modalScrim: 'rgba(0, 0, 0, 0.16)',
  mediaOverlayText: '#FFFFFF',
  mediaOverlayMuted: 'rgba(255, 255, 255, 0.88)',
} as const

export type AppColors = Record<keyof typeof lightColors, string>
