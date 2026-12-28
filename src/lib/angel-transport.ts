// A ticket belongs to a single player and its asynchronous authorization request.
export function createDeckGate() {
  let epoch = 0
  let state: 'empty' | 'loading' | 'loaded' | 'returning' = 'empty'
  return {
    begin() {
      if (state !== 'empty') return
      state = 'loading'
      return ++epoch
    },
    accept(ticket: number) {
      if (ticket !== epoch || state !== 'loading') return false
      state = 'loaded'
      return true
    },
    current(ticket?: number) {
      return epoch === ticket && (state === 'loading' || state === 'loaded')
    },
    eject() {
      if (state === 'empty' || state === 'returning') return false
      state = 'returning'
      ++epoch
      return true
    },
    reset() {
      ++epoch
      state = 'empty'
    },
  }
}
