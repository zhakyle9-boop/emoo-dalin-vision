// The index has MP4 headers and sample positions. Video data is loaded from the
// publisher in a loopback-only Vite process and released after idle time or exit.
import { once } from 'node:events'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import index from './official-media-index.json' with { type: 'json' }

const run = promisify(execFile)
const prefix = '/__dalin_media/'
const maxBlock = 3 * 1024 * 1024
const maxResident = 80 * 1024 * 1024
const idleLifetime = 30 * 60_000
const parallelReads = 3
const loopback = /^(?:127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/
const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/

function layout(id, entry) {
  const header = Buffer.from(entry.header, 'base64')
  const blocks = []
  let dest = header.length
  for (const [source, size] of entry.samples) {
    const final = source + size - 1
    let position = source
    while (position <= final) {
      let block = blocks.at(-1)
      if (!block || position >= block.first + maxBlock) {
        block = { id, first: position, last: position, dest, size: 0, pieces: [] }
        blocks.push(block)
      }
      const last = Math.min(final, block.first + maxBlock - 1)
      const count = last - position + 1
      block.pieces.push([position - block.first, count])
      block.last = last
      block.size += count
      dest += count
      position = last + 1
    }
  }
  return { header, blocks, length: dest }
}

function parseRange(value, size) {
  if (!value) return [0, size - 1]
  const range = /^bytes=(\d*)-(\d*)$/.exec(value)
  if (!range || (!range[1] && !range[2])) return null
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
  return start <= end && start < size ? [start, end] : null
}

function publisherReader(root) {
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
  const script = path.join(root, 'tools/read-official-range.py')
  return async (block) => {
    const { stdout } = await run(python, [script, block.id, String(block.first), String(block.last)], {
      encoding: 'buffer', timeout: 80_000, maxBuffer: maxBlock + 8192, windowsHide: true,
    })
    return stdout
  }
}

function makeStore(readRange) {
  // The finite block list fixes the key space to the three verified windows;
  // each in-flight request is shared across overlapping browser ranges.
  const pending = new Map()
  const ready = new Map()
  const queue = []
  let active = 0
  let resident = 0
  function remove(key) {
    const entry = ready.get(key)
    if (!entry) return
    clearTimeout(entry.timer)
    resident -= entry.bytes.length
    ready.delete(key)
  }
  function touch(key, bytes) {
    remove(key)
    while (resident + bytes.length > maxResident) remove(ready.keys().next().value)
    const timer = setTimeout(() => remove(key), idleLifetime)
    timer.unref()
    ready.set(key, { bytes, timer })
    resident += bytes.length
    return bytes
  }
  async function load(key, block) {
    if (active >= parallelReads) await new Promise(resolve => queue.push(resolve))
    else active++
    try {
      const bytes = await readRange(block)
      if (bytes.length !== block.last - block.first + 1) throw new Error('Incomplete official range')
      const video = Buffer.allocUnsafe(block.size)
      let offset = 0
      for (const [start, count] of block.pieces) {
        bytes.copy(video, offset, start, start + count)
        offset += count
      }
      return touch(key, video)
    } finally {
      pending.delete(key)
      const next = queue.shift()
      if (next) next()
      else active--
    }
  }
  return (block) => {
    const key = index.etag + '/' + block.first + '-' + block.last
    if (ready.has(key)) return Promise.resolve(touch(key, ready.get(key).bytes))
    if (!pending.has(key)) {
      const promise = load(key, block)
      promise.catch(() => {}) // A client may disconnect before its next block is consumed.
      pending.set(key, promise)
    }
    return pending.get(key)
  }
}

export function createOfficialMediaMiddleware(root, readRange = publisherReader(root)) {
  const clips = new Map(Object.entries(index.clips).map(([id, entry]) => [prefix + id + '.mp4', layout(id, entry)]))
  const read = makeStore(readRange)

  async function sendExcerpt(req, res, clip, [start, end]) {
    const controller = new AbortController()
    res.once('close', () => controller.abort())
    const send = async (bytes) => {
      controller.signal.throwIfAborted()
      if (!res.write(bytes)) await once(res, 'drain', { signal: controller.signal })
    }
    try {
      res.writeHead(req.headers.range ? 206 : 200, {
        'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Content-Type': 'video/mp4',
        'Content-Length': end - start + 1, 'Cross-Origin-Resource-Policy': 'same-origin',
        ...(req.headers.range ? { 'Content-Range': 'bytes ' + start + '-' + end + '/' + clip.length } : {}),
      })
      if (req.method === 'HEAD') return res.end()
      if (start < clip.header.length) await send(clip.header.subarray(start, end + 1))
      const blocks = clip.blocks.filter(b => b.dest + b.size > start && b.dest <= end)
      for (let current = 0; current < blocks.length; current++) {
        controller.signal.throwIfAborted()
        // Start a bounded lookahead. The store merges duplicate network work.
        const block = blocks[current]
        const currentData = read(block)
        for (let i = current + 1; i < Math.min(blocks.length, current + parallelReads); i++) {
          read(blocks[i])
        }
        const data = await currentData
        await send(data.subarray(Math.max(0, start - block.dest), Math.min(block.size, end - block.dest + 1)))
      }
      res.end()
    } catch {
      res.destroy()
    }
  }

  return (req, res, next) => {
    if (!req.url?.startsWith(prefix)) return next()
    if (!loopback.test(req.socket.remoteAddress ?? '') || !localHost.test(req.headers.host ?? '') ||
        req.headers['sec-fetch-site'] === 'cross-site') return res.writeHead(403).end()
    const clip = clips.get(req.url)
    if (!clip) return res.writeHead(404).end()
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    const interval = parseRange(req.headers.range, clip.length)
    if (!interval) return res.writeHead(416, { 'Content-Range': 'bytes */' + clip.length }).end()
    void sendExcerpt(req, res, clip, interval)
  }
}

export function officialMediaPlugin(root) {
  const install = (server) => { server.middlewares.use(createOfficialMediaMiddleware(root)) }
  return { name: 'dalin-local-official-media', configureServer: install, configurePreviewServer: install }
}
