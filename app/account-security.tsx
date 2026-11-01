import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { accountSecurityApi, type AccountSecurityStatus } from '@/src/api/account-security'
import { accountSecurityErrorMessage } from '@/src/lib/account-security-errors'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'

function contactStatus(bound: boolean, verified: boolean) {
  if (!bound) return '未绑定'
  return verified ? '已绑定 · 已验证' : '已绑定 · 尚未验证'
}

export default function AccountSecurityScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { authReady, status: authStatus, sessionGeneration } = useAuth()
  const canLoadAccountData = authReady && authStatus === 'authenticated'
  const sessionGenerationRef = useRef(sessionGeneration)
  useLayoutEffect(() => { sessionGenerationRef.current = sessionGeneration }, [sessionGeneration])
  const requestSequence = useRef(0)
  const [status, setStatus] = useState<AccountSecurityStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
  }, [authReady, sessionGeneration])

  useFocusEffect(useCallback(() => {
    if (!canLoadAccountData) {
      requestSequence.current += 1
      setStatus(null)
      setError(authReady ? '登录后可查看账号安全信息。' : null)
      setLoading(!authReady)
      return () => { requestSequence.current += 1 }
    }
    void load()
    return () => { requestSequence.current += 1 }
  }, [authReady, canLoadAccountData, load]))

  return (
    <Screen>
      <View style={styles.root}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回设置" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}>
            <Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>账号与安全</Text>
          <View style={styles.headerButton} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.intro, { color: theme.colors.textMuted }]}>管理登录密码与账号验证状态。</Text>
          {loading ? <ActivityIndicator accessibilityLabel="正在读取账号安全信息" color={theme.colors.accent} style={styles.loader} /> : null}
          {authReady && authStatus !== 'authenticated' ? <Text style={[styles.error, { color: theme.colors.textMuted }]}>登录后可查看账号安全信息。</Text> : null}
          {error ? (
            <View style={styles.loadError}>
              <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text>
              <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retryButton}>
                <Text style={[styles.retryText, { color: theme.colors.accent }]}>重试</Text>
              </Pressable>
            </View>
          ) : null}

          {status ? (
            <>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>登录凭证</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="修改密码" onPress={() => router.push('/change-password')} style={[styles.row, { borderBottomColor: theme.colors.border }]}>
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowTitle, { color: theme.colors.text }]}>修改密码</Text>
                  <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>需要验证当前密码</Text>
                </View>
                <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
              </Pressable>

              <Text style={[styles.sectionTitle, styles.sectionSpacing, { color: theme.colors.text }]}>密保问题</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={status.securityQuestionsSet ? '修改密保问题' : '设置密保问题'} onPress={() => router.push('/account-security-question')} style={[styles.row, { borderBottomColor: theme.colors.border }]}>
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowTitle, { color: theme.colors.text }]}>{status.securityQuestionsSet ? '修改密保问题' : '设置密保问题'}</Text>
                  <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]} numberOfLines={2}>
                    {status.securityQuestionsSet ? status.securityQuestion : '尚未设置'}
                  </Text>
                  <Text style={[styles.rowHint, { color: status.securityQuestionRecoveryAvailable ? theme.colors.success : theme.colors.textMuted }]}>
                    {status.securityQuestionRecoveryAvailable ? '可用于找回密码' : '当前暂不可用于找回密码'}
                  </Text>
                </View>
                <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
              </Pressable>

              <Text style={[styles.sectionTitle, styles.sectionSpacing, { color: theme.colors.text }]}>绑定状态</Text>
              <View style={[styles.statusRow, { borderBottomColor: theme.colors.border }]}>
                <Text style={[styles.rowTitle, { color: theme.colors.text }]}>邮箱</Text>
                <Text style={[styles.statusValue, { color: status.emailVerified ? theme.colors.success : theme.colors.textMuted }]}>{contactStatus(status.emailBound, status.emailVerified)}</Text>
              </View>
              <View style={[styles.statusRow, { borderBottomColor: theme.colors.border }]}>
                <Text style={[styles.rowTitle, { color: theme.colors.text }]}>手机号</Text>
                <Text style={[styles.statusValue, { color: status.phoneVerified ? theme.colors.success : theme.colors.textMuted }]}>{contactStatus(status.phoneBound, status.phoneVerified)}</Text>
              </View>
              <Text style={[styles.note, { color: theme.colors.textMuted }]}>邮箱验证码找回暂未开放。绑定的邮箱和手机号不会在此页面显示。</Text>
            </>
          ) : null}

        </ScrollView>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  content: { paddingHorizontal: 18, paddingBottom: 24 },
  intro: { fontSize: 13, lineHeight: 19, paddingTop: 18, paddingBottom: 6 },
  loader: { marginVertical: 24 },
  loadError: { paddingVertical: 16 },
  error: { fontSize: 14, lineHeight: 21 },
  retryButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
  retryText: { fontSize: 14, fontWeight: '600' },
  sectionTitle: { marginTop: 18, marginBottom: 2, fontSize: 13, fontWeight: '700' },
  sectionSpacing: { marginTop: 22 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowDescription: { fontSize: 12, lineHeight: 18 },
  rowHint: { fontSize: 12 },
  chevron: { fontSize: 24, marginLeft: 12 },
  statusRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  statusValue: { fontSize: 13 },
  note: { marginTop: 10, fontSize: 12, lineHeight: 18 },
})
