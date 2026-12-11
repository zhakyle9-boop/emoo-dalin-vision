import { useEffect, useRef, useState } from 'react'
import {
  ArrowClockwiseIcon, ArrowRightIcon, ArrowSquareOutIcon, PauseIcon, PlayIcon,
  VideoCameraIcon,
} from '@phosphor-icons/react'
import './weld-station.css'

const videoId = 'lsufa6xXYIs'
const start = 37
const end = 52
const factory = 'https://www.evsrobot.com/motorcycle-frame-welding-robot-two-fixture-tables.html'
const report = 'https://global.kawasaki.com/en/corp/rd/magazine/184/pdf/n184en07.pdf#page=4'
export const weldSources = { factory, report }
const watch = 'https://www.youtube.com/watch?v=lsufa6xXYIs&t=37s'
const localStation = 'http://localhost:5816/screens/inspection#sample=robot-welding-real'
// Leave the cuts unhighlighted. The unobscured ear is visible for less than
// a second before the next arc starts; offer an actual paused player frame.
const cues = [
  { from: 37, until: 42.6, at: 40, label: '00:37–00:42', title: '机器人转向右侧工装台', text: '左右两台蓝色工装可见。右侧裸管架已夹紧，焊枪靠近接头后引弧。' },
  { from: 43.05, until: 43.7, at: 43.4, label: '00:43.4', title: '观察管件与带孔耳片', text: '近景中可见耳片孔、邻近管件和左侧圆柱夹具。耳片左下边缘旁还有余热亮点。' },
  { from: 44.15, until: 49.25, at: 46, label: '00:44–00:49', title: '枪嘴沿连接处移动', text: '枪嘴、电弧和烟尘清晰可见。强弧光遮住焊道表面，外观复核需要焊后取景。' },
  { from: 50.6, until: 52, at: 51, label: '00:51', title: '从侧面查看管簇', text: '镜头切至工装侧方，斜管、接头附近的余热和竖向定位件重新可见。' },
]

type Player = {
  destroy(): void
  mute(): void
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  loadVideoById(options: { videoId: string; startSeconds: number; endSeconds: number }): void
}
type Event = { target: Player; data: number }
type PlayerOptions = {
  videoId: string
  width: string
  height: string
  playerVars: Record<string, string | number>
  events: {
    onReady: (event: Event) => void
    onStateChange: (event: Event) => void
    onError: (event: Event) => void
    onAutoplayBlocked: () => void
  }
}
type YouTube = { Player: new (host: HTMLElement, options: PlayerOptions) => Player }
type YouTubeWindow = Window & { YT?: YouTube; onYouTubeIframeAPIReady?: () => void }
type State = 'idle' | 'loading' | 'buffering' | 'playing' | 'paused' | 'ended' | 'error'

let apiRequest: Promise<YouTube> | undefined
function loadYouTube() {
  const site = window as YouTubeWindow
  if (site.YT?.Player) return Promise.resolve(site.YT)
  if (apiRequest) return apiRequest
  apiRequest = new Promise<YouTube>((resolve, reject) => {
    const tag = document.createElement('script')
    const previous = site.onYouTubeIframeAPIReady
    const restore = () => {
      clearTimeout(timer)
      if (site.onYouTubeIframeAPIReady === loaded) site.onYouTubeIframeAPIReady = previous
    }
    const fail = () => {
      restore()
      tag.remove()
      apiRequest = undefined
      reject(new Error('YouTube Player API unavailable'))
    }
    const loaded = () => {
      restore()
      previous?.()
      if (site.YT?.Player) resolve(site.YT)
      else fail()
    }
    const timer = window.setTimeout(fail, 16000)
    site.onYouTubeIframeAPIReady = loaded
    tag.src = 'https://www.youtube.com/iframe_api'
    tag.onerror = fail
    document.head.appendChild(tag)
  })
  return apiRequest
}

function sourceTime(t: number) {
  return '00:' + Math.floor(t).toString().padStart(2, '0')
}

function External({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowSquareOutIcon size={13}/></a>
}

export function WeldStation({ onDefectDemo }: { onDefectDemo: () => void }) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<State>('idle')
  const [ready, setReady] = useState(false)
  const [time, setTime] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const mount = useRef<HTMLDivElement>(null)
  const player = useRef<Player | null>(null)
  const file = window.location.protocol === 'file:'

  useEffect(() => {
    if (!attempt || file || !mount.current) return
    let active = true
    let timer: number | undefined
    let playing = false
    let apiPlayer: Player | undefined
    const area = mount.current
    function failed(text: string) {
      if (!active) return
      active = false
      window.clearTimeout(watchdog)
      window.clearInterval(timer)
      apiPlayer?.destroy()
      player.current = null
      setState('error')
      setReady(false)
      setTime(null)
      setMessage(text)
    }
    const watchdog = window.setTimeout(() => failed('厂方播放器连接超时。可重试或打开厂方原页。'), 28000)
    loadYouTube().then(api => {
      if (!active) return
      const slot = document.createElement('div')
      area.replaceChildren(slot)
      apiPlayer = new api.Player(slot, {
        width: '100%', height: '100%', videoId,
        playerVars: { origin: window.location.origin, start, end, controls: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: ({ target }) => {
            if (!active) return
            window.clearTimeout(watchdog)
            player.current = target
            setReady(true)
            setState('paused')
            target.mute()
            target.loadVideoById({ videoId, startSeconds: start, endSeconds: end })
            timer = window.setInterval(() => {
              const value = target.getCurrentTime()
              setTime(Number.isFinite(value) && value >= start && value <= end ? value : null)
              // YouTube resets endSeconds after an explicit seek. Stop this
              // excerpt at its boundary if a user froze and then resumed it.
              if (playing && value >= end && value < end + 1) {
                target.pauseVideo()
                setState('ended')
              }
            }, 100)
          },
          onStateChange: ({ data }) => {
            if (!active) return
            playing = data === 1
            if (data === 1) { setState('playing'); setMessage('') }
            else if (data === 2) setState(player.current && player.current.getCurrentTime() >= end && player.current.getCurrentTime() < end + 1 ? 'ended' : 'paused')
            else if (data === 3) setState('buffering')
            else if (data === 0) setState('ended')
          },
          onError: () => failed('厂方播放器暂时无法播放该片段。可打开原始页面核对。'),
          onAutoplayBlocked: () => {
            if (active) { setState('paused'); setMessage('播放器已就绪，点击继续播放。') }
          },
        },
      })
    }).catch(() => failed('未能连接 YouTube 播放器。请检查网络或打开厂方原页。'))
    return () => {
      active = false
      window.clearTimeout(watchdog)
      window.clearInterval(timer)
      if (player.current === apiPlayer) player.current = null
      // An error may already have destroyed the attached iframe.
      if (area.querySelector('iframe')) apiPlayer?.destroy()
      area.replaceChildren()
    }
  }, [attempt, file])

  const begin = () => {
    if (!navigator.onLine) { setState('error'); setMessage('当前离线。联网后可重试或打开厂方原页。'); return }
    setReady(false)
    setTime(null)
    setMessage('')
    setState('loading')
    setAttempt(n => n + 1)
  }
  const replay = () => {
    if (!player.current) { begin(); return }
    setTime(null)
    setMessage('')
    player.current.loadVideoById({ videoId, startSeconds: start, endSeconds: end })
  }
  const freeze = (at: number) => {
    const target = player.current
    if (!target) return
    setTime(null)
    target.pauseVideo()
    target.seekTo(at, true)
    target.pauseVideo()
  }
  const states: Record<State, string> = {
    idle: '待点播', loading: '正在连接厂方播放器', buffering: '正在缓冲', playing: '正在播放',
    paused: '已暂停', ended: '片段结束', error: '暂时无法播放',
  }
  const activeCue = time !== null && state !== 'ended' ? cues.findIndex(c => time >= c.from && time < c.until) : -1
  const covered = state === 'idle' || state === 'error'
  return <section className="ws-weldstation" aria-label="机器人焊接工位实拍">
    <div className="weldstation-heading">
      <div><h2>机器人焊接工位实拍</h2><p>EVST 合作工厂 · 薄壁管式摩托车架 · 双工装台弧焊</p></div>
      <span className="weldstation-duration">原片 00:37–00:52</span>
    </div>
    <div className="weldstation-grid">
      <div className="weldstation-film">
        <div className="weldstation-monitor">
          <div ref={mount} className="weldstation-frame"/>
          {covered && <div className="weldstation-cover">
            <div className="weldstation-symbol"><VideoCameraIcon size={34} weight="regular"/></div>
            <strong>{state === 'error' ? '当前无法播放' : '车架接头机器人弧焊'}</strong>
            <p>{file ? '文件预览可从本机工作台或厂方原片打开本段。' : state === 'error' ? message : '播放 15 秒厂方原片，查看焊枪、管件与工装的位置。'}</p>
            {file
              ? <a className="weldstation-play" href={localStation} target="_blank" rel="noopener noreferrer">在本机工作台播放 <ArrowSquareOutIcon size={15}/></a>
              : <button className="weldstation-play" onClick={begin}><PlayIcon weight="fill" size={16}/>{state === 'error' ? '重新连接' : '播放厂方视频'}</button>}
            {file ? <External href={watch}>从 00:37 打开厂方原片</External> : state === 'error' && <External href={factory}>打开厂方原页</External>}
          </div>}
        </div>
        <div className="weldstation-toolbar">
          <span role="status"><i data-playing={state === 'playing'}/>{states[state]}{ready && time !== null && <> · 原片 <b>{sourceTime(time)}</b></>}</span>
          <div>{ready && state !== 'ended' && <button onClick={() => state === 'playing' ? player.current?.pauseVideo() : player.current?.playVideo()}>
            {state === 'playing' ? <PauseIcon size={14}/> : <PlayIcon size={14}/>}
            {state === 'playing' ? '暂停' : '继续播放'}</button>}
            {ready && <button onClick={replay}><ArrowClockwiseIcon size={14}/>重播片段</button>}
          </div>
        </div>
        {message && !covered && <p className="weldstation-hint" role="status">{message}</p>}
        <div className="weldstation-source"><span>视频由 EVST ROBOT 发布，点播时连接 YouTube。</span><External href={factory}>厂方原页</External></div>
      </div>
      <aside className="weldstation-cues" aria-label="按原片时间观察">
        <h3>画面观察</h3>
        {cues.map((cue, i) => <article key={cue.from} aria-current={i === activeCue ? 'step' : undefined}>
          <div className="weldstation-cue-heading"><time>{cue.label}</time>
            {ready && <button aria-label={'定格 ' + cue.label + ' ' + cue.title} onClick={() => freeze(cue.at)}>定格</button>}
          </div>
          <h4>{cue.title}</h4><p>{cue.text}</p>
        </article>)}
      </aside>
    </div>
    <div className="weldstation-evidence">
      <div><h3>焊后对照 · 管与支架焊道偏移</h3>
        <p>川崎重工技术报告第 36 页图 5 并列展示正常焊道和偏离支架的焊道，并附异常度图。</p>
        <External href={report}>查看川崎原文图 5</External>
      </div>
      <button onClick={onDefectDemo}>查看焊后缺陷演练<ArrowRightIcon size={15}/></button>
    </div>
  </section>
}
