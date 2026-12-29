import { ClipOp, FillType, ImageFormat, Skia, type SkImage } from '@shopify/react-native-skia'
import { FRAME_CANVAS_SIZE, EDITOR_FRAME_PLACEMENT, parseFrameDocument, type FrameDocument } from './frame-document'
import { layerDisplaySize } from './frame-workspace-geometry'

/** Same V1 export geometry as Web. No preview avatar, checkerboard, or handles. */
export function renderFramePng(doc:FrameDocument,assets:ReadonlyMap<string,SkImage>,outputSize=1024){
  if(![128,256,512,1024,2048].includes(outputSize)||!parseFrameDocument(doc))throw Error('INVALID_FRAME_DOCUMENT')
  const surface=Skia.Surface.MakeOffscreen(outputSize,outputSize)
  if(!surface)throw Error('FRAME_SURFACE_UNAVAILABLE')
  let result:SkImage|null=null
  try{
    const canvas=surface.getCanvas()
    canvas.clear(Skia.Color('#00000000'))
    const ratio=outputSize/FRAME_CANVAS_SIZE,center=FRAME_CANVAS_SIZE/2
    const radius=FRAME_CANVAS_SIZE*EDITOR_FRAME_PLACEMENT.avatarScale/2
    canvas.scale(ratio,ratio)
    for(const layer of doc.layers){
      if(!layer.visible)continue
      const image=assets.get(layer.assetId)
      if(!image||image.width()<=0||image.height()<=0)throw Error('FRAME_ASSET_MISSING')
      const paint=Skia.Paint();let mask:ReturnType<typeof Skia.Path.Make>|null=null
      canvas.save()
      try{
        if(layer.kind==='BODY'&&doc.mode==='AUTO_CROP'&&doc.cropEnabled){
          mask=Skia.Path.Make()
          mask.setFillType(FillType.EvenOdd)
          mask.addCircle(center,center,Math.min(center,radius+doc.ringThickness))
          mask.addCircle(center,center,radius)
          canvas.clipPath(mask,ClipOp.Intersect,true)
        }
        const size=layerDisplaySize(layer,{width:image.width(),height:image.height()},doc.mode)
        paint.setAlphaf(layer.opacity)
        paint.setAntiAlias(true)
        canvas.translate(layer.x,layer.y)
        canvas.rotate(layer.rotation,0,0)
        canvas.drawImageRect(image,Skia.XYWHRect(0,0,image.width(),image.height()),Skia.XYWHRect(-size.width/2,-size.height/2,size.width,size.height),paint)
      }finally{canvas.restore();mask?.dispose();paint.dispose()}
    }
    surface.flush();result=surface.makeImageSnapshot()
    const bytes=result.encodeToBytes(ImageFormat.PNG)
    if(!bytes?.length)throw Error('FRAME_EXPORT_FAILED')
    return bytes
  }finally{result?.dispose();surface.dispose()}
}
export function decodeFrameImage(bytes:Uint8Array){
  if(!bytes.length||bytes.length>2*1024*1024)throw Error('FRAME_ASSET_SIZE')
  const data=Skia.Data.fromBytes(bytes)
  try{const image=Skia.Image.MakeImageFromEncoded(data);if(!image)throw Error('FRAME_ASSET_INVALID')
    if(image.width()<1||image.height()<1||image.width()*image.height()>40_000_000){image.dispose();throw Error('FRAME_ASSET_SIZE')}
    return image
  }finally{data.dispose()}
}