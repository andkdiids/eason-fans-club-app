export type TextCardFit = { fontSizePx: number; lineCount: number }

function glyphWidthUnits(character: string) {
  const code = character.codePointAt(0) || 0
  if (character === '\u200d' || (code >= 0xfe00 && code <= 0xfe0f) || (code >= 0x300 && code <= 0x36f)) return 0
  if (character.trim() === '') return 0.32
  if ((code >= 0x2e80 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff) || code >= 0x1f000) return 1
  if ('ilI.,:;!|\'`'.includes(character)) return 0.32
  if ('mwMW@%&'.includes(character)) return 0.84
  return 0.58
}

export function estimateTextCardLines(text: string, fontSizePx: number, widthPx = 1080, horizontalPaddingRatio = 0.1) {
  const safeWidth = widthPx * (1 - horizontalPaddingRatio * 2)
  const maxUnitsPerLine = safeWidth / fontSizePx
  let lines = 1
  let usedUnits = 0

  for (const character of text) {
    if (character === '\n') {
      lines += 1
      usedUnits = 0
      continue
    }
    const units = glyphWidthUnits(character)
    if (usedUnits > 0 && usedUnits + units > maxUnitsPerLine) {
      lines += 1
      usedUnits = units
    } else usedUnits += units
  }
  return lines
}

export function fitTextCardFont(text: string, options: {
  widthPx?: number
  heightPx?: number
  maxFontSizePx?: number
  minFontSizePx?: number
  horizontalPaddingRatio?: number
  verticalPaddingRatio?: number
  lineHeightRatio?: number
} = {}): TextCardFit | null {
  const widthPx = options.widthPx ?? 1080
  const heightPx = options.heightPx ?? 1317
  const maxFontSizePx = options.maxFontSizePx ?? 104
  const minFontSizePx = options.minFontSizePx ?? 32
  const horizontalPaddingRatio = options.horizontalPaddingRatio ?? 0.1
  const verticalPaddingRatio = options.verticalPaddingRatio ?? 0.14
  const lineHeightRatio = options.lineHeightRatio ?? 1.34
  const safeHeight = heightPx * (1 - verticalPaddingRatio * 2)

  for (let fontSizePx = maxFontSizePx; fontSizePx >= minFontSizePx; fontSizePx -= 2) {
    const lineCount = estimateTextCardLines(text, fontSizePx, widthPx, horizontalPaddingRatio)
    if (lineCount * fontSizePx * lineHeightRatio <= safeHeight) return { fontSizePx, lineCount }
  }
  return null
}
