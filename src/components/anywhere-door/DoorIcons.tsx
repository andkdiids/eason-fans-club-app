import Svg, { Path, Line, Polyline } from 'react-native-svg'
export type DoorIconName = 'heart' | 'comment' | 'share' | 'play' | 'volume' | 'muted' | 'left' | 'right'
export function DoorIcon({ name, color, filled = false, size = 25 }: { name: DoorIconName; color: string; filled?: boolean; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    {name === 'heart' ? <Path fill={filled ? color : 'none'} d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /> : null}
    {name === 'comment' ? <Path d="M21 11.5a9 9 0 0 1-9.5 9L3 22l1.5-6A9 9 0 1 1 21 11.5Z" /> : null}
    {name === 'share' ? <><Path d="m22 2-7 20-4-9-9-4Z" /><Line x1={22} y1={2} x2={11} y2={13} /></> : null}
    {name === 'play' ? <Path fill={color} strokeWidth={1} d="m8 4 12 8-12 8Z" /> : null}
    {name === 'volume' || name === 'muted' ? <><Path d="m11 5-6 4H2v6h3l6 4Z" />{name === 'muted' ? <><Line x1={16} y1={9} x2={22} y2={15} /><Line x1={22} y1={9} x2={16} y2={15} /></> : <Path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14" />}</> : null}
    {name === 'left' ? <Polyline points="15,5 8,12 15,19" /> : null}
    {name === 'right' ? <Polyline points="9,5 16,12 9,19" /> : null}
  </Svg>
}
