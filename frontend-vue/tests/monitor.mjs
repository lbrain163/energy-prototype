// Start the Vue dev server, then run node frontend-vue/tests/monitor.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1440,height:900}, locale:'zh-CN'})
  await page.addInitScript(()=>localStorage.setItem('energy.demo.qa-mode.v1','mock'))
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('response', res => { if (res.status() >= 400) errors.push(res.url()) })
  const el = selector => page.locator(selector)
  const monitor = el('.signal-monitor')
  const card = key => monitor.locator('.trend-card[data-key="' + key + '"]')
  const period = (key, name) => card(key).getByRole('button', {name, exact:true})
  const device = async id => {
    await el('.device-browser input').fill(id)
    await el('.device-browser .leaf').click()
    await el('.device-detail h1').filter({hasText:id}).waitFor()
  }
  async function checkLive(key, unit) {
    // Read both numbers in the same frame, including after a live refresh.
    const [trend, alarm] = await page.evaluate(key => [
      document.querySelector('.signal-monitor .trend-card[data-key="' + key + '"] .trend-value'),
      document.querySelector('.device-detail .anomaly .reading')
    ].map(n => n.innerText.replace(/\s/g,'')), key)
    assert.ok(trend.endsWith(unit) && alarm.endsWith(unit), key + ' 单位不符')
    assert.ok(Number.isFinite(parseFloat(trend)))
    assert.equal(parseFloat(trend), parseFloat(alarm), key + ' 监测值与异常提示不一致')
    return parseFloat(trend)
  }

  await page.goto('http://127.0.0.1:5173/#/ontology')
  await el('[data-go="devices"]').click()
  await device('ESS-02')
  await monitor.waitFor()
  const keys = ['tempC','powerKw','soc']
  for (const key of keys) {
    await card(key).locator('svg.trend-plot').waitFor()
    assert.equal(await period(key,'5分钟').getAttribute('aria-pressed'),'true')
  }
  await card('tempC').locator('.plot').hover()
  assert.match(await card('tempC').locator('.tooltip').innerText(), /℃/)
  await monitor.getByRole('button', {name:'全部收起'}).click()
  assert.equal(await monitor.locator('.trend-plot').count(), 0)
  await monitor.getByRole('button', {name:'全部展开'}).click()
  assert.equal(await monitor.locator('.trend-plot').count(), keys.length)
  const initial = await checkLive('tempC','℃')
  await page.waitForFunction(previous => {
    const value = parseFloat(document.querySelector('.trend-card[data-key="tempC"] .trend-value').innerText)
    return Number.isFinite(value) && value !== previous
  }, initial)
  await checkLive('tempC','℃')
  assert.match(await card('powerKw').innerText(), /\d\s*kWh/)
  for (const name of ['30秒','30分钟','2小时','1天','5分钟']) {
    await period('tempC',name).click()
    for (const key of keys) {
      const selected = key === 'tempC' ? name : '5分钟'
      assert.equal(await period(key,selected).getAttribute('aria-pressed'),'true',key + ' 时段应为 ' + selected)
      assert.equal(await card(key).locator('button[aria-pressed="true"]').count(),1)
    }
  }
  await card('tempC').getByRole('button',{name:/历史数据/}).click()
  const history = el('dialog[open]')
  await history.locator('svg.trend-plot').waitFor()
  const sample = history.locator('tbody tr').first()
  await sample.waitFor()
  const cells = await sample.locator('td').allInnerTexts()
  assert.ok(cells.some(text => /\d{1,2}:\d{2}/.test(text)), '缺少采样时间')
  assert.ok(cells.some(text => !text.includes(':') && /\d/.test(text)), '缺少采样值')
  await page.keyboard.press('Escape')
  await history.waitFor({state:'hidden'})
  console.log('通过 · 实时读数、功率用量、单卡时段切换、历史曲线与采样表')

  await device('PV-0088')
  await card('fanRpm').locator('svg.trend-plot').waitFor()
  await checkLive('fanRpm','r/min')
  for (const key of ['tempC','soc']) assert.equal(await card(key).count(),0)
  for (const id of ['ESS-03','BP-01']) {
    await device(id)
    assert.equal(await el('.device-detail svg.trend-plot').count(),0,id + ' 不应显示实时曲线')
  }
  await device('ESS-02')
  for (const width of [810,390,360]) {
    await page.setViewportSize({width,height:844})
    await card('tempC').locator('svg.trend-plot').waitFor()
    for (const selector of ['html','.ai-details','.device-detail']) {
      assert.ok(await el(selector).evaluate(n => n.scrollWidth <= n.clientWidth + 1), selector + ' 横向溢出 ' + width)
    }
  }
  assert.deepEqual(errors,[])
  console.log('通过 · 设备切换、未接入与离线状态、窄屏布局')
} finally {
  await browser.close()
}
