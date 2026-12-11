import type {PrelabelRegion, StreamBox, StreamClip, VideoSample} from './types'

export type LocalCase = {
  sample:VideoSample
  clip:StreamClip
  width:number
  height:number
  fps:number
  url:string
}
type LocalAnnotation = {
  title:string
  videoSha256?:string
  width:number
  height:number
  fps:number
  regions:PrelabelRegion[]
  clip:StreamClip
}

export const localCaseLimits = {duration:15, maxHz:60, maxDimension:16384, maxRegions:128, videoMiB:512, jsonMiB:16}
const mib = 1024*1024

function object(value:unknown, label:string):Record<string,unknown> {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw Error(label+' 必须是一个对象。')
  return value as Record<string,unknown>
}
function string(value:unknown, label:string, limit:number) {
  if (typeof value!=='string' || !value.trim() || value.trim().length>limit) throw Error(label+' 须为 1 至 '+limit+' 字的文字。')
  return value.trim()
}
function optionalString(value:unknown, label:string, limit:number) {
  return value===undefined || value==='' ? '' : string(value,label,limit)
}
function integer(value:unknown, label:string, min:number, max:number) {
  if (typeof value!=='number' || !Number.isSafeInteger(value) || value<min || value>max) throw Error(label+' 须为 '+min+' 至 '+max+' 的整数。')
  return value
}
function coordinate(value:unknown, label:string) {
  if (typeof value!=='number' || !Number.isFinite(value)) throw Error(label+' 须为有限的像素数值。')
  return value
}

export function parseLocalCaseAnnotation(text:string):LocalAnnotation {
  let raw:unknown
  try {raw=JSON.parse(text.replace(/^\uFEFF/,''))}
  catch {throw Error('标注文件不是有效 JSON，请检查引号、括号与逗号。')}
  const doc=object(raw,'标注根节点')
  const title=string(doc.title,'title',96)
  const digest=doc.videoSha256
  if(digest!==undefined && (typeof digest!=='string' || digest.length!==64 || !/^[a-f0-9]{64}$/i.test(digest))) {
    throw Error('videoSha256 需为录像文件的 64 位十六进制 SHA-256 摘要。')
  }
  const width=integer(doc.width,'width',1,localCaseLimits.maxDimension)
  const height=integer(doc.height,'height',1,localCaseLimits.maxDimension)
  const fps=integer(doc.fps,'fps（每秒标注帧数）',1,localCaseLimits.maxHz)
  const count=fps*localCaseLimits.duration
  if(!Array.isArray(doc.frames) || doc.frames.length!==count) throw Error('frames 需有 '+count+' 帧，对应 15 秒 × '+fps+' Hz。')
  if(doc.frameCount!==undefined && doc.frameCount!==count) throw Error('frameCount 与 frames 的帧数不一致。')
  if(!Array.isArray(doc.regions) || doc.regions.length>localCaseLimits.maxRegions) throw Error('regions 需为数组，最多 '+localCaseLimits.maxRegions+' 个目标。无目标时填写 []。')
  const regions:PrelabelRegion[]=[]
  const ids=new Set<number>()
  for(const [idx,value] of doc.regions.entries()){
    const r=object(value,'regions['+idx+']')
    const id=integer(r.id,'regions['+idx+'].id',1,doc.regions.length)
    if(ids.has(id))throw Error('regions 的 ID '+id+' 重复。请从 1 开始连续编号。')
    ids.add(id)
    regions[id-1]={label:string(r.label,'ID '+id+' 的 label',80),point:optionalString(r.point,'ID '+id+' 的 point',160),
      note:optionalString(r.note,'ID '+id+' 的 note',600),x:0,y:0,w:0,h:0}
  }
  const seen=new Set<number>()
  const frames=doc.frames.map((value,idx)=>{
    const where='第 '+(idx+1)+' 帧（frames['+idx+']）'
    const frame=object(value,where)
    if(frame.frame!==undefined && frame.frame!==idx)throw Error(where+' 的 frame 必须等于数组索引 '+idx+'。')
    if(!Array.isArray(frame.boxes))throw Error(where+' 缺少 boxes 数组。无目标时填写 []。')
    if(frame.boxes.length>regions.length)throw Error(where+' 的框多于目标总数，请检查重复或未登记的 ID。')
    const inFrame=new Set<number>()
    const boxes:StreamBox[]=frame.boxes.map((value,position)=>{
      const field=where+' 的第 '+(position+1)+' 个框'
      const box=object(value,field)
      const id=integer(box.id,field+' id',1,Math.max(1,regions.length))
      if(!ids.has(id))throw Error(field+' 的 ID '+id+' 未在 regions 登记。')
      if(inFrame.has(id))throw Error(where+' 重复出现 ID '+id+'。每帧同一 ID 只能出现一次。')
      inFrame.add(id)
      const x=coordinate(box.x,field+' x'), y=coordinate(box.y,field+' y')
      const w=coordinate(box.w,field+' w'), h=coordinate(box.h,field+' h')
      if(x<0 || y<0 || w<=0 || h<=0 || x+w>width || y+h>height) {
        throw Error(where+' 的 ID '+id+' 超出 '+width+' × '+height+' 边界，或框宽高小于等于零。')
      }
      if(!seen.has(id)){
        Object.assign(regions[id-1],{x:x/width,y:y/height,w:w/width,h:h/height})
        seen.add(id)
      }
      return {id,x,y,w,h}
    })
    return {boxes}
  })
  for(const id of ids)if(!seen.has(id))throw Error('ID '+id+' 已在 regions 登记，但没有任何帧包含该目标。')
  const cueList=doc.cues===undefined?[]:doc.cues
  if(!Array.isArray(cueList) || cueList.length>count)throw Error('cues 应为检查位置数组，数量不超过 '+count+'。')
  const cues=cueList.map((entry,idx)=>{
    const cue=object(entry,'cues['+idx+']')
    return {frame:integer(cue.frame,'cues['+idx+'].frame',0,count-1),label:string(cue.label,'cues['+idx+'].label',100)}
  })
  return {title,videoSha256:digest?.toLowerCase(),width,height,fps,regions,clip:{frames,cues}}
}

function decodeBounds(url:string, annotation:LocalAnnotation, signal:AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    const video=document.createElement('video')
    video.muted=true
    video.preload='auto'
    video.playsInline=true
    const tail=(annotation.clip.frames.length-.75)/annotation.fps
    let seekingTail=false, finished=false
    function done(error?:Error) {
      if(finished)return
      finished=true
      window.clearTimeout(timer)
      signal.removeEventListener('abort',abort)
      video.onloadeddata=null;video.onseeked=null;video.onerror=null
      video.removeAttribute('src')
      video.load()
      if(error)reject(error)
      else resolve()
    }
    function abort(){done(new DOMException('校验已取消。','AbortError'))}
    const timer=window.setTimeout(()=>done(Error('视频解码超时。请检查文件，或转为可播放的 H.264 MP4。')),25000)
    if(signal.aborted){abort();return}
    signal.addEventListener('abort',abort,{once:true})
    video.onerror=()=>done(Error('浏览器无法解码这个视频。请检查文件，或转为可播放的 H.264 MP4。'))
    video.onloadeddata=()=>{
      if(seekingTail)return
      const {duration,videoWidth:w,videoHeight:h}=video
      if(!w || !h){done(Error('文件没有可解码的视频画面。'));return}
      if(!Number.isFinite(duration) || Math.abs(duration-localCaseLimits.duration)>.05 || duration<=tail){
        done(Error('片段需为 15 秒并覆盖最后一个标注时刻。当前时长为 '+(Number.isFinite(duration)?duration.toFixed(3)+' 秒':'未知')+'。'));return
      }
      if(Math.abs((w/h)/(annotation.width/annotation.height)-1)>.0015){
        done(Error('视频 '+w+' × '+h+' 与标注 '+annotation.width+' × '+annotation.height+' 的宽高比不一致。'));return
      }
      seekingTail=true
      try{video.currentTime=tail}
      catch{done(Error('浏览器不能定位这个片段的末帧。请重新封装视频后重试。'))}
    }
    video.onseeked=()=>{
      if(!seekingTail)return
      if(video.readyState<2 || Math.abs(video.currentTime-tail)>.05)done(Error('未能解码最后一个标注时刻的画面。'))
      else done()
    }
    video.src=url
    video.load()
  })
}

export async function loadLocalCase(videoFile:File, annotationFile:File, signal:AbortSignal):Promise<LocalCase> {
  if(!videoFile.size || videoFile.size>localCaseLimits.videoMiB*mib)throw Error('请选择非空视频，大小不超过 512 MiB。')
  if(!annotationFile.size || annotationFile.size>localCaseLimits.jsonMiB*mib)throw Error('请选择非空标注 JSON，大小不超过 16 MiB。')
  if(signal.aborted)throw new DOMException('校验已取消。','AbortError')
  const annotation=parseLocalCaseAnnotation(await annotationFile.text())
  if(signal.aborted)throw new DOMException('校验已取消。','AbortError')
  if(annotation.videoSha256){
    if(!crypto.subtle)throw Error('浏览器未开放 SHA-256 校验。请用本机工作台、HTTPS 或离线 HTML 打开此案例。')
    const data=await videoFile.arrayBuffer()
    if(signal.aborted)throw new DOMException('校验已取消。','AbortError')
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
    if(signal.aborted)throw new DOMException('校验已取消。','AbortError')
    const actual=Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')
    if(actual!==annotation.videoSha256)throw Error('录像与标注的 SHA-256 摘要不匹配。请选择这份标注对应的原始视频。')
  }
  const url=URL.createObjectURL(videoFile)
  try{
    await decodeBounds(url,annotation,signal)
    if(signal.aborted)throw new DOMException('校验已取消。','AbortError')
    const {title,regions,width,height,fps,clip}=annotation
    const nonce=Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16).padStart(8,'0')).join('')
    const sample:VideoSample={
      id:'local-'+nonce,kind:'local',title,shortTitle:title,process:'本地工件',related:'',sourceTime:'00:00–00:15',
      path:'',width,height,source:'本地设备',sourceUrl:'',author:'本地导入',license:'由文件提供方管理',
      originalId:videoFile.name,annotationFile:annotationFile.name,videoSha256:annotation.videoSha256,
      annotationOrigin:'配套逐帧标注文件',mediaKind:'video',regions,remoteUrl:url,
    }
    return {sample,clip,width,height,fps,url}
  }catch(error){URL.revokeObjectURL(url);throw error}
}
