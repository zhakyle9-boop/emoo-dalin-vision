import { assetUrl } from '../assets'
import type { PrelabelSample, InspectionRun, VideoSample } from './types'
import { toCoco } from './catalog'
import { regionColor } from './style-marks'

function download(blob:Blob, name:string) {
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url
  a.download=name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),15000)
}

export function exportRun(sample:PrelabelSample,run:InspectionRun) {
  const coco=toCoco()
  const image=coco.images.find(i=>i.case_id===sample.id)!
  const annotations=coco.annotations.filter(a=>a.image_id===image.id)
  const used=new Set(annotations.map(a=>a.category_id))
  const value={
    mode:'本机预标注演示',run,image,
    checkpoints:sample.checkpoints?.map(p=>({...p,markedRegions:sample.regions.filter(r=>r.point===p.name).length})),
    categories:coco.categories.filter(c=>used.has(c.id)),annotations,
  }
  download(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),sample.id+'-本次检测结果.json')
}

const family='"PingFang SC","Microsoft YaHei",system-ui,sans-serif'

function wrapText(ctx:CanvasRenderingContext2D, input:string, width:number) {
  const lines:string[]=[]
  let line=''
  for(const ch of input) {
    if(line && ctx.measureText(line+ch).width>width) {lines.push(line);line=ch}
    else line+=ch
  }
  if(line)lines.push(line)
  return lines
}

/** Compose a portable reading sheet. COCO always refers to the source image, excluding margins and legend. */
export async function exportSheet(sample:PrelabelSample, scene:string) {
  const img=new Image()
  img.src=assetUrl(sample.path)
  await img.decode()
  const width=1600,pad=54,body=width-2*pad
  const scale=Math.min(body/sample.width,960/sample.height)
  const iw=sample.width*scale,ih=sample.height*scale
  const x0=(width-iw)/2,y0=140
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('浏览器未提供图像画布')
  canvas.width=width
  ctx.font='23px '+family
  const notes=sample.regions.map(r=>wrapText(ctx,r.note,body-94))
  ctx.font='18px '+family
  const sources=[
    ...wrapText(ctx,[sample.annotationOrigin,sample.author,sample.source,sample.license].join(' · '),body),
    ...wrapText(ctx,sample.sourceUrl+(sample.license==='CC BY 4.0'?'   ·   https://creativecommons.org/licenses/by/4.0/':''),body),
  ]
  const starts=sample.regions.map((_,i)=>56+Math.max(1,notes[i].length)*33)
  canvas.height=Math.ceil(y0+ih+58+starts.reduce((a,b)=>a+b,0)+sources.length*28+(sample.regions.length?52:100))
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,width,canvas.height)
  ctx.fillStyle='#674394'
  ctx.font='600 22px '+family
  ctx.fillText('EMOO AI   /   '+scene,pad,42)
  ctx.fillStyle='#211e28'
  ctx.font='650 38px '+family
  ctx.fillText(sample.title,pad,94,body)
  ctx.font='19px '+family
  ctx.fillStyle='#62586b'
  ctx.fillText((sample.mediaKind==='generated'?'AI 生成场景':'公开实拍')+'   ·   '+sample.originalId+'   ·   '+sample.width+' × '+sample.height+' px',pad,123,body)
  ctx.fillStyle='#211e25'
  ctx.fillRect(pad,y0,body,ih)
  ctx.drawImage(img,x0,y0,iw,ih)
  const badges:{x:number;y:number}[]=[]
  const badgeW=38,badgeH=26
  sample.regions.forEach((r,i)=>{
    const color=regionColor(sample,r.label)
    const x=x0+r.x*iw,y=y0+r.y*ih,w=r.w*iw,h=r.h*ih
    ctx.strokeStyle='#1b1522'
    ctx.lineWidth=5
    ctx.strokeRect(x,y,w,h)
    ctx.strokeStyle=color
    ctx.lineWidth=2.7
    ctx.strokeRect(x,y,w,h)
    const candidates=[[x,y-badgeH-2],[x+w-badgeW,y+h+2],[x+w+2,y],[x-badgeW-2,y+h-badgeH],[x+w-badgeW,y-badgeH-2]]
      .map(([cx,cy])=>({x:Math.max(pad,Math.min(width-pad-badgeW,cx)),y:Math.max(y0,Math.min(y0+ih-badgeH,cy))}))
    const overlaps=(b:{x:number;y:number})=>badges.some(o=>Math.abs(b.x-o.x)<badgeW+3 && Math.abs(b.y-o.y)<badgeH+2)
    const badge=candidates.find(b=>!overlaps(b))??candidates[0]
    badges.push(badge)
    ctx.fillStyle=color
    ctx.fillRect(badge.x,badge.y,badgeW,badgeH)
    ctx.fillStyle='#25202b'
    ctx.font='bold 18px monospace'
    ctx.fillText(String(i+1).padStart(2,'0'),badge.x+8,badge.y+19)
  })
  let y=y0+ih+38
  if(sample.regions.length===0) {
    ctx.fillStyle='#43354d'
    ctx.font='600 24px '+family
    ctx.fillText('本图未标外观异常',pad,y)
    y+=36
  }
  sample.regions.forEach((r,i)=>{
    ctx.fillStyle='#5b3786'
    ctx.font='bold 22px monospace'
    ctx.fillText(String(i+1).padStart(2,'0'),pad,y+16)
    ctx.fillStyle='#282330'
    ctx.font='600 25px '+family
    ctx.fillText(r.point?r.point+'  /  '+r.label:r.label,pad+60,y+16,body-60)
    ctx.fillStyle='#554c5e'
    ctx.font='23px '+family
    notes[i].forEach((ln,j)=>ctx.fillText(ln,pad+60,y+49+j*33))
    y+=starts[i]
  })
  ctx.fillStyle='#62586c'
  ctx.font='18px '+family
  sources.forEach((ln,i)=>ctx.fillText(ln,pad,y+18+i*28))
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('图片导出失败')),'image/png'))
  download(blob,sample.id+'-预标注.png')
}

export function exportVideoFrame(sample:VideoSample, frame:number, fps:number, width:number, height:number,
  boxes:ReadonlyArray<{id:number;x:number;y:number;w:number;h:number}>) {
  const value = {
    case_id:sample.id, title:sample.title, media_kind:sample.kind,
    provenance:sample.annotationOrigin, source:sample.sourceUrl||sample.source,
    ...(sample.kind==='local'?{video_filename:sample.originalId,annotation_filename:sample.annotationFile,video_sha256:sample.videoSha256}:{}),
    frame_index_zero_based:frame, sample_rate_hz:fps, clip_time_seconds:frame/fps,
    source_time_seconds:(sample.startSeconds??0)+frame/fps,
    coordinate_system:{width,height,format:'xywh pixels',origin:'top-left'},
    observations:boxes.map(b=>({track_id:b.id,label:sample.regions[b.id-1].label,
      checkpoint:sample.regions[b.id-1].point,bbox:[b.x,b.y,b.w,b.h]})),
  }
  download(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),sample.id+'-frame-'+(frame+1)+'.json')
}
