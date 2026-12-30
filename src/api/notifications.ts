import { apiClient } from '@/src/api/client'
import type { NotificationsResponse } from '@/src/types/notification'
export type NativeNotificationScope='inbox'|'follow'|'like'|'reply'
const nativeOnly=(scope:NativeNotificationScope|undefined)=>scope==='inbox'||scope==='follow'
function scopeParam(scope?:NativeNotificationScope){return scope?(nativeOnly(scope)?'nativeScope='+scope:'category='+scope):''}
export const notificationsApi = {
  list: async (page=1,pageSize=20,scope?:NativeNotificationScope)=>{const query=scopeParam(scope);const result=await apiClient.get<NotificationsResponse>(`/api/notifications?page=${page}&pageSize=${pageSize}${query?'&'+query:''}`,{authenticated:true});if(nativeOnly(scope)&&result.nativeScope!==scope)throw Error('当前通知分区暂不可用，请稍后重试');return result},
  unreadCount: async(scope?:NativeNotificationScope)=>{if(scope==='like'||scope==='reply'){const data=await notificationsApi.list(1,1,scope);return{count:data.unreadCount}}const query=scopeParam(scope);const result=await apiClient.get<{count:number;nativeScope?:string}>('/api/notifications/unread-count'+(query?'?'+query:''),{authenticated:true});if(nativeOnly(scope)&&result.nativeScope!==scope)throw Error('当前通知分区暂不可用');return result},
  markRead: (id: string, source: 'personal' | 'system') => apiClient.post(`/api/notifications/${encodeURIComponent(id)}/read`, { source }, { authenticated: true }),
  markAllRead: async(scope?:NativeNotificationScope)=>{const query=scopeParam(scope);const result=await apiClient.post<{ok:boolean;nativeScope?:string;unreadCount?:number}>((nativeOnly(scope)?'/api/notifications/native-scope/read-all?scope='+scope:'/api/notifications/read-all'+(query?'?'+query:'')),undefined,{authenticated:true});if(nativeOnly(scope)&&result.nativeScope!==scope)throw Error('通知分区已读暂不可用');return result},
}
