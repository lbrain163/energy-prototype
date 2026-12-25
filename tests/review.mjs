// End-to-end review against a private SQLite copy. No requests to the reference environment.
import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const PORT = Number(process.env.REVIEW_PORT || 18445)
const origin = 'http://127.0.0.1:' + PORT
const temp = mkdtempSync(join(tmpdir(),'energy-review-'))
const env = {...process.env,PORT:String(PORT),DB_FILE:join(temp,'review.sqlite'),CATALOG_FILE:'reference/catalog.json'}
const screens = 'reports/screenshots', diffs='reports/diffs'
mkdirSync(screens,{recursive:true})
mkdirSync(diffs,{recursive:true})
const report={date:new Date().toISOString(),tests:[],issues:[],comparisons:[]}
const sizes=[{width:1366,height:768},{width:1920,height:1080}]
const versions=['html','vue']
const names={login:'登录页',panorama:'全景展示',nav:'平台导航',home:'工作台首页',p4:'点位监测',p20:'项目管理',add:'新增项目'}
const first = (page,selector)=>page.locator(selector).first()
const button = (locator,name)=>locator.getByRole('button',{name,exact:true}).first()
const field='.wb-dialog [name="项目名称"]'
const tableRows='.wb-table tbody tr'
const passed = name => { console.log('✓',name); report.tests.push(name) }
const recordIssue = text=>{if(!report.issues.includes(text))report.issues.push(text)}
let started=false, browser
async function start(){
  // Refuse to touch another instance, including a developer's existing demo.
  await new Promise((resolve,reject)=>{
    const server=createServer()
    server.once('error',reject)
    server.listen(PORT,'127.0.0.1',()=>server.close(resolve))
  })
  execFileSync('./scripts/start.sh',{env,stdio:'inherit'})
  started=true
}
function stop(){
  if(!started)return
  execFileSync('./scripts/stop.sh',{env,stdio:'inherit'})
  started=false
}
async function api(route,method='GET'){
  assert(started)
  const response=await fetch(origin+'/api/'+route,{method})
  assert.equal(response.status,200,route)
  return response.json()
}
async function makePage(version,size=sizes[0]){
  const page=await browser.newPage({viewport:size,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'})
  page.setDefaultTimeout(6500)
  const fail=text=>recordIssue(version+' '+page.url().split('#').pop()+' '+text)
  page.on('pageerror',error=>fail(error.message))
  page.on('console',msg=>{if(msg.type()==='error') fail(msg.text().slice(0,260))})
  page.on('response',r=>{if(r.status()>=400)fail(r.status()+' '+new URL(r.url()).pathname)})
  page.on('requestfailed',r=>{
    if(!r.failure()?.errorText?.includes('ERR_ABORTED'))fail('请求失败 '+new URL(r.url()).pathname)
  })
  await page.route('**/*',r=>{
    const url=new URL(r.request().url())
    if(url.origin===origin||['data:','blob:'].includes(url.protocol))return r.continue()
    fail('检测到外网依赖 '+url.origin)
    return r.abort()
  })
  return page
}
async function open(page,version,id,selector){
  await page.goto(origin+'/'+version+'/#/'+id)
  await first(page,selector).waitFor()
}
async function capture(page,version,name){
  await page.mouse.move(0,0)
  await page.evaluate(async()=>{
    await document.fonts.ready
    for(const video of document.querySelectorAll('video')){
      video.pause()
      if(video.readyState<2) await new Promise((resolve,reject)=>{
        if(video.error) return reject(Error('视频资源不可用'))
        video.addEventListener('loadeddata',resolve,{once:true})
        video.addEventListener('error',reject,{once:true})
        setTimeout(()=>reject(Error('视频加载超时')),4000)
      })
      video.currentTime=0
    }
    const images=[...document.images].filter(img=>img.currentSrc)
    // Wait for CSS-painted art too. A large background may have painted only
    // its first rows when the entry form becomes interactive.
    const backgrounds=new Set()
    for(const element of document.querySelectorAll('.portal-stage,.portal-root,.es-root,.es-world')){
      for(const match of getComputedStyle(element).backgroundImage.matchAll(/url\("([^"]+)"\)/g))backgrounds.add(match[1])
    }
    for(const src of backgrounds){
      const image=new Image()
      image.src=src
      images.push(image)
    }
    await Promise.all(images.map(img=>img.decode()))
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
  const file=screens+'/'+version+'-'+name+'-'+page.viewportSize().width+'.png'
  await page.screenshot({path:file, animations:'disabled',caret:'hide'})
}
async function visuals(version,size){
  const p=await makePage(version,size)
  try {
    await open(p,version,'login','.portal-submit')
    await capture(p,version,'login')
    await Promise.all([
      p.waitForResponse(r=>r.url().includes('/api/records/p213?') && r.ok()),
      p.locator('.portal-submit').click()
    ])
    await first(p,'.es-header').waitFor()
    await first(p,'.es-feed button').waitFor()
    await capture(p,version,'panorama')
    await p.locator('[data-e="navigate:nav"]').click()
    await first(p,'.portal-business').waitFor()
    await capture(p,version,'nav')
    await p.locator('.portal-console').click()
    await first(p,'.hm-plot canvas').waitFor()
    await first(p,'.hm-orders tbody tr').waitFor()
    await capture(p,version,'home')
    for(const id of ['g2','g3','p4'])await p.locator('.wb-entry[data-id="'+id+'"]').click()
    await first(p,'.wb-card').waitFor()
    await capture(p,version,'p4')
    for(const id of ['g18','g19','p20'])await p.locator('.wb-entry[data-id="'+id+'"]').click()
    await first(p,tableRows).waitFor()
    await capture(p,version,'p20')
    await button(p,'新增').click()
    await first(p,field).waitFor()
    await capture(p,version,'add')
    await button(p.locator('.wb-dialog'),'取消').click()
    await first(p,'.wb-dialog').waitFor({state:'hidden'})
    passed(version+' '+size.width+'×'+size.height+' 登录、全景、平台导航、控制台、菜单跳转、项目弹窗取消及截图')
  } finally {await p.close()}
}
async function search(p,name){
  await p.locator('.wb-query [name="项目名称"]').fill(name)
  await Promise.all([
    p.waitForResponse(r=>r.url().includes('/api/records/p20?')&&r.ok()),
    first(p,'.wb-query .wb-search .primary').click()
  ])
}
async function add(p,name){
  await button(p,'新增').click()
  await first(p,field).fill(name)
  await button(p.locator('.wb-dialog'),'保存').click()
  await first(p,'.wb-dialog').waitFor({state:'hidden'})
  await p.locator(tableRows).filter({hasText:name}).first().waitFor()
}
async function edit(p,name,updated){
  await button(p.locator(tableRows).filter({hasText:name}).first(),'编辑').click()
  assert.equal(await first(p,field).inputValue(),name)
  await first(p,field).fill(updated)
  await button(p.locator('.wb-dialog'),'保存').click()
  await first(p,'.wb-dialog').waitFor({state:'hidden'})
}
async function exercise(version){
  const p=await makePage(version)
  try{
    await open(p,version,'p4','.wb-card')
    await button(p,'展开').click()
    await first(p,'.wb-query [name="业务编码"]').waitFor()
    await first(p,'.wb-query [name="业务编码"]').fill('BIZ-01')
    await first(p,'.wb-query [name="通信状态"]').selectOption({label:'在线'})
    await first(p,'.wb-query .wb-search .primary').click()
    await p.waitForFunction(()=>document.querySelectorAll('.wb-card').length===1)
    await button(p,'重置').click()
    await p.waitForFunction(()=>document.querySelectorAll('.wb-card').length===10)
    await button(p,'收起').click()
    passed(version+' 点位扩展字段、组合筛选和重置')
    await button(p.locator('.wb-card').first(),'详情').click()
    await first(p,'.wb-dialog').waitFor()
    await button(p.locator('.wb-dialog'),'关闭').click()
    await first(p,'.wb-dialog').waitFor({state:'hidden'})
    await first(p,'[title="列表视图"]').click()
    await first(p,tableRows).waitFor()
    await first(p,'[title="卡片视图"]').click()
    await first(p,'.wb-card').waitFor()
    const [download] = await Promise.all([p.waitForEvent('download'),button(p,'导出').click()])
    assert.match(download.suggestedFilename(),/\.csv$/)
    assert.equal(await download.failure(),null)
    passed(version+' 点位详情、关闭、视图切换和 CSV 导出')
    await open(p,version,'p20',tableRows)
    const row=first(p,tableRows)
    const old=await row.innerText()
    await first(p,'.wb-pager [aria-label="下一页"]').click()
    await p.waitForFunction(old=>document.querySelector('.wb-table tbody tr')?.innerText!==old && document.querySelector('.wb-table tbody tr'),old)
    await first(p,'.wb-pager [aria-label="上一页"]').click()
    await p.waitForFunction(old=>document.querySelector('.wb-table tbody tr')?.innerText===old,old)
    await search(p,'没有此项目_778801')
    await first(p,'.wb-empty').waitFor()
    await button(p,'重置').click()
    await row.waitFor()
    await first(p,'.wb-table thead th:nth-child(2)').click()
    await p.waitForFunction(()=>/[↑↓]/.test(document.querySelector('.wb-table thead th:nth-child(2)')?.innerText))
    await button(p,'重置').click()
    passed(version+' 项目翻页、搜索空状态、重置和排序')
    await button(p,'新增').click()
    await button(p.locator('.wb-dialog'),'保存').click()
    await first(p,'.wb-dialog .wb-error').waitFor()
    await button(p.locator('.wb-dialog'),'取消').click()
    const name='本地验证项目 '+version
    await add(p,name)
    await search(p,name)
    await p.waitForFunction(()=>document.querySelectorAll('.wb-table tbody tr').length===1)
    await edit(p,name,name+' 已更新')
    await p.locator(tableRows).filter({hasText:name+' 已更新'}).first().waitFor()
    await button(row,'删除').click()
    await button(p.locator('.wb-dialog'),'确定').click()
    await first(p,'.wb-empty').waitFor()
    passed(version+' 项目必填校验、新增、查询命中、编辑回填、保存和删除')
  }finally {await p.close()}
}
async function businessFeatures(version) {
  const p=await makePage(version)
  try{
    await open(p,version,'p8',tableRows)
    const originalCount=await p.locator('.wb-table thead th').count()
    await button(p,'字段').click()
    await first(p,'.wb-dialog [type="checkbox"]').uncheck()
    await button(p.locator('.wb-dialog'),'确定').click()
    assert.equal(await p.locator('.wb-table thead th').count(),originalCount-1)
    passed(version+' 备电监测字段显隐')
    await open(p,version,'p29','.wb-tree>aside button:nth-of-type(2)')
    await first(p,tableRows).waitFor()
    await first(p,'.wb-tree>aside button:nth-of-type(2)').click()
    await p.waitForFunction(()=>document.querySelectorAll('.wb-table tbody tr').length===1)
    await first(p,'.wb-table tbody [type=checkbox]').check()
    await button(p,'开灯').click()
    await button(p.locator('.wb-dialog'),'取消').click()
    assert.equal((await api('records/p29/1')).最近操作,undefined)
    await button(p,'开灯').click()
    await button(p.locator('.wb-dialog'),'确定').click()
    await first(p,'.wb-dialog').waitFor({state:'hidden'})
    assert.equal((await api('records/p29/1')).最近操作,'开灯')
    passed(version+' 树节点筛选、选择、取消以及隔离库内模拟控制')
    await open(p,version,'p49','.wb-chart canvas')
    await button(p,'导入').click()
    const {columns}= (await api('catalog')).pages.find(item=>item.id==='p49')
    const csvField=value=>'"'+String(value).replaceAll('"','""')+'"'
    const values=columns.map((name,index)=>index===0?'演示,复验':name.includes('日期')?'2026-12-15':String(index))
    const csv=[columns,values].map(row=>row.map(csvField).join(',')).join('\r\n')
    await p.locator('.wb-dialog [type=file]').setInputFiles({
      name:'验证.csv',mimeType:'text/csv',buffer:Buffer.from(csv)
    })
    await button(p.locator('.wb-dialog'),'确定').click()
    await p.locator(tableRows).filter({hasText:'演示,复验'}).first().waitFor()
    passed(version+' 图表渲染、带引号 CSV 导入和记录回显')
    await open(p,version,'p53','.wb-chart canvas')
    const [response]=await Promise.all([
      p.waitForResponse(r=>r.url().includes('/api/records/p53?') && r.ok()),
      button(p,'按地市').click()
    ])
    const result=await response.json()
    assert(result.items.length>0 && result.items.every(item=>item.分类==='按地市'))
    await first(p,'.wb-subtabs button.active').waitFor()
    assert.equal((await first(p,'.wb-subtabs button.active').innerText()).trim(),'按地市')
    passed(version+' 光伏稽核标签页切换和分类筛选')
    await first(p,'.wb-tools>.wb-search').click()
    await first(p,'.wb-results input').fill('点位监测')
    await first(p,'.wb-results button').click()
    await first(p,'.wb-card').waitFor()
    passed(version+' 全局菜单搜索与页面跳转')
    await button(first(p,'.wb-card'),'AI健康度分析').click()
    await first(p,'.wb-dialog .wb-details').getByText('演示健康度').waitFor()
    await button(p.locator('.wb-dialog'),'关闭').click()
    await open(p,version,'p5','.wb-card')
    assert.equal((await first(p,'.wb-card strong').innerText()).trim(),(await api('records/p5/1')).设备名称)
    passed(version+' 点位模拟分析和设备卡片标题')
    await open(p,version,'p298',tableRows)
    await button(p,'上传图片').click()
    await first(p,'.wb-dialog input[type=file]').setInputFiles('shared/art/consoleIcon.png')
    await first(p,'.wb-upload img').waitFor()
    await button(p.locator('.wb-dialog'),'保存').click()
    await first(p,'.wb-photo').click()
    await first(p,'.wb-details img').waitFor()
    assert((await first(p,'.wb-details img').getAttribute('src')).startsWith('data:image/png;base64,'))
    await button(p.locator('.wb-dialog'),'关闭').click()
    passed(version+' 本地图片上传与预览')
    await open(p,version,'p79','.wb-chart canvas')
    const [monthly]=await Promise.all([
      p.waitForResponse(r=>r.url().includes('/api/records/p79?')&&r.ok()),button(p,'月').click()
    ])
    const matches=await monthly.json()
    assert(matches.total>0 && matches.items.every(row=>row.分类==='月'))
    passed(version+' 精确匹配月度标签，排除上月和当月')
  } finally {await p.close()}
}
async function persistence(){
  const html=await makePage('html'),vue=await makePage('vue')
  const name='跨版本联动演示', changed=name+' 已通过'
  try{
    await open(html,'html','p20',tableRows)
    await open(vue,'vue','p20',tableRows)
    const before=await api('records/p20')
    await add(html,name)
    await search(vue,name)
    await vue.locator(tableRows).filter({hasText:name}).first().waitFor()
    await edit(vue,name,changed)
    await search(html,name)
    await html.locator(tableRows).filter({hasText:changed}).first().waitFor()
    passed('HTML 新增 → Vue 查询并编辑 → HTML 重新查询')
    for (const version of versions) {
      const portal=await makePage(version)
      try {
        await open(portal,version,'nav','.portal-business')
        await portal.locator('.portal-tabs [data-tab="2"]').click()
        await portal.getByRole('searchbox').fill(changed)
        const card=portal.locator('.portal-project').filter({hasText:changed})
        await card.waitFor()
        await card.locator('.portal-like').click()
        await portal.locator('[data-action="favorites"]').click()
        assert.equal(await portal.locator('.portal-project').count(),1)
        await card.locator('.portal-project-open').click()
        await portal.locator('.es-screen').waitFor()
        passed(version+' 项目导航查找跨版本修改、收藏、过滤和进入专题')
      } finally {await portal.close()}
    }
    stop()
    await start()
    for(const p of [html,vue]){
      await p.reload()
      await p.locator(tableRows).filter({hasText:changed}).first().waitFor()
    }
    passed('JDK 服务重启后两版均读取已修改记录')
    await first(html,'.wb-tools>.wb-more').click()
    await button(html,'重置演示数据').click()
    await button(html.locator('.wb-dialog'),'确定').click()
    await first(html,'.wb-dialog').waitFor({state:'hidden'})
    assert.deepEqual(await api('records/p20'),before)
    for(const p of [html,vue]){
      await search(p,name)
      await first(p,'.wb-empty').waitFor()
    }
    passed('SQLite 一键恢复初始样本，两个前端重新查询均为空')
  }finally {await html.close();await vue.close()}
}
// Coordinates match the privacy redactions in the captured source. Only exercise
// these on comparisons to the original. HTML vs Vue always uses the full frame.
function privacyMask(name,w,h){
  const masks=[]
  if(name==='login')masks.push(w===1366?[1048,420,88,29]:[1473,591,123,40])
  if(name==='panorama'){
    masks.push([w-92,65,82,43])
    if(w===1366) masks.push([1086,386,264,138],[1086,574,264,152])
    else masks.push([1526,543,370,192],[1526,807,370,213])
  }
  if(['home','p4','p20','add'].includes(name))masks.push([w-190,0,190,60],[w-92,65,82,43])
  if(name==='home' && w===1920){
    for(let i=0;i<3;i++)masks.push([286,919+40*i,1033,22])
  }
  if(name==='p20' || name==='add'){
    for(let i=0;i<10;i++){
      const y=273+i*45
      if(name==='add' && y<716) continue
      for(const [x,length] of [[260,70],[340,170],[520,70],[600,70],[680,70],[760,w-1060]])masks.push([x,y,length,20])
    }
  }
  if(name==='p4'){
    const step=(w-270)/2
    for(let y=270;y<h-60;y+=208){
      for(let x of [260,260+step]){
        masks.push([x+8,y+10,238,28])
        for(let j=0;j<3 && y+58+j*28<h-60;j++){
          masks.push([x+(j===2?94:122),y+58+j*28,175,22])
          masks.push([x+Math.floor(step/2)+(j===2?68:98),y+58+j*28,150,22])
        }
      }
    }
  }
  return masks
}
function compare(name,size,a,b) {
  const {width:w,height:h}=size
  const filename=part=>part==='reference'?'reference/'+name+'-'+w+'.png':screens+'/'+part+'-'+name+'-'+w+'.png'
  const left=filename(a),right=filename(b)
  if(!existsSync(left) || !existsSync(right))return null
  const images=[left,right].map(path=>PNG.sync.read(readFileSync(path)))
  for(const png of images)assert.deepEqual([png.width,png.height],[w,h],left)
  const mask=new Uint8Array(w*h)
  if(a==='reference'){
    for(const [x,y,width,height] of privacyMask(name,w,h)){
      for(let j=y;j<Math.min(h,y+height);j++)mask.fill(1,j*w+x,j*w+Math.min(x+width,w))
    }
  }
  let denominator=w*h
  for(let i=0;i<mask.length;i++)if(mask[i]){
    denominator--
    for (const image of images) image.data.writeUInt32BE(0xddddddff,4*i)
  }
  const output=new PNG({width:w,height:h})
  const mismatch=pixelmatch(images[0].data,images[1].data,output.data,w,h,{threshold:0.1,includeAA:false})
  const percentage=100*mismatch/denominator
  const diff=diffs+'/'+name+'-'+w+'-'+a+'-'+b+'.png'
  writeFileSync(diff,PNG.sync.write(output))
  const entry={name,width:w,height:h,source:left,target:right,masked:w*h-denominator,compared:denominator,different:mismatch,percentage,diff,goalMet:percentage<=2}
  report.comparisons.push(entry)
  return entry
}
function saveReport(){
  const md=['# 双版本自动化验收记录','',
    report.date+' · Chromium · 1× · zh-CN','',
    '使用独立端口 '+PORT+' 和临时 SQLite 数据库。脚本从本地样本初始化，拦截并记录所有非本地网络依赖。仅在隔离库内增删改、重启和重置。','',
    '## 功能检查','', ...report.tests.map(name=>'- 通过 · '+name),'',
    '## 运行异常','',...(report.issues.length?report.issues.map(e=>'- '+e.replaceAll('\n',' ')):['未发现脚本异常、页面错误、HTTP 错误或外部请求。']),'',
    '## 视觉对比','',
    '链接指向截图或标红差异图。pixelmatch 按 0.1 的颜色阈值逐像素比较，忽略抗锯齿差异。差异率为不匹配像素数除以未遮挡像素数，目标为 2% 以内。超出目标的页面保留为待校准项，不计入功能通过数。','',
    '对照原站时，同位置遮挡原图已脱敏的验证码、账号、告警和工单滚动内容、工单行、项目表及点位卡片业务值。未遮挡地图、图表、控件和分页。两版互比使用未遮挡的全屏截图。原图缺失的分辨率标为无基准。','',
    '| 页面 | 尺寸 | 原图 | HTML | Vue | 原图与 HTML | 原图与 Vue | HTML 与 Vue |','|---|---|---|---|---|---|---|---|']
  for(const size of sizes){
    const w=size.width
    for(const [name,label] of Object.entries(names)){
      const link=(text,path)=>existsSync(path)?'['+text+']('+path.replace(/^reports\//,'')+')':'缺失'
      const metric=result=>result?link((result.goalMet?'':'超标 ')+result.percentage.toFixed(3)+'%',result.diff):'无基准'
      const source='reference/'+name+'-'+w+'.png'
      const results=[compare(name,size,'reference','html'),compare(name,size,'reference','vue'),compare(name,size,'html','vue')]
      md.push('| '+[label,w+'×'+size.height,existsSync(source)?'[基准](../'+source+')':'无基准',...versions.map(v=>link(v,screens+'/'+v+'-'+name+'-'+w+'.png')),...results.map(metric)].join(' | ')+' |')
    }
  }
  const over=report.comparisons.filter(r=>!r.goalMet).length
  md.push('','共完成 '+report.comparisons.length+' 组对比，其中 '+over+' 组超出目标。对比仅覆盖上述页面及状态。完整像素计数见 [JSON 记录](review.json)。','')
  writeFileSync('reports/review.json',JSON.stringify(report,null,2))
  writeFileSync('reports/review.md',md.join('\n'))
  console.log('视觉对比 '+report.comparisons.length+' 组，超出 2% 目标 '+over+' 组，详见 reports/review.md')
}
async function check(label,fn){
  try{await fn()}catch(e){
    const issue=label+' · '+e.message.slice(0,720)
    recordIssue(issue)
    console.error(issue)
  }
}
try{
  // Keep a failed run from reusing old screenshots for missing pages.
  for(const version of versions)for(const {width} of sizes)for(const name of Object.keys(names)){
    rmSync(screens+'/'+version+'-'+name+'-'+width+'.png',{force:true})
  }
  await start()
  browser=await chromium.launch({channel:process.env.REVIEW_BROWSER||process.env.BROWSER_CHANNEL||'chrome'})
  for (const version of versions) {
    for(const size of sizes)await check(version+' 截图 '+size.width,()=>visuals(version,size))
    await check(version+' 业务操作',()=>exercise(version))
    await check(version+' 扩展交互',()=>businessFeatures(version))
    await api('reset','POST')
  }
  await check('双向读写和重启',persistence)
}catch(e){ recordIssue(e.message); console.error(e) }
finally{
  await browser?.close()
  try {stop()}catch(e){recordIssue(e.message)}
  if(!started)rmSync(temp,{recursive:true,force:true})
  saveReport()
  if(report.issues.length)process.exitCode=1
}
