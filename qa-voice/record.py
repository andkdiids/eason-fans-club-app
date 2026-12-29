import pathlib, subprocess, time, re, json, wave, hashlib, math, array, xml.etree.ElementTree as ET
root=pathlib.Path(__import__('sys').argv[1]);root.mkdir(parents=True,exist_ok=True)
serial="emulator-5580";pkg="fans.ecfc.app.voiceqa"
def adb(*a,timeout=25):return subprocess.check_output(["adb","-s",serial,*a],timeout=timeout)
def snapshot(name):
    (root/(name+".png")).write_bytes(adb("exec-out","screencap","-p"))
def xml():
    adb("shell","uiautomator","dump","/sdcard/voiceqa-ui.xml")
    return ET.fromstring(adb("exec-out","cat","/sdcard/voiceqa-ui.xml"))
def find(s,tries=10):
    for _ in range(tries):
        try:
            doc=xml()
            for n in doc.iter("node"):
                if s in [n.attrib.get("text"),n.attrib.get("content-desc"),n.attrib.get("resource-id")]:return n
        except (subprocess.SubprocessError,ET.ParseError):pass
        time.sleep(2)
    raise RuntimeError("QA element not found: "+s)
def tap(s):
    n=find(s);bounds=[int(x) for x in re.findall(r"\d+",n.attrib["bounds"])]
    adb("shell","input","tap",str((bounds[0]+bounds[2])//2),str((bounds[1]+bounds[3])//2))
def pull(name):
    data=adb("exec-out","run-as",pkg,"cat","files/"+name,timeout=40)
    if not data or data.startswith(b"cat:"):raise RuntimeError("QA_EXPORT_MISSING:"+name)
    (root/name).write_bytes(data)
    return data
find("QA_DSP_PASS",tries=45);snapshot("dsp-pass-collapsed")
report=json.loads(pull("dsp-result.json"))
assert report["sourceLimitRejected"] and report["pathRejected"] and report["count"]==28
groups={}
for row in report["rows"]:
    key,effect=row["key"],row["effect"]
    name=key+"-"+effect+".wav"; data=pull(name)
    with wave.open(str(root/name),"rb") as f:
        assert f.getnchannels()==1 and f.getsampwidth()==2 and f.getframerate()==24000
        frames=f.getnframes();pcm=array.array("h",f.readframes(frames))
    assert abs(frames*1000/24000-row["durationMs"])<=2
    assert max(abs(x) for x in pcm)<=30810 and max(abs(x) for x in pcm)>10
    assert math.sqrt(sum(x*x for x in pcm)/len(pcm))>3
    groups.setdefault(key,set()).add(hashlib.sha256(data).hexdigest())
assert len(groups)==4 and all(len(v)==7 for v in groups.values())
for key in groups:pull(key+"-original.m4a")
# Actual recorder component tests with synthetic input; no real account, no public post.
tap("變色龍 ▾");snapshot("effect-grid")
tap("阿怪");find("QA_DRAFT_alien");snapshot("alien-preview")
tap("試聽");time.sleep(1.5);snapshot("preview-playing")
# Original must recover from the same source after a transformed preview.
tap("原聲");find("QA_DRAFT_original");snapshot("original-restored")
# Close only the effect panel, not the original recording.
tap("變色龍 ▲");snapshot("collapsed-after-preview")
tap("QA_EMPTY");find("QA_DRAFT_none");tap("開始錄音")
tap("com.android.permissioncontroller:id/permission_deny_button");find("QA_DRAFT_none");snapshot("microphone-denied")
(root/"verification.json").write_text(json.dumps({"nativeDsp":True,"outputs":28,"actualWavDecode":True,"sourceLimit":True,"cachePathFence":True,"distinctEffects":True,"realRecorderEffectSelection":True,"restoredOriginal":True,"offlineSynthesizedSpeech":True,"microphonePermissionDenied":True,"physicalMicrophoneAndHumanSpeechAcceptance":"PENDING_OWNER_ACCEPTANCE"},indent=2))
