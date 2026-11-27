import { useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { birthdayDays } from '@/src/lib/admin-profile-identity'
import { useAppTheme } from '@/src/theme'

type Option = { code: string; name: string }
export type ProfileIdentityOptions = { genders: string[]; countries: (Option & { regions: Option[] })[] }
const genderLabels: Record<string, string> = { MALE: '男', FEMALE: '女', CUSTOM: '自定义', PRIVATE: '不公开' }
const numbers = (count: number, suffix: string) => Array.from({ length: count }, (_, index) => ({ code: String(index + 1), name: String(index + 1) + suffix }))

export function AdminProfileIdentityFields({ options, draft, busy, onChange }: {
  options: ProfileIdentityOptions; draft: Record<string, string>; busy: boolean; onChange: (key: string, value: string) => void
}) {
  const theme = useAppTheme()
  const [query, setQuery] = useState('')
  const country = options.countries.find(item => item.code === draft.countryCode)
  const countries = options.countries.filter(item => (item.name + item.code).toLowerCase().includes(query.trim().toLowerCase()))
  const choose = (label: string, values: Option[], selected: string, change: (value: string) => void) => <View style={{ gap: 6 }}>
    <Text style={{ color: theme.colors.text }}>{label}</Text>
    <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
      {values.map(item => <Pressable key={item.code} accessibilityRole="button" disabled={busy}
        accessibilityState={{ selected: item.code === selected }} onPress={() => change(item.code)}
        style={{ padding: 8, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: item.code === selected ? theme.colors.surfaceMuted : theme.colors.surface }}>
        <Text style={{ color: theme.colors.text }}>{item.name}</Text>
      </Pressable>)}
    </ScrollView>
  </View>
  return <View style={{ gap: 10 }}>
    {choose('生日月份', [{ code: '', name: '清除生日' }, ...numbers(12, '月')], draft.birthMonth || '', month => {
      onChange('birthMonth', month)
      if (!month || Number(draft.birthDay) > birthdayDays(month)) onChange('birthDay', '')
    })}
    {draft.birthMonth ? choose('生日日期', numbers(birthdayDays(draft.birthMonth), '日'), draft.birthDay || '', day => onChange('birthDay', day)) : null}
    {choose('性别', [{ code: '', name: '未设置' }, ...options.genders.map(code => ({ code, name: genderLabels[code] || code }))], draft.gender || '', value => onChange('gender', value))}
    {draft.gender === 'CUSTOM' ? <TextInput accessibilityLabel="自定义性别" value={draft.customGender} editable={!busy}
      onChangeText={value => onChange('customGender', value)} style={{ padding: 8, color: theme.colors.text, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8 }} /> : null}
    <TextInput accessibilityLabel="搜索国家或地区" placeholder="搜索国家或地区" placeholderTextColor={theme.colors.textMuted}
      value={query} onChangeText={setQuery} editable={!busy}
      style={{ padding: 8, color: theme.colors.text, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8 }} />
    {choose(country ? `国家或地区：${country.name}` : '国家或地区', [{ code: '', name: '清除地区' }, ...countries], draft.countryCode || '', value => {
      if (value === draft.countryCode) return
      onChange('countryCode', value)
      onChange('regionCode', '')
    })}
    {country?.regions.length ? choose('行政区', [{ code: '', name: '不设置' }, ...country.regions], draft.regionCode || '', value => onChange('regionCode', value)) : null}
  </View>
}
