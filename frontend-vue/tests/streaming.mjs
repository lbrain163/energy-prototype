// 本地 Vite 5173。正常动效下用浏览器时钟逐步检查生成中的 DOM。
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'no-preference'})
  await page.addInitScript(()=>localStorage.setItem('energy.demo.qa-mode.v1','mock'))
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if (['warning','error'].includes(m.type())) errors.push(m.text())})
  page.on('request',req=>{if (!req.url().startsWith('http://127.0.0.1:5173/')) errors.push(req.url())})
  const loc = selector=>page.locator(selector)
  const click = name=>page.getByRole('button',{name,exact:true}).click()
  const go = id=>loc('[data-go="'+id+'"]').click()
  const reply = loc('.reply').last()
  const draft = loc('#draft')
  const busy = async expected=>assert.equal(await reply.getAttribute('aria-busy'),String(expected))
  const ask = async question=>{
    await draft.fill(question)
    await draft.press('Enter')
    await busy(true)
  }

  await page.clock.install({time:new Date('2026-12-25T03:00:00Z')})
  await page.clock.pauseAt(new Date('2026-12-25T03:00:01Z'))
  const advance = ms=>page.clock.fastForward(ms)
  await page.goto('http://127.0.0.1:5173/#/ontology')
  await click('储能过温排查')
  await click('发送')
  await busy(true)
  await advance(600)
  const start = await reply.innerText()
  assert.ok(start.includes('ESS-02') && !start.includes('处置建议'))
  assert.equal(await reply.locator('h2').count(),1)
  await draft.fill('下一条问题')
  await draft.press('Enter')
  await advance(600)
  assert.equal(await loc('.reply').count(),1)
  assert.equal(await draft.inputValue(),'下一条问题')
  assert.ok((await reply.innerText()).length>start.length)
  await click('停止生成')
  await busy(false)
  const stopped = await reply.innerText()
  await advance(9000)
  assert.equal(await reply.innerText(),stopped)
  await click('显示完整回答')
  assert.equal(await reply.locator('li').count(),2)
  assert.match(await reply.innerText(),/处置建议/)
  assert.equal(await draft.inputValue(),'下一条问题')

  await click('新建会话')
  await click('光伏功率分析')
  await click('发送')
  await advance(830)
  await busy(true)
  assert.equal(await reply.locator('table').count(),1)
  assert.doesNotMatch(await reply.innerText(),/\||\*\*|##|8\.9%/)
  await click('新建会话')
  await draft.fill('独立草稿')
  await advance(9000)
  assert.equal(await loc('.reply').count(),0)
  await loc('.session-list [data-session]').filter({hasText:'光伏功率分析'}).click()
  await busy(false)
  assert.equal(await reply.locator('tbody tr').count(),3)
  assert.match(await reply.locator('strong').innerText(),/70 kW/)
  await loc('.session-list [data-session]').filter({hasText:'新会话'}).first().click()
  assert.equal(await draft.inputValue(),'独立草稿')
  console.log('通过 · 逐步输出、停止与展开、防重复发送、跨会话进度和草稿隔离')

  for (const [id,name,question] of [
    ['projects','项目问答','今天哪个区域用电最多？'],
    ['devices','会话询问','分析过温原因'],
    ['ops','会话处置','查看当前设备的告警规则'],
    ['workbench','工作台问答','各项目用电排名如何？']
  ]) {
    await go(id)
    if (id==='workbench') await click('预览全景工作台')
    if (id==='ops') await loc('.ops-record').filter({hasText:'A-2290'}).getByRole('button',{name,exact:true}).click()
    else await click(name)
    await ask(question)
    await advance(9000)
    await busy(false)
    assert.ok((await reply.innerText()).length>5)
  }
  console.log('通过 · 项目、设备、运维、工作台的侧栏生成与完成')

  await go('knowledge')
  await click('上传文件')
  const name = '配电监测简报.md'
  const report = [
    '# 光储日报','**功率**和 `SOC`。','> 现场复核','- 储能\n- 逆变器',
    '| 站点 | 功率 |\n|---|---:|\n| 苏州 | 45 kW |',
    '```json\n{"power":45}\n```',
    '[文档](https://example.org/doc) [禁止](javascript:alert(1)) ![插图](https://example.org/image.png)',
    '<img src="https://example.org/data.png" onerror="alert(1)">',
    ...Array.from({length:24},(_,i)=>'第 '+(i+1)+' 条记录，功率采样正常。')
  ].join('\n\n')
  await page.getByLabel('上传至本体分类').selectOption('ops')
  await loc('dialog[open] input[type=file]').setInputFiles({name,mimeType:'text/markdown',buffer:Buffer.from(report)})
  await click('确认上传')
  await click('询问 '+name)
  await ask('概括这份资料的主要内容')
  await advance(2500)
  await busy(true)
  assert.equal(await reply.locator('h1,strong,blockquote,pre code,table,li').count(),7)
  assert.equal(await reply.locator('img,script,iframe').count(),0)
  assert.deepEqual(await reply.locator('a').evaluateAll(links=>links.map(link=>link.href)),['https://example.org/doc'])
  await advance(2400)
  const log = loc('.chat-screen .log')
  assert.ok(await log.evaluate(el=>el.scrollTop>0 && el.scrollHeight-el.scrollTop-el.clientHeight<4))
  await log.evaluate(el=>{el.scrollTop=0;el.dispatchEvent(new Event('scroll'))})
  await advance(5000)
  await busy(false)
  assert.equal(await log.evaluate(el=>el.scrollTop),0)
  assert.match(await reply.innerText(),/第 24 条记录/)
  assert.equal(await loc('.sources').count(),1)
  await page.setViewportSize({width:375,height:750})
  assert.ok(await log.evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert.deepEqual(errors,[])
  console.log('通过 · 知识库 Markdown 预览、隔离外部内容、跟随滚动与回看、窄屏')
} finally {
  await browser.close()
}
