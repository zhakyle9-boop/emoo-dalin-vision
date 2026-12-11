import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowsInSimpleIcon, ArrowsOutSimpleIcon, ArrowSquareOutIcon, CaretLeftIcon, CaretRightIcon,
  FrameCornersIcon, ImageSquareIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon, PlayIcon, ArrowClockwiseIcon, XIcon,
} from '@phosphor-icons/react'
import { assetUrl } from '../assets'
import type { InspectionRun, PrelabelSample } from './types'
import { regionColor } from './style-marks'
import './reader.css'

type Region = PrelabelSample['regions'][number]
type Rect = { x: number; y: number; w: number; h: number }
type Mark = Rect & { index: number; tagX: number; above: boolean; color: string }
function number(i: number) { return String(i + 1).padStart(2, '0') }
function limit(x: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, x)) }

function pixels(s: PrelabelSample, r: Region): Rect {
  return { x: r.x * s.width, y: r.y * s.height, w: r.w * s.width, h: r.h * s.height }
}
function crop(s: PrelabelSample, r: Region, aspect: number): Rect {
  const b = pixels(s, r)
  const w = Math.min(s.width, Math.max(b.w * 1.75, b.h * 1.45 * aspect, Math.min(s.width, s.height) * .14))
  const h = Math.min(s.height, Math.max(b.h * 1.45, w / aspect))
  return { x: limit(b.x + b.w / 2 - w / 2, 0, s.width - w), y: limit(b.y + b.h / 2 - h / 2, 0, s.height - h), w, h }
}

function tags(marks: Mark[], width: number) {
  for (const above of [true, false]) {
    const lane = marks.filter(m => m.above === above).sort((a, b) => a.tagX - b.tagX)
    const gap = Math.min(31, (width - 34) / Math.max(1, lane.length - 1))
    let prev = -Infinity
    for (const m of lane) { m.tagX = Math.max(m.tagX, prev + gap, 16); prev = m.tagX }
    let next = width - 16
    for (let i = lane.length - 1; i >= 0; i--) {
      lane[i].tagX = Math.min(lane[i].tagX, next)
      next = lane[i].tagX - gap
    }
  }
}

function Canvas({sample, selected, annotated, zoomed, fullscreen = false, pick}: {
  sample: PrelabelSample; selected: number; annotated: boolean; zoomed: boolean; fullscreen?: boolean; pick: (i: number) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({w: 810, h: 400})
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!root.current) return
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect
      if (width && height) setSize({w: width, h: height})
    })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])
  const current = annotated ? sample.regions[selected] : undefined
  const view = zoomed && current ? crop(sample, current, Math.min(2.25, size.w / size.h)) : {x: 0, y: 0, w: sample.width, h: sample.height}
  const factor = Math.min((size.w - 26) / view.w, (size.h - 66) / view.h)
  const fw = view.w * factor, fh = view.h * factor
  const left = (size.w - fw) / 2, top = (size.h - fh) / 2
  const marks: Mark[] = []
  if (annotated) sample.regions.forEach((r, index) => {
    if (zoomed && index !== selected) return
    const b = pixels(sample, r)
    const x = left + (b.x - view.x) * factor, y = top + (b.y - view.y) * factor
    const w = b.w * factor, h = b.h * factor
    marks.push({x, y, w, h, index, tagX: x + w / 2, above: y + h / 2 <= size.h / 2, color: regionColor(sample, r.label)})
  })
  tags(marks, size.w)
  return <div ref={root} className={'pr-canvas' + (fullscreen ? ' pr-canvas-large' : '') + (sample.width / sample.height > 2.5 ? ' pr-wide' : '')}>
    {failed ? <p role="alert" className="pr-image-error">这张照片未能加载。</p> :
      <svg role="group" aria-label={zoomed ? '检测点局部放大图' : '工件全图'} viewBox={'0 0 ' + size.w + ' ' + size.h}>
        <svg x={left} y={top} width={fw} height={fh} viewBox={[view.x, view.y, view.w, view.h].join(' ')}>
          <image href={assetUrl(sample.path)} width={sample.width} height={sample.height} onError={() => setFailed(true)} />
        </svg>
        {annotated && marks.map(m => {
          const tagY = m.above ? top - 19 : top + fh + 19
          const targetY = m.above ? m.y : m.y + m.h
          const line = [m.tagX, tagY + (m.above ? 9 : -9), m.x + m.w / 2, targetY].join(' ')
          return <g key={m.index} className={'pr-mark' + (selected === m.index ? ' pr-mark-active' : '')} aria-hidden="true" onClick={() => pick(m.index)} style={{color:m.color}}>
            <polyline points={line} className="pr-leader-shadow"/><polyline points={line} className="pr-leader"/>
            <rect x={m.x} y={m.y} width={m.w} height={m.h} className="pr-box-shadow" />
            <rect x={m.x} y={m.y} width={m.w} height={m.h} className="pr-box"/>
            <rect x={m.tagX - 13} y={tagY - 9} width="26" height="18" rx="4" className="pr-tag"/>
            <text x={m.tagX} y={tagY + 4} textAnchor="middle">{number(m.index)}</text>
          </g>
        })}
      </svg>}
  </div>
}

type ReaderProps = {
  sample: PrelabelSample
  onRunStart?: () => void
  onRunComplete?: (record: InspectionRun) => void
}
type RunState =
  | {phase: 'waiting' | 'reading' | 'checking'}
  | {phase: 'error'; message: string}
  | {phase: 'done'; record: InspectionRun; previews: string[]}

function hasSize(s: PrelabelSample) {
  return Number.isSafeInteger(s.width) && s.width > 0 && Number.isSafeInteger(s.height) && s.height > 0
}

function validRegion(r: Region) {
  if (!r || typeof r.label !== 'string' || !r.label.trim()) return false
  const {x,y,w,h} = r
  return [x,y,w,h].every(Number.isFinite) && x >= 0 && y >= 0 && w > 0 && h > 0 &&
    x + w <= 1 + 1e-8 && y + h <= 1 + 1e-8
}

async function preview(image: HTMLImageElement, s: PrelabelSample, region: Region): Promise<Blob> {
  const b = crop(s, region, 1.18)
  const scale = Math.min(180 / b.w, 156 / b.h, 2)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(b.w * scale))
  canvas.height = Math.max(1, Math.round(b.h * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器无法创建局部图像。')
  context.drawImage(image, b.x, b.y, b.w, b.h, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('当前样张的局部图像读取失败。'))
  }, 'image/jpeg', .94))
}

function pointName(r: Region) {
  if (r.point) return r.point
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2
  const row = cy < 1 / 3 ? '上' : cy > 2 / 3 ? '下' : '中'
  const column = cx < 1 / 3 ? '左' : cx > 2 / 3 ? '右' : '中'
  return row === '中' && column === '中' ? '画面中央' : '画面' + row + '部' + (column === '中' ? '中央' : '偏' + column)
}

function ReaderBody({sample, onRunStart, onRunComplete}: ReaderProps) {
  const [run, setRun] = useState<RunState>({phase: 'waiting'})
  const [annotated, setAnnotated] = useState(false)
  const [selected, setSelected] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const [full, setFull] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const mainImage = useRef<HTMLDivElement>(null)
  const serial = useRef(0)
  const busy = useRef(false)
  const held = useRef<string[]>([])
  const titleId = useId()
  const done = run.phase === 'done'
  const working = run.phase === 'reading' || run.phase === 'checking'
  const hasBoxes = done && run.record.regionCount > 0
  const current = hasBoxes ? sample.regions[selected] : undefined
  const layerTitle = done ? sample.title : '工件图像'
  useEffect(() => {
    if (full && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [full])
  useLayoutEffect(() => () => {
    serial.current++
    for (const url of held.current) URL.revokeObjectURL(url)
    held.current = []
  }, [])

  async function execute() {
    if (busy.current) return
    busy.current = true
    const task = ++serial.current
    const startedAt = new Date().toISOString()
    const started = performance.now()
    const previews: string[] = []
    setRun({phase: 'reading'}); setAnnotated(false); setZoomed(false); setSelected(0); setAttempt(task)
    for (const url of held.current) URL.revokeObjectURL(url)
    held.current = []
    let record: InspectionRun
    try {
      onRunStart?.()
      const image = new Image()
      image.src = assetUrl(sample.path)
      try { await image.decode() }
      catch { throw new Error('工件图像读取失败，请检查样张文件后重试。') }
      if (serial.current !== task) return
      if (!hasSize(sample) || image.naturalWidth !== sample.width || image.naturalHeight !== sample.height) {
        throw new Error('图像实际尺寸与随图记录不符，请核对样张版本。')
      }
      setRun({phase: 'checking'})
      if (!Array.isArray(sample.regions)) throw new Error('当前样张缺少有效的预标注清单。')
      const pointNames = sample.checkpoints?.length ? new Set(sample.checkpoints.map(p => p.name)) : undefined
      for (const [index, region] of sample.regions.entries()) {
        if (!validRegion(region)) throw new Error('检测点 ' + number(index) + ' 的类别或坐标无效，请复核预标注。')
        if (pointNames && (!region.point || !pointNames.has(region.point))) {
          throw new Error('标注 ' + number(index) + ' 的位置与本件检查点清单不匹配。')
        }
        const blob = await preview(image, sample, region)
        if (serial.current !== task) return
        previews.push(URL.createObjectURL(blob))
      }
      record = {sampleId: sample.id, startedAt, durationMs: Math.round((performance.now() - started) * 10) / 10,
        regionCount: previews.length, classCount: new Set(sample.regions.map(r => r.label)).size}
      held.current = previews
      setRun({phase:'done', record, previews}); setAnnotated(true)
    } catch (e) {
      if (serial.current === task) setRun({phase:'error', message: e instanceof Error ? e.message : '本机回放未完成，请重试。'})
      return
    } finally {
      if (held.current !== previews) previews.forEach(url => URL.revokeObjectURL(url))
      if (serial.current === task) busy.current = false
    }
    onRunComplete?.(record)
  }

  function focus(index: number) {
    if (!hasBoxes) return
    setSelected(index); setZoomed(true); setAnnotated(true)
    if (!full && mainImage.current && window.matchMedia('(max-width: 800px)').matches) {
      const box = mainImage.current.getBoundingClientRect()
      if (box.top < 0 || box.bottom > window.innerHeight) {
        mainImage.current.scrollIntoView({block: 'start', behavior: 'instant'})
      }
    }
  }
  function turn(direction: number) {
    if (hasBoxes) focus((selected + direction + sample.regions.length) % sample.regions.length)
  }
  function modes() {
    if (!done) return null
    return <div className="pr-mode" role="group" aria-label="照片图层">
      <button type="button" aria-pressed={!annotated} onClick={() => {setAnnotated(false); setZoomed(false)}}><ImageSquareIcon/>原图</button>
      <button type="button" aria-pressed={annotated} onClick={() => setAnnotated(true)}><FrameCornersIcon/>检测结果</button>
    </div>
  }
  function magnify() {
    if (!hasBoxes) return null
    return <button type="button" className="pr-action" aria-pressed={zoomed} onClick={() => {
      if (zoomed) setZoomed(false)
      else focus(selected)
    }}>
      {zoomed ? <MagnifyingGlassMinusIcon/> : <MagnifyingGlassPlusIcon/>}{zoomed ? '还原全图' : '放大检测点'}
    </button>
  }
  function imageView(isFull = false) {
    if (!hasSize(sample)) return <div className="pr-canvas"><p className="pr-image-error">图像尺寸不可用。</p></div>
    return <Canvas key={attempt} sample={sample} selected={selected} annotated={done && annotated} zoomed={zoomed}
      fullscreen={isFull} pick={focus}/>
  }
  const status = run.phase === 'waiting' ? '待检测' : run.phase === 'reading' ? '正在解码工件图像' :
    run.phase === 'checking' ? '正在校验检测点并读取局部图' : run.phase === 'error' ? '运行未完成' : '检测完成'
  return <section className="pr-reader" aria-label="本机端侧检测">
    <header className="pr-heading"><div><p>{sample.mediaKind === 'generated' ? 'AI 生成工厂场景' : '公开实拍样张'}</p><h2>{layerTitle}</h2></div>{modes()}</header>
    <div className="pr-layout">
      <div className="pr-main" ref={mainImage}>
        {imageView()}
        <div className="pr-imagebar">
          {hasSize(sample) && <span className="pr-dim">{sample.width} × {sample.height} px</span>}
          <div>{magnify()}<button type="button" className="pr-action" onClick={() => setFull(true)}><ArrowsOutSimpleIcon/>大图查看</button></div>
        </div>
        {done && sample.visualNote && <p className="pr-visual-note">{sample.visualNote}</p>}
      </div>
      <aside className="pr-sidebar">
        <div className="pr-run-summary">
          <p className="pr-engine">本机预标注演示</p>
          <h3 role="status" aria-live="polite">{status}</h3>
          {done ? <p className="pr-run-line"><strong>{run.record.regionCount}</strong> 处预标注 · {run.record.classCount} 类可见问题</p> :
            <p className="pr-run-line">{run.phase === 'error' ? run.message : working ? '正在本地处理当前样张。' : '点击运行，在当前设备上校验图像并回放人工预标注。'}</p>}
          <button type="button" disabled={working} onClick={execute} className="pr-run-button">
            {done || run.phase === 'error' ? <ArrowClockwiseIcon/> : <PlayIcon weight="fill"/>}
            {working ? '运行中…' : done ? '重新运行' : run.phase === 'error' ? '重试检测' : '运行端侧检测'}
          </button>
          {done && <p className="pr-elapsed">本机图像校验与局部裁切 {run.record.durationMs} ms</p>}
        </div>
        {done && <div className="pr-results">
          <div className="pr-sidebar-title"><h3>可见问题明细</h3><span>{run.record.regionCount} 处</span></div>
          {hasBoxes ? <div className="pr-regions" role="group" aria-label="选择检测点以放大">
            {sample.regions.map((r, i) => <button key={i} type="button" className="pr-region" aria-pressed={selected === i}
              aria-label={'放大检测点 ' + number(i) + '，' + pointName(r) + '，' + r.label} onClick={() => focus(i)}>
              <img className="pr-crop" src={run.previews[i]} alt=""/>
              <span className="pr-region-copy">
                <span className="pr-point">{pointName(r)}</span>
                <span className="pr-region-name"><b style={{background:regionColor(sample, r.label)}}>{number(i)}</b>{r.label}</span>
                {r.note && <span className="pr-region-note">{r.note}</span>}
              </span>
            </button>)}
          </div> : <p className="pr-empty">本图未标外观异常。</p>}
        </div>}
        {!!sample.checkpoints?.length && <section className="pr-plan">
          <div className="pr-sidebar-title"><h3>本件检查点</h3><span>{sample.checkpoints.length} 项</span></div>
          <ul>{sample.checkpoints.map(p => {
            const indices = done ? sample.regions.flatMap((r, i) => r.point === p.name ? [i] : []) : []
            const content = <><span><small>{p.category}</small><strong>{p.name}</strong></span>
              <em className={indices.length ? 'pr-attention' : ''}>{done ? indices.length ? indices.length + ' 处标记' : '未标异常' : '待检测'}</em></>
            return <li key={p.name}>{indices.length ?
              <button type="button" title={'查看' + p.name + '的首处标记'} onClick={() => focus(indices[0])}>{content}</button> :
              <div>{content}</div>}</li>
          })}</ul>
        </section>}
      </aside>
    </div>
    {done && sample.mediaKind !== 'generated' && <footer className="pr-credit"><span><strong>原图编号</strong> {sample.originalId}</span>
      <span>{sample.author} · {sample.license}</span>
      {sample.sourceUrl && <a href={sample.sourceUrl} target="_blank" rel="noreferrer">原始出处 <ArrowSquareOutIcon/></a>}
    </footer>}
    {full && <dialog className="pr-dialog" ref={dialog} aria-labelledby={titleId} onClose={() => setFull(false)}
      onKeyDown={e => {if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {e.preventDefault(); turn(e.key === 'ArrowLeft' ? -1 : 1)}}}>
      <div className="pr-dialog-body">
        <header className="pr-dialog-head"><h2 id={titleId}>{layerTitle}</h2>
          <button type="button" className="pr-action" onClick={() => dialog.current?.close()} aria-label="关闭大图"><XIcon/></button></header>
        {done && <div className="pr-dialog-tools">{modes()}{magnify()}</div>}
        {imageView(true)}
        <div className="pr-dialog-foot">
          {current && <div className="pr-stepping"><button type="button" aria-label="上一个检测点" className="pr-action" disabled={sample.regions.length < 2} onClick={() => turn(-1)}><CaretLeftIcon/></button>
            <span aria-live="polite">{number(selected)} / {number(sample.regions.length - 1)} · {pointName(current)} · {current.label}</span>
            <button type="button" aria-label="下一个检测点" className="pr-action" disabled={sample.regions.length < 2} onClick={() => turn(1)}><CaretRightIcon/></button></div>}
          <button type="button" className="pr-action" onClick={() => dialog.current?.close()}><ArrowsInSimpleIcon/>退出大图</button>
        </div>
      </div>
    </dialog>}
  </section>
}

export function Reader(props: ReaderProps) {
  return <ReaderBody key={props.sample.id} {...props}/>
}
