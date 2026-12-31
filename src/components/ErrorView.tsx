import { useCallback, useEffect, useRef } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useAppTheme } from '@/src/theme'
import { useTransientLoadNotice } from './TransientLoadNotice'

type ErrorViewProps = { title?: string; message: string; onRetry?: () => void; global?: boolean }

function useNoticeRegistration(message: string, onRetry?: () => void) {
  const notice = useTransientLoadNotice()
  const retry = useRef(onRetry)
  useEffect(() => { retry.current = onRetry }, [onRetry])
  const show = notice?.show
  const canRetry = Boolean(onRetry)
  return useCallback(() => show?.({ id: Symbol(message), retry: canRetry ? () => retry.current?.() : undefined }), [show, message, canRetry])
}
function FocusNotice({ message, onRetry }: ErrorViewProps) {
  const register = useNoticeRegistration(message, onRetry)
  useFocusEffect(register)
  return null
}
function GlobalNotice({ message, onRetry }: ErrorViewProps) {
  const register = useNoticeRegistration(message, onRetry)
  useEffect(register, [register])
  return null
}

export function ErrorView({ title, message, onRetry, global }: ErrorViewProps) {
  const theme = useAppTheme()
  // Authentication, permission, deleted/not-found and validation states are real business states, not transient loading failures.
  const permanent = /需要登录|需要重新登录|登录状态已失效|请先登录|不存在|不可见|不可查看|无权|权限|不具备|标识无效|已删除|已下架|已结束|无法打开该页面|格式无效|不支持/.test(`${title || ''} ${message}`)
  if (!permanent) return <>
    {global ? <GlobalNotice message={message} onRetry={onRetry} /> : <FocusNotice message={message} onRetry={onRetry} />}
    {onRetry ? <Pressable accessibilityRole="button" accessibilityLabel="重试" onPress={onRetry} style={styles.retry}><Text style={[styles.buttonText, { color: theme.colors.accent }]}>重试</Text></Pressable> : null}
  </>
  return <View style={styles.permanent}>
    {title ? <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text> : null}
    <Text style={[styles.message, { color: theme.colors.textMuted }]}>{message}</Text>
    {onRetry ? <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={[styles.buttonText, { color: theme.colors.accent }]}>重试</Text></Pressable> : null}
  </View>
}
const styles = StyleSheet.create({
  permanent: { margin: 12, padding: 10, alignItems: 'center' }, title: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 13, lineHeight: 20, textAlign: 'center' }, retry: { alignSelf: 'center', minHeight: 44, minWidth: 66, justifyContent: 'center', alignItems: 'center' }, buttonText: { fontSize: 13, fontWeight: '600' },
})
