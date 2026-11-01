import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { accountSecurityApi, type AccountSecurityStatus } from '@/src/api/account-security'
import { accountSecurityErrorMessage } from '@/src/lib/account-security-errors'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function AccountSecurityQuestionScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { authReady, status: authStatus, sessionGeneration } = useAuth()
  const canLoadAccountData = authReady && authStatus === 'authenticated'
  const sessionGenerationRef = useRef(sessionGeneration)
  useLayoutEffect(() => { sessionGenerationRef.current = sessionGeneration }, [sessionGeneration])
  const requestSequence = useRef(0)
  const [status, setStatus] = useState<AccountSecurityStatus | null>(null)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const clearSensitive = useCallback(() => {
    setAnswer('')
    setCurrentPassword('')
  }, [])

  const load = useCallback(async () => {
    const requestId = ++requestSequence.current
    const requestedGeneration = sessionGeneration
    if (!canLoadAccountData) {
      setStatus(null)
      setError(authReady ? '登录后可查看账号安全信息。' : null)
      setLoading(!authReady)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const nextStatus = await accountSecurityApi.getStatus()
      if (requestId === requestSequence.current && requestedGeneration === sessionGenerationRef.current) setStatus(nextStatus)
    } catch (caught) {
      if (requestId === requestSequence.current && requestedGeneration === sessionGenerationRef.current) setError(accountSecurityErrorMessage(caught, '账号安全信息暂时无法读取'))
    } finally {
      if (requestId === requestSequence.current && requestedGeneration === sessionGenerationRef.current) setLoading(false)
    }
  }, [authReady, canLoadAccountData, sessionGeneration])

  useEffect(() => {
    requestSequence.current += 1
    setStatus(null)
    setError(null)
    setLoading(!authReady)
    clearSensitive()
  }, [authReady, clearSensitive, sessionGeneration])

  useFocusEffect(useCallback(() => {
    if (!canLoadAccountData) {
      requestSequence.current += 1
      setStatus(null)
      setError(authReady ? '登录后可查看账号安全信息。' : null)
      setLoading(!authReady)
      clearSensitive()
      return () => { requestSequence.current += 1 }
    }
    void load()
    return () => { requestSequence.current += 1; clearSensitive() }
  }, [authReady, canLoadAccountData, clearSensitive, load]))

  const submit = async () => {
    if (!canLoadAccountData) return setError('登录后可管理账号安全信息。')
    if (!status) return
    if (!question.trim()) return setError('请输入密保问题')
    if (!answer.trim()) return setError('请输入密保答案')
    if (status.securityQuestionsSet && !currentPassword) return setError('修改密保问题需要验证当前密码')
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      if (status.securityQuestionsSet) {
        await accountSecurityApi.updateSecurityQuestion(currentPassword, question.trim(), answer.trim())
        setNotice('密保问题已更新')
      } else {
        await accountSecurityApi.setSecurityQuestion(question.trim(), answer.trim())
        setNotice('密保问题已设置')
      }
      clearSensitive()
      await load()
    } catch (caught) {
      setError(accountSecurityErrorMessage(caught, '暂时无法保存密保问题，请稍后重试'))
      clearSensitive()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回账号与安全" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}>
          <Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>密保问题</Text>
        <View style={styles.headerButton} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {loading ? <ActivityIndicator accessibilityLabel="正在读取密保状态" color={theme.colors.accent} style={styles.loader} /> : null}
          {authReady && authStatus !== 'authenticated' ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>登录后可管理账号安全信息。</Text> : null}
          {status?.securityQuestionsSet ? (
            <View style={[styles.currentQuestion, { borderLeftColor: theme.colors.accent }]}>
              <Text style={[styles.currentLabel, { color: theme.colors.textMuted }]}>当前密保问题</Text>
              <Text style={[styles.currentText, { color: theme.colors.text }]}>{status.securityQuestion}</Text>
              <Text style={[styles.currentLabel, { color: theme.colors.textMuted }]}>答案不会显示</Text>
            </View>
          ) : null}
          <Text style={[styles.description, { color: theme.colors.textMuted }]}>
            {status?.securityQuestionsSet ? '修改时需要验证当前密码。答案会安全保存，只有你可以查看。' : '设置一个你容易记住、他人难以猜到的问题与答案。'}
          </Text>
          {status?.securityQuestionsSet ? (
            <>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>当前密码</Text>
              <TextInput accessibilityLabel="当前密码" autoCapitalize="none" autoCorrect={false} onChangeText={setCurrentPassword} placeholder="输入当前密码以继续" placeholderTextColor={theme.colors.textMuted} secureTextEntry style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} value={currentPassword} />
            </>
          ) : null}
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>密保问题</Text>
          <TextInput accessibilityLabel="密保问题" maxLength={120} onChangeText={setQuestion} placeholder="输入密保问题" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} value={question} />
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>密保答案</Text>
          <TextInput accessibilityLabel="密保答案" autoCapitalize="none" autoCorrect={false} maxLength={200} onChangeText={setAnswer} placeholder="输入新答案" placeholderTextColor={theme.colors.textMuted} secureTextEntry style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} value={answer} />
          {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
          {notice ? <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: theme.colors.success }]}>{notice}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy || loading || !status || !canLoadAccountData} onPress={() => void submit()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: busy || loading || !status || !canLoadAccountData ? 0.6 : 1 }]}>
            {busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={styles.primaryText}>{status?.securityQuestionsSet ? '更新密保问题' : '保存密保问题'}</Text>}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  content: { flexGrow: 1, padding: 24, paddingTop: 24 },
  loader: { marginVertical: 20 },
  currentQuestion: { borderLeftWidth: 2, paddingLeft: 13, paddingVertical: 7, marginBottom: 16 },
  currentLabel: { fontSize: 12, marginTop: 3 },
  currentText: { fontSize: 16, lineHeight: 23, fontWeight: '600', marginTop: 4 },
  description: { fontSize: 13, lineHeight: 20, marginBottom: 8 },
  label: { marginTop: 15, marginBottom: 7, fontSize: 13 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 3, paddingHorizontal: 12, fontSize: 16 },
  error: { marginTop: 14, fontSize: 13, lineHeight: 20 },
  notice: { marginTop: 14, fontSize: 13, lineHeight: 20 },
  primaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 24, borderRadius: 3 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})
