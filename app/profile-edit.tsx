import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, Switch } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { pickAndUploadProfileImage } from '@/src/lib/profile-image-picker'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { profileApi } from '@/src/api/profile'
import { birthdayPatch, lunarBirthdayPatch, readLunarBirthdayEditor, type LunarBirthdayEditorState, genderPatch, GENDER_LABELS, readBirthdayEditor, readGender, type BirthdayEditorState, type EditableGender } from '@/src/lib/native-profile-fields'
import { Screen } from '@/src/components/Screen'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'

type EditableProfile = {
  nickname: string
  bio: string
  avatarUrl: string | null
  backgroundUrl: string | null
}

const EMPTY_PROFILE: EditableProfile = { nickname: '', bio: '', avatarUrl: null, backgroundUrl: null }

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export default function ProfileEditScreen() {
  const { user, sessionGeneration } = useAuth()
  return <ProfileEditAccount key={JSON.stringify([user?.id, sessionGeneration])} />
}

function ProfileEditAccount() {
  const [ownerGeneration] = useState(() => apiClient.getSessionGeneration())
  const isCurrent = useCallback(() => ownerGeneration === apiClient.getSessionGeneration(), [ownerGeneration])
  const router = useRouter()
  const theme = useAppTheme()
  const [profile, setProfile] = useState(EMPTY_PROFILE)
  const [birthday,setBirthday]=useState<BirthdayEditorState>(()=>readBirthdayEditor({}))
  const birthdayBaseline=useRef<BirthdayEditorState>(readBirthdayEditor({}))
  const [lunarBirthday,setLunarBirthday]=useState<LunarBirthdayEditorState>(()=>readLunarBirthdayEditor({}))
  const lunarBirthdayBaseline=useRef<LunarBirthdayEditorState>(readLunarBirthdayEditor({}))
  const [gender,setGender]=useState<EditableGender>(null)
  const [customGender,setCustomGender]=useState('')
  const genderBaseline=useRef<{gender:EditableGender;customGender:string}>({gender:null,customGender:''})
  const savingLock=useRef(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'background' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const picking = useRef(false)

  const load = useCallback(async () => {
    if (!isCurrent()) return
    setLoading(true)
    setError(null)
    try {
      const raw = (await profileApi.me()).profile
      if (!isCurrent()) return
      if (!raw) throw new Error('Profile response was empty')
      const nested = raw.profile && typeof raw.profile === 'object' ? raw.profile as Record<string, unknown> : {}
      const nextBirthday=readBirthdayEditor(raw)
      birthdayBaseline.current=nextBirthday;setBirthday(nextBirthday)
      const nextLunar=readLunarBirthdayEditor(raw)
      lunarBirthdayBaseline.current=nextLunar;setLunarBirthday(nextLunar)
      const nextGender={gender:readGender(raw.gender),customGender:text(raw.customGender)}
      genderBaseline.current=nextGender;setGender(nextGender.gender);setCustomGender(nextGender.customGender)
      setProfile({
        nickname: text(raw.nickname),
        bio: text(raw.bio || nested.bio),
        avatarUrl: text(raw.avatarUrl || nested.avatarUrl) || null,
        backgroundUrl: text(raw.backgroundUrl || nested.backgroundUrl) || null,
      })
    } catch {
      if (!isCurrent()) return
      setError('资料暂时无法加载，请重试。')
    } finally {
      setLoading(false)
    }
  }, [isCurrent])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const chooseImage = useCallback(async (kind: 'avatar' | 'background') => {
    if (uploading || saving || picking.current || !isCurrent()) return
    picking.current = true
    try {
      const url = await pickAndUploadProfileImage(kind, isCurrent, () => {
        setUploading(kind)
        setError(null)
        setSaved(false)
      })
      if (!url || !isCurrent()) return
      setProfile((current) => ({ ...current, [kind === 'avatar' ? 'avatarUrl' : 'backgroundUrl']: url }))
      setSaved(true)
    } catch (cause) {
      if (!isCurrent()) return
      setError(getUserFacingErrorMessage(cause, '图片上传失败，请重试。'))
    } finally {
      picking.current = false
      if (isCurrent()) setUploading(null)
    }
  }, [isCurrent, saving, uploading])

  const save = useCallback(async () => {
    if (saving || savingLock.current || !profile.nickname.trim() || !isCurrent()) return
    let changes: ReturnType<typeof birthdayPatch>
    let other: ReturnType<typeof genderPatch>
    let lunarChanges: ReturnType<typeof lunarBirthdayPatch>
    try {
      changes=birthdayPatch(birthdayBaseline.current,birthday)
      lunarChanges=lunarBirthdayPatch(lunarBirthdayBaseline.current,lunarBirthday)
      other=genderPatch(genderBaseline.current,{gender,customGender})
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '资料格式有误，请重试。');return
    }
    const commit=async()=>{
      if(savingLock.current || !isCurrent())return
      savingLock.current=true;setSaving(true);setError(null);setSaved(false)
      try {
        await profileApi.updateProfile({ nickname: profile.nickname.trim(), bio: profile.bio.trim(), ...changes.updates, ...lunarChanges, ...other })
        if (!isCurrent()) return
        setSaved(true)
        router.back()
      } catch (cause) {
        if (isCurrent()) setError(getUserFacingErrorMessage(cause, '资料暂时无法保存，请重试。'))
      } finally {
        savingLock.current=false
        if(isCurrent())setSaving(false)
      }
    }
    if(changes.requiresConfirmation){
      Alert.alert('确认公历生日', birthdayBaseline.current.configured ? '生日仅允许自行修改一次。确认后将使用新日期，请核对。' : '请确认日期准确，设置后仅允许自行修改一次。', [
        {text:'返回修改',style:'cancel'}, {text:'确认保存',onPress:()=>void commit()},
      ])
    }else await commit()
  }, [isCurrent, profile.bio, profile.nickname, router, saving, birthday, lunarBirthday, gender, customGender])

  const backgroundUri = resolveMediaUrl(profile.backgroundUrl)
  const avatarUri = resolveMediaUrl(profile.avatarUrl)

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
          <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="返回个人主页" onPress={() => router.back()} style={styles.headerButton}><Text style={{ color: theme.colors.text, fontSize: 26 }}>‹</Text></Pressable>
            <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: theme.colors.text, fontSize: 16, fontWeight: '700' }}>编辑资料</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="保存资料" disabled={saving || loading || !profile.nickname.trim()} onPress={() => void save()} style={styles.headerButton}>
              {saving ? <ActivityIndicator color={theme.colors.accent} size="small" /> : <Text style={{ color: theme.colors.accent, fontSize: 14, fontWeight: '700' }}>保存</Text>}
            </Pressable>
          </View>
          {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /></View> : (
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>个人资料</Text>
              <View style={[styles.imageRow, { borderBottomColor: theme.colors.border }]}>
                <View style={styles.avatarFrame}>
                  {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatar} /> : <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceMuted }]} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>头像</Text>
                  <Text style={[styles.description, { color: theme.colors.textMuted }]}>支持常见图片格式，上传后立即保存。</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="更换头像" disabled={uploading !== null} onPress={() => void chooseImage('avatar')} style={[styles.smallButton, { borderColor: theme.colors.border }]}>
                  {uploading === 'avatar' ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: '600' }}>更换</Text>}
                </Pressable>
              </View>

              <View style={[styles.backgroundRow, { borderBottomColor: theme.colors.border }]}>
                <View style={[styles.backgroundPreview, { backgroundColor: theme.colors.surfaceMuted }]}>
                  {backgroundUri ? <Image source={{ uri: backgroundUri }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>主页背景</Text>
                  <Text style={[styles.description, { color: theme.colors.textMuted }]}>建议使用横向图片。</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="更换主页背景" disabled={uploading !== null} onPress={() => void chooseImage('background')} style={[styles.smallButton, { borderColor: theme.colors.border }]}>
                  {uploading === 'background' ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: '600' }}>更换</Text>}
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>昵称</Text>
                <TextInput accessibilityLabel="昵称" maxLength={30} onChangeText={(nickname) => { setSaved(false); setProfile((current) => ({ ...current, nickname })) }} placeholder="输入昵称" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderBottomColor: theme.colors.border }]} value={profile.nickname} />
              </View>
              <View style={styles.field}>
                <Text style={[styles.fieldTitle, { color: theme.colors.text }]}>简介</Text>
                <TextInput accessibilityLabel="个人简介" maxLength={160} multiline onChangeText={(bio) => { setSaved(false); setProfile((current) => ({ ...current, bio })) }} placeholder="介绍一下自己" placeholderTextColor={theme.colors.textMuted} style={[styles.input, styles.bioInput, { color: theme.colors.text, borderBottomColor: theme.colors.border }]} value={profile.bio} />
              </View>
              <View style={styles.field}>
                <Text style={[styles.fieldTitle, {color:theme.colors.text}]}>性别</Text>
                <View style={styles.choiceRow}>{GENDER_LABELS.map(option=><Pressable key={option.text} accessibilityRole="radio" accessibilityState={{selected:gender===option.key}} onPress={()=>{setGender(option.key);setSaved(false)}} style={[styles.choice,{borderColor:gender===option.key?theme.colors.accent:theme.colors.border}]}><Text style={{color:gender===option.key?theme.colors.accent:theme.colors.text}}>{option.text}</Text></Pressable>)}</View>
                {gender==='CUSTOM'?<TextInput accessibilityLabel="自定义性别" value={customGender} maxLength={20} onChangeText={setCustomGender} style={[styles.input,{color:theme.colors.text,borderBottomColor:theme.colors.border}]}/>:null}
              </View>
              <View style={styles.field}>
                <Text style={[styles.fieldTitle, {color:theme.colors.text}]}>公历生日</Text>
                {birthday.canEdit ? <><View style={styles.dateRow}>
                  <TextInput accessibilityLabel="公历生日月份" keyboardType="number-pad" maxLength={2} placeholder="月" placeholderTextColor={theme.colors.textMuted} value={birthday.month} onChangeText={month=>setBirthday(current=>({...current,month}))} style={[styles.dateInput,{color:theme.colors.text,borderColor:theme.colors.border}]}/>
                  <Text style={{color:theme.colors.textMuted}}>月</Text>
                  <TextInput accessibilityLabel="公历生日日期" keyboardType="number-pad" maxLength={2} placeholder="日" placeholderTextColor={theme.colors.textMuted} value={birthday.day} onChangeText={day=>setBirthday(current=>({...current,day}))} style={[styles.dateInput,{color:theme.colors.text,borderColor:theme.colors.border}]}/>
                  <Text style={{color:theme.colors.textMuted}}>日</Text>
                </View><Text style={[styles.description,{color:theme.colors.textMuted}]}>生日勋章按公历生日计算，设置后仅可自行修改一次。</Text></> : <Text style={[styles.description,{color:theme.colors.textMuted}]}>{birthday.month&&birthday.day?`${birthday.month}月${birthday.day}日 · 暂不允许修改`:'生日暂不可编辑'}</Text>}
                {birthday.public!==null?<View style={styles.switchRow}><Text style={{color:theme.colors.text}}>公开生日祝福卡片</Text><Switch accessibilityLabel="公开生日祝福卡片" value={birthday.public} onValueChange={value=>setBirthday(current=>({...current,public:value}))}/></View>:null}
              </View>
              {lunarBirthday.supported ? <View style={styles.field}>
                <View style={styles.switchRow}><Text style={[styles.fieldTitle, {color:theme.colors.text}]}>农历生日</Text><Switch accessibilityLabel="设置农历生日" value={lunarBirthday.enabled} onValueChange={enabled=>setLunarBirthday(current=>({...current,enabled}))}/></View>
                {lunarBirthday.enabled ? <><View style={styles.dateRow}>
                  <TextInput accessibilityLabel="农历生日月份" keyboardType="number-pad" maxLength={2} placeholder="月" placeholderTextColor={theme.colors.textMuted} value={lunarBirthday.month} onChangeText={month=>setLunarBirthday(current=>({...current,month}))} style={[styles.dateInput,{color:theme.colors.text,borderColor:theme.colors.border}]}/>
                  <Text style={{color:theme.colors.textMuted}}>月</Text>
                  <TextInput accessibilityLabel="农历生日日期" keyboardType="number-pad" maxLength={2} placeholder="日" placeholderTextColor={theme.colors.textMuted} value={lunarBirthday.day} onChangeText={day=>setLunarBirthday(current=>({...current,day}))} style={[styles.dateInput,{color:theme.colors.text,borderColor:theme.colors.border}]}/>
                  <Text style={{color:theme.colors.textMuted}}>日</Text>
                </View><View style={styles.switchRow}><Text style={{color:theme.colors.text}}>闰月</Text><Switch accessibilityLabel="农历生日为闰月" value={lunarBirthday.isLeap} onValueChange={isLeap=>setLunarBirthday(current=>({...current,isLeap}))}/></View></> : null}
                <Text style={[styles.description,{color:theme.colors.textMuted}]}>按每年农历日期统计今日生日，不计入生日勋章。</Text>
              </View>:null}
              {error ? <Text accessibilityRole="alert" style={[styles.feedback, { color: theme.colors.danger }]}>{error}</Text> : null}
              {saved && !error ? <Text accessibilityLiveRegion="polite" style={[styles.feedback, { color: theme.colors.textMuted }]}>已保存</Text> : null}
              <Pressable accessibilityRole="button" disabled={saving || uploading !== null || !profile.nickname.trim()} onPress={() => void save()} style={[styles.saveButton, { backgroundColor: theme.colors.accent, opacity: saving || uploading !== null || !profile.nickname.trim() ? 0.55 : 1 }]}>
                {saving ? <ActivityIndicator color={theme.colors.background} /> : <Text style={{ color: theme.colors.background, fontWeight: '700' }}>保存资料</Text>}
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving||uploading!==null} onPress={()=>router.push('/avatar-frames')} style={{minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:StyleSheet.hairlineWidth,borderColor:theme.colors.border,borderRadius:8,marginTop:8}}><Text style={{color:theme.colors.accent,fontWeight:'700'}}>我的头像框 · 领取与兑换</Text></Pressable>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10 },
  headerButton: { width: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 18, paddingBottom: 36 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { marginTop: 22, marginBottom: 8, fontSize: 12, fontWeight: '600' },
  imageRow: { minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  avatarFrame: { width: 56, height: 56 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  backgroundRow: { minHeight: 94, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  backgroundPreview: { width: 84, height: 56, overflow: 'hidden', borderRadius: 5 },
  field: { marginTop: 22 },
  choiceRow:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8},
  choice:{minHeight:36,borderWidth:StyleSheet.hairlineWidth,borderRadius:5,paddingHorizontal:12,alignItems:'center',justifyContent:'center'},
  dateRow:{flexDirection:'row',alignItems:'center',gap:8,marginTop:8},
  dateInput:{minHeight:40,width:64,borderWidth:StyleSheet.hairlineWidth,borderRadius:6,textAlign:'center',fontSize:15},
  switchRow:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8},
  fieldTitle: { fontSize: 14, fontWeight: '700' },
  description: { marginTop: 4, fontSize: 11, lineHeight: 16 },
  smallButton: { minWidth: 56, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 8 },
  input: { minHeight: 44, marginTop: 6, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, fontSize: 15 },
  bioInput: { minHeight: 84, textAlignVertical: 'top' },
  feedback: { marginTop: 14, fontSize: 12 },
  saveButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 24, borderRadius: 7 },
})
