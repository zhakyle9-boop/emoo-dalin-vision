import { readFile, readdir, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { build } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const publicDir = path.join(root, 'public')
const mime = { '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' }
const resources = {}
async function collect(directory) {
  for (const name of (await readdir(directory)).sort()) {
    const file = path.join(directory, name)
    const ext = path.extname(name)
    if (!ext) { await collect(file); continue }
    if (!mime[ext]) throw Error('Unexpected file in public: ' + name)
    const relative = path.relative(publicDir, file).split(path.sep).join('/')
    resources['/' + relative] = 'data:' + mime[ext] + ';base64,' + (await readFile(file)).toString('base64')
  }
}
await collect(path.join(publicDir, 'inspection'))
const buildResult = await build({
  configFile: false, root, publicDir: false, esbuild: { jsx: 'automatic' },
  build: {
    write: false, cssCodeSplit: false,
    rollupOptions: { input: path.join(root, 'src/main.tsx'), output: { format: 'iife', inlineDynamicImports: true } },
  },
})
const assets = buildResult.output
const js = assets.find(f => f.type === 'chunk')?.code
const css = assets.find(f => f.type === 'asset' && f.fileName.endsWith('.css'))?.source
if (!js || !css || assets.length !== 2) throw Error('Expected one script and one stylesheet')
const notices = [await readFile(path.join(root, 'NOTICE.md'), 'utf8')]
for (const name of ['react', 'react-dom', 'scheduler', '@phosphor-icons/react']) {
  notices.push(name + '\n' + await readFile(path.join(root, 'node_modules', name, 'LICENSE'), 'utf8'))
}
const safeJSON = value => JSON.stringify(value).replaceAll('<', '\\u003c')
const html = [
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>大林机械 · 摩托车架端侧检测台</title>',
  '<style>' + String(css).replace(/<\/style/gi, '<\\/style') + '</style></head><body><div id="root"></div>',
  '<script type="application/json" id="source-notices">' + safeJSON(notices) + '</script>',
  '<script>window.dalinDemoAssets=' + safeJSON(resources) + '</script>',
  '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script></body></html>',
].join('\n')
const output = path.resolve(root, '../index.html')
const temporary = output + '.' + process.pid + '.tmp'
await writeFile(temporary, html)
await rename(temporary, output)
console.log('Generated ../index.html with ' + Object.keys(resources).length + ' local assets.')
