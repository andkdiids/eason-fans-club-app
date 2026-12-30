import { calculateMaterialList, splitIntoBoards } from './grid'
import type { BeadPatternGrid } from './types'
// qrcode is the same existing lockfile dependency used by react-native-qrcode-svg.
// Core only (no DOM or image renderer).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- shared locked QR core has no TypeScript declaration
const qrCore=require('qrcode/lib/core/qrcode') as {create(value:string,options:{errorCorrectionLevel:string}):{modules:{size:number;data:Uint8Array}}}
const WIDTH=595,HEIGHT=842
const n=(x:number)=>x.toFixed(2)
const hexText=(value:string)=>Array.from(value).slice(0,150).map(c=>{const code=c.codePointAt(0)||32;return (code>0xffff?63:code).toString(16).padStart(4,'0')}).join('')
function text(value:string,x:number,y:number,size=11){const ascii=/^[ -~]+$/.test(value),encoded=ascii?Array.from(value).slice(0,150).map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join(''):hexText(value);return "0.10 0.13 0.16 rg BT /"+(ascii?"F2":"F1")+" "+size+" Tf "+n(x)+" "+n(y)+" Td <"+encoded+"> Tj ET"}
function rgb(hex:string){const v=/^#[0-9a-f]{6}$/i.test(hex)?parseInt(hex.slice(1),16):0;return [v>>16&255,v>>8&255,v&255].map(c=>(c/255).toFixed(4)).join(' ')+' rg'}
export function publicStudioUrl(id:string){if(!/^[A-Za-z0-9_-]{1,191}$/.test(id))throw Error('作品标识无效');return 'https://www.ecfc.fans/studio/project/'+encodeURIComponent(id)}
export function studioQr(url:string){const u=new URL(url);if(u.origin!=='https://www.ecfc.fans'||!/^\/studio\/project\/[A-Za-z0-9_-]{1,191}$/.test(u.pathname)||u.search||u.hash)throw Error('仅可生成正式公开作品二维码');return qrCore.create(url,{errorCorrectionLevel:'M'}).modules}
function qrCommands(url:string,x:number,y:number,width:number){const {size,data}=studioQr(url),step=width/(size+8),lines=[`1 1 1 rg ${x} ${y} ${width} ${width} re f`,'0 0 0 rg'];for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(data[row*size+col])lines.push(`${n(x+(col+4)*step)} ${n(y+width-(row+5)*step)} ${n(step)} ${n(step)} re f`);return lines}
function grid(pattern:BeadPatternGrid,cells:number[],width:number,height:number,x:number,top:number,maxW:number,maxH:number,codes:boolean){const step=Math.min(maxW/width,maxH/height),lines:string[]=[];for(let row=0;row<height;row++)for(let col=0;col<width;col++){const index=cells[row*width+col],color=pattern.palette[index],left=x+col*step,bottom=top-(row+1)*step;lines.push(color?rgb(color.hex):'0.96 0.96 0.96 rg',`${n(left)} ${n(bottom)} ${n(step)} ${n(step)} re f`);if(color&&codes&&step>=11){const v=parseInt(color.hex.slice(1),16),light=(0.299*(v>>16&255)+0.587*(v>>8&255)+0.114*(v&255))>140;lines.push(text(color.code,left+step*.12,bottom+step*.35,Math.min(8,step*.42,step*.78/Math.max(1,color.code.length*.55))).replace('0.10 0.13 0.16 rg',light?'0 0 0 rg':'1 1 1 rg'))}}lines.push('0.45 0.48 0.52 RG 0.35 w');for(let c=0;c<=width;c++)lines.push(`${n(x+c*step)} ${n(top-height*step)} m ${n(x+c*step)} ${n(top)} l S`);for(let r=0;r<=height;r++)lines.push(`${n(x)} ${n(top-r*step)} m ${n(x+width*step)} ${n(top-r*step)} l S`);return {lines,step}}
function serialize(pages:string[]){
 const objects:string[]=[];const add=(body:string)=>{objects.push(body);return objects.length}
 const pagesId=add(''),descendant=add('<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /DW 1000 >>'),font=add(`<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [${descendant} 0 R] >>`),latin=add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
 const ids=pages.map(content=>{const stream=add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /F1 ${font} 0 R /F2 ${latin} 0 R >> >> /Contents ${stream} 0 R >>`)})
 objects[pagesId-1]=`<< /Type /Pages /Kids [${ids.map(i=>i+' 0 R').join(' ')}] /Count ${ids.length} >>`
 const catalog=add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)
 let out='%PDF-1.4\n',offsets=[0]
 for(let index=0;index<objects.length;index++){offsets.push(out.length);out+=(index+1)+' 0 obj\n'+objects[index]+'\nendobj\n'}
 const xref=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${offsets.length} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
 return new TextEncoder().encode(out)
}
export function createStudioPdf(pattern:BeadPatternGrid,title:string,projectUrl?:string){
 const m=calculateMaterialList(pattern),cover=[text('私家E院 · 贝多芬与我',42,795,20),text(title.slice(0,34)||'未命名图纸',42,755,21),text(`尺寸 ${pattern.width} × ${pattern.height} · ${m.boardCount}块拼豆板 · ${m.totalBeads}颗 · ${m.colorCount}色`,42,718,12),...grid(pattern,pattern.cells,pattern.width,pattern.height,42,675,510,450,false).lines]
 if(projectUrl)cover.push(...qrCommands(projectUrl,430,42,110),text('扫码查看公开作品',42,100,12))
 const pages=[cover.join('\n')]
 for(let start=0;start<m.materials.length;start+=24){const lines=[text('材料清单',42,795,19),text('色号 / 名称 / 数量',42,760,12)];m.materials.slice(start,start+24).forEach((material,i)=>{const y=724-i*28;lines.push(rgb(material.hex),`42 ${y-2} 18 18 re f`,text(material.code,72,y,11),text(material.name.slice(0,18),155,y,11),text(`${material.quantity} 颗 / ${material.packs} 包`,390,y,11))});pages.push(lines.join('\n'))}
 for(const board of splitIntoBoards(pattern)){const x=48,top=733,g=grid(pattern,board.cells,board.width,board.height,x,top,495,645,true),lines=[text(`第 ${board.index} 块拼豆板`,42,795,18),text(`X ${board.xStart+1}–${board.xEnd}   Y ${board.yStart+1}–${board.yEnd}`,42,765,11),...g.lines];for(let c=0;c<board.width;c++)if(c%5===0||c===board.width-1)lines.push(text(String(board.xStart+c+1),x+c*g.step+2,top+7,8));for(let r=0;r<board.height;r++)if(r%5===0||r===board.height-1)lines.push(text(String(board.yStart+r+1),x-27,top-(r+.7)*g.step,8));pages.push(lines.join('\n'))}
 return serialize(pages)
}
