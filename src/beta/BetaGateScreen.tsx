import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { useBetaAccess } from './BetaAccessProvider'
import { BETA_INVITE_CODE_MAX_LENGTH, formatBetaCode } from './code'

export function BetaGateScreen() {
  const theme = useAppTheme()
  const { status, errorMessage, activate, retry } = useBetaAccess()
  const [code, setCode] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    if (!code.trim() || submitting) return
    setSubmitting(true)
    try { await activate(code) } finally { setSubmitting(false) }
  }

  const networkBlocked = status === 'network-error'
  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brandBlock}>
            <Text style={[styles.kicker, { color: theme.colors.accent }]}>ECFC</Text>
            <Text style={[styles.title, { color: theme.colors.text }]}>私家E院</Text>
            <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>Android 内测</Text>
          </View>
          <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text style={[styles.heading, { color: theme.colors.text }]}>内测验证</Text>
            <Text style={[styles.description, { color: theme.colors.textMuted }]}>欢迎参加私家E院 Android 内测。{`\n`}当前版本仅向受邀用户开放，请输入你的内测码继续。</Text>
            {networkBlocked ? <Text style={[styles.error, { color: theme.colors.danger }]}>{errorMessage || '暂时无法连接服务器，请稍后重试'}</Text> : <>
              <TextInput
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!submitting}
                maxLength={BETA_INVITE_CODE_MAX_LENGTH}
                onChangeText={(value) => setCode(formatBetaCode(value))}
                placeholder="ECFC-____-____-____"
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
                value={code}
              />
              {errorMessage ? <Text style={[styles.error, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
              <Pressable accessibilityRole="button" disabled={!code.trim() || submitting} onPress={() => void submit()} style={[styles.button, { backgroundColor: theme.colors.accent, opacity: !code.trim() || submitting ? 0.5 : 1 }]}>
                <Text style={styles.buttonText}>{submitting ? '验证中…' : '验证并进入'}</Text>
              </Pressable>
            </>}
            {networkBlocked ? <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void retry()} style={styles.retry}><Text style={[styles.retryText, { color: theme.colors.accent }]}>重新连接并检查</Text></Pressable> : null}
          </View>
          <Text style={[styles.footnote, { color: theme.colors.textMuted }]}>每个内测码仅供受邀测试用户本人使用，{`\n`}请勿转发。</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  brandBlock: { marginBottom: 28 },
  kicker: { fontSize: 13, fontWeight: '800', letterSpacing: 1.8 },
  title: { marginTop: 5, fontSize: 34, fontWeight: '800' },
  subtitle: { marginTop: 6, fontSize: 14 },
  card: { borderWidth: 1, borderRadius: 3, padding: 18 },
  heading: { fontSize: 21, fontWeight: '700', marginBottom: 14 },
  description: { fontSize: 14, lineHeight: 23 },
  input: { minHeight: 48, marginTop: 20, paddingHorizontal: 12, borderWidth: 1, borderRadius: 2, fontSize: 15, letterSpacing: 1.1 },
  error: { marginTop: 12, fontSize: 13, lineHeight: 20 },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 18, borderRadius: 2 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  retry: { alignItems: 'center', marginTop: 17, paddingVertical: 8 },
  retryText: { fontSize: 14, fontWeight: '700' },
  footnote: { marginTop: 22, fontSize: 12, lineHeight: 20, textAlign: 'center' },
})
