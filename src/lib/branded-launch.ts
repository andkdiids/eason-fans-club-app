export const BRAND_COPY = {
  title: '私家E院',
  acronym: 'ECFC',
  slogan: '时代为你留了座',
} as const

export const LAUNCH_TIMINGS = {
  brandDurationMs: 1400,
  particleDurationMs: 1050,
  fadeDurationMs: 220,
  reducedMotionDurationMs: 160,
  reducedMotionFadeMs: 90,
  maxAnimationDurationMs: 1400,
  maxReadyDurationMs: 1620,
} as const

export const LAUNCH_PARTICLE_DESCRIPTORS = [
  { id: 'p01', x: -40, y: -25, size: 4, color: '#A8D6E4', opacity: 0.28, delayMs: 40, driftX: 18, driftY: -8 },
  { id: 'p02', x: -31, y: 8, size: 3, color: '#6EAEC5', opacity: 0.34, delayMs: 110, driftX: 15, driftY: 7 },
  { id: 'p03', x: -23, y: -42, size: 5, color: '#D2EBF0', opacity: 0.24, delayMs: 180, driftX: 10, driftY: -12 },
  { id: 'p04', x: -11, y: 32, size: 3, color: '#8FC4D6', opacity: 0.3, delayMs: 250, driftX: -8, driftY: 12 },
  { id: 'p05', x: 6, y: -37, size: 4, color: '#6EAEC5', opacity: 0.25, delayMs: 80, driftX: 8, driftY: -14 },
  { id: 'p06', x: 17, y: 28, size: 5, color: '#B9DEE8', opacity: 0.32, delayMs: 220, driftX: 12, driftY: 8 },
  { id: 'p07', x: 28, y: -22, size: 3, color: '#8FC4D6', opacity: 0.38, delayMs: 150, driftX: 17, driftY: -6 },
  { id: 'p08', x: 40, y: 6, size: 4, color: '#D2EBF0', opacity: 0.27, delayMs: 300, driftX: 20, driftY: 5 },
  { id: 'p09', x: -44, y: 25, size: 2, color: '#6EAEC5', opacity: 0.34, delayMs: 360, driftX: -12, driftY: 9 },
  { id: 'p10', x: 44, y: -34, size: 2, color: '#A8D6E4', opacity: 0.4, delayMs: 260, driftX: 13, driftY: -10 },
  { id: 'p11', x: -6, y: 45, size: 3, color: '#B9DEE8', opacity: 0.25, delayMs: 420, driftX: -6, driftY: 10 },
  { id: 'p12', x: 12, y: 44, size: 2, color: '#8FC4D6', opacity: 0.35, delayMs: 340, driftX: 8, driftY: 11 },
] as const

export type LaunchVisualState = {
  bootstrapReady: boolean
  animationComplete: boolean
}

export function shouldShowLaunchLoading({ bootstrapReady, animationComplete }: LaunchVisualState) {
  return animationComplete && !bootstrapReady
}

export function canFinishLaunch({ bootstrapReady, animationComplete }: LaunchVisualState) {
  return bootstrapReady && animationComplete
}

export function launchDurationMs(reduceMotion: boolean) {
  return reduceMotion ? LAUNCH_TIMINGS.reducedMotionDurationMs : LAUNCH_TIMINGS.brandDurationMs
}
