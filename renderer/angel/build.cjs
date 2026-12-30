// Source snapshots: EasonFansClub e412589122011642d0e6e218a56b1418c5ad8989.
// Build on the host. No remote scripts, site navigation, cookies or auth in the renderer.
const fs = require('node:fs')
const path = require('node:path')
const read = (f) => fs.readFileSync(path.join(path.resolve('renderer/angel'), f), 'utf8').replace(/\r/g, '')
const stage = read('AngelGiftCdStage.tsx.source').split('\n')
const part = (start, end) => stage.slice(start - 1, end).join('\n')
const css = read('angelGiftCd.module.css.source').replace(/:global\(([^)]+)\)/g, '$1')
if (!part(533, 533).includes('function AngelGiftCdStage') || !part(430, 430).includes('function batchStyle'))
  throw Error('Review production component boundaries after a source update')
const source = [
  part(4, 4),
  read('angel-gift-cd.ts.source'),
  // The local document has no public/ route. Resolve reviewed stencils at build time.
  read('badge-museum-foil-registry.ts.source').replace(/'\/badge-foil\/([a-z-]+\.png)'/g, (_, name) => {
    const png = fs.readFileSync(path.join(path.resolve('renderer/angel'), 'badge-foil', name))
    return JSON.stringify('data:image/png;base64,' + png.toString('base64'))
  }),
  part(12, 91),
  part(255, 315),
  part(355, 429).replace(
    '{!emptyDisc?<div className={css.disc} data-printed={Boolean(browsing) || undefined}>{browsing ? <CdDiscInk prize={browsing.prize} cabinet={browsing.cabinet} backingOnly={showDiscTexture} printSource={browsing.printSource} showFoil={showDiscFoil} /> : null}<DiscHub />{browsing ? <span className={css.discEtching} /> : null}</div>:null}{inspection}</div>',
    '{!emptyDisc&&browsing?<div className={css.disc} data-printed><CdDiscInk prize={browsing.prize} cabinet={browsing.cabinet} backingOnly={showDiscTexture} printSource={browsing.printSource} showFoil={showDiscFoil}/><DiscHub/><span className={css.discEtching}/></div>:null}{inspection}</div>'
  ),
  read('receipt.tsx.source'),
  read('draw-optics.ts.source').replace('__DRAW_DISC_OPTICS__', 'data:image/webp;base64,' + fs.readFileSync(path.resolve('renderer/angel/draw-disc-optics.webp')).toString('base64')),

  fs.readFileSync(path.resolve('src/lib/angel-rack-orbit.ts'),'utf8'),
  'function writeStyle(style,name,value){if(style&&style.getPropertyValue(name)!==value)style.setProperty(name,value)}',
  part(430)
    .replace('function AngelGiftCdStage({ title', 'function AngelGiftCdStage({ initialCursor = 0, onCursor, empty, scrolling = false, full = false, drawSpinStartedAt = 0, title')
    .replace('const [index, setIndex] = useState(0)', 'const [index, setIndex] = useState(initialCursor); useEffect(() => onCursor?.(index), [index, onCursor])')
    .replace('const indexRef = useRef(0)', 'const indexRef = useRef(initialCursor)')
    .replace('const position = useRef(0)', 'const position = useRef(initialCursor)')
    .replace('const goal = useRef(0)', 'const goal = useRef(initialCursor)')
    // Keep the same card range in waiting and committed views so promotion
    // does not change the ring's number or remount its prize artwork.
    .replace('const count=key?Math.min(16,ordered.length):radius*2+1', 'const revealRange=Boolean(key)||waiting; const count=revealRange?Math.min(16,ordered.length):radius*2+1')
    .replace('const rangeStart = key?', 'const rangeStart = revealRange?')
    .replace('ordered.slice(rangeStart,key?', 'ordered.slice(rangeStart,revealRange?')
    .replace('const poseKey=[x,y,z,pitch,yaw,roll,layer,separation].join(\":\")','const brightness=Math.round(Math.max(.64,1-lightDepth*.105)*100)/100; const opacity=Math.round(clamp(1-lightDepth*.075)*(1-separation*.48)*100)/100; const poseKey=[x,y,z,pitch,yaw,roll].map(v=>v.toFixed(2)).concat(String(Math.round(layer)),String(opacity),String(brightness),lightSign.toFixed(2),lightDepth.toFixed(2)).join(\":\")')
    .replace('node.style.setProperty(\'--case-opacity\', String(clamp(1 - lightDepth * .075) * (1 - separation * .48)))', 'writeStyle(node.style,\'--case-opacity\',String(opacity))')
    .replace('node.style.setProperty(\'--case-brightness\', String(Math.max(.64, 1 - lightDepth * .105)))', 'writeStyle(node.style,\'--case-brightness\',String(brightness))')
    .replace('node.style.setProperty(\'--shadow-width\', String(1 + Math.abs(Math.sin(yaw * Math.PI / 180)) * .28))', 'writeStyle(node.style,\'--shadow-width\',(1+Math.abs(Math.sin(yaw*Math.PI/180))*.28).toFixed(3))')
    .replace('if (visible && !resultReady && !paused && (!reduced || active)) frame', 'if (visible && !resultReady && !paused && (!scrolling || active || pendingOrbit) && (!reduced || active)) frame')
    .replace('const canvas = useRef<HTMLCanvasElement>(null)', 'const canvas = useRef<HTMLCanvasElement>(null); const drawOpticsCanvas = useRef<HTMLCanvasElement>(null)')
    .replace('<div className={css.chamber} ref={camera}>', '<div className={css.rackPaint}><div className={css.chamber} ref={camera}>')
    .replace('<div className={css.lens} ref={lens} />', '</div><div className={css.lens} ref={lens} /><canvas className={css.drawDiscPlane} ref={drawOpticsCanvas} aria-hidden="true" />')
    .replace("a?.setProperty('--award', String(shown))", "paintDrawOptics(drawOpticsCanvas.current, jewel.current, active, hinge, lift, Math.max(0, seconds - timing.open) * 228 * theme.spin, 1 - shown * .80); a?.setProperty('--award', String(shown))")
    .replace('detailStill={i === index', 'emptyDisc={empty===prize.id} detailStill={i === index')
    .replace(/(cam|styles|j|a|transportStyle)\?\.setProperty\(/g,(_, name)=>'writeStyle('+name+',')
    .replace('surface.width = Math.ceil(element.clientWidth * dpr)','const pixelWidth=Math.ceil(surface.clientWidth*dpr); if(surface.width!==pixelWidth)surface.width=pixelWidth')
    .replace('surface.height = Math.ceil(element.clientHeight * dpr)','const pixelHeight=Math.ceil(surface.clientHeight*dpr); if(surface.height!==pixelHeight)surface.height=pixelHeight')
    .replace('observer.observe(element)\n    return () => observer.disconnect()','observer.observe(element)\n    observer.observe(surface)\n    return () => observer.disconnect()'),
  read('surface.jsx.source').replace('/* portal */',read('award.tsx.source')),
].join('\n')
const js = require('esbuild').buildSync({
  stdin: { contents: source, loader: 'tsx', resolveDir: process.cwd() },
  bundle: true,
  write: false,
  jsx: 'automatic',
  target: 'chrome100',
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  legalComments: 'inline',
}).outputFiles[0].text
const html =
  "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://media.ecfc.fans https://ecfc.fans data:; base-uri 'none'; form-action 'none'\"><style>*{box-sizing:border-box}body{margin:0;overflow:hidden}button{font:inherit;padding:0;color:inherit}" +
  // A local WebView is narrower than the phone. Web vw lengths refer to the full viewport.
  read('receipt.css.source') + css.replace(/(\d+(?:\.\d+)?)vw\b/g, 'calc($1 * var(--phone-vw, 1vw))') +
  read('viewport.css.source') + '</style><div id="root"></div><script>' +
  js.replace(/<\/script/gi, '<\\/script') +
  '</script>'
fs.writeFileSync(
  path.join(path.resolve('renderer/angel'), 'stage.generated.ts'),
  '// Generated by node renderer/angel/build.cjs\nexport const stageHTML=' + JSON.stringify(html) + '\n',
)
