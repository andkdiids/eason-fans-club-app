import {AngelGiftScreen} from '@/src/components/AngelGiftScreen'
import {angelGiftApi} from '@/src/api/angel-gift'
import {apiClient} from '@/src/api/client'
import {parseShelf} from '@/src/lib/angel-cd'
import images from './qa-assets.json'
const rarities=['white','blue','purple','gold','gold']
const prizes=images.map((image,i)=>({id:'p'+i,badgeId:'qa-b'+i,title:'QA medal '+(i+1),type:'BADGE',image,rarity:rarities[i],sleeve:{rarity:rarities[i]},owned:i===0,audioAvailable:false}))
const options=[{id:'qa-c0',title:'Isolated QA',status:'ACTIVE',remainingDraws:500,availability:'AVAILABLE',drawCost:7}]
let actual=0
const status=(id='qa-c0')=>({moduleName:'\u5929\u4f7f\u7684\u793c\u7269',moduleSubtitle:'',isAuthenticated:true,user:{balance:20000-7*actual,todayCount:actual,totalCount:actual},campaignOptions:options,campaign:{...options[0],id,dailyDrawLimit:500,totalDrawLimit:null,prizePoolValid:true,cdShelf:parseShelf({cdShelf:{prizes},cdCabinet:prizes}),collection:{visibleBadges:prizes.map(p=>({id:p.badgeId,name:p.title,imageUrl:p.image,rarity:'COMMON',isOwned:p.owned,isHidden:false,obtainedAt:null})),visibleOwnedCount:1,visibleTotalCount:5}},history:[],historyHasMore:false})
angelGiftApi.status=async id=>status(id) as never
angelGiftApi.draw=async ({campaignId,drawCount})=>{
 if(campaignId!=='qa-c0')throw Error('Fixture campaign mismatch')
 const start=actual
 const draws=Array.from({length:drawCount||1},(_,i)=>{const p=prizes[(start+i)%5];return {id:'qa-draw-'+(++actual),drawAt:new Date().toISOString(),drawCost:7,balanceAfter:20000-actual*7,isDuplicate:false,prizeName:p.title,prizeType:'BADGE',animationRarity:p.rarity,isHiddenBadge:p.id==='p4',isNewBadge:true,campaignId,campaignTitle:'Isolated QA',badge:{id:p.badgeId,imageUrl:p.image,name:p.title}}})
 return {draws,draw:draws[0],page:status(campaignId)} as never
}
angelGiftApi.committed=async()=>null
apiClient.getAccessToken=()=> 'isolated-fixture'
apiClient.get=async()=>{throw Error('No external API operation allowed in QA')}
apiClient.post=async()=>{throw Error('No external API operation allowed in QA')}
export default AngelGiftScreen
