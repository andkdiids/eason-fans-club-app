import {useNativePopupBlocker} from '@/src/lib/native-popup-priority'
import { createContext, useCallback, useContext, useMemo, useState, type PropsWithChildren, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

type RootOverlayPortalValue = { setRootOverlay: (overlay: ReactNode | null) => void }

const RootOverlayPortalContext = createContext<RootOverlayPortalValue | null>(null)

export function RootOverlayPortalProvider({ children }: PropsWithChildren) {
  const [overlay, setOverlay] = useState<ReactNode | null>(null)
  useNativePopupBlocker(Boolean(overlay))
  const setRootOverlay = useCallback((next: ReactNode | null) => setOverlay(next), [])
  const value = useMemo(() => ({ setRootOverlay }), [setRootOverlay])

  return (
    <RootOverlayPortalContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        <View pointerEvents={overlay ? 'box-none' : 'none'} style={styles.portal} testID="root-overlay-portal">
          {overlay}
        </View>
      </View>
    </RootOverlayPortalContext.Provider>
  )
}

export function useRootOverlayPortal() {
  const context = useContext(RootOverlayPortalContext)
  if (!context) throw new Error('useRootOverlayPortal must be used within RootOverlayPortalProvider')
  return context
}

const styles = StyleSheet.create({
  root: { flex: 1, position: 'relative' },
  portal: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10000, elevation: 10000, backgroundColor: 'transparent' },
})
