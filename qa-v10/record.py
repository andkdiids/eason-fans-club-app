import pathlib,sys,subprocess,time,re,xml.etree.ElementTree as ET, json, os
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
records=[]
width=int(os.environ["QA_WIDTH"])
mode="no" if width==360 else "yes"
assert width in (360,390)
adb("shell","cmd","uimode","night",mode)
for n in [int(os.environ["QA_COUNT"])]:
        name=f"{width}-{n}"
        # Start each independent scenario from a fresh app process. This avoids
        # accessibility idle starvation after the previous GIF/receipt session.
        adb("shell","am","force-stop","fans.ecfc.app.anywhereqa")
        adb("shell","am","start","-n","fans.ecfc.app.anywhereqa/.MainActivity")
        time.sleep(15)
        capture(name+"-before")
        root=dump(name+"-before")
        remote=f"/data/local/tmp/v10qa-{name}.mp4"
        proc=subprocess.Popen(ADB+["shell","screenrecord","--time-limit","90",remote],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            time.sleep(1)
            suffix="angel-gift-draw"+(f"-{n}" if n!=1 else "")
            initial=draw_bounds(root,suffix)
            adb("shell","input","swipe","6","650","6","515","450")
            time.sleep(.8)
            capture(name+"-scroll-up")
            up=draw_bounds(dump(name+"-scroll-up"),suffix)
            adb("shell","input","swipe","6","515","6","585","450")
            time.sleep(.8)
            capture(name+"-scroll-down")
            root=dump(name+"-scroll-down")
            before=draw_bounds(root,suffix)
            assert up[1]<initial[1]-15 and before[1]>up[1]+10,"vertical scrolling did not move the list in both directions"
            assert tap_by(root,suffix=suffix), "draw button not found"
            if n!=1:wait_tap("\u786e\u8ba4\u62bd\u53d6",name+"-confirmation")
            time.sleep(7)
            capture(name+"-reveal")
            if n!=1:
                wait_tap("\u5168\u90e8\u63ed\u6653",name+"-reveal-all")
                wait_tap("\u67e5\u770b\u6267\u836f\u7ed3\u679c",name+"-view-result")
            time.sleep(2)
            capture(name+"-receipt")
            wait_tap("\u8fd4\u56de\u5531\u7247\u67dc",name+"-return")
            time.sleep(2)
            capture(name+"-returned")
            # The five-draw button must remain at the pre-draw user's scroll offset.
            after_root=dump(name+"-returned")
            after=draw_bounds(after_root,suffix)
            assert abs(after[1]-before[1])<=5,"draw changed vertical scroll offset: "+str((before,after))
            assert tap_by(after_root,suffix="angel-gift-draw-5"),"returned controls missing"
            time.sleep(2)
            capture(name+"-unlocked-immediate")
            confirm=dump(name+"-unlocked-confirmation")
            assert any(a.attrib.get("enabled")=="true" and "\u786e\u8ba4\u62bd\u53d6" in [a.attrib.get("text"),a.attrib.get("content-desc")] for a in confirm.iter("node")), "draw controls not unlocked"
            capture(name+"-unlocked")
            adb("shell","input","keyevent","4")
            records.append({"width":width,"count":n,"receiptAndClose":True,"unlockedConfirmation":True,"scrollUpDown":True,"before":before,"after":after,"verticalOffsetDelta":after[1]-before[1]})
        finally:
            # Limit to own adb screenrecord process; no global kill or production data.
            try:proc.wait(timeout=97)
            except subprocess.TimeoutExpired:proc.terminate()
            adb("pull",remote,str(dest/(name+".mp4")),check=True,timeout=60)
            assert (dest/(name+".mp4")).stat().st_size>10000, "screen recording missing"
        (dest/"results.json").write_text(json.dumps(records,indent=2))
