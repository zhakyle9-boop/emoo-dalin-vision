import {useEffect, useMemo, useRef, useState} from 'react'
import {
  ArrowCounterClockwiseIcon, ArrowsInSimpleIcon, ArrowsOutSimpleIcon, EyeIcon,
  EyeSlashIcon, PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon,
} from '@phosphor-icons/react'
import {assetUrl} from '../assets'
import trackData from './stream-tracks.json'
import {exportVideoFrame} from './export'
import {regionColor} from './style-marks'
import type {VideoSample,StreamClip} from './types'
import './stream-player.css'

type View = {width:number; height:number; fps:number}
type Manifest = View & {frameCount:number; clips:Record<string,StreamClip>}
const manifest = trackData as Manifest
type State = 'ready'|'loading'|'playing'|'paused'|'ended'|'error'
type Track = {id:number; first:number; best:number; area:number}
function clock(time:number) {
  const whole = Math.floor(time)
  return String(Math.floor(whole/60)).padStart(2,'0') + ':' + String(whole%60).padStart(2,'0')
}
function tag(id:number) { return 'ID ' + String(id).padStart(2,'0') }

type PlayerProps = {sample:VideoSample; onComplete?:(startedAt:string)=>void}
type LocalInput = View & {clip:StreamClip;url:string}

function ClipPlayer({sample, clip, view, fileUrl, onComplete}:PlayerProps & {clip:StreamClip;view:View;fileUrl?:string}) {
  const {width,height,fps} = view
  const count = clip.frames.length, last = count - 1
  const initialStatus = '等待运行'
  const [state, setState] = useState<State>('ready')
  const [ready, setReady] = useState(false)
  const [started, setStarted] = useState(false)
  const [show, setShow] = useState(true)
  const [frame, setFrame] = useState(0)
  const [target, setTarget] = useState<number|null>(null)
  const [selected, setSelected] = useState<number|null>(null)
  const [full, setFull] = useState(false)
  const [fallbackFull, setFallbackFull] = useState(false)
  const [error, setError] = useState('')
  const stage = useRef<HTMLElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const active = useRef(false)
  const metadataMatches = useRef(false)
  const didStart = useRef(false)
  const completionSent = useRef(false)
  const startedAt = useRef('')
  const shown = useRef(0)
  const pending = useRef<number|null>(null)
  const resumeSeek = useRef(false)
  const scrub = useRef<{resume:boolean}|null>(null)
  const command = useRef(0)
  const fullButton = useRef<HTMLButtonElement>(null)
  const remote = sample.kind === 'official'
  const [localStream,setLocalStream] = useState(()=>remote && ['localhost','127.0.0.1','[::1]'].includes(window.location.hostname))
  const offset = localStream ? 0 : (sample.startSeconds ?? 0)
  const previewTime = localStream ? (sample.previewSeconds ?? 0) : offset
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete
  const source = localStream ? '/__dalin_media/'+sample.id+'.mp4'
    : fileUrl ?? sample.remoteUrl ?? assetUrl('/inspection/streams/' + sample.id + '.mp4')
  const [labelScale,setLabelScale] = useState(1)
  useEffect(()=>{
    const element=video.current
    if(!fileUrl || !element)return
    const sizeLabels=()=>{
      const scale=Math.min(element.clientWidth/width,element.clientHeight/height)
      if(scale>0)setLabelScale((stage.current!.clientWidth<=600 ? .34 : 1)/scale)
    }
    sizeLabels()
    const observer=new ResizeObserver(sizeLabels)
    observer.observe(element)
    return ()=>observer.disconnect()
  },[fileUrl,width,height])
  const table = useMemo(()=>{
    const byId = new Map<number,Track>(), cumulative:number[] = []
    clip.frames.forEach((f,index)=>{
      for (const b of f.boxes) {
        const row = byId.get(b.id), area = b.w*b.h
        if (!row) byId.set(b.id,{id:b.id,first:index,best:index,area})
        else if (area>row.area) { row.area=area; row.best=index }
      }
      cumulative.push(byId.size)
    })
    return {tracks:[...byId.values()].sort((a,b)=>a.id-b.id), cumulative}
  },[clip])

  const clamp = (n:number)=>Math.max(0,Math.min(last,n))
  function commit(n:number) {
    if (shown.current!==n) {shown.current=n;setFrame(n)}
  }
  function finish() {
    if (!active.current || !didStart.current || pending.current !== null || completionSent.current) return
    completionSent.current=true
    const v=video.current
    if(v){
      v.pause()
      if(remote&&v.currentTime>=offset+count/fps) v.currentTime=offset+(last+.25)/fps
    }
    commit(last);setTarget(null);resumeSeek.current=false;setState('ended')
    onCompleteRef.current?.(startedAt.current)
  }
  useEffect(()=>{
    const v=video.current
    if (!v) return
    active.current=true;metadataMatches.current=false
    const controller=new AbortController()
    let clipUrl: string | undefined
    // A local blob stays seekable on file:// and hosts that omit HTTP byte ranges.
    async function loadClip() {
      try {
        const res=await fetch(source,{signal:controller.signal})
        if(!res.ok) throw new Error('无法读取视频')
        const data=await res.blob()
        if(controller.signal.aborted)return
        clipUrl=URL.createObjectURL(new Blob([data],{type:'video/mp4'}))
        v!.src=clipUrl
      } catch {
        if(!controller.signal.aborted) v!.src=source
      }
    }
    if (remote && !navigator.onLine) failed('当前设备离线，请切换到缺陷视频演练。')
    else if (remote || fileUrl) v.src=source
    else void loadClip()
    const hasFrameCallbacks=typeof v.requestVideoFrameCallback==='function'
    let ticket=0
    const bounded=(n:number)=>Math.max(0,Math.min(last,n))
    if (hasFrameCallbacks) {
      const update:VideoFrameRequestCallback=(_now,meta)=>{
        if (!active.current) return
        const relative=meta.mediaTime-offset
        if (relative >= count/fps && !v.paused) finish()
        const index=bounded(Math.floor(relative*fps+.001))
        if (!v.seeking && pending.current===null &&
          (!v.paused || index===bounded(Math.floor((v.currentTime-offset)*fps + 1e-5)))) commit(index)
        ticket=v.requestVideoFrameCallback(update)
      }
      ticket=v.requestVideoFrameCallback(update)
    } else {
      const update=()=>{
        if (!active.current) return
        if (!v.paused && v.currentTime >= offset + count/fps) finish()
        if (!v.seeking && pending.current===null) commit(bounded(Math.floor((v.currentTime-offset)*fps + 1e-5)))
        ticket=requestAnimationFrame(update)
      }
      ticket=requestAnimationFrame(update)
    }
    return ()=>{
      active.current=false; command.current++; didStart.current=false; pending.current=null; scrub.current=null
      if (hasFrameCallbacks) v.cancelVideoFrameCallback(ticket)
      else cancelAnimationFrame(ticket)
      controller.abort();v.pause();v.removeAttribute('src');v.load()
      if(clipUrl) URL.revokeObjectURL(clipUrl)
    }
  },[source,last,fps,offset,remote,fileUrl])

  useEffect(()=>{
    if (ready || state!=='ready' || !remote) return
    const timer=window.setTimeout(()=>failed('厂方片源连接超时。可重试或切换到缺陷视频演练。'),90000)
    return ()=>window.clearTimeout(timer)
  },[ready,state,remote])

  useEffect(()=>{
    const change=()=>setFull(document.fullscreenElement===stage.current)
    document.addEventListener('fullscreenchange',change)
    return ()=>document.removeEventListener('fullscreenchange',change)
  },[])
  useEffect(()=>{
    if (!fallbackFull) return
    const oldOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setFallbackFull(false);fullButton.current?.focus()}}
    window.addEventListener('keydown',escape)
    return ()=>{document.body.style.overflow=oldOverflow;window.removeEventListener('keydown',escape)}
  },[fallbackFull])

  function failed(msg:string) {
    command.current++; resumeSeek.current=false; pending.current=null; scrub.current=null
    video.current?.pause(); setTarget(null); setState('error'); setError(msg)
  }
  async function play() {
    const v=video.current
    if (!v) return
    const serial=++command.current
    try {setState('loading'); await v.play()}
    catch {if(active.current && serial===command.current) failed('视频未能播放，请重试。')}
  }
  function pause() {
    const v=video.current
    if (!v) return
    command.current++; resumeSeek.current=false; v.pause()
    if (didStart.current) setState('paused')
  }
  function seek(index:number, resume=false) {
    const v=video.current
    if (!v || !ready || !didStart.current) return
    const next=clamp(Math.round(index)), time=offset+(next+.25)/fps
    if (next===0 && resume) {completionSent.current=false;startedAt.current=new Date().toISOString()}
    pause()
    resumeSeek.current=resume
    if (!v.seeking && Math.abs(v.currentTime-time)<.001) {
      pending.current=null;setTarget(null);commit(next)
      if (resume && !scrub.current) {resumeSeek.current=false;void play()}
      return
    }
    pending.current=next;setTarget(next)
    try{v.currentTime=time} catch {failed('视频定位失败，请重新载入。')}
  }
  function seeked() {
    const v=video.current
    if (!v || v.seeking || !metadataMatches.current) return
    if (!didStart.current) {setReady(true);setError('');setState('ready');return}
    const i=clamp(Math.floor((v.currentTime-offset)*fps + 1e-5))
    if (pending.current!==null && i!==pending.current) {
      failed('视频未能定位到指定帧，请重新载入后重试。')
      return
    }
    pending.current=null;setTarget(null);commit(i)
    if (resumeSeek.current && !scrub.current) {resumeSeek.current=false;void play()}
  }
  function run() {
    if (!ready) return
    if (!didStart.current) {
      didStart.current=true;startedAt.current=new Date().toISOString();setStarted(true)
      if(previewTime!==offset){seek(0,true);return}
    }
    if (state==='ended') {seek(0,true);return}
    if (pending.current!==null) {resumeSeek.current=true;return}
    void play()
  }
  function beginScrub(e:React.PointerEvent<HTMLInputElement>) {
    if (!didStart.current || scrub.current) return
    scrub.current={resume:!!video.current&&!video.current.paused}
    pause()
    try {e.currentTarget.setPointerCapture(e.pointerId)} catch { /* Some native sliders capture the pointer directly. */ }
  }
  function finishScrub() {
    const gesture=scrub.current
    if (!gesture) return
    scrub.current=null
    if (gesture.resume) {
      if (pending.current!==null || video.current?.seeking) resumeSeek.current=true
      else void play()
    }
  }
  function jump(index:number,id:number|null) {
    scrub.current=null;setSelected(id);setShow(true);seek(index)
  }
  async function toggleFull() {
    if (fallbackFull) {setFallbackFull(false);fullButton.current?.focus();return}
    if (document.fullscreenElement===stage.current) {await document.exitFullscreen();return}
    try {
      if (!stage.current?.requestFullscreen) {setFallbackFull(true);return}
      await stage.current.requestFullscreen()
    } catch {setFallbackFull(true)}
  }
  function retry() {
    const v=video.current
    if (!v) return
    didStart.current=false;metadataMatches.current=false;completionSent.current=false;setStarted(false);setReady(false);setSelected(null);setError('');commit(0)
    setState('ready')
    if(remote&&!navigator.onLine){failed('当前设备离线，请切换到缺陷视频演练。');return}
    if(remote) v.src=source
    v.load()
  }
  const frameBoxes=started ? clip.frames[frame].boxes : []
  const currentIds=new Set(frameBoxes.map(b=>b.id))
  const playing = state==='playing'||state==='loading'
  const stable=target===null
  const visible=started&&show&&state!=='error'&&stable
  const stateTitle=state==='error'?'视频不可用':state==='ready'?(ready?initialStatus:'正在载入画面'):state==='ended'?'回放结束':
    !stable?'定位中':state==='paused'?'已暂停':state==='loading'?'正在载入':'播放中'
  return <section className={'sv-player'+(fallbackFull?' sv-fixed':'')} ref={stage} aria-label="工件视频检测">
    <header className="sv-head"><div><h2>{sample.shortTitle}</h2><p>{fileUrl?'本机录像 · 导入的预标注':remote?'异厂生产实拍 · 工艺观察标注':'AI 工件样张模拟取景 · 外观预标注'} · 15 秒 · {fps} Hz</p></div>
      <div className="sv-head-actions">
          <button type="button" className="sv-primary" disabled={!ready&&state!=='error'} onClick={state==='error'?retry:playing?pause:run}>
            {state==='error'||state==='ended'?<ArrowCounterClockwiseIcon/>:playing?<PauseIcon weight="fill"/>:<PlayIcon weight="fill"/>}
            {state==='error'?'重新载入':!started?'运行端侧检测':state==='ended'?'重新播放':playing?'暂停':'继续播放'}
          </button>
      <button type="button" className="sv-secondary" ref={fullButton} aria-label={full||fallbackFull?'退出全屏':'全屏查看'} onClick={toggleFull}>
        {full||fallbackFull?<ArrowsInSimpleIcon/>:<ArrowsOutSimpleIcon/>}<span>{full||fallbackFull?'退出全屏':'全屏'}</span>
      </button></div>
    </header>
    <div className="sv-layout"><div className="sv-main">
      <div className="sv-stage" style={{aspectRatio:width+'/'+height}}>
        <video ref={video} poster={sample.kind==='simulation'?assetUrl(sample.path):undefined} muted playsInline preload="auto" aria-label="当前工件无标记视频"
          onLoadedMetadata={e=>{
            if(!active.current)return
            const v=e.currentTarget
            if(!Number.isFinite(v.duration) || v.videoHeight<=0 || Math.abs(v.videoWidth/v.videoHeight-width/height)>.002 || v.duration+.05 < offset+count/fps) {
              failed('片源尺寸或时长已变更，请核对素材。');return
            }
            metadataMatches.current=true
            if (previewTime>0) {v.currentTime=previewTime;return}
            if (!remote) setReady(true)
          }}
          onLoadedData={()=>{if(active.current && metadataMatches.current && previewTime===0){setReady(true);if(!didStart.current){setState('ready');setError('')}}}}
          onPlaying={()=>{if(active.current&&didStart.current)setState('playing')}}
          onWaiting={()=>{if(active.current&&didStart.current&&!video.current?.paused)setState('loading')}}
          onSeeked={seeked}
          onTimeUpdate={e=>{if(remote&&!e.currentTarget.paused&&e.currentTarget.currentTime>=offset+count/fps)finish()}}
          onEnded={finish}
          onError={()=>{
            if(!active.current||!video.current?.getAttribute('src'))return
            if(localStream && !didStart.current){setLocalStream(false);return}
            failed(remote?'原厂片源暂时不可达。可切换到离线缺陷演练。':'视频文件无法读取，请重新载入。')
          }}/>
        {remote&&!ready&&<div className="sv-loading">
          <img src={assetUrl('/inspection/prelabels/real-frames/rgv-bare-frame.jpg')} alt="支架上的 RGV 裸车架参考照片"/>
          <div><strong>{state==='error'?'厂方视频未连接':'正在缓冲厂方实拍片段…'}</strong><small>取景参考照片 · Andrew Napier</small></div>
        </div>}
        {visible&&<svg viewBox={'0 0 '+width+' '+height} className="sv-overlay" aria-label="当前帧预标注">
          {frameBoxes.map(b=>{
            const region=sample.regions[b.id-1]
            if (!region) return null
            const color=regionColor(sample,region.label)
            const availableWidth=width/labelScale, availableHeight=height/labelScale
            const maxChars=Math.max(1,Math.min(18,Math.floor((availableWidth-69)/14)))
            const label=region.label.length>maxChars ? region.label.slice(0,maxChars-1)+'…' : region.label
            const title=tag(b.id)+' · '+label, labelWidth=Math.min(availableWidth,69+label.length*14), labelHeight=23
            const left=b.x/labelScale, top=b.y/labelScale, bottom=(b.y+b.h)/labelScale
            const x=Math.max(0,Math.min(availableWidth-labelWidth,left))
            const y=top>=labelHeight+2?top-labelHeight-2:Math.max(0,Math.min(availableHeight-labelHeight,bottom+2))
            const mobileWidth=Math.min(144,availableWidth), mobileHeight=51
            const mobileX=Math.max(0,Math.min(availableWidth-mobileWidth,left))
            const mobileY=top>=mobileHeight+3?top-mobileHeight-3:Math.max(0,Math.min(availableHeight-mobileHeight,bottom+3))
            return <g key={b.id} style={{color}} className={selected===b.id?'sv-focused':''}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} className="sv-under"/>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} className="sv-line"/>
              <g className="sv-label-wide" transform={labelScale===1?undefined:'scale('+labelScale+')'}>
                <rect x={x} y={y} width={labelWidth} height={labelHeight} rx="3" fill={color}/>
                <text x={x+labelWidth/2} y={y+16} textAnchor="middle">{title}</text>
              </g>
              <g className="sv-label-mobile" transform={labelScale===1?undefined:'scale('+labelScale+')'}>
                <rect x={mobileX} y={mobileY} width={mobileWidth} height={mobileHeight} rx="5" fill={color}/>
                <text x={mobileX+mobileWidth/2} y={mobileY+39} textAnchor="middle">{tag(b.id)}</text>
              </g>
            </g>
          })}
        </svg>}
      </div>
      <div className="sv-controls">
        <div className="sv-timeline"><span>{clock(state==='ended'?count/fps:frame/fps)}</span>
          <input type="range" aria-label="视频进度" min={0} max={last} step={1} disabled={!started||state==='error'}
            aria-valuetext={'第 '+((target??frame)+1)+' 帧，共 '+count+' 帧'} value={target??frame}
            onPointerDown={beginScrub} onPointerUp={finishScrub} onPointerCancel={finishScrub} onLostPointerCapture={finishScrub}
            onChange={e=>seek(Number(e.currentTarget.value))}/>
          <span>{clock(count/fps)}</span></div>
        <div className="sv-buttons">
          <button type="button" className="sv-icon" aria-label="上一帧" title="上一帧" disabled={!started||(target??frame)<=0||state==='error'} onClick={()=>seek((pending.current??shown.current)-1)}><SkipBackIcon/></button>
          <button type="button" className="sv-icon" aria-label="下一帧" title="下一帧" disabled={!started||(target??frame)>=last||state==='error'} onClick={()=>seek((pending.current??shown.current)+1)}><SkipForwardIcon/></button>
          <button type="button" className="sv-icon" aria-label="从头重放" title="从头重放" disabled={!started||state==='error'} onClick={()=>seek(0,true)}><ArrowCounterClockwiseIcon/></button>
          <button type="button" className="sv-secondary" disabled={!started||state==='error'||!stable}
            onClick={()=>{if(playing)pause();exportVideoFrame(sample,frame,fps,width,height,frameBoxes)}}>导出本帧</button>
          <button type="button" className="sv-layer" aria-pressed={show&&started} disabled={!started||state==='error'} onClick={()=>setShow(!show)}>
            {show&&started?<EyeIcon/>:<EyeSlashIcon/>}显示标记</button>
        </div>
      </div>
    </div>
    <aside className="sv-inspector">
      <div className="sv-status"><span>回放状态</span><strong role="status">{stateTitle}</strong></div>
      {error&&<p className="sv-error" role="alert">{error}</p>}
      <div className="sv-metrics">
        <div><span>标注帧</span><strong>{started?frame+1:'—'}<small> / {count}</small></strong></div>
        <div><span>当帧目标</span><strong>{started?currentIds.size:'—'}<small> 个</small></strong></div>
        <div><span>截至本帧</span><strong>{started?table.cumulative[frame]:'—'}<small> 个唯一 ID</small></strong></div>
      </div>
      {started&&state!=='error'?<>
        <h3>目标定位</h3>
        {table.tracks.length?<ul className="sv-tracks">{table.tracks.map(t=>{
          const r=sample.regions[t.id-1]
          if(!r)return null
          return <li key={t.id}><button type="button" aria-label={'定位 '+tag(t.id)+' '+r.label} aria-pressed={selected===t.id}
            onClick={()=>jump(t.best,t.id)}>
            <span className="sv-tag" style={{background:regionColor(sample,r.label)}}>{tag(t.id)}</span>
            <span className="sv-track-copy"><strong>{r.label}</strong>{r.point&&<small>{r.point}</small>}</span>
            <span className="sv-position">{currentIds.has(t.id)?'当帧可见':frame<t.first?'后续出现':'此前出现'}</span>
          </button></li>
        })}</ul>:<p className="sv-note">本段没有预标注目标。</p>}
        {selected!==null&&sample.regions[selected-1]?.note&&<p className="sv-observation">
          <b>{tag(selected)}</b>{sample.regions[selected-1].note}</p>}
        {clip.cues.length>0&&<div className="sv-cues"><h3>检查位置</h3><div>{clip.cues.map((cue,i)=><button type="button" key={i}
          onClick={()=>jump(clamp(cue.frame),null)}><time>{clock(cue.frame/fps)}</time>{cue.label}</button>)}</div></div>}
      </>:state==='ready'&&<p className="sv-note">运行后可暂停逐帧核对，点击目标可定位到其清晰画面。</p>}
    </aside></div>
  </section>
}

export function StreamPlayer({sample,onComplete,local}:PlayerProps & {local?:LocalInput}) {
  const clip=local?.clip ?? manifest.clips[sample.id]
  const view=local ?? manifest
  if(!clip?.frames.length || clip.frames.length!==15*view.fps) {
    return <section className="sv-player sv-unavailable"><h2>工件视频检测</h2><p>该工件没有完整的逐帧回放资料。</p></section>
  }
  return <ClipPlayer key={local?.url??sample.id} sample={sample} clip={clip} view={view} fileUrl={local?.url} onComplete={onComplete}/>
}
