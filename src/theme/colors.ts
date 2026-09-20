export const lightColors = {
  background: '#F4F1EB',
  surface: '#FFFCF7',
  surfaceMuted: '#ECE7DE',
  text: '#25221E',
  textMuted: '#756F66',
  border: '#D8D0C4',
  accent: '#9B4D35',
  accentSoft: '#F0DCD2',
  danger: '#B33A3A',
  success: '#3C795B',
  overlay: 'rgba(37, 34, 30, 0.08)',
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
