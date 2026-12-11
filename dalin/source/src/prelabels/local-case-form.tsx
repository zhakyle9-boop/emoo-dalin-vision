import {useEffect,useId,useRef,useState} from 'react'
import type {FormEvent} from 'react'
import {DownloadSimpleIcon, FileCodeIcon, FilmSlateIcon} from '@phosphor-icons/react'
import {assetUrl} from '../assets'
import {loadLocalCase,localCaseLimits} from './local-case'
import type {LocalCase} from './local-case'
import tracks from './stream-tracks.json'
import assembly from './assembly-weld.json'
import './local-case-form.css'

const exampleId='stream-assembly-weld'
const exampleVideoHash='5af3e3fcf8a6d405e890adc6601fdb85ef7cfa3955c44c46b2bb9e0efe5fc9eb'
function downloadExample() {
  const sample=assembly[0], clip=tracks.clips[exampleId]
  const json={title:'焊后焊接外观',videoSha256:exampleVideoHash,width:tracks.width,height:tracks.height,fps:tracks.fps,
    regions:sample.regions.map(({label,point,note},i)=>({id:i+1,label,point,note})),
    frames:clip.frames.map(f=>({boxes:f.boxes})),cues:clip.cues}
  const url=URL.createObjectURL(new Blob([JSON.stringify(json)],{type:'application/json;charset=utf-8'}))
  const link=document.createElement('a')
  link.href=url;link.download='焊后焊接外观-逐帧标注.json'
  document.body.appendChild(link);link.click();link.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function LocalCaseForm({onLoaded}:{onLoaded:(value:LocalCase)=>void}) {
  const id=useId()
  const [video,setVideo]=useState<File|null>(null)
  const [annotations,setAnnotations]=useState<File|null>(null)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const active=useRef<AbortController|null>(null)
  useEffect(()=>()=>active.current?.abort(),[])
  function pick(value:File|null,isVideo:boolean) {
    active.current?.abort()
    active.current=null
    setBusy(false);setMessage('');setError('')
    if(isVideo)setVideo(value)
    else setAnnotations(value)
  }
  async function load(e:FormEvent) {
    e.preventDefault()
    if(!video || !annotations || busy)return
    const controller=new AbortController()
    active.current?.abort();active.current=controller
    setBusy(true);setMessage('正在解码视频并校验逐帧标注…');setError('')
    let loaded:LocalCase|undefined
    try {
      loaded=await loadLocalCase(video,annotations,controller.signal)
      if(controller.signal.aborted){URL.revokeObjectURL(loaded.url);return}
      onLoaded(loaded)
      const pairing=loaded.sample.videoSha256?'录像 SHA-256 已核对。':'标注未提供录像摘要，请人工核对工件与片段。'
      setMessage('已载入「'+loaded.sample.title+'」，共 '+loaded.clip.frames.length+' 个标注帧。'+pairing)
    } catch(e) {
      if(loaded)URL.revokeObjectURL(loaded.url)
      if(controller.signal.aborted)return
      setMessage('');setError(e instanceof Error?e.message:'文件未能载入，请检查后重试。')
    } finally {
      if(active.current===controller){active.current=null;setBusy(false)}
    }
  }
  return <form className="lc-form" aria-label="导入本地案例" onSubmit={load}>
    <header><div><h2>导入本地案例</h2><p>选择同一工件的 15 秒视频和逐帧标注 JSON。文件只在当前浏览器中读取。</p></div></header>
    <div className="lc-fields">
      <div><label htmlFor={id+'-video'}><FilmSlateIcon aria-hidden="true"/>本地视频</label>
        <input id={id+'-video'} type="file" accept="video/*,.mp4,.m4v,.mov,.webm" aria-describedby={id+'-limits'} onChange={e=>pick(e.currentTarget.files?.[0]??null,true)}/></div>
      <div><label htmlFor={id+'-annotation'}><FileCodeIcon aria-hidden="true"/>逐帧标注 JSON</label>
        <input id={id+'-annotation'} type="file" accept=".json,application/json" aria-describedby={id+'-limits'} onChange={e=>pick(e.currentTarget.files?.[0]??null,false)}/></div>
      <button className="lc-load" type="submit" disabled={!video||!annotations||busy}>{busy?'校验中…':'载入本地案例'}</button>
    </div>
    <p id={id+'-limits'} className="lc-limits">支持浏览器可播放的 MP4、MOV、WebM 等，视频 ≤ {localCaseLimits.videoMiB} MiB，JSON ≤ {localCaseLimits.jsonMiB} MiB。标注采用 1–60 Hz 整数采样率。</p>
    {message&&<p className="lc-state" role="status">{message}</p>}
    {error&&<p className="lc-error" role="alert">{error}</p>}
    <div className="lc-examples"><button type="button" onClick={downloadExample}><DownloadSimpleIcon aria-hidden="true"/>下载标注示例</button>
      <a download="焊后焊接外观-无框视频.mp4" href={assetUrl('/inspection/streams/'+exampleId+'.mp4')}><FilmSlateIcon aria-hidden="true"/>下载配套无框视频</a></div>
    <details><summary>标注格式</summary><div>
      <p>根对象包含 <code>title</code>、<code>width</code>、<code>height</code>、<code>fps</code>、<code>regions</code>、<code>frames</code>。两项尺寸以像素计，每边最多 {localCaseLimits.maxDimension}，宽高比须与视频一致。</p>
      <p>可选 <code>videoSha256</code> 填原始视频文件的 SHA-256 摘要（64 位十六进制）。载入时会核对文件内容。省略摘要时，请人工核对工件和录像片段。</p>
      <p><code>fps</code> 是每秒标注帧数，可与录像帧率不同。帧按时间顺序排列，第 0 帧对应片头。24 Hz 的 15 秒片段有 360 项，25 Hz 有 375 项，30 Hz 有 450 项。</p>
      <p><code>regions</code> 中每个目标填写从 1 连续编号的 <code>id</code> 与类别 <code>label</code>，可附检查点 <code>point</code> 和说明 <code>note</code>，最多 {localCaseLimits.maxRegions} 个目标。</p>
      <p>每帧的 <code>boxes</code> 填该时刻可见的目标。<code>x, y</code> 从左上角起算，<code>w, h</code> 为框宽高，均用标注画布像素。同一目标沿用相同 ID，离开画面时移除该框。</p>
      <p>空帧填 <code>{'{"boxes":[]}'}</code>。全程无目标可将 <code>regions</code> 填为 <code>[]</code>。可选 <code>cues</code> 的每项用 <code>frame</code> 和 <code>label</code> 定位检查位置。</p>
    </div></details>
  </form>
}
