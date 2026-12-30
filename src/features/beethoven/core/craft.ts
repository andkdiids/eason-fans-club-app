import { EMPTY_CELL,type BeadPatternGrid } from './types'
export function completedBeads(pattern:BeadPatternGrid,completed:readonly number[]){return [...new Set(completed.filter(i=>Number.isInteger(i)&&i>=0&&i<pattern.cells.length&&pattern.cells[i]!==EMPTY_CELL))].sort((a,b)=>a-b)}
export function applyCraftCell(pattern:BeadPatternGrid,completed:readonly number[],index:number,mark:boolean,color:number|null){
 if(!Number.isInteger(index)||index<0||index>=pattern.cells.length||pattern.cells[index]===EMPTY_CELL||(color!==null&&pattern.cells[index]!==color))return completed
 const set=new Set(completedBeads(pattern,completed));if(set.has(index)===mark)return completed
 if(mark)set.add(index);else set.delete(index)
 return [...set].sort((a,b)=>a-b)
}
/** Only visual progress is altered. Never modify or save this display-only pattern. */
export function craftDisplay(pattern:BeadPatternGrid,completed:readonly number[],color:number|null):BeadPatternGrid{
 const marked=new Set(completedBeads(pattern,completed));if(!marked.size&&color===null)return pattern
 const palette=[...pattern.palette,{...pattern.palette[0],hex:'#E4E9EC'},{...pattern.palette[0],hex:'#F1F2F3'}]
 return {...pattern,palette,cells:pattern.cells.map((value,i)=>value===EMPTY_CELL?value:marked.has(i)?palette.length-2:color!==null&&value!==color?palette.length-1:value)}
}
