import pathlib,sys,subprocess,time,re,xml.etree.ElementTree as ET, json, os
from PIL import Image
import input_probe
dest=pathlib.Path(sys.argv[1]);dest.mkdir(parents=True,exist_ok=True)
ADB=["adb","-s","emulator-5580"]
def adb(*args, timeout=35, check=True):
    return subprocess.run(ADB+list(args),check=check,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout).stdout
def capture(name):
    (dest/(name+".png")).write_bytes(adb("exec-out","screencap","-p"))
def dump(name):
    for attempt in range(3):
        try:
            adb("shell","rm","-f","/data/local/tmp/v10qa.xml",timeout=8)
            out=adb("shell","uiautomator","dump","--compressed","/data/local/tmp/v10qa.xml",timeout=12,check=False)
            (dest/(name+"-dump.log")).write_bytes(out)
            raw=adb("shell","cat","/data/local/tmp/v10qa.xml",timeout=8)
            (dest/(name+".xml")).write_bytes(raw)
            return ET.fromstring(raw)
        except (ET.ParseError,subprocess.SubprocessError) as e:
            (dest/(name+"-dump-error.txt")).write_text(str(e))
            time.sleep(1)
    capture(name+"-dump-failed")
    raise RuntimeError("UI hierarchy unavailable: "+name)
def tap_by(root, suffix=None, text=None):
    for n in root.iter("node"):
        a=n.attrib
        if a.get("enabled")!="true":continue
        if suffix and a.get("resource-id","").split("/")[-1]!=suffix:continue
        if text and text not in [a.get("text"),a.get("content-desc")]:continue
        b=[int(v) for v in re.findall(r"\d+",a["bounds"])]
        if len(b)!=4 or b[2]<=b[0] or b[3]<=b[1]:continue
        adb("shell","input","tap",str((b[0]+b[2])//2),str((b[1]+b[3])//2));return True
    return False
def draw_bounds(root,suffix):
    for node in root.iter("node"):
        a=node.attrib
        if a.get("resource-id","").split("/")[-1]==suffix:
            b=[int(v) for v in re.findall(r"\d+",a["bounds"])]
            if len(b)==4 and b[3]>b[1]:return b
    raise RuntimeError("draw control missing: "+suffix)

def visual_return_offset(before_path, after_path, bounds, limit=80, require_stationary=True):
    # UiAutomator waits for a completely idle accessibility tree. A visible
    # WebView may stay animated; use three real native button pixel templates
    # instead, based on the pre-draw accessibility bounds (never fixed coords).
    with Image.open(before_path) as image: before=image.convert('RGB')
    with Image.open(after_path) as image: after=image.convert('RGB')
    assert before.size==after.size, 'screenshot viewport differs'
    a,b=before.load(),after.load()
    width,height=before.size
    points=[]
    for x1,y1,x2,y2 in bounds:
        assert 0<=x1<x2<=width and 0<=y1<y2<=height, 'unsafe button bounds'
        assert x2-x1>=40 and y2-y1>=30, 'button template too small'
        points.extend((x,y,a[x,y]) for y in range(y1+6,y2-6,2) for x in range(x1+6,x2-6,2))
    candidates=[]
    min_delta=max(-limit,-min(p[1] for p in points))
    max_delta=min(limit,height-1-max(p[1] for p in points))
    for delta in range(min_delta,max_delta+1):
        total=0
        for x,y,rgb in points:
            current=b[x,y+delta]
            total+=sum(abs(v-w) for v,w in zip(rgb,current))
        candidates.append((total/(len(points)*3),delta))
    candidates.sort()
    best,delta=candidates[0]
    second=candidates[1][0]
    assert best<=3 and second-best>=5, f'button template ambiguous: {candidates[:5]}'
    if require_stationary: assert abs(delta)<=5, f'draw changed vertical scroll offset: {delta}'
    return delta,best,second

def wait_visual_offset(name,before,bounds,limit,accept,attempts=10):
    # A software-rendered emulator can report native onScroll before the next
    # compositor frame is available to screencap. Wait for actual pixels only;
    # never treat a native event or a failed/ambiguous template as a visual pass.
    samples=[]
    last=None
    for i in range(attempts):
        capture(f"{name}-sample-{i}")
        screenshot=dest/(f"{name}-sample-{i}.png")
        try:
            delta,best,second=visual_return_offset(before,screenshot,bounds,limit=limit,require_stationary=False)
            last=(delta,best,second)
            samples.append({"attempt":i,"delta":delta,"mae":best,"nextBest":second})
            if accept(delta):
                (dest/(name+".png")).write_bytes(screenshot.read_bytes())
                (dest/(name+"-convergence.json")).write_text(json.dumps(samples,indent=2))
                return last
        except AssertionError as error:
            samples.append({"attempt":i,"error":str(error)})
        time.sleep(1)
    (dest/(name+"-convergence.json")).write_text(json.dumps(samples,indent=2))
    raise AssertionError(f"{name} visual pixels never reached expected offset: {last}")

def wait_tap(text,name,tries=5):
    for i in range(tries):
        try:
            root=dump(f"{name}-{i}")
            if any(a.attrib.get("enabled")=="true" and text in [a.attrib.get("text"),a.attrib.get("content-desc")] for a in root.iter("node")):
                capture(name+"-found")
                if tap_by(root,text=text):return
        except (ET.ParseError,subprocess.SubprocessError,RuntimeError):pass
        time.sleep(2)
    capture(name+"-missing")
    raise RuntimeError("missing accessible button "+text)
width=390
height=int(os.environ["QA_HEIGHT"])
adb('shell','cmd','uimode','night','yes')
adb('shell','am','force-stop','fans.ecfc.app.anywhereqa')
adb('shell','am','start','-n','fans.ecfc.app.anywhereqa/.MainActivity')
time.sleep(15)
root=dump('initial')
rack=draw_bounds(root,'angel-gift-rack-anchor')
buttons=[draw_bounds(root,k) for k in ['angel-gift-draw','angel-gift-draw-5','angel-gift-draw-10']]
assert rack[2]-rack[0]>200 and rack[3]-rack[1]>150
capture('initial')
try: (dest/'actual-dom-initial.json').write_text(json.dumps(input_probe.start()))
except Exception as e: (dest/'actual-dom-probe-error.txt').write_text(str(e))
remote='/data/local/tmp/v11-gesture.mp4'
proc=subprocess.Popen(ADB+['shell','screenrecord','--time-limit','90',remote],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
result={}
try:
    visual_y=(rack[1]+rack[3])//2
    mid_x=(rack[0]+rack[2])//2
    adb('shell','input','swipe',str(rack[2]-55),str(visual_y),str(rack[0]+55),str(visual_y),'450')
    time.sleep(.7)
    capture('horizontal')
    result['horizontalPageDelta']=visual_return_offset(dest/'initial.png',dest/'horizontal.png',buttons,limit=60)[0]
    with Image.open(dest/'initial.png') as a, Image.open(dest/'horizontal.png') as b:
        a,b=a.convert('RGB'),b.convert('RGB')
        points=[(x,y) for x in range(rack[0]+45,rack[2]-45,3) for y in range(rack[1]+35,rack[3]-55,3)]
        result['horizontalRackPixelMAE']=sum(sum(abs(c-d) for c,d in zip(a.getpixel(p),b.getpixel(p))) for p in points)/(3*len(points))
    capture('before-vertical')
    adb('shell','input','swipe',str(mid_x),str(visual_y),str(mid_x),str(visual_y-120),'420')
    # Previous software runner showed native y=120 after the first screenshot.
    # No additional input is issued while waiting for the visible 120px travel.
    try:
        delta,mae,second=wait_visual_offset('after-vertical',dest/'before-vertical.png',buttons,160,lambda d: abs(d+120)<=5)
    finally:
        try: input_probe.save(dest)
        except Exception as e: (dest/'actual-dom-probe-error.txt').write_text(str(e))
        (dest/'native-gesture-log.txt').write_bytes(adb('logcat','-d','-s','ReactNativeJS:V','chromium:V',timeout=15,check=False))
    result['verticalOnRackPageDelta']=delta
    result['verticalTemplateMAE']=mae
    result['verticalNextBestMAE']=second
    # If direct gesture did not move, explicitly record it. Do not declare
    # that gesture passed merely because the separate edge scroll works.
    if delta>=-15:
        adb('shell','input','swipe','6','650','6','515','450')
        time.sleep(.5)
        capture('edge-scroll-control')
    result['rackDirectVerticalPassed']=delta < -15
    result['horizontalPassed']=abs(result['horizontalPageDelta'])<=5 and result['horizontalRackPixelMAE']>4
    (dest/'gesture-results.json').write_text(json.dumps(result,indent=2))
    assert result['horizontalPassed'], 'horizontal rack gesture failed'
    assert result['rackDirectVerticalPassed'], 'vertical swipe beginning on rack did not scroll native list'
    # Keep the actual rack partly clipped at the native list top. When one
    # swipe did not get there, continue the same direct gesture on visible art.
    if height==720 and rack[1]+delta>=82:
        cy=max(110,(rack[1]+rack[3])//2+delta)
        adb('shell','input','swipe',str(mid_x),str(cy),str(mid_x),str(cy-45),'220')
        time.sleep(.3)
        capture('partial-before-draw')
        # Match against the first stable screenshot of native buttons.
        delta,mae,second=visual_return_offset(dest/'before-vertical.png',dest/'partial-before-draw.png',buttons,limit=175,require_stationary=False)
    else:
        capture('partial-before-draw')
    if height==720: assert rack[1]+delta<82 and rack[3]+delta>112, f'rack not partly clipped: {rack}, {delta}'
    moved=[[x1,y1+delta,x2,y2+delta] for x1,y1,x2,y2 in buttons]
    result['viewportHeight']=height
    result['partialRackTop']=rack[1]+delta
    result['partialBeforeDrawOffset']=delta
    x1,y1,x2,y2=moved[0]
    adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2))
    time.sleep(.25);capture('draw-transition')
    time.sleep(.8);capture('draw-orbit')
    time.sleep(6);capture('draw-reveal')
    wait_tap('\u8fd4\u56de\u5531\u7247\u67dc','return')
    offset,best,second=wait_visual_offset('returned',dest/'partial-before-draw.png',moved,60,lambda d: abs(d)<=5)
    result['postDrawOffsetDelta']=offset
    result['postDrawTemplateMAE']=best
    x1,y1,x2,y2=moved[1]
    adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2+offset))
    time.sleep(2);capture('unlocked-confirmation')
    ui=dump('unlocked-confirmation')
    result['returnedControlsUnlocked']=any(a.attrib.get('enabled')=='true' and '\u786e\u8ba4\u62bd\u53d6' in [a.attrib.get('text'),a.attrib.get('content-desc')] for a in ui.iter('node'))
    (dest/'gesture-results.json').write_text(json.dumps(result,indent=2))
    assert result['returnedControlsUnlocked'], 'returned controls did not reopen confirmation'
finally:
    try:proc.wait(timeout=97)
    except subprocess.TimeoutExpired:proc.terminate()
    adb('pull',remote,str(dest/'v11-gesture.mp4'),timeout=60)
