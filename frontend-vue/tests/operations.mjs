// Start the Vue dev server, then run node frontend-vue/tests/operations.mjs
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'reduce'})
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('response', res => { if (res.status() >= 400) errors.push(res.url()) })
  const ops = page.locator('[data-go="ops"]')
  const kpis = page.locator('.ops-detail .ops-kpis button')
  const records = page.locator('.ops-detail .ops-record')
  const record = id => records.filter({hasText:id})
  const chat = page.locator('.ops-chat')
  const draft = chat.locator('textarea')
  const replies = chat.locator('.reply')
  const openChat = async id => {
    await record(id).getByRole('button',{name:'会话处置',exact:true}).click()
    await draft.waitFor()
    assert.equal(await ops.getAttribute('aria-current'),'page')
  }
  const closeChat = async () => {
    await chat.getByRole('button',{name:'关闭会话处置'}).click()
    await chat.waitFor({state:'hidden'})
    await records.first().waitFor()
  }
  const send = async () => {
    const next = replies.nth(await replies.count())
    await chat.getByRole('button',{name:'发送',exact:true}).click()
    await next.waitFor()
    return next.innerText()
  }
  const checkWidth = async (...selectors) => {
    for (const selector of ['html','.ai-details','.ops-detail',...selectors]) {
      assert.ok(await page.locator(selector).evaluate(n => n.scrollWidth <= n.clientWidth + 1),
        selector + ' 横向溢出 ' + page.viewportSize().width)
    }
  }

  const click = name => page.getByRole('button',{name,exact:true}).click()
  const tab = name => page.locator('.ops-tabs button').filter({hasText:name}).click()
  await page.clock.install()
  await page.goto('http://127.0.0.1:5173/#/ontology')
  await ops.click()
  await records.first().waitFor()
  assert.ok(await kpis.count() >= 5)
  const total = await records.count()
  await kpis.filter({hasText:'待处理'}).first().click()
  assert.equal(await records.count(),1)
  assert.match(await records.innerText(), /A-2290/)
  await kpis.filter({hasText:'告警总数'}).click()
  assert.equal(await records.count(),total)
  for (const id of ['A-2290','A-2307','A-2298']) {
    const toggle = record(id).getByRole('button',{name:/^(查看|收起)趋势$/})
    await toggle.click()
    const trends = page.locator('.ops-trends:visible')
    // DG003 has only one measured signal, output power.
    await trends.locator('svg.trend-plot').nth(id === 'A-2298' ? 0 : 1).waitFor()
    if (id === 'A-2290') {
      const plot = trends.locator('.plot').first()
      await plot.hover()
      await trends.locator('.tooltip').nth(2).waitFor()
      const times = await trends.locator('.tooltip').allInnerTexts()
      assert.equal(new Set(times.map(t => t.split(' ')[0])).size,1)
      await click('1天')
      assert.equal(await trends.locator('.periods [aria-pressed=true]').innerText(),'1天')
      await click('放大柜温趋势')
      assert.equal(await trends.locator('.curve').count(),1)
      assert.equal(await trends.locator('.limit').count(),1)
      await click('恢复对比')
      assert.equal(await trends.locator('.curve').count(),3)
      await click('历史采样')
    }
    if (id !== 'A-2307') {
      assert.equal(await trends.getAttribute('data-mode'),'history')
      assert.equal(await trends.locator('tbody tr').count(),3)
    }
    if (id === 'A-2298') assert.equal(await trends.locator('.periods').count(),0)
    await toggle.click()
    await trends.waitFor({state:'hidden'})
  }
  console.log('通过 · 运维概览、待处理筛选与还原、各告警趋势')

  await openChat('A-2290')
  assert.ok(await chat.evaluate(n => n.getBoundingClientRect().left > innerWidth / 2))
  assert.match(await draft.inputValue(),/A-2290/)
  const answer = await send()
  assert.match(answer,/A-2290/)
  assert.match(answer,/WO2290/)
  const unsent = '请复核储能柜的温度变化'
  await draft.fill(unsent)
  await closeChat()
  for (const width of [1280,390]) {
    await page.setViewportSize({width,height:844})
    await checkWidth()
    await openChat('A-2290')
    assert.equal(await draft.inputValue(),unsent)
    assert.equal(await replies.last().innerText(),answer)
    await checkWidth('.ops-chat')
    await closeChat()
    await openChat('A-2307')
    assert.match(await draft.inputValue(),/A-2307/)
    assert.doesNotMatch(await chat.innerText(),/A-2290|WO2290/)
    if (width === 390) {
      await click('选择模型')
      await page.locator('.picker').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('.picker').waitFor({state:'hidden'})
      assert.ok(await chat.isVisible(), '关闭模型选择器应保留处置问答')
      const pv = await send()
      assert.match(pv,/A-2307/)
      assert.match(pv,/WO2291/)
      await checkWidth('.ops-chat')
    }
    await closeChat()
  }
  assert.equal(await ops.getAttribute('aria-current'),'page')
  console.log('通过 · 告警处置与工单关联、草稿和消息恢复、跨告警隔离、桌面与手机布局')

  await page.setViewportSize({width:1440,height:900})
  await page.getByLabel('告警级别').selectOption('严重')
  assert.equal(await records.count(),1)
  assert.match(await records.innerText(),/A-2307/)
  await click('告警与任务')
  assert.equal(await records.count(),3)
  await tab('运维工单')
  const order = record('WO2290')
  await order.getByRole('button',{name:'开始处理'}).click()
  assert.match(await order.innerText(),/处理中/)
  await order.getByRole('button',{name:'标记完成'}).click()
  await openChat('WO2290')
  assert.equal(await draft.inputValue(),unsent)
  await draft.fill('查看关联工单进度')
  assert.match(await send(),/WO2290.*已完成/)
  await closeChat()
  await click('配置联动')
  assert.match(await send(),/已联动.*WO2291/)
  await closeChat()
  await tab('联动动作')
  assert.equal(await records.count(),2)
  console.log('通过 · 告警级别筛选、工单流转、会话同步与配置联动')

  await tab('定时任务')
  await click('创建任务')
  await page.getByLabel('任务名称').fill('柜温专项巡检')
  await page.getByLabel('目标设备').selectOption('ESS-02')
  await page.getByLabel('执行周期').selectOption('30000')
  await click('保存并启用')
  const task = page.locator('.ops-tasks article').first()
  const action = name => task.getByRole('button',{name,exact:true}).click()
  await action('停用')
  await page.clock.fastForward(33000)
  assert.match(await task.innerText(),/尚未运行/)
  await action('启用')
  await page.clock.fastForward(33000)
  assert.match(await task.innerText(),/柜温.*超出上限/)
  await action('立即运行')
  await click('日志中心')
  await page.getByLabel('筛选日志类型').selectOption('任务运行')
  await page.getByLabel('搜索日志').fill('柜温专项巡检')
  const log = page.locator('article.log')
  assert.equal(await log.count(),2)
  assert.match(await log.first().innerText(),/手动运行/)
  assert.match(await log.last().innerText(),/定时运行/)

  await click('数据报表')
  const devices = page.locator('.ops-insights article.row')
  assert.equal(await devices.count(),9)
  await page.getByLabel('筛选站点').selectOption('P0088')
  assert.equal(await devices.count(),4)
  await page.getByLabel('搜索报表').fill('ESS-02')
  assert.equal(await devices.count(),1)
  const [download] = await Promise.all([page.waitForEvent('download'),click('下载 CSV 报表')])
  const csv = await readFile(await download.path(),'utf8')
  assert.equal(csv.trim().split('\n').length,2)
  assert.match(csv,/ESS-02.*A-2290/)
  assert.doesNotMatch(csv,/PV-0088/)
  await devices.locator('.events button').click()
  assert.equal(await records.count(),1)
  assert.match(await records.innerText(),/A-2290/)
  assert.deepEqual(errors,[])
  console.log('通过 · 任务创建与启停、定时和手动巡检、日志筛选、站点报表、CSV 导出及回查告警')
} finally {
  await browser.close()
}
