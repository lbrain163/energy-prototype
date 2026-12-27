// 先启动本地 Vite，再运行 node frontend-vue/tests/open-integration.mjs。
// 同源代理使用固定响应，避免测试触发真实模型调用或写入平台资料。
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:5173/#/ontology'
const agents = [
  {id:12,name:'平台知识问答',category:'知识',model:'知识模型',description:'查询平台资料'},
  {id:28,name:'平台能耗分析',category:'能耗',model:'统计模型',description:'核对站点用电'}
]
const space = {id:7,name:'站点规程',description:'供能站资料',docsCount:1}
const guide = {id:'5',spaceId:7,name:'平台巡检规则.md',snippet:'西站上报编号 W-601',canAsk:true,
  owned:false,canDelete:false,hasOriginal:false,status:'可检索',updated:'2026-12-24'}
const file = {name:'平台交接.md',mimeType:'text/markdown',buffer:Buffer.from('测试交接记录 L-305')}
const attachment = {id:'u9',spaceId:7,name:file.name,sizeBytes:file.buffer.length,canAsk:false,
  owned:true,canDelete:true,hasOriginal:true,status:'私人附件',updated:'2026-12-25'}
const question = '平台西站用电量是多少？'
const answer = '## 西站核对结果\n\n**本期用电**\n\n|站点|读数|\n|---|---:|\n|西站|732 kWh|'
const event = (name,data)=>'event: '+name+'\r\ndata: '+JSON.stringify(data)+'\r\n\r\n'
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'reduce'})
  page.setDefaultTimeout(6000)
  const errors = [], requests = [], chats = [], history = [], docs = [guide]
  let upload, offline = false
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/api/ontology/**',async route=>{
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/ontology/open/','')
    const key = req.method()+' '+path
    requests.push(key)
    const ok = data=>route.fulfill({json:{code:0,message:'success',data}})
    const stream = body=>route.fulfill({contentType:'text/event-stream; charset=utf-8',body})
    if (key==='GET agents') return offline
      ? route.fulfill({status:503,json:{code:503,message:'平台测试连接中断'}})
      : ok(agents)
    if (key==='GET sessions') return ok(history)
    if (key==='GET sessions/81/messages') return ok([{question,answer}])
    if (key==='GET knowledge/spaces') return ok([space])
    if (key==='GET knowledge/files') return ok(docs)
    if (key==='POST knowledge/files') {
      upload = req.postDataBuffer()?.toString()
      docs.unshift(attachment)
      return ok(attachment)
    }
    if (key==='GET knowledge/files/u9/download') {
      return route.fulfill({contentType:'application/octet-stream',body:file.buffer})
    }
    if (key==='DELETE knowledge/files/u9') {
      docs.splice(docs.indexOf(attachment),1)
      return ok({id:attachment.id})
    }
    if (/^POST agents\/(12|28)\/chat$/.test(key)) {
      const data = req.postDataJSON()
      const agentId = Number(path.split('/')[1])
      chats.push({agentId,...data})
      if (data.sessionId) return stream(event('error',{message:'平台测试推理失败'}))
      const sessionId = agentId===28 ? 81 : 82
      const content = agentId===28 ? answer : '资料编号 **W-601**'
      history.push({id:sessionId,agentId,title:data.question})
      // 主会话结束时重复全文，知识问答只发结束标识，分别验证去重和增量拼接。
      const end = agentId===28 ? {sessionId,agentId,content} : {sessionId,agentId}
      return stream(event('start',{sessionId,agentId})+event('delta',{content:content.slice(0,6)})+
        event('delta',{content:content.slice(6)})+event('end',end))
    }
    errors.push('未预期的平台调用 '+key)
    return route.fulfill({status:404,json:{code:404,message:'未知接口'}})
  })

  const loc = selector=>page.locator(selector)
  const button = name=>page.getByRole('button',{name,exact:true})
  const click = name=>button(name).click()
  const go = id=>loc('[data-go="'+id+'"]').click()
  const settings = async ()=>{ await go('settings'); await click('问答模式') }
  const ask = async text=>{ await loc('#draft').fill(text); await click('发送') }
  const reply = loc('.reply').last()
  const checkMarkdown = async ()=>{
    await reply.locator('tbody td').filter({hasText:'732 kWh'}).waitFor()
    assert.equal(await reply.locator('h2').innerText(),'西站核对结果')
    assert.equal(await reply.locator('strong').innerText(),'本期用电')
    assert.equal(await reply.locator('table').count(),1)
    assert.doesNotMatch(await reply.innerText(),/\*\*|##|\|/)
  }

  await page.goto(url)
  await settings()
  assert.equal(await button('模拟问答').getAttribute('aria-pressed'),'true')
  assert.deepEqual(requests,[])
  await click('集成问答')
  await page.getByText(/1 个知识空间.*1 份文件/).waitFor()
  assert.equal(requests[0],'GET agents')
  assert.equal(await button('集成问答').getAttribute('aria-pressed'),'true')
  await page.getByLabel('业务类别').selectOption('能耗')
  assert.equal(await loc('.mode-page .agents button').count(),1)
  await loc('.mode-page .agents button').filter({hasText:agents[1].name}).click()
  assert.match(await loc('.live-model').innerText(),/统计模型/)
  await ask(question)
  await checkMarkdown()
  assert.deepEqual(chats,[{agentId:28,question}])
  await click('关联智能体')
  assert.equal(await loc('.picker .choice:disabled').count(),2)
  await page.keyboard.press('Escape')

  await page.reload()
  await loc('.session-list [data-session]').filter({hasText:question}).click()
  await checkMarkdown()
  assert.ok(requests.includes('GET sessions/81/messages'))
  assert.equal(chats.length,1)
  await ask('储能柜过温如何处置？')
  await page.getByRole('alert').filter({hasText:'平台测试推理失败'}).waitFor()
  assert.equal(chats[1].sessionId,81)
  assert.equal(chats[1].agentId,28)
  assert.equal((await reply.innerText()).trim(),'')
  assert.doesNotMatch(await loc('.thread').innerText(),/模拟回答|40℃/)
  console.log('通过 · 切换集成问答、选择智能体、SSE Markdown、刷新历史、追问失败不回退')

  await go('knowledge')
  await page.getByRole('navigation',{name:'知识库目录'}).getByText(space.name).click()
  await click('询问 '+guide.name)
  await ask('上报编号是什么？')
  await reply.locator('strong').filter({hasText:'W-601'}).waitFor()
  assert.match(await reply.innerText(),/资料编号 W-601/)
  assert.equal(chats[2].agentId,12)
  assert.ok(chats[2].question.includes(guide.snippet))
  await click('关闭知识问答')
  await click('上传文件')
  await page.getByLabel('上传至本体分类').selectOption(String(space.id))
  await loc('dialog[open] input[type=file]').setInputFiles(file)
  await click('确认上传')
  await loc('[data-doc="u9"]').waitFor()
  assert.match(upload,/name="spaceId"\r\n\r\n7/)
  assert.ok(upload.includes('filename="'+file.name+'"'))
  await page.reload()
  await loc('[data-doc="u9"]').waitFor()
  assert.equal(await button('询问 '+file.name).count(),0)
  const pending = page.waitForEvent('download')
  await click('下载 '+file.name)
  const download = await pending
  assert.equal(download.suggestedFilename(),file.name)
  assert.deepEqual(await readFile(await download.path()),file.buffer)
  await loc('[data-doc="u9"] .name').click()
  await click('移除文件')
  await click('确认移除')
  await loc('[data-doc="u9"]').waitFor({state:'detached'})
  assert.deepEqual(docs,[guide])
  console.log('通过 · 平台知识空间、文件问答、私人上传、刷新、原件下载和删除')

  offline=true
  await page.reload()
  await page.getByRole('alert').filter({hasText:'平台测试连接中断'}).waitFor()
  assert.equal(await loc('.file[data-doc]').count(),0)
  await go('chat')
  await ask('储能柜过温如何处置？')
  await page.getByRole('alert').filter({hasText:'平台测试连接中断'}).waitFor()
  assert.equal(await loc('.reply').count(),0)
  assert.equal(chats.length,3)
  await settings()
  await click('模拟问答')
  const calls = requests.length
  await page.reload()
  await go('chat')
  await ask('储能柜过温如何处置？')
  await loc('.thread h3').filter({hasText:'模拟回答'}).waitFor()
  assert.equal(requests.length,calls)
  assert.deepEqual(errors,[])
  console.log('通过 · 连接中断无模拟数据、手动恢复模拟问答、刷新后不调用平台')
} finally {
  await browser.close()
}
