export const HOME_EDITORIAL_LINES = [
  '今天的心情，先留给一首歌。',
  '这里不赶时间，听完再走。',
  '今天也来 E 院坐一会儿。',
] as const

export function homeGreeting(hour: number): string {
  if (hour < 11) return '早晨好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function homeDateLabel(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function homeEditorialLine(date: Date, tapOffset = 0): string {
  const dayKey = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
  const index = ((dayKey + tapOffset) % HOME_EDITORIAL_LINES.length + HOME_EDITORIAL_LINES.length) % HOME_EDITORIAL_LINES.length
  return HOME_EDITORIAL_LINES[index]
}

export function wrapHomePane(index: number, direction: number, count: number): number {
  if (count <= 0) return 0
  return ((index + direction) % count + count) % count
}
