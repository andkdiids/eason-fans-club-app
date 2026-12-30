import { File,Paths } from 'expo-file-system'
import { randomUUID } from 'expo-crypto'
import { ImageFormat,Skia,PaintStyle,type SkImage } from '@shopify/react-native-skia'
import { studioQr } from './print-pdf'
import type { BeadPatternGrid } from './types'
import { calculateMaterialList } from './grid'
/** Render lossless original pattern semantics and color codes. No reference layer. */
export function exportPrintableImage(pattern:BeadPatternGrid,title:string,projectUrl?:string,cover?:SkImage|null){
 const width=Math.max(1400,pattern.width*24+96),cell=Math.floor((width-96)/pattern.width)
 const coverHeight=cover?Math.round(Math.min(1100,width-96,(width-96)*cover.height()/cover.width())):0
 const header=projectUrl?225:130,top=header+(coverHeight?coverHeight+28:0),height=top+pattern.height*cell+64
 if(width*height>30_000_000||height>14500)throw Error('图纸尺寸较大，请使用分板 PDF 导出')
 const surface=Skia.Surface.MakeOffscreen(width,height)
 if(!surface)throw Error('无法创建导出画布')
 const paint=Skia.Paint(),font=Skia.Font(undefined,14),small=Skia.Font(undefined,24),grid=Skia.Paint()
 let snapshot:SkImage|null=null
 try{
  const canvas=surface.getCanvas();canvas.clear(Skia.Color('#fff'))
  const draw=(s:string,x:number,y:number,f=small,color='#142839')=>{paint.setColor(Skia.Color(color));canvas.drawText(s,x,y,paint,f)}
    const drawHeading=(value:string,size:number,y:number)=>{const builder=Skia.ParagraphBuilder.Make({maxLines:1,ellipsis:'…'});try{builder.pushStyle({fontFamilies:['sans-serif'],fontSize:size,color:Skia.Color('#142839'),locale:'zh-CN'});builder.addText(value);builder.pop();const paragraph=builder.build();try{paragraph.layout(width-(projectUrl?260:96));paragraph.paint(canvas,48,y)}finally{paragraph.dispose()}}finally{if(typeof builder.dispose==='function')builder.dispose()}}
  drawHeading('私家E院 · 贝多芬与我',40,12);drawHeading(title.trim().slice(0,45)||'未命名图纸',29,62)
  const materials=calculateMaterialList(pattern);draw(`${pattern.width} × ${pattern.height}   /   ${materials.totalBeads} beads   /   ${materials.colorCount} colors`,48,126)
  if(projectUrl){const {size,data}=studioQr(projectUrl),step=Math.floor(150/(size+8)),x=width-48-(size+8)*step,y=24;paint.setColor(Skia.Color('#000'));for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(data[row*size+col])canvas.drawRect(Skia.XYWHRect(x+(col+4)*step,y+(row+4)*step,step,step),paint)}
  if(cover){const scale=Math.min((width-96)/cover.width(),coverHeight/cover.height()),cw=cover.width()*scale,ch=cover.height()*scale;paint.setColor(Skia.Color('#fff'));canvas.drawImageRect(cover,Skia.XYWHRect(0,0,cover.width(),cover.height()),Skia.XYWHRect((width-cw)/2,header,cw,ch),paint)}
  font.setSize(Math.max(8,Math.min(18,cell*.3)))
  for(let row=0;row<pattern.height;row++)for(let col=0;col<pattern.width;col++){
    const color=pattern.palette[pattern.cells[row*pattern.width+col]],x=48+col*cell,y=top+row*cell
    paint.setColor(Skia.Color(color?.hex||'#f4f5f6'));canvas.drawRect(Skia.XYWHRect(x,y,cell,cell),paint)
    if(color){const v=parseInt(color.hex.slice(1),16),light=(0.299*(v>>16&255)+0.587*(v>>8&255)+0.114*(v&255))>140;const label=color.code.slice(0,8),rect=font.measureText(label);if(rect.width<=cell-3)draw(label,x+(cell-rect.width)/2,y+cell*.62,font,light?'#19222a':'#fff')}
  }
  grid.setColor(Skia.Color('#657480'));grid.setStyle(PaintStyle.Stroke);grid.setStrokeWidth(1)
  for(let c=0;c<=pattern.width;c++)canvas.drawLine(48+c*cell,top,48+c*cell,top+pattern.height*cell,grid)
  for(let r=0;r<=pattern.height;r++)canvas.drawLine(48,top+r*cell,48+pattern.width*cell,top+r*cell,grid)
  surface.flush();snapshot=surface.makeImageSnapshot();const bytes=snapshot.encodeToBytes(cover?ImageFormat.PNG:ImageFormat.JPEG,96)
  const file=new File(Paths.cache,'beethoven-print-'+randomUUID()+(cover?'.png':'.jpg'));file.create({intermediates:true,overwrite:false});file.write(bytes)
  return {uri:file.uri,width,height}
 }finally{snapshot?.dispose();surface.dispose();for(const resource of [paint,grid,font,small])if(typeof resource.dispose==="function")resource.dispose()}
}
