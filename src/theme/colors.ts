export const lightColors = {
  background: '#FAFBFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F2F4F7',
  text: '#17202A',
  textMuted: '#667085',
  border: '#D0D5DD',
  accent: '#2F80C8',
  accentSoft: '#EAF4FD',
  danger: '#B33A3A',
  success: '#3C795B',
  overlay: 'rgba(17, 24, 39, 0.14)',
} as const

export const darkColors = {
  background: '#1D1B19',
  surface: '#282522',
  surfaceMuted: '#34302B',
  text: '#F5F0E8',
  textMuted: '#B8AFA4',
  border: '#514940',
  accent: '#E48A67',
  accentSoft: '#55362D',
  danger: '#F08B8B',
  success: '#8DCEA9',
  overlay: 'rgba(245, 240, 232, 0.10)',
} as const

export type AppColors = Record<keyof typeof lightColors, string>
