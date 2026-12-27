// Start the Vue dev server, then run node frontend-vue/tests/device-chat.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1440,height:900}, locale:'zh-CN',reducedMotion:'reduce'})
  await page.addInitScript(()=>localStorage.setItem('energy.demo.qa-mode.v1','mock'))
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('response', res => { if (res.status() >= 400) errors.push(res.url()) })
  const devices = page.locator('[data-go="devices"]')
  const detail = page.locator('.device-detail')
  const monitor = page.locator('.signal-monitor')
  const trends = monitor.getByRole('tab',{name:/^信号监测/})
  const chat = monitor.getByRole('tab',{name:'会话',exact:true})
  const draft = monitor.locator('textarea')
  const replies = monitor.locator('.reply')
  const send = monitor.getByRole('button',{name:'发送',exact:true})
  const selectDevice = async id => {
    await page.locator('.device-browser input').fill(id)
    await page.locator('.device-browser .leaf').click()
    await detail.locator('h1').filter({hasText:id}).waitFor()
  }
  const openChat = async () => {
    await detail.getByRole('button',{name:'会话询问',exact:true}).click()
    await draft.waitFor()
    assert.equal(await devices.getAttribute('aria-current'),'page')
    assert.equal(await chat.getAttribute('aria-selected'),'true')
    assert.ok(await detail.isVisible())
  }
  const ask = async question => {
    const next = replies.nth(await replies.count())
    await draft.fill(question)
    await send.click()
    await next.waitFor()
    return next.innerText()
  }

  await page.goto('http://127.0.0.1:5173/#/ontology')
  await devices.click()
  await selectDevice('ESS-02')
  assert.equal(await trends.getAttribute('aria-selected'),'true')
  const temp = monitor.locator('.trend-card[data-key="tempC"]')
  const period = temp.getByRole('button',{name:'30分钟',exact:true})
  await period.click()
  await monitor.getByRole('button',{name:'收起SOC'}).click()
  await openChat()
  assert.ok(await draft.evaluate(node => node === document.activeElement))
  const answer = await ask('柜温是否异常？')
  assert.match(answer,/ESS-02.*柜温.*℃.*异常/s)
  const unsent = '柜温最近三次采样是多少？'
  await draft.fill(unsent)
  await trends.click()
  await temp.locator('svg.trend-plot').waitFor()
  assert.equal(await period.getAttribute('aria-pressed'),'true')
  assert.ok(await monitor.getByRole('button',{name:'展开SOC'}).isVisible())
  await chat.click()
  assert.equal(await draft.inputValue(), unsent)
  assert.equal(await replies.last().innerText(), answer)
  console.log('通过 · 设备内问答、自动关联储能柜、页签切换保留时段与会话草稿')

  await selectDevice('PV-0088')
  await openChat()
  assert.equal(await draft.inputValue(),'')
  assert.doesNotMatch(await monitor.innerText(), /ESS-02|柜温/)
  assert.match(await ask('风扇转速是否异常？'), /PV-0088.*风扇转速.*r\/min/s)
  assert.doesNotMatch(await ask('汇总待处理告警'),/ESS-02|柜温/)
  await selectDevice('ESS-02')
  await openChat()
  assert.equal(await draft.inputValue(), unsent)
  assert.equal(await replies.last().innerText(), answer)
  await selectDevice('PV-0088')
  await monitor.getByRole('button',{name:'关闭监测面板'}).click()
  await monitor.waitFor({state:'hidden'})
  await openChat()
  assert.ok(await send.isVisible())
  for (const width of [810,390,360]) {
    await page.setViewportSize({width,height:844})
    await trends.click()
    await monitor.locator('.trend-card[data-key="fanRpm"] svg.trend-plot').waitFor()
    await chat.click()
    await draft.waitFor()
    for (const selector of ['html','.ai-details','.signal-monitor']) {
      assert.ok(await page.locator(selector).evaluate(n => n.scrollWidth <= n.clientWidth + 1), selector + ' 横向溢出 ' + width)
    }
  }
  assert.match(await ask('读取辐照度'), /PV-0088.*辐照度.*W\/m²/s)
  assert.deepEqual(errors,[])
  console.log('通过 · 切换设备隔离会话、关闭后重新询问、窄屏切换与发送')
} finally {
  await browser.close()
}
