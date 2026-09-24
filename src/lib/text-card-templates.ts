import { GENERATED_TEXT_CARD_HEIGHT, GENERATED_TEXT_CARD_WIDTH } from '@/src/lib/plaza-card-layout'

export const TEXT_CARD_EXPORT_WIDTH = GENERATED_TEXT_CARD_WIDTH
export const TEXT_CARD_EXPORT_HEIGHT = GENERATED_TEXT_CARD_HEIGHT
export const TEXT_CARD_FILE_NAME = 'ecfc-text-card-v1-1080x1317.png'

export type TextCardTemplate = {
  id: string
  name: string
  background: string
  textColor: string
  accentColor: string
  fontWeight: '600' | '700'
  decoration: 'quote' | 'rule' | 'none'
}

export const TEXT_CARD_TEMPLATES: TextCardTemplate[] = [
  { id: 'warm-paper', name: '暖纸', background: '#F4F0E7', textColor: '#292824', accentColor: '#B9A873', fontWeight: '600', decoration: 'quote' },
  { id: 'soft-cyan', name: '淡青', background: '#E8F2F2', textColor: '#24363A', accentColor: '#83B2B5', fontWeight: '600', decoration: 'rule' },
  { id: 'milk-white', name: '米白', background: '#FBF9F1', textColor: '#35332E', accentColor: '#D8C77E', fontWeight: '700', decoration: 'none' },
  { id: 'quiet-sage', name: '浅绿', background: '#E9EEE8', textColor: '#2C3D32', accentColor: '#829985', fontWeight: '600', decoration: 'rule' },
  { id: 'evening', name: '深夜', background: '#252932', textColor: '#F5F2EA', accentColor: '#9EB9CB', fontWeight: '600', decoration: 'quote' },
  { id: 'soft-clay', name: '柔陶', background: '#F2E8E4', textColor: '#493B36', accentColor: '#C4917C', fontWeight: '600', decoration: 'rule' },
  { id: 'mist-lilac', name: '雾紫', background: '#EFEDF4', textColor: '#37333F', accentColor: '#A69AB8', fontWeight: '600', decoration: 'none' },
  { id: 'clear-blue', name: '晴蓝', background: '#E8EEF5', textColor: '#283747', accentColor: '#8DAFCB', fontWeight: '600', decoration: 'quote' },
]

export const DEFAULT_TEXT_CARD_TEMPLATE_ID = TEXT_CARD_TEMPLATES[0].id

export function getTextCardTemplate(id: string) {
  return TEXT_CARD_TEMPLATES.find((template) => template.id === id) || TEXT_CARD_TEMPLATES[0]
}
