import pathlib,sys,subprocess,time,re,xml.etree.ElementTree as ET, json
dest=pathlib.Path(sys.argv[1]);dest.mkdir(parents=True,exist_ok=True)
ADB=["adb","-s","emulator-5580"]
def adb(*args, timeout=35, check=True):
    return subprocess.run(ADB+list(args),check=check,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout).stdout
def capture(name):
    (dest/(name+".png")).write_bytes(adb("exec-out","screencap","-p"))
def dump(name):
    for attempt in range(3):
        adb("shell","rm","-f","/data/local/tmp/v10qa.xml")
        out=adb("shell","uiautomator","dump","/data/local/tmp/v10qa.xml",timeout=30,check=False)
        (dest/(name+"-dump.log")).write_bytes(out)
        try:
            raw=adb("shell","cat","/data/local/tmp/v10qa.xml")
            (dest/(name+".xml")).write_bytes(raw)
            return ET.fromstring(raw)
        except (ET.ParseError,subprocess.SubprocessError):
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
def wait_tap(text,name,tries=5):
    for i in range(tries):
        try:
            root=dump(f"{name}-{i}")
            if tap_by(root,text=text):return
        except (ET.ParseError,subprocess.SubprocessError,RuntimeError):pass
        time.sleep(2)
    capture(name+"-missing")
    raise RuntimeError("missing accessible button "+text)
records=[]
for width,mode in [(360,"no"),(390,"yes")]:
    if width!=360: adb("shell","wm","size",f"{width}x800")
    adb("shell","wm","density","160")
    adb("shell","cmd","uimode","night",mode)
    adb("shell","am","force-stop","fans.ecfc.app.anywhereqa")
    adb("shell","am","start","-n","fans.ecfc.app.anywhereqa/.MainActivity")
    time.sleep(25)
    capture(f"{width}-idle")
    for n in [1,5,10]:
        name=f"{width}-{n}"
        # Native buttons have an observed stable initial geometry; do not treat a
        # non-idle accessibility tree as an animation failure. Save the screenshot.
        capture(name+"-before")
        try: root=dump(name+"-before")
        except RuntimeError: root=None
        remote=f"/data/local/tmp/v10qa-{name}.mp4"
        proc=subprocess.Popen(ADB+["shell","screenrecord","--time-limit","90",remote],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            time.sleep(1)
            if root is None:
                if width!=360 or n!=1:
                    raise RuntimeError("UI hierarchy unavailable beyond observed initial screen")
                # Only the exact initial 360x800 state was previously visually verified.
                adb("shell","input","tap","65","576")
            else:
                assert tap_by(root,suffix="angel-gift-draw"+(f"-{n}" if n!=1 else "")), "draw button not found"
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
            root=dump(name+"-returned")
            assert any(a.attrib.get("resource-id","").endswith("angel-gift-draw") and a.attrib.get("enabled")=="true" for a in root.iter("node")), "no unlocked draw after receipt"
            records.append({"width":width,"count":n,"receiptAndClose":True})
        finally:
            # Limit to own adb screenrecord process; no global kill or production data.
            try:proc.wait(timeout=97)
            except subprocess.TimeoutExpired:proc.terminate()
            adb("pull",remote,str(dest/(name+".mp4")),check=True,timeout=60)
            assert (dest/(name+".mp4")).stat().st_size>10000, "screen recording missing"
        (dest/"results.json").write_text(json.dumps(records,indent=2))
