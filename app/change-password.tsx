import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { accountSecurityApi } from '@/src/api/account-security'
import { accountSecurityErrorMessage } from '@/src/lib/account-security-errors'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function ChangePasswordScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { authReady, status: authStatus, signOut } = useAuth()
  const canChangePassword = authReady && authStatus === 'authenticated'
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const clearSensitive = useCallback(() => {
    setCurrentPassword('')
    setPassword('')
    setConfirmPassword('')
  }, [])
  useFocusEffect(useCallback(() => () => clearSensitive(), [clearSensitive]))

  const submit = async () => {
    if (!canChangePassword) return setError('登录后可修改密码。')
    if (!currentPassword) return setError('请输入当前密码')
    if (password.length < 8) return setError('新密码至少需要 8 位')
    if (password.length > 128) return setError('新密码不能超过 128 位')
    if (password !== confirmPassword) return setError('两次输入的新密码不一致')
    setError(null)
    setBusy(true)
    try {
      await accountSecurityApi.changePassword(currentPassword, password, confirmPassword)
      clearSensitive()
      await signOut()
      router.replace('/(auth)/login')
      Alert.alert('密码修改成功', '请使用新密码重新登录。')
    } catch (caught) {
      clearSensitive()
      setError(accountSecurityErrorMessage(caught, '暂时无法修改密码，请稍后重试'))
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
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>修改密码</Text>
        <View style={styles.headerButton} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.description, { color: theme.colors.textMuted }]}>修改成功后，其他登录会话也会失效，需要重新登录。</Text>
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>当前密码</Text>
          <TextInput accessibilityLabel="当前密码" autoCapitalize="none" autoCorrect={false} onChangeText={setCurrentPassword} placeholder="输入当前密码" placeholderTextColor={theme.colors.textMuted} secureTextEntry style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} value={currentPassword} />
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>新密码</Text>
          <TextInput accessibilityLabel="新密码" autoCapitalize="none" autoCorrect={false} maxLength={128} onChangeText={setPassword} placeholder="8 至 128 位" placeholderTextColor={theme.colors.textMuted} secureTextEntry style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} value={password} />
          <Text style={[styles.label, { color: theme.colors.textMuted }]}>确认新密码</Text>
          <TextInput accessibilityLabel="确认新密码" autoCapitalize="none" autoCorrect={false} maxLength={128} onChangeText={setConfirmPassword} placeholder="再次输入新密码" placeholderTextColor={theme.colors.textMuted} secureTextEntry style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} value={confirmPassword} />
          {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy || !canChangePassword} onPress={() => void submit()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: busy || !canChangePassword ? 0.6 : 1 }]}>
            {busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={styles.primaryText}>保存新密码</Text>}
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
  content: { flexGrow: 1, padding: 24, paddingTop: 26 },
  description: { fontSize: 14, lineHeight: 21, marginBottom: 14 },
  label: { marginTop: 15, marginBottom: 7, fontSize: 13 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 3, paddingHorizontal: 12, fontSize: 16 },
  error: { marginTop: 14, fontSize: 13, lineHeight: 20 },
  primaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 24, borderRadius: 3 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})
