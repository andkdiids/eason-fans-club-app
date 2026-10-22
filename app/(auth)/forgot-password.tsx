import { useCallback, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { accountSecurityApi } from '@/src/api/account-security'
import { accountSecurityErrorMessage } from '@/src/lib/account-security-errors'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

type RecoveryStage = 'identifier' | 'answer' | 'password' | 'complete'

function recoveryError(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.code === 'RESET_CHALLENGE_INVALID') return '密保答案不正确或验证已过期，请重新开始。'
  return accountSecurityErrorMessage(error, fallback)
}

export default function ForgotPasswordScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const [stage, setStage] = useState<RecoveryStage>('identifier')
  const [identifier, setIdentifier] = useState('')
  const [challenge, setChallenge] = useState('')
  const [maskedQuestion, setMaskedQuestion] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const clearRecoverySecrets = useCallback(() => {
    setChallenge('')
    setMaskedQuestion(null)
    setAnswer('')
    setResetToken('')
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
  }, [])

  useFocusEffect(useCallback(() => () => {
    clearRecoverySecrets()
    setIdentifier('')
    setStage('identifier')
    setError(null)
  }, [clearRecoverySecrets]))

  const leaveRecovery = () => {
    clearRecoverySecrets()
    setIdentifier('')
    setStage('identifier')
    setError(null)
    router.back()
  }

  const startRecovery = async () => {
    if (!identifier.trim()) {
      setError('请输入手机号、邮箱或账号')
      return
    }
    setError(null)
    setBusy(true)
    try {
      const response = await accountSecurityApi.startPasswordRecovery(identifier.trim())
      if (!response.maskedQuestion) {
        clearRecoverySecrets()
        setError('暂时无法完成密保验证。请检查账号信息，或联系管理员协助恢复。')
        return
      }
      setChallenge(response.challenge)
      setMaskedQuestion(response.maskedQuestion)
      setStage('answer')
    } catch (caught) {
      setError(recoveryError(caught, '暂时无法开始找回流程，请稍后重试'))
    } finally {
      setBusy(false)
    }
  }

  const verifyAnswer = async () => {
    if (!answer.trim() || !challenge) {
      setError('请输入密保答案')
      return
    }
    setError(null)
    setBusy(true)
    try {
      const response = await accountSecurityApi.verifyRecoveryAnswer(challenge, answer)
      setResetToken(response.resetToken)
      setChallenge('')
      setMaskedQuestion(null)
      setAnswer('')
      setStage('password')
    } catch (caught) {
      setAnswer('')
      setError(recoveryError(caught, '暂时无法验证密保，请稍后重试'))
    } finally {
      setBusy(false)
    }
  }

  const submitNewPassword = async () => {
    if (password.length < 8) return setError('新密码至少需要 8 位')
    if (password.length > 128) return setError('新密码不能超过 128 位')
    if (password !== confirmPassword) return setError('两次输入的新密码不一致')
    if (!resetToken) {
      clearRecoverySecrets()
      setStage('identifier')
      return setError('验证已过期，请重新开始找回流程')
    }
    setError(null)
    setBusy(true)
    try {
      await accountSecurityApi.resetPassword(resetToken, password, confirmPassword)
      clearRecoverySecrets()
      setIdentifier('')
      setStage('complete')
    } catch (caught) {
      const message = recoveryError(caught, '暂时无法重置密码，请稍后重试')
      setPassword('')
      setConfirmPassword('')
      if (caught instanceof ApiError && (caught.code === 'RESET_TOKEN_INVALID' || caught.code === 'RESET_TOKEN_USED')) {
        clearRecoverySecrets()
        setStage('identifier')
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回" hitSlop={8} onPress={leaveRecovery} style={styles.headerButton}>
            <Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>找回密码</Text>
          <View style={styles.headerButton} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {stage === 'identifier' ? '验证账号身份' : stage === 'answer' ? '回答密保问题' : stage === 'password' ? '设置新密码' : '密码已重置'}
          </Text>
          <Text style={[styles.description, { color: theme.colors.textMuted }]}>
            {stage === 'identifier'
              ? '目前支持密保问题找回。邮箱验证码找回暂未开放。'
              : stage === 'answer'
                ? '请输入你设置密保时保存的答案。'
                : stage === 'password'
                  ? '新密码需为 8 至 128 位。重置后需要重新登录。'
                  : '请使用新密码登录。'}
          </Text>

          {stage === 'identifier' ? (
            <>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>手机号、邮箱或账号</Text>
              <TextInput
                accessibilityLabel="手机号、邮箱或账号"
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setIdentifier}
                onSubmitEditing={() => void startRecovery()}
                placeholder="输入手机号、邮箱或账号"
                placeholderTextColor={theme.colors.textMuted}
                returnKeyType="go"
                style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
                value={identifier}
              />
            </>
          ) : null}

          {stage === 'answer' ? (
            <>
              <View style={[styles.hint, { borderLeftColor: theme.colors.accent }]}>
                <Text style={[styles.hintLabel, { color: theme.colors.textMuted }]}>密保问题提示</Text>
                <Text accessibilityRole="header" style={[styles.question, { color: theme.colors.text }]}>{maskedQuestion}</Text>
              </View>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>密保答案</Text>
              <TextInput
                accessibilityLabel="密保答案"
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setAnswer}
                onSubmitEditing={() => void verifyAnswer()}
                placeholder="输入密保答案"
                placeholderTextColor={theme.colors.textMuted}
                returnKeyType="go"
                style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
                value={answer}
              />
              <Pressable accessibilityRole="button" onPress={() => { clearRecoverySecrets(); setStage('identifier'); setError(null) }} style={styles.secondaryAction}>
                <Text style={[styles.secondaryText, { color: theme.colors.accent }]}>重新输入账号</Text>
              </Pressable>
            </>
          ) : null}

          {stage === 'password' ? (
            <>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>新密码</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  accessibilityLabel="新密码"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={128}
                  onChangeText={setPassword}
                  placeholder="至少 8 位"
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry={!showPassword}
                  style={[styles.input, styles.passwordInput, { borderColor: theme.colors.border, color: theme.colors.text }]}
                  value={password}
                />
                <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? '隐藏新密码' : '显示新密码'} onPress={() => setShowPassword((value) => !value)} style={styles.showButton}>
                  <Text style={[styles.showText, { color: theme.colors.accent }]}>{showPassword ? '隐藏' : '显示'}</Text>
                </Pressable>
              </View>
              <Text style={[styles.label, { color: theme.colors.textMuted }]}>确认新密码</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  accessibilityLabel="确认新密码"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={128}
                  onChangeText={setConfirmPassword}
                  placeholder="再次输入新密码"
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry={!showConfirmPassword}
                  style={[styles.input, styles.passwordInput, { borderColor: theme.colors.border, color: theme.colors.text }]}
                  value={confirmPassword}
                />
                <Pressable accessibilityRole="button" accessibilityLabel={showConfirmPassword ? '隐藏确认密码' : '显示确认密码'} onPress={() => setShowConfirmPassword((value) => !value)} style={styles.showButton}>
                  <Text style={[styles.showText, { color: theme.colors.accent }]}>{showConfirmPassword ? '隐藏' : '显示'}</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}

          {stage === 'identifier' ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void startRecovery()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: busy ? 0.6 : 1 }]}>
              {busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={styles.primaryText}>继续</Text>}
            </Pressable>
          ) : stage === 'answer' ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void verifyAnswer()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: busy ? 0.6 : 1 }]}>
              {busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={styles.primaryText}>验证答案</Text>}
            </Pressable>
          ) : stage === 'password' ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submitNewPassword()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: busy ? 0.6 : 1 }]}>
              {busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={styles.primaryText}>重置密码</Text>}
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => router.replace('/(auth)/login')} style={[styles.primaryButton, { backgroundColor: theme.colors.accent }]}>
              <Text style={styles.primaryText}>返回登录</Text>
            </Pressable>
          )}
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
  content: { flexGrow: 1, padding: 24, paddingTop: 30 },
  title: { fontSize: 24, fontWeight: '700' },
  description: { marginTop: 8, marginBottom: 24, fontSize: 14, lineHeight: 21 },
  label: { marginBottom: 7, marginTop: 15, fontSize: 13 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 3, paddingHorizontal: 12, fontSize: 16 },
  hint: { borderLeftWidth: 2, paddingVertical: 7, paddingLeft: 14, marginVertical: 8 },
  hintLabel: { fontSize: 12 },
  question: { marginTop: 5, fontSize: 19, fontWeight: '600' },
  secondaryAction: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 4, paddingHorizontal: 3 },
  secondaryText: { fontSize: 13, fontWeight: '600' },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  passwordInput: { flex: 1, paddingRight: 64 },
  showButton: { position: 'absolute', right: 10, minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  showText: { fontSize: 13, fontWeight: '600' },
  error: { marginTop: 15, fontSize: 13, lineHeight: 20 },
  primaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 24, borderRadius: 3 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})
