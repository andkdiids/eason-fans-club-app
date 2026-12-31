import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { profileApi, type ProfilePrivacySettings } from '@/src/api/profile'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { CHECKIN_WINDOWS, normalizeNativePrivacy, POST_WINDOWS, type ProfilePrivacyKey, type ProfilePostWindow } from '@/src/lib/native-profile-privacy'
import { useAppTheme } from '@/src/theme'

const labels:Record<ProfilePrivacyKey,string> = {
  showCheckInHistory:'挂号记录',showCheckInMessages:'挂号留言',showPosts:'个人主页作品',
  showComments:'评论记录',showConcertHistory:'演唱会记录',showActivityHistory:'活动记录',
  showBadgeHistory:'勋章记录',showRatings:'评分记录',showSalon:'沙龙',hideSocialConnections:'隐藏关注及粉丝列表',
}
const windowLabels:Record<ProfilePostWindow,string> = {ALL:'全部',SIX_MONTHS:'半年',THREE_MONTHS:'三个月',ONE_MONTH:'一个月',THREE_DAYS:'三天',ONLY_ME:'仅自己可见'}

export default function ProfilePrivacyScreen() {
  const {user,sessionGeneration,status}=useAuth()
  if(status!=='authenticated'||!user?.id)return <Screen><View /></Screen>
  return <ProfilePrivacyAccount key={`${user.id}:${sessionGeneration}`}/>
}

function ProfilePrivacyAccount() {
  const [generation]=useState(()=>apiClient.getSessionGeneration())
  const isCurrent=useCallback(()=>generation===apiClient.getSessionGeneration(),[generation])
  const router=useRouter(),theme=useAppTheme()
  const [settings,setSettings]=useState<ProfilePrivacySettings|null>(null)
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const savingLock=useRef(false)
  const load=useCallback(async()=>{
    if(!isCurrent()||savingLock.current)return
    setLoading(true);setError('')
    try{
      const response=await profileApi.privacy()
      if(isCurrent())setSettings(normalizeNativePrivacy(response.privacy))
    }catch(cause){if(isCurrent())setError(getUserFacingErrorMessage(cause,'隐私设置暂时无法加载'))}
    finally{if(isCurrent())setLoading(false)}
  },[isCurrent])
  useEffect(()=>{void load()},[load])
  const save=async(updates:Partial<ProfilePrivacySettings>)=>{
    if(!settings||loading||savingLock.current||!isCurrent())return
    savingLock.current=true;setSaving(true);setError('')
    try{
      const response=await profileApi.updatePrivacy(updates)
      if(isCurrent())setSettings(normalizeNativePrivacy(response.privacy))
    }catch(cause){if(isCurrent())setError(getUserFacingErrorMessage(cause,'未能保存更改，请重试'))}
    finally{savingLock.current=false;if(isCurrent())setSaving(false)}
  }
  const row=(key:ProfilePrivacyKey)=><View key={key} style={[styles.row,{borderBottomColor:theme.colors.border}]}>
    <Text style={[styles.label,{color:theme.colors.text}]}>{labels[key]}</Text>
    <Switch accessibilityLabel={labels[key]} value={settings![key]} disabled={saving||loading} onValueChange={value=>void save({[key]:value})}/>
  </View>
  function windows(kind:'profilePostWindow'|'profileCheckInMessageWindow'){
    const options=kind==='profilePostWindow'?POST_WINDOWS:CHECKIN_WINDOWS
    return <View style={styles.windowSection}>
      <Text style={[styles.sectionLabel,{color:theme.colors.textMuted}]}>{kind==='profilePostWindow'?'作品可见时间':'挂号留言可见范围'}</Text>
      <View style={styles.options}>{options.map(option=><Pressable key={option} accessibilityRole="radio" accessibilityState={{selected:settings?.[kind]===option,disabled:saving||loading}} disabled={saving||loading} onPress={()=>void save(kind==='profilePostWindow'?{profilePostWindow:option}:{profileCheckInMessageWindow:option as typeof CHECKIN_WINDOWS[number]})} style={[styles.option,{borderColor:settings?.[kind]===option?theme.colors.accent:theme.colors.border}]}>
        <Text style={{color:settings?.[kind]===option?theme.colors.accent:theme.colors.text}}>{windowLabels[option]}</Text>
      </Pressable>)}</View>
    </View>
  }
  return <Screen><View style={[styles.root,{backgroundColor:theme.colors.background}]}>
    <View style={[styles.header,{borderBottomColor:theme.colors.border}]}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={()=>router.back()} style={styles.headerButton}><Text style={[styles.backGlyph,{color:theme.colors.text}]}>‹</Text></Pressable>
      <Text accessibilityRole="header" style={[styles.headerTitle,{color:theme.colors.text}]}>隐私设置</Text>
      <View style={styles.headerButton}>{saving?<ActivityIndicator size="small" color={theme.colors.accent}/>:null}</View>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {loading&&!settings?<ActivityIndicator color={theme.colors.accent}/>:null}
      {error?<Pressable accessibilityRole="button" onPress={()=>void load()} disabled={saving} style={styles.errorRow}><Text style={{color:theme.colors.danger,flex:1}}>{error}</Text><Text style={{color:theme.colors.accent}}>重试</Text></Pressable>:null}
      {settings?<><Text style={[styles.sectionLabel,{color:theme.colors.textMuted}]}>个人主页可见范围</Text>
        {row('showPosts')}{windows('profilePostWindow')}
        {row('showCheckInMessages')}{windows('profileCheckInMessageWindow')}
        {row('showCheckInHistory')}{row('showComments')}{row('showSalon')}{row('showBadgeHistory')}{row('showRatings')}{row('showConcertHistory')}{row('showActivityHistory')}
        <Text style={[styles.sectionLabel,{color:theme.colors.textMuted,marginTop:12}]}>社交隐私</Text>
        {row('hideSocialConnections')}
      </>:null}
    </ScrollView>
  </View></Screen>
}
const styles=StyleSheet.create({
 root:{flex:1},header:{height:52,flexDirection:'row',alignItems:'center',borderBottomWidth:StyleSheet.hairlineWidth,paddingHorizontal:12},
 headerButton:{width:44,height:44,alignItems:'center',justifyContent:'center'},backGlyph:{fontSize:32,lineHeight:34},
 headerTitle:{flex:1,textAlign:'center',fontSize:16,fontWeight:'700'},content:{paddingHorizontal:18,paddingTop:16,paddingBottom:30},
 sectionLabel:{fontSize:12,fontWeight:'600',marginBottom:6},label:{fontSize:14,fontWeight:'600'},
 row:{minHeight:49,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:StyleSheet.hairlineWidth},
 windowSection:{paddingVertical:10},options:{flexDirection:'row',flexWrap:'wrap',gap:7},
 option:{minHeight:36,borderWidth:StyleSheet.hairlineWidth,borderRadius:5,paddingHorizontal:10,alignItems:'center',justifyContent:'center'},
 errorRow:{flexDirection:'row',gap:8,paddingVertical:12,alignItems:'center'}
})
