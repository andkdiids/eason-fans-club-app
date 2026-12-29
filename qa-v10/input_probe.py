import json, subprocess, sys, urllib.request, time, pathlib, re
import websocket
ADB=['adb','-s','emulator-5580']
def adb(*args):return subprocess.check_output(ADB+list(args),timeout=12).decode().strip()
def get_ws():
    pid=adb('shell','pidof','fans.ecfc.app.anywhereqa').split()[0]
    adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid)
    for attempt in range(8):
        try:
            pages=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list',timeout=4))
            page=next(p for p in pages if p.get('type')=='page' and 'angel-render.invalid' in p.get('url',''))
            return websocket.create_connection(page['webSocketDebuggerUrl'],timeout=6,suppress_origin=True)
        except (OSError,StopIteration,ValueError):time.sleep(1)
    raise RuntimeError('isolated stage WebView CDP not available')
def evaluate(expr):
    ws=get_ws()
    try:
        ws.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':expr,'returnByValue':True}}))
        while True:
            r=json.loads(ws.recv())
            if r.get('id')==1:
                if 'exceptionDetails' in r.get('result',{}):raise RuntimeError('QA CDP eval failed')
                return r['result']['result'].get('value')
    finally:ws.close()
def start():
    return evaluate('''(()=>{window.__qaRackInput=[];for(const kind of ['pointerdown','pointermove','pointerup','pointercancel','touchstart','touchmove','touchend','touchcancel'])window.addEventListener(kind,e=>{const p=e.touches?.[0]||e.changedTouches?.[0]||e;if(window.__qaRackInput.length<240)window.__qaRackInput.push({kind,target:e.target?.className?.baseVal||String(e.target?.className||'').slice(0,90),x:p.screenX,y:p.screenY,cx:p.clientX,cy:p.clientY,primary:e.isPrimary,button:e.button,full:document.documentElement.dataset.full,track:e.target instanceof Element?!!e.target.closest('.rackPaint,.navigation'):false})},true);return {ready:true,full:document.documentElement.dataset.full,viewport:[innerWidth,innerHeight],rack:document.querySelector('.rackPaint')?.getBoundingClientRect().toJSON()}})()''')
def save(dest):
    values=evaluate('window.__qaRackInput||[]')
    (dest/'actual-dom-input.json').write_text(json.dumps(values,indent=2))
