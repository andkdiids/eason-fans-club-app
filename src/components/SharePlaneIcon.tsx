import Svg,{Path} from 'react-native-svg'
export function SharePlaneIcon({color,size=22}:{color:string;size?:number}){
 return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}><Path d="M22 2 9 15M22 2l-8 20-5-7-7-5L22 2Z" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none"/></Svg>
}
