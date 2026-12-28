// Projection and release constants from AngelGiftCdStage's mobile track.
export function rackPose(offset: number, width: number) {
  'worklet'
  const depth = Math.abs(offset)
  const side = Math.sign(offset)
  const yaw = side * Math.min(56, depth * 24)
  const perspective = 665
  const scale = perspective / (perspective + depth * 41)
  return {
    x: side * (depth * 0.31 + Math.min(1, depth) * 0.18) * width * 1.08 * scale,
    y: ((-Math.min(depth, 4) * 0.08 * width) / 1.13) * scale,
    scale,
    perspective,
    yaw,
    pitch: -10 - Math.min(depth, 4) * 6,
    roll: -3 * side * Math.min(depth, 4),
    layer: 90 - Math.round(depth * 13),
    opacity: Math.max(0, 1 - depth * 0.075),
    shadowWidth: 1 + Math.abs(Math.sin((yaw * Math.PI) / 180)) * 0.28,
    shadowShift: offset * width * 0.014,
  }
}

export function rackTarget(position: number, velocity: number, max: number) {
  'worklet'
  const drift = Math.min(1.4, Math.max(-1.4, velocity / 1000)) * 0.34
  return Math.max(0, Math.min(max, Math.round(position - drift)))
}

export const waveCount = 20
export function sampleEnvelope(frames: readonly number[]) {
  // RMS gives sustained energy; retain some peak detail for short transients.
  const levels: number[] = []
  for (let i = 0; i < waveCount; i++) {
    const start = Math.floor((i * frames.length) / waveCount)
    const end = Math.floor(((i + 1) * frames.length) / waveCount)
    let sum = 0,
      peak = 0
    for (let j = start; j < end; j++) {
      const amplitude = Number.isFinite(frames[j]) ? Math.abs(frames[j]) : 0
      sum += amplitude * amplitude
      peak = Math.max(peak, amplitude)
    }
    const rms = Math.sqrt(sum / Math.max(1, end - start))
    levels.push(Math.min(1, Math.pow(0.78 * rms + 0.22 * peak, 0.65) * 1.45))
  }
  return levels
}

// Reuse the analysis window per player. Log-spaced bins distinguish bass from
// treble even when Android normalizes the output waveform to a similar peak.
export function createSpectrum() {
  const size = 512
  const window = Float32Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)),
  )
  const signal = new Float32Array(size)
  const coefficients = Float32Array.from(
    { length: waveCount },
    (_, i) => 2 * Math.cos((2 * Math.PI * Math.pow(210, i / (waveCount - 1))) / size),
  )
  return (frames: readonly number[]) => {
    const envelope = sampleEnvelope(frames)
    const offset = Math.max(0, frames.length - size)
    for (let i = 0; i < size; i++) {
      const v = frames[i + offset]
      signal[i] = (Number.isFinite(v) ? v : 0) * window[i]
    }
    return envelope.map((amplitude, band) => {
      const coefficient = coefficients[band]
      let a = 0,
        b = 0
      for (let i = 0; i < size; i++) {
        const value = signal[i] + coefficient * a - b
        b = a
        a = value
      }
      const magnitude = (4 * Math.sqrt(Math.max(0, a * a + b * b - coefficient * a * b))) / size
      return Math.min(1, amplitude * 0.16 + Math.log1p(90 * magnitude) / Math.log(91))
    })
  }
}
