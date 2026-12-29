import os, json, pathlib, shutil, subprocess, base64
root=pathlib.Path.cwd()
assert os.environ.get("GITHUB_ACTIONS")=="true"
assert os.environ.get("GITHUB_REF_NAME")=="qa/native-voice-integrated-20261229"
assert os.environ.get("EXPO_PUBLIC_API_BASE_URL")=="http://127.0.0.1:9"
assert json.loads((root/"app.json").read_text())["expo"]["android"]["package"]=="fans.ecfc.app"
shutil.move(root/"app",root.parent/"voice-qa-original-app")
(root/"app").mkdir()
(root/"app.json").write_text(json.dumps({"expo":{"name":"ECFC Voice isolated QA","slug":"ecfc-voice-isolated-qa","scheme":"voiceqa","android":{"package":"fans.ecfc.app.voiceqa","versionCode":1},"version":"1.0.0","orientation":"portrait","userInterfaceStyle":"automatic","plugins":["expo-router","expo-secure-store",["expo-audio",{"microphonePermission":"QA microphone","recordAudioAndroid":True,"enableBackgroundRecording":False}]]}}))
(root/"app/_layout.tsx").write_text("""import {GestureHandlerRootView} from 'react-native-gesture-handler'
import {Stack} from 'expo-router'
import {ThemePreferenceProvider} from '@/src/theme'
export default function Root(){return <GestureHandlerRootView style={{flex:1}}><ThemePreferenceProvider><Stack screenOptions={{headerShown:false}}/></ThemePreferenceProvider></GestureHandlerRootView>}
""")
shutil.copy(root/"qa-voice/fixture.tsx",root/"app/index.tsx")
# Offline SYNTHESIZED speech only: never claim human or physical-device acceptance.
samples={}
for lang,phrase in [("cmn","今天是语音测试。请确认声音清晰，速度自然，最后一个字完整。"),("yue","今日係語音測試。請確認把聲清楚，速度自然，最後一個字完整。")]:
    raw=root/"app"/f"{lang}.wav"
    subprocess.run(["espeak-ng","-v",lang,"-s","155","-w",str(raw),phrase],check=True)
    for cap,seconds in [(15,14.4),(60,59.2)]:
        target=root/"app"/f"{lang}{cap}.m4a"
        subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-stream_loop","-1","-i",str(raw),"-t",str(seconds),"-ar","24000","-ac","1","-c:a","aac","-b:a","40k",str(target)],check=True)
        samples[f"{lang}{cap}"]=base64.b64encode(target.read_bytes()).decode("ascii")
    # Input files are disposable test-only generated fixtures.
(root/"app/samples.json").write_text(json.dumps(samples))
