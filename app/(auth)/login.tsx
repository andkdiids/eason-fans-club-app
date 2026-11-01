import { useEffect, useState } from 'react'
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import type { LoginInput } from '@/src/auth/types'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function LoginScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, errorMessage, signIn, addAccount, isAddingAccount, reloginAccountId, cancelAddAccount, retryRestore } = useAuth()
  const [identifierType, setIdentifierType] = useState<LoginInput['identifierType']>('phone')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formMessage, setFormMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isAddingAccount) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      cancelAddAccount()
      if (router.canGoBack()) router.back()
      else router.replace('/(tabs)')
      return true
    })
    return () => subscription.remove()
  }, [cancelAddAccount, isAddingAccount, router])

  const submit = async () => {
    if (!identifier.trim() || !password) {
      setFormMessage('请填写账号和密码')
      return
    }
    setFormMessage(null)
    setSubmitting(true)
    try {
      const input = { identifierType, identifier: identifier.trim(), password, phoneCountry: 'CN' } as const
      if (isAddingAccount) await addAccount(input)
      else await signIn(input)
    } catch {
      // The provider exposes a safe user-facing message without logging credentials.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brandBlock}>
            <Text style={[styles.kicker, { color: theme.colors.accent }]}>EasonFansClub</Text>
            <Text style={[styles.title, { color: theme.colors.text }]}>私家E院</Text>
            <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>移动端第一阶段</Text>
          </View>

          <View style={[styles.form, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <View style={styles.headingRow}>
              <Text style={[styles.heading, { color: theme.colors.text }]}>{isAddingAccount ? (reloginAccountId ? '重新登录该账号' : '添加账号') : '登录'}</Text>
              {isAddingAccount ? <Pressable accessibilityRole="button" onPress={() => { cancelAddAccount(); if (router.canGoBack()) router.back(); else router.replace('/(tabs)') }} style={styles.cancelAdd}><Text style={[styles.cancelAddText, { color: theme.colors.accent }]}>取消</Text></Pressable> : null}
            </View>
            <View style={[styles.segmented, { borderBottomColor: theme.colors.border }]}>
              {(['phone', 'email'] as const).map((kind) => {
                const selected = identifierType === kind
                return (
                  <Pressable key={kind} accessibilityRole="button" onPress={() => setIdentifierType(kind)} style={[styles.segment, selected && { backgroundColor: theme.colors.accentSoft }]}>
                    <Text style={[styles.segmentText, { color: selected ? theme.colors.accent : theme.colors.textMuted }]}>{kind === 'phone' ? '手机号' : '邮箱'}</Text>
                  </Pressable>
                )
              })}
            </View>
            <Text style={[styles.label, { color: theme.colors.textMuted }]}>{identifierType === 'phone' ? '手机号' : '邮箱'}</Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType={identifierType === 'phone' ? 'phone-pad' : 'email-address'}
              onChangeText={setIdentifier}
              placeholder={identifierType === 'phone' ? '请输入手机号' : '请输入邮箱'}
              placeholderTextColor={theme.colors.textMuted}
              style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
              value={identifier}
            />
            <Text style={[styles.label, { color: theme.colors.textMuted }]}>密码</Text>
            <View style={styles.passwordRow}>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setPassword}
                placeholder="请输入密码"
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry={!showPassword}
                style={[styles.input, styles.passwordInput, { color: theme.colors.text, borderColor: theme.colors.border }]}
                value={password}
              />
              <Pressable accessibilityRole="button" onPress={() => setShowPassword((value) => !value)} style={styles.showButton}>
                <Text style={[styles.showText, { color: theme.colors.accent }]}>{showPassword ? '隐藏' : '显示'}</Text>
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="忘记密码" onPress={() => router.push('/forgot-password')} style={styles.forgotLink}>
              <Text style={[styles.forgotText, { color: theme.colors.accent }]}>忘记密码？</Text>
            </Pressable>

            {formMessage || errorMessage ? <Text style={[styles.error, { color: theme.colors.danger }]}>{formMessage || errorMessage}</Text> : null}
            {status === 'network-error' ? <Pressable accessibilityRole="button" onPress={() => void retryRestore()}><Text style={[styles.retry, { color: theme.colors.accent }]}>重试登录状态恢复</Text></Pressable> : null}

            <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void submit()} style={[styles.button, { backgroundColor: theme.colors.accent, opacity: submitting ? 0.55 : 1 }]}>
              <Text style={styles.buttonText}>{submitting ? '处理中…' : isAddingAccount ? (reloginAccountId ? '重新登录' : '添加账号') : '登录'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  brandBlock: { marginBottom: 28 },
  kicker: { fontSize: 13, letterSpacing: 1.2, fontWeight: '700' },
  title: { marginTop: 5, fontSize: 34, fontWeight: '800' },
  subtitle: { marginTop: 6, fontSize: 14 },
  form: { padding: 18, borderWidth: 1, borderRadius: 2 },
  heading: { fontSize: 21, fontWeight: '700', marginBottom: 16 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cancelAdd: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  cancelAddText: { fontSize: 14, fontWeight: '600' },
  segmented: { flexDirection: 'row', borderBottomWidth: 1, marginBottom: 16 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  segmentText: { fontSize: 14, fontWeight: '600' },
  label: { marginBottom: 7, fontSize: 13 },
  input: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderRadius: 2, fontSize: 15 },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  passwordInput: { flex: 1, paddingRight: 64 },
  showButton: { position: 'absolute', right: 12, paddingVertical: 10 },
  forgotLink: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  forgotText: { fontSize: 13, fontWeight: '600' },
  showText: { fontSize: 13, fontWeight: '600' },
  error: { marginTop: 12, fontSize: 13, lineHeight: 20 },
  retry: { marginTop: 12, fontSize: 13, fontWeight: '600' },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 18, borderRadius: 2 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})
