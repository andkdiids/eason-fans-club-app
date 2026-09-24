import { StyleSheet, Text, View } from 'react-native'
import type { TextCardTemplate } from '@/src/lib/text-card-templates'
import { TEXT_CARD_EXPORT_WIDTH } from '@/src/lib/text-card-templates'

export function TextCardCanvas({ text, template, width, height, fontSizePx, fontScale }: {
  text: string
  template: TextCardTemplate
  width: number
  height: number
  fontSizePx: number
  fontScale?: number
}) {
  const scale = fontScale ?? width / TEXT_CARD_EXPORT_WIDTH
  const fontSize = fontSizePx * scale

  return <View style={[styles.canvas, { width, height, backgroundColor: template.background, borderColor: `${template.accentColor}35` }]}>
    {template.decoration === 'quote' ? <Text pointerEvents="none" style={[styles.quote, { left: width * 0.09, top: height * 0.06, color: template.accentColor, fontSize: width * 0.105, lineHeight: width * 0.11 }]}>“</Text> : null}
    {template.decoration === 'rule' ? <View pointerEvents="none" style={[styles.rule, { left: width * 0.09, top: height * 0.12, backgroundColor: template.accentColor, height: height * 0.76 }]} /> : null}
    <View style={{ flex: 1, width: '100%', paddingHorizontal: width * 0.1, paddingVertical: height * 0.14, alignItems: 'center', justifyContent: 'center' }}>
      <Text
        accessibilityLabel={text}
        style={{ color: template.textColor, fontSize, lineHeight: fontSize * 1.34, fontWeight: template.fontWeight, textAlign: 'center', width: '100%', includeFontPadding: false }}
      >{text}</Text>
    </View>
    {template.decoration === 'quote' ? <View pointerEvents="none" style={[styles.dash, { right: width * 0.09, bottom: height * 0.075, backgroundColor: template.accentColor, width: width * 0.065 }]} /> : null}
    {template.decoration === 'rule' ? <View pointerEvents="none" style={[styles.dash, { right: width * 0.09, bottom: height * 0.075, backgroundColor: template.accentColor, width: width * 0.065 }]} /> : null}
  </View>
}

const styles = StyleSheet.create({
  canvas: { position: 'relative', overflow: 'hidden', borderWidth: 1, borderRadius: 9 },
  quote: { position: 'absolute', fontWeight: '700' },
  rule: { position: 'absolute', width: 2, opacity: 0.55 },
  dash: { position: 'absolute', height: 3, opacity: 0.68 },
})
