export const lightColors = {
  background: '#F5FAFF',
  surface: '#FFFFFF',
  surfaceMuted: '#EAF5FF',
  text: '#16324F',
  textMuted: '#66809A',
  border: '#CFE3F5',
  accent: '#2F80C8',
  accentSoft: '#DFF1FF',
  danger: '#B33A3A',
  success: '#3C795B',
  overlay: 'rgba(22, 50, 79, 0.12)',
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
