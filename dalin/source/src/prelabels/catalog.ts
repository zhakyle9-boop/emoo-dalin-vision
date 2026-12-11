import frame from './frame.json'
import assemblyWeld from './assembly-weld.json'
import assemblyHandling from './assembly-handling.json'
import assemblyFinish from './assembly-finish.json'
import assemblyControl from './assembly-control.json'
import type { PrelabelSample } from './types'

export interface PhotoGroup {
  id: string
  title: string
  media: 'photo'|'generated'
  samples: PrelabelSample[]
}

const assembly:PrelabelSample[] = [...assemblyWeld, ...assemblyHandling, ...assemblyFinish, ...assemblyControl]
  .map(s=>({...s, mediaKind:'generated'}))
export const groups: PhotoGroup[] = [
  {id:'assembly', media:'generated', title:'整架外观检测', samples:assembly},
  {id:'frame', media:'photo', title:'裸车架工位实拍', samples:frame.map(s=>({...s, mediaKind:'photo'}))},
]
export const stationNames:Record<string,string> = {
  'assembly-weld':'焊后整架 01', 'assembly-handling':'转序整架 02',
  'assembly-finish':'涂后整架 03', 'assembly-control':'焊后整架 04',
}
type ShotGuide = { process: string; view: string }
export const shotGuides: Record<string, ShotGuide> = {
  'assembly-weld': {process:'PQC 焊后', view:'下件后拍整架侧面，再近拍头管加强板接头与斜管支座。'},
  'assembly-handling': {process:'PQC 转序', view:'交接时拍整架侧面，补拍安装耳孔口及下斜主管外侧。'},
  'assembly-finish': {process:'OQC 涂后或包装前', view:'斜向观察漆面，取入头管加强板和下部托架外侧。'},
  'assembly-control': {process:'PQC 焊后', view:'沿同一侧向拍整架，补拍头管接头与下部横管接缝。'},
  'rgv-bare-frame': {process:'裸架装配 · 车库实拍', view:'沿车架纵向取入连接板和横撑，保留两侧主梁及减振器作位置参照。'},
  'frame-welding-bench': {process:'车架焊接 · 手工焊接现场', view:'先从工位外拍管路全貌，再观察斜管交接处和朝向镜头的开口端。'},
}
export function specimenName(s:PrelabelSample) {
  const group=groups.find(g=>g.samples.some(v=>v.id===s.id))!
  return stationNames[s.id] ?? group.title+' '+String(group.samples.findIndex(v=>v.id===s.id)+1).padStart(2,'0')
}
export const samples = groups.flatMap(group=>group.samples)

export function imageName(sample:PrelabelSample) {
  const ext=sample.path.split('.').pop() ?? 'jpg'
  return sample.id+'.'+ext
}

/** COCO coordinates are pixels in the unchanged source photograph. */
export function toCoco() {
  const labels=[...new Set(samples.flatMap(s=>s.regions.map(r=>r.label)))]
  const categories=labels.map((name,i)=>({id:i+1,name}))
  let idx=0
  return {
    info:{description:'EMOO 工业视觉 · 公开实拍与生成场景预标注',annotation_format:'COCO bbox [x, y, width, height] in original image pixels'},
    images:samples.map((s,i)=>({
      id:i+1,file_name:'originals/'+(s.mediaKind==='generated'?'workshop-ai/':'photos/')+imageName(s),width:s.width,height:s.height,
      case_id:s.id,checkpoints:s.checkpoints??[],media_kind:s.mediaKind??'photo',title:s.title,scene:groups.find(g=>g.samples.includes(s))!.title,original_id:s.originalId,
      source:s.source,source_url:s.sourceUrl,author:s.author,license:s.license,
      annotation_origin:s.annotationOrigin,visual_note:s.visualNote??'',
    })),
    categories,
    annotations:samples.flatMap((s,i)=>s.regions.map((r,k)=>{
      const bbox=[r.x*s.width,r.y*s.height,r.w*s.width,r.h*s.height].map(v=>+v.toFixed(3))
      return {id:++idx,image_id:i+1,category_id:labels.indexOf(r.label)+1,bbox,
        area:+(bbox[2]*bbox[3]).toFixed(3),iscrowd:0,region_number:k+1,checkpoint:r.point??null,note:r.note}
    })),
  }
}
