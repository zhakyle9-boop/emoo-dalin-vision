import { useEffect, useRef, useState } from 'react'
import { ArrowRightIcon, BookOpenIcon, CaretRightIcon, ClockCounterClockwiseIcon, DownloadSimpleIcon,
  FilmSlateIcon, FileVideoIcon, FactoryIcon, FileCodeIcon, FrameCornersIcon, ImagesSquareIcon, MonitorIcon, XIcon } from '@phosphor-icons/react'
import { assetUrl } from '../assets'
import { groups, samples, shotGuides, specimenName } from '../prelabels/catalog'
import { exportRun, exportSheet } from '../prelabels/export'
import { WeldStation, weldSources } from '../prelabels/weld-station'
import { LocalCaseForm } from '../prelabels/local-case-form'
import type { LocalCase } from '../prelabels/local-case'
import { StreamPlayer } from '../prelabels/stream-player'
import mediaCatalog from '../prelabels/video-samples.json'
import { ProcessGuide } from '../prelabels/process-guide'
import { Reader } from '../prelabels/reader'
import type { InspectionRun, PrelabelSample, VideoSample } from '../prelabels/types'
import '../prelabels/library.css'
import '../prelabels/workstation.css'

const videos = mediaCatalog as VideoSample[]
const official = videos.filter(v=>v.kind==='official')
const openingScene = official.find(v=>v.id==='tower-frame-racks') ?? official[0]
const simulations = videos.filter(v=>v.kind==='simulation')
const allCases = [...videos,...samples]
function displayName(s:PrelabelSample) {
  return videos.find(v=>v.id===s.id)?.shortTitle ?? specimenName(s)
}

const localRouteId='local-video'
const weldRouteId='robot-welding-real'
type HistoryRun = InspectionRun & {localTitle?:string}
type Route = {sampleId:string; page:'inspect'|'records'}
const recordKey='emoo.dalin.assembly-runs.v1'
const legacyIds:Record<string,string>={'bench-weld':'assembly-weld','bench-tube':'assembly-handling','bench-finish':'assembly-finish'}
function currentLocation(): Route {
  const hash=new URLSearchParams(window.location.hash.slice(1))
  const query=new URLSearchParams(window.location.search)
  const id=hash.get('sample')??query.get('sample')??query.get('photo')??''
  const sample=allCases.find(s=>s.id===(legacyIds[id]??id))??((window.location.protocol==='file:'||!navigator.onLine)?simulations[0]:openingScene)??allCases[0]
  return {sampleId:id===localRouteId||id===weldRouteId?id:sample.id,page:hash.get('view')==='records'?'records':'inspect'}
}
function readRuns():InspectionRun[] {
  try {
    const raw:unknown=JSON.parse(localStorage.getItem(recordKey)??'[]')
    if(!Array.isArray(raw))return []
    return raw.filter(r=>r&&allCases.some(s=>s.id===r.sampleId)&&Number.isFinite(Date.parse(r.startedAt))
      &&Number.isFinite(r.durationMs)&&Number.isInteger(r.regionCount)&&Number.isInteger(r.classCount)).slice(0,50)
  } catch {return []}
}

function MaterialDialog({mode,close}:{mode:'shape'|'sources'|'process';close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=dialog.current, opener=document.activeElement
    node?.showModal()
    return ()=>{node?.close();if(opener instanceof HTMLElement&&opener.isConnected)opener.focus()}
  },[])
  const unique=[...new Map(samples.filter(s=>s.sourceUrl).map(s=>[s.sourceUrl,s])).values()]
  return <dialog ref={dialog} className="pl-modal ws-modal" aria-labelledby="ws-dialog-title" onCancel={close}>
    <div className="pl-dialog-head"><h2 id="ws-dialog-title">{mode==='shape'?'车架外形参考':mode==='process'?'现场取景与模型验证':'素材来源'}</h2>
      <button aria-label="关闭" onClick={close}><XIcon size={18}/></button></div>
    {mode==='process'?<ProcessGuide/>:mode==='shape'?<div className="ws-reference"><img src={assetUrl('/inspection/prelabels/assembly/reference.png')} alt="用户提供的完整管式车架，转向头管在右上方"/>
      <p>用户提供的外形参考。整架样张据此生成，保留转向头管、上梁、下斜主管、后部双管和下托架的布局。</p></div>:
      <div className="pl-sources">
        {official.slice(0,1).map(v=><article key={v.id}><h3>同行车架制造现场 · 厂方实拍</h3><p>{v.author} · {v.license}</p><p>工作台按工序定位 15 秒原片，观察框由 EMOO 添加。</p>
          <a href={v.sourceUrl} target="_blank" rel="noreferrer">原始录像 ↗</a>
          {v.licenseUrl&&<>　<a href={v.licenseUrl} target="_blank" rel="noreferrer">许可说明 ↗</a></>}</article>)}
        <article><h3>机器人焊接与焊道外观</h3><p>EVST 录像展示双夹具工位，川崎重工技术报告图 5 展示正常焊道与相对支架偏移的焊道。</p>
          <a href={weldSources.factory} target="_blank" rel="noreferrer">EVST 工位原页 ↗</a>　<a href={weldSources.report} target="_blank" rel="noreferrer">川崎原文图 5 ↗</a></article>
        <article><h3>整架工作台样张</h3><p>四张工厂工作台样张取自用户提供的裸车架外形参考。缺陷演练以这些 AI 生成样张模拟连续取景，框随取景变化，用于演示端侧结果。</p></article>
        {unique.map(s=><article key={s.id}><h3>{s.source}</h3><p>{s.author} · {s.license}</p><a href={s.sourceUrl} target="_blank" rel="noreferrer">原始出处 ↗</a></article>)}
      </div>}
  </dialog>
}

function History({runs,load,localId,openLocal}:{runs:HistoryRun[];load:(s:PrelabelSample)=>void;localId?:string;openLocal:()=>void}) {
  return <section className="ws-history" aria-label="本机检测记录">
    <header><h2>运行记录</h2><p>最近 50 次单图复核和播至片尾的视频演练</p></header>
    {runs.length===0?<div className="ws-empty"><ClockCounterClockwiseIcon size={30}/><strong>暂无运行记录</strong><span>完成一次端侧检测后，可在这里查看本次结果。</span></div>:
      <div className="ws-table"><table><thead><tr><th>本地时间</th><th>工件</th><th>外观结果</th><th>时长</th><th aria-label="操作"/></tr></thead>
        <tbody>{runs.map((run,i)=>{
          const s=allCases.find(v=>v.id===run.sampleId)
          if(!s&&!run.localTitle)return null
          return <tr key={run.startedAt+run.sampleId+i}><td>{new Date(run.startedAt).toLocaleString('zh-CN',{hour12:false})}</td><td>{s ? displayName(s) : run.localTitle}</td>
            <td>{run.media==='video'?'播至片尾 · '+run.regionCount+' 个预标目标':run.regionCount?run.regionCount+' 处标记 · '+run.classCount+' 类':'本图未标异常'}</td>
            <td>{run.media==='video'?'片段 15 s':'处理 '+run.durationMs+' ms'}</td><td><button onClick={()=>s?load(s):openLocal()}>{s||localId===run.sampleId?'载入工件':'重新选取文件'} <ArrowRightIcon size={13}/></button></td></tr>
        })}</tbody></table></div>}
  </section>
}

export default function InspectionScreen() {
  const [route,setRoute]=useState(currentLocation)
  const [runs,setRuns]=useState(readRuns)
  const [localCase,setLocalCase]=useState<LocalCase|null>(null)
  const [localRuns,setLocalRuns]=useState<HistoryRun[]>([])
  useEffect(()=>()=>{if(localCase)URL.revokeObjectURL(localCase.url)},[localCase])
  const localMode=route.sampleId===localRouteId
  const weldMode=route.sampleId===weldRouteId
  const [result,setResult]=useState<InspectionRun|null>(null)
  const [modal,setModal]=useState<'shape'|'sources'|'process'|null>(null)
  const [exporting,setExporting]=useState(false)
  const [error,setError]=useState('')
  const sample=allCases.find(s=>s.id===route.sampleId)??allCases[0]
  const video=localMode||weldMode?undefined:videos.find(v=>v.id===sample.id)
  const realMode=weldMode||video?.kind==='official'
  const group=groups.find(g=>g.samples.includes(sample)) ?? groups[0]
  const assembly=!localMode&&!weldMode&&!video&&group.id==='assembly'
  const publicPhotos=!localMode&&!weldMode&&!video&&!assembly
  const options: PrelabelSample[] = weldMode ? official : video ? (video.kind==='official'?official:simulations) : group.samples
  const companion = video?.kind==='official' ? simulations.find(v=>v.related===video.related) ?? simulations[0] : undefined
  const related = video?.kind==='simulation' ? samples.find(s=>s.id===video.related) : undefined
  const guide=localMode||weldMode?undefined:shotGuides[sample.id]
  const completed=route.page==='inspect' && result?.sampleId===sample.id ? result : null
  useEffect(()=>{
    const restore=()=>{setRoute(currentLocation());setResult(null);setError('')}
    const sync=(e:StorageEvent)=>{if(e.key===recordKey)setRuns(readRuns())}
    window.addEventListener('popstate',restore);window.addEventListener('hashchange',restore);window.addEventListener('storage',sync)
    return ()=>{window.removeEventListener('popstate',restore);window.removeEventListener('hashchange',restore);window.removeEventListener('storage',sync)}
  },[])
  useEffect(()=>{document.title=(route.page==='records'?'本机检测记录':'摩托车架端侧检测台')+' · EMOO AI'},[route.page])
  function navigate(target:Route) {
    if(target.sampleId===route.sampleId&&target.page===route.page)return
    const q=new URLSearchParams({sample:target.sampleId})
    if(target.page==='records')q.set('view','records')
    window.history.pushState(window.history.state,'','#'+q)
    setRoute(target);setResult(null);setError('')
  }
  function choose(s:PrelabelSample) {navigate({sampleId:s.id,page:'inspect'})}
  function saveRun(run:InspectionRun) {
    setResult(run)
    const next=[run,...runs].slice(0,50)
    setRuns(next);setError('')
    try {localStorage.setItem(recordKey,JSON.stringify(next))}
    catch {setError('本机存储不可用，运行记录仅在本次页面中保留。')}
  }
  function openLocal(){navigate({page:'inspect',sampleId:localRouteId})}
  function saveLocalRun(startedAt:string){
    if(!localCase)return
    const s=localCase.sample
    const record:HistoryRun={sampleId:s.id,localTitle:s.title,startedAt,durationMs:15000,regionCount:s.regions.length,classCount:new Set(s.regions.map(r=>r.label)).size,media:'video'}
    setLocalRuns(prev=>[record,...prev].slice(0,50))
  }
  async function saveSheet() {
    setExporting(true);setError('')
    try {await exportSheet(sample,group.title)} catch {setError('结果图导出失败，请重试。')}
    finally {setExporting(false)}
  }
  return <div className="pl-app ws-app">
    <header className="pl-bar"><div className="pl-bar-in">
      <div className="pl-brand"><img src={assetUrl('/inspection/emoo-logo.png')} alt=""/><b>EMOO AI</b><span>工业视觉</span></div>
      <nav className="ws-nav" aria-label="工作台导航">
        <button aria-current={route.page==='inspect'?'page':undefined} onClick={()=>navigate({...route,page:'inspect'})}><MonitorIcon size={16}/>检测工作台</button>
        <button aria-current={route.page==='records'?'page':undefined} onClick={()=>navigate({...route,page:'records'})}><ClockCounterClockwiseIcon size={16}/>检测记录</button>
      </nav><button className="pl-source-trigger" onClick={()=>setModal('sources')}><BookOpenIcon size={16}/>素材来源</button>
    </div></header>
    <main className="pl-main">
      <div className="pl-heading"><div><p className="pl-market"><FactoryIcon size={14}/>大林机械 <CaretRightIcon size={12}/> 摩托车主车架</p>
        <h1>{route.page==='inspect'?'摩托车架端侧检测台':'本机检测记录'}</h1></div>
        <div className="ws-heading-tools"><button className="pl-action" onClick={()=>setModal('process')}>工序取景</button>
        <button className="pl-action" onClick={()=>setModal('shape')}><FrameCornersIcon size={16}/>外形参考</button></div>
      </div>
      {route.page==='inspect'?<>
        <div className="ws-picker"><div className="ws-pick-head">
          <div className="ws-modes" role="group" aria-label="工件来源">
            {official.length>0&&<button aria-pressed={realMode} onClick={()=>{if(!realMode)choose(openingScene)}}><FilmSlateIcon size={15}/>车架制造实拍</button>}
            {simulations.length>0&&<button aria-pressed={!localMode&&video?.kind==='simulation'} onClick={()=>{if(localMode||video?.kind!=='simulation')choose(simulations[0])}}><MonitorIcon size={15}/>缺陷视频演练</button>}
            <button aria-pressed={assembly} onClick={()=>{if(!assembly)choose(groups[0].samples[0])}}><FrameCornersIcon size={15}/>整架工件</button>
            <button aria-pressed={publicPhotos} onClick={()=>{if(!publicPhotos)choose(groups[1].samples[0])}}><ImagesSquareIcon size={15}/>公开实拍图</button>
            <button aria-pressed={localMode} onClick={openLocal}><FileVideoIcon size={15}/>现场录像</button>
          </div>
          {publicPhotos&&groups.filter(g=>g.media==='photo').length>1&&<select aria-label="实拍场景" value={group.id} onChange={e=>choose(groups.find(g=>g.id===e.target.value)!.samples[0])}>
            {groups.filter(g=>g.media==='photo').map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select>}
          <span className="ws-context">{localMode?'录像与标注仅在此页面读取':weldMode?'EVST 厂方原片 · 焊接工位':video?(video.kind==='official'?'厂方在线原片 · 每段 15 秒':'工作台生成样张 · 每段取景 15 秒'):assembly?'用户参考外形 · AI 生成工作台样张':'异厂或异车型公开实拍'}</span></div>
          {!localMode&&<div className="ws-specimens" role="group" aria-label="选择工件">{options.map(s=><button key={s.id}
            aria-pressed={!weldMode&&s.id===sample.id} onClick={()=>choose(s)}> {realMode?<FilmSlateIcon size={16}/>:<img src={assetUrl(s.path)} alt=""/>}<span>{displayName(s)}</span></button>)}
            {realMode&&<button aria-pressed={weldMode} onClick={()=>navigate({page:'inspect',sampleId:weldRouteId})}><FilmSlateIcon size={16}/>机器人焊接工位</button>}
          </div>}
          {!localMode&&video&&<p className="ws-shot-guide"><strong>{video.process}</strong><span>{video.visualNote}</span></p>}
          {guide&&<p className="ws-shot-guide"><strong>{guide.process}</strong><span>建议取景 · {guide.view}</span></p>}
        </div>
        {localMode?<div className="ws-local">
          <LocalCaseForm onLoaded={setLocalCase}/>
          {localCase&&<StreamPlayer sample={localCase.sample} local={localCase} onComplete={saveLocalRun}/>}
        </div>:weldMode?<WeldStation onDefectDemo={()=>choose(simulations.find(s=>s.related==='assembly-weld')!)}/>:video?<><StreamPlayer key={video.id} sample={video} onComplete={startedAt=>saveRun({
          sampleId:video.id,startedAt,durationMs:15000,regionCount:video.regions.length,
          classCount:new Set(video.regions.map(r=>r.label)).size,media:'video',
        })}/>
          <div className="ws-video-footer"><div><strong>{video.title}</strong><p>{video.author} · {video.license}</p></div>
            {video.related==='assembly-weld'&&video.kind==='simulation'&&<button className="pl-action" onClick={()=>navigate({page:'inspect',sampleId:weldRouteId})}>查看焊接工位实拍 <ArrowRightIcon size={14}/></button>}
            {related&&<button className="pl-action" onClick={()=>choose(related)}>查看相关工件外观 <ArrowRightIcon size={14}/></button>}
            {companion&&<button className="pl-action primary" onClick={()=>choose(companion)}>查看缺陷跟踪演练 <ArrowRightIcon size={14}/></button>}
            {video.kind==='official'&&window.location.protocol==='file:'&&<a className="pl-action" href={'http://localhost:5816/screens/inspection#sample='+encodeURIComponent(video.id)} target="_blank" rel="noreferrer">在本机工作台播放 ↗</a>}
            {video.kind==='official'?<a className="pl-action" href={video.sourceUrl} target="_blank" rel="noreferrer">厂方原片 ↗</a>:<a className="pl-action" href={assetUrl('/inspection/streams/marked/'+video.id+'.mp4')} download={video.shortTitle+'-15秒跟踪结果.mp4'}>
              <DownloadSimpleIcon size={15}/>下载带框视频</a>}</div>
        </>:<Reader key={sample.id} sample={sample} onRunStart={()=>{setResult(null);setError('')}} onRunComplete={saveRun}/>}
        {!localMode&&!weldMode&&!video&&completed&&<div className="ws-result-actions" aria-label="本次结果操作">
          <button className="pl-action" onClick={()=>exportRun(sample,completed)}><FileCodeIcon size={15}/>导出本次结果 JSON</button>
          <button className="pl-action" onClick={saveSheet} disabled={exporting}><DownloadSimpleIcon size={15}/>{exporting?'生成中…':'下载结果图'}</button>
          {group.samples.length>1&&<button className="pl-action primary" onClick={()=>choose(group.samples[(group.samples.indexOf(sample)+1)%group.samples.length])}>下一件 <ArrowRightIcon size={15}/></button>}
        </div>}
      </>:<History runs={[...runs,...localRuns].sort((a,b)=>b.startedAt.localeCompare(a.startedAt)).slice(0,50)} load={choose} localId={localCase?.sample.id} openLocal={openLocal}/>}
      {error&&<p className="pl-error" role="alert">{error}</p>}
    </main>{modal&&<MaterialDialog mode={modal} close={()=>setModal(null)}/>}
  </div>
}
