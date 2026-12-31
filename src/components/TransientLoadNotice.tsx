import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'
import { useNativePopupBlocked } from '@/src/lib/native-popup-priority'

const DISPLAY_MS = 3500
type Notice = { id: symbol; retry?: () => void }
type ContextValue = { show: (notice: Notice) => () => void }
const Context = createContext<ContextValue | null>(null)
export const useTransientLoadNotice = () => useContext(Context)

// A separate, non-modal host: never overwrite a share sheet or force a screen layout change.
export function TransientLoadNoticeProvider({ children }: PropsWithChildren) {
  const theme = useAppTheme()
  const blocked = useNativePopupBlocked()
  const [notice, setNotice] = useState<Notice | null>(null)
  const active = useRef<Notice | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    active.current = null
    setNotice(null)
  }, [])
  const show = useCallback((next: Notice) => {
    // Multiple failed sections in one screen share one toast, not stacked alerts.
    if (!active.current) {
      active.current = next
      setNotice(next)
      timer.current = setTimeout(dismiss, DISPLAY_MS)
    }
    return () => { if (active.current?.id === next.id) dismiss() }
  }, [dismiss])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => { if (blocked) dismiss() }, [blocked, dismiss])
  const context = useMemo(() => ({ show }), [show])
  return <Context.Provider value={context}>
    <View style={styles.root}>
      {children}
      {!blocked && notice ? <View pointerEvents="box-none" style={styles.center}>
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.message, { color: theme.colors.text }]}>请稍后再试</Text>
          {notice.retry ? <Pressable accessibilityRole="button" accessibilityLabel="重试" onPress={() => { const retry = notice.retry; dismiss(); retry?.() }} style={styles.action}><Text style={[styles.retry, { color: theme.colors.accent }]}>重试</Text></Pressable> : null}
        </View>
      </View> : null}
    </View>
  </Context.Provider>
}
const styles = StyleSheet.create({
  root: { flex: 1 }, center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 9000, elevation: 9000, justifyContent: 'center', alignItems: 'center' },
  toast: { minWidth: 150, maxWidth: '80%', borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 9, alignItems: 'center', elevation: 5, shadowOpacity: 0.15, shadowRadius: 9, shadowOffset: { width: 0, height: 3 } },
  message: { fontSize: 14, lineHeight: 21, fontWeight: '600', textAlign: 'center' }, action: { minHeight: 44, minWidth: 76, alignItems: 'center', justifyContent: 'center' }, retry: { fontSize: 13, fontWeight: '700' },
})
