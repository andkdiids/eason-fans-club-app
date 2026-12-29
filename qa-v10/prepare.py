"""Prepare isolated synthetic QA fixture in GitHub's disposable checkout only."""
import os, json, pathlib, shutil, zlib, struct, base64, math
root=pathlib.Path.cwd()
assert os.environ.get("GITHUB_ACTIONS")=="true"
assert os.environ.get("GITHUB_REF_NAME")=="qa/angel-v11-release-frame"
assert os.environ.get("EXPO_PUBLIC_API_BASE_URL")=="http://127.0.0.1:9"
assert json.loads((root/"app.json").read_text())["expo"]["android"]["package"]=="fans.ecfc.app"
# No real account, signed API, balance, or production endpoint. Only the fixture route.
shutil.move(root/"app",root.parent/"v10-original-app")
(root/"app").mkdir()
(root/"app.json").write_text(json.dumps({"expo":{"name":"ECFC V11 isolated QA","slug":"ecfc-v11-isolated-qa","scheme":"angelqa","android":{"package":"fans.ecfc.app.anywhereqa","versionCode":1},"version":"1.0.0","orientation":"portrait","userInterfaceStyle":"automatic","plugins":["expo-router"]}}))
(root/"src/auth/AuthProvider.tsx").write_text('export const useAuth=()=>({status:"authenticated",user:{id:"angel-isolated-qa"}})\n')
(root/"app/_layout.tsx").write_text("""import {GestureHandlerRootView} from 'react-native-gesture-handler'
import {Stack} from 'expo-router'
import {ThemePreferenceProvider} from '@/src/theme'
export default function Root(){return <GestureHandlerRootView style={{flex:1}}><ThemePreferenceProvider><Stack screenOptions={{headerShown:false,orientation:'all'}} /></ThemePreferenceProvider></GestureHandlerRootView>}
""")
def png(i):
    # Deliberately irregular, transparent, multi-colour QA art, not copied user material.
    n=256
    rows=[]
    for y in range(n):
        row=bytearray()
        for x in range(n):
            dx=(x-128)/110;dy=(y-128)/110;t=math.atan2(dy,dx);r=math.hypot(dx,dy)
            limit=.79+.10*math.cos((5+i)*t)+.06*math.sin(3*t)
            a=255 if r<limit else 0
            row.extend(((x*2+i*45)%256,(y*2+80*i)%256,(x+y+i*70)%256,a))
        rows.append(b"\0"+row)
    def chunk(t,d):return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
    return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",n,n,8,6,0,0,0))+chunk(b"IDAT",zlib.compress(b"".join(rows),9))+chunk(b"IEND",b"")
images=["data:image/png;base64,"+base64.b64encode(png(i)).decode("ascii") for i in range(5)]
# Same source already publicly served by the site; keep other art synthetic to avoid uploading private files.
def gif():
    n=128
    # Four real animation frames with transparent irregular edge and two colours.
    out=bytearray(b"GIF89a"+struct.pack("<HHBBB",n,n,0x81,0,0)+bytes([0,0,0,225,68,141,63,203,241,255,215,80]))
    out.extend(b"\x21\xff\x0bNETSCAPE2.0\x03\x01\x00\x00\x00")
    for f in range(4):
        out.extend(b"\x21\xf9\x04\x09\x08\x00\x00\x00")
        out.extend(b"\x2c"+struct.pack("<HHHHB",0,0,n,n,0)+b"\x02")
        codes=[]
        for y in range(n):
            for x in range(n):
                dx=(x-64)/54;dy=(y-64)/54;t=math.atan2(dy,dx);r=math.hypot(dx,dy)
                pixel=0 if r>.77+.18*math.cos(6*t) else 1+((x//20+y//18+f)%3)
                codes.extend((4,pixel))
        codes.append(5);bits=0;acc=0;data=bytearray()
        for code in codes:
            acc|=code<<bits;bits+=3
            while bits>=8:
                data.append(acc&255);acc>>=8;bits-=8
        if bits:data.append(acc&255)
        for i in range(0,len(data),255):
            block=data[i:i+255];out.extend(bytes([len(block)])+block)
        out.append(0)
    out.append(0x3b)
    return bytes(out)
images[4]="data:image/gif;base64,"+base64.b64encode(gif()).decode("ascii")

# Keep data URIs modest by compressing the test pattern. No production media alterations.
(root/"app/qa-assets.json").write_text(json.dumps(images))
shutil.copy(root/"qa-v10/fixture.tsx",root/"app/index.tsx")

# Diagnostic only in this disposable, synthetic package. Product interaction logic remains exact.
webstage=root/'src/components/angel-gift/WebStage.tsx'
source=webstage.read_text()
assert source.count('scrollEnabled={false}')==1
source=source.replace('scrollEnabled={false}','scrollEnabled={false} webviewDebuggingEnabled={true}')
needle='if (!trustedStageMessage(url) || data.length > 1024) return'
assert source.count(needle)==1
source=source.replace(needle, '''if(data.includes('"rack-pan"'))console.warn('ECFC_QA_RACK_NATIVE',JSON.stringify({origin:trustedStageMessage(url),ready:readyViewport===viewportRevision,full,waiting,paused,rackVisible,active,focused,data}));\n          '''+needle)
webstage.write_text(source)

# Logs in disposable synthetic fixture only; exact product source guard runs first.
def patch(path,a,b):
    p=root/path;s=p.read_text();assert s.count(a)==1,(path,a,s.count(a));p.write_text(s.replace(a,b))
patch('src/components/angel-gift/WebStage.tsx','const pan=parseRackPanEvent(event)','const pan=parseRackPanEvent(event);console.warn("ECFC_QA_PARSED",JSON.stringify(pan))')
patch('src/components/angel-gift/WebStageHost.tsx','const rackPan=useCallback((event:RackPanEvent)=>{','const rackPan=useCallback((event:RackPanEvent)=>{console.warn("ECFC_QA_HOST",JSON.stringify({event,active:activeRackPan.current,offset:scrollOffset.current}));')
patch('src/components/angel-gift/WebStageHost.tsx','if(pending&&props&&!props.waiting&&!props.draws?.length&&!props.paused)onRackDrag(pending.start,pending.translation)','console.warn("ECFC_QA_FRAME",JSON.stringify({pending,waiting:props?.waiting,paused:props?.paused,draws:props?.draws?.length}));if(pending&&props&&!props.waiting&&!props.draws?.length&&!props.paused)onRackDrag(pending.start,pending.translation)')
patch('src/components/AngelGiftScreen.tsx','const onRackDrag=useCallback((start:number,translation:number)=>{','const onRackDrag=useCallback((start:number,translation:number)=>{console.warn("ECFC_QA_LIST",JSON.stringify({start,translation,draw:drawLock.current,switching:switchLock.current,confirmation:drawConfirmationLock.current,phase:phaseRef.current,bounds:stageScrollBounds.current,ref:!!stageList.current}));')
patch('src/components/AngelGiftScreen.tsx','if(offset!==null)stageList.current?.scrollToOffset({offset,animated:false})','console.warn("ECFC_QA_SCROLL_CMD",JSON.stringify({offset}));if(offset!==null)stageList.current?.scrollToOffset({offset,animated:false})')
patch('src/components/AngelGiftScreen.tsx','const { contentOffset, layoutMeasurement } = event.nativeEvent','const { contentOffset, layoutMeasurement } = event.nativeEvent;console.warn("ECFC_QA_SCROLL_OBSERVED",JSON.stringify({y:contentOffset.y,height:layoutMeasurement.height}));')
