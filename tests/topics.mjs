// Run with node tests/topics.mjs. Only the local demo and saved references are used.
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const width = 1366, height = 768
const threshold = 0.1, target = 2
const out = 'reports/topics'
const labels = { industry: '行业导航', projects: '项目导航' }
const account = [[1276,67,76,16], [1274,90,80,16]]
// Exact bounds of opaque #ddd placeholders in the saved 1366 px references.
// Each rectangle is [x, y, width, height]. Fail if a reference stops matching.
const masks = {
  监测告警: [...account, [17,420,263,152], [1086,141,263,574]],
  油机发电: [...account, [1086,154,263,554]],
  光伏发电: account,
  路灯节能: [...account, [1086,122,263,114]],
  备电管理: [...account, [1086,172,263,96], [1086,351,263,369]],
  汽车充电: [...account, [1086,370,263,345]],
  照明节能: [...account, [1086,589,263,136]],
  industry: [],
  projects: [[180,70],[430,71],[680,71]].flatMap(([y,h]) =>
    [[176,236],[518,235],[859,235]].map(([x,w]) => [x,y,w,h]))
}
const report = { date: new Date().toISOString(), width, height, threshold, target, masks, comparisons: [], issues: [] }
const versions = ['html','vue']
const pairs = [['reference','html'], ['reference','vue'], ['html','vue']]
const file = (id,version) => version === 'reference'
  ? 'reference/'+id+'-1366.png' : out+'/'+id+'-'+version+'.png'
const percent = rate => rate.toFixed(3)+'%'
const link = path => path.startsWith('reports/') ? path.slice('reports/'.length) : '../'+path
const server = createServer()
await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
const port = server.address().port
await new Promise(resolve => server.close(resolve))
const origin = 'http://127.0.0.1:'+port
mkdirSync(out, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'energy-topics-'))
const env = {...process.env, PORT:String(port), DB_FILE:join(temp,'topics.sqlite'), CATALOG_FILE:'reference/catalog.json'}
let browser, started = false

async function capture(id,version) {
  const page = await browser.newPage({viewport:{width,height}, deviceScaleFactor:1, locale:'zh-CN', serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const failure = message => report.issues.push(version+' '+id+' '+message)
  page.on('pageerror', error => failure(error.message))
  page.on('console', message => { if (message.type()==='error') failure(message.text().slice(0,260)) })
  page.on('response', response => {
    if (response.status()>=400) failure(response.status()+' '+new URL(response.url()).pathname)
  })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin===origin || ['data:','blob:'].includes(url.protocol)) return route.continue()
    failure('检测到外部依赖 '+url.origin)
    return route.abort()
  })
  try {
    const base = origin+'/'+version+'/#/'
    if (id in labels) {
      await page.goto(base+'nav')
      await page.locator('.portal-business').first().waitFor()
      await page.locator('.portal-tabs [data-tab="'+(id==='industry'?1:2)+'"]').click()
      await page.locator(id==='industry'?'.portal-industry':'.portal-project-open').first().waitFor()
    } else {
      await page.goto(base+'panorama')
      const selector = '.es-header [data-e="navigate:'+id+'"]'
      await page.locator(selector).click()
      await page.locator(selector+'.on').waitFor()
    }
    await page.mouse.move(0,0)
    await page.waitForLoadState('networkidle')
    await page.evaluate(async () => {
      await document.fonts.ready
      for (const video of document.querySelectorAll('video')) {
        video.pause()
        if (video.readyState < 2) throw Error('视频资源未加载')
        video.currentTime = 0
      }
      // Off-screen lazy project covers can otherwise wait for a scroll indefinitely.
      const images = [...document.images].filter(image => image.src)
      for (const image of images) image.loading = 'eager'
      const backgrounds = new Set()
      for (const element of document.querySelectorAll('.portal-stage,.portal-root,.es-root,.es-world,.es-bg,.es-terrain')) {
        for (const match of getComputedStyle(element).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) backgrounds.add(match[1])
      }
      for (const src of backgrounds) {
        const image = new Image()
        image.src = src
        images.push(image)
      }
      await Promise.race([
        Promise.all(images.map(image => image.decode())),
        new Promise((_, reject) => setTimeout(() => reject(Error('图片解码超时')), 10000))
      ])
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    assert.equal(await page.getByText('本地列表加载失败').count(), 0)
    await page.screenshot({path:file(id,version), animations:'disabled', caret:'hide'})
  } finally {
    await page.close()
  }
}

function readImage(id,version) {
  const image = PNG.sync.read(readFileSync(file(id,version)))
  assert.equal(image.width,width)
  assert.equal(image.height,height)
  return image.data
}

function compare(id,before,after) {
  const ref = readImage(id,before), actual = readImage(id,after)
  const diff = new PNG({width,height})
  // Preserve original pixels for pixelmatch's antialiasing checks at mask edges.
  let changed = pixelmatch(ref, actual, diff.data, width, height, {threshold, includeAA:false, diffMask:true})
  let masked = 0
  for (const [x,y,w,h] of before==='reference'?masks[id]:[]) {
    for (let row=y;row<y+h;row++) {
      for (let col=x;col<x+w;col++) {
        const i = (row*width+col)*4
        assert.equal(ref.readUInt32BE(i),0xddddddff,id+' 脱敏占位区有变动')
        if (diff.data[i+3]) changed--
        diff.data.fill(0,i,i+4)
        masked++
      }
    }
  }
  const compared = width*height-masked
  const rate = 100*changed/compared
  const path = out+'/'+id+'-'+before+'-'+after+'-diff.png'
  writeFileSync(path, PNG.sync.write(diff))
  report.comparisons.push({id,before,after,masked,compared,changed,rate,path,withinTarget:rate<=target})
  console.log(id,before,after,percent(rate))
}

function publish() {
  const results = report.comparisons
  const exceeded = results.filter(result=>!result.withinTarget)
  const lines = [
    '# 专题大屏与导航页截图对比','',
    '本轮使用 Chrome '+report.browser+'，视口 1366 × 768，设备像素比 1。运行时间为 '+report.date+'。','',
    '共完成 '+results.length+' 组对比，其中 '+(results.length-exceeded.length)+' 组达到 2% 目标，'+exceeded.length+' 组超出目标。浏览器及执行异常共 '+report.issues.length+' 条。','',
    '双版本均从全景页点击专题入口，从平台导航切换行业和项目标签。测试使用独立端口及临时 SQLite 数据库，原站图片只取自本地 reference 目录。','',
    '点击页面名称打开原站脱敏图，点击百分比打开透明底红色差异图。原站两列按剩余有效像素计，双版本列按全图计。','',
    '| 页面 | 本地截图 | 原站已遮挡面积 | 原站与 HTML | 原站与 Vue | HTML 与 Vue |',
    '|---|---|---:|---:|---:|---:|'
  ]
  for (const id of Object.keys(masks)) {
    const screenshots = versions.map(v=>'['+v.toUpperCase()+']('+link(file(id,v))+')').join(' · ')
    const excluded = masks[id].reduce((sum,[,,w,h])=>sum+w*h,0)
    const cells = pairs.map(([before,after]) => {
      const row = results.find(r=>r.id===id && r.before===before && r.after===after)
      if (!row) return '未完成'
      const text = '['+percent(row.rate)+']('+link(row.path)+')'
      return row.withinTarget ? text : '**'+text+'**'
    })
    const label=labels[id]||id
    const ref=existsSync(file(id,'reference'))?'['+label+']('+link(file(id,'reference'))+')':label+'（无基准）'
    lines.push('| '+ref+' | '+screenshots+' | '+percent(100*excluded/(width*height))+' | '+cells.join(' | ')+' |')
  }
  lines.push('','## 判定口径','',
    '- 采用 pixelmatch，阈值为 0.1，忽略抗锯齿差异。加粗表示超过 2% 的初始目标。',
    '- 仅在对比原站图时扣除基准图中已有的纯灰脱敏矩形。脚本逐像素验证占位色，保留其余地图、数字、图表和文字差异。两版本之间不扣除任何区域。',
    '- 截图使用各自初始数据，禁用过渡动画并将本地视频定格首帧。动态数据及录制时刻仍可能影响与原站的对比。遮挡区的原站细节无法核验。',
    '- 可在项目根目录运行 `node tests/topics.mjs` 复测。[详细像素计数和脱敏矩形坐标](topics/results.json) 采用左上角横坐标、纵坐标、宽、高的顺序。','')
  if (report.issues.length) lines.push('## 执行异常','',...report.issues.map(issue=>'- '+issue.replaceAll('\n',' ')),'')
  writeFileSync('reports/topics.md',lines.join('\n'))
  writeFileSync(out+'/results.json',JSON.stringify(report,null,2)+'\n')
}

try {
  execFileSync('./scripts/start.sh',{env,stdio:'inherit'})
  started = true
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
  report.browser = browser.version()
  for (const id of Object.keys(masks)) {
    const captures = await Promise.allSettled(versions.map(v=>capture(id,v)))
    captures.forEach((capture,i)=>{
      if (capture.status==='rejected') report.issues.push(versions[i]+' '+id+' '+capture.reason.message)
    })
    for (const [before,after] of pairs) {
      if (before==='reference' && !existsSync(file(id,before))) continue
      if ([before,after].some(v=>v!=='reference' && captures[versions.indexOf(v)].status!=='fulfilled')) continue
      compare(id,before,after)
    }
  }
  publish()
  if (report.issues.length) {
    console.error(report.issues)
    process.exitCode = 1
  }
} finally {
  await browser?.close()
  if (started) execFileSync('./scripts/stop.sh',{env,stdio:'inherit'})
  rmSync(temp,{recursive:true,force:true})
}
