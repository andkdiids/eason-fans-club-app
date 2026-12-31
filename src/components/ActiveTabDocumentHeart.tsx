import Svg, { G, Path } from 'react-native-svg'

type ActiveTabDocumentHeartProps = {
  color: string
  focused: boolean
}

export function ActiveTabDocumentHeart({ color, focused }: ActiveTabDocumentHeartProps) {
  const outline = {
    fill: 'none' as const,
    stroke: color,
    strokeWidth: focused ? 2.2 : 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  return <Svg width={23} height={23} viewBox="0 0 24 24" accessible={false}>
    <G transform="translate(0.70 0.45) scale(0.87)">
      <Path
        d="M18.2 12.25V6.35A3.75 3.75 0 0 0 14.45 2.6H7.2A4.1 4.1 0 0 0 3.1 6.7v10.6a4.1 4.1 0 0 0 4.1 4.1h3.5"
        {...outline}
      />
      <Path d="M7.35 8.15h8.25" {...outline} />
      <Path d="M7.35 11.15h8.25" {...outline} />
      <Path d="M7.35 14.15h3.2" {...outline} />
      <Path
        transform="translate(1.55 4.05) scale(0.9)" d="M17.2 22.05C16.35 21.25 12.1 17.4 11.65 15.8C11.1 13.8 12.45 12.05 14.3 12.05C15.55 12.05 16.35 12.8 17.2 13.9C18.05 12.8 18.85 12.05 20.1 12.05C21.95 12.05 23.3 13.8 22.75 15.8C22.3 17.4 18.05 21.25 17.2 22.05Z"
        {...outline}
      />
    </G>
  </Svg>
}
