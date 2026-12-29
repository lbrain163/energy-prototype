// BASE_URL=https://host:18080/energy/ node tests/deployed.mjs
// Provide DEMO_USER and DEMO_PASSWORD together for HTTP Basic authentication.
// Optional DEMO_TLS_SPKI is the trusted certificate's base64 SHA-256 SPKI hash.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const { BASE_URL, DEMO_USER, DEMO_PASSWORD, DEMO_TLS_SPKI, BROWSER_CHANNEL } = process.env
assert.ok(BASE_URL, '请设置 BASE_URL')
const base = new URL(BASE_URL)
assert.ok(!base.username && !base.password && !base.search && !base.hash, 'BASE_URL 仅填写站点和路径')
assert.ok(base.protocol === 'https:' || (base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)), '外网地址必须使用 HTTPS')
if (!base.pathname.endsWith('/')) base.pathname += '/'
assert.equal(!!DEMO_USER, !!DEMO_PASSWORD, '请同时设置 DEMO_USER 和 DEMO_PASSWORD')
const httpCredentials = DEMO_USER ? { username: DEMO_USER, password: DEMO_PASSWORD, origin: base.origin } : undefined
const args = []
if (DEMO_TLS_SPKI) {
  assert.match(DEMO_TLS_SPKI, /^[a-zA-Z0-9+/]{43}=$/, 'DEMO_TLS_SPKI 应是一个 Base64 编码的 SHA-256 摘要')
  args.push('--ignore-certificate-errors-spki-list=' + DEMO_TLS_SPKI)
}

const errors = new Set()
const browser = await chromium.launch({ channel: BROWSER_CHANNEL || 'chrome', args })
try {
  const context = await browser.newContext({
    httpCredentials, serviceWorkers: 'block', locale: 'zh-CN', viewport: { width: 1920, height: 1080 }
  })
  context.setDefaultTimeout(20000)
  function allowed(req) {
    const url = new URL(req.url())
    if (['data:', 'blob:'].includes(url.protocol)) return true
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return false
    // Page visits automatically post audit events. Block business writes and chat submissions.
    return ['GET', 'HEAD'].includes(req.method()) ||
      (req.method() === 'POST' && url.pathname === base.pathname + 'api/events')
  }
  await context.route('**/*', route => allowed(route.request()) ? route.continue() : route.abort())
  context.on('request', req => {
    if (!allowed(req)) errors.add('请求超出范围 ' + req.method() + ' ' + new URL(req.url()).pathname)
  })
  context.on('response', res => {
    if (res.status() >= 400) errors.add('HTTP ' + res.status() + ' ' + new URL(res.url()).pathname)
  })
  context.on('requestfailed', req => {
    const message = req.failure()?.errorText || '请求失败'
    if (!message.includes('ERR_ABORTED')) errors.add(message + ' ' + new URL(req.url()).pathname)
  })
  context.on('console', msg => { if (msg.type() === 'error') errors.add(msg.text().slice(0, 240)) })
  context.on('weberror', err => errors.add(err.error().message))

  const page = await context.newPage()
  const visible = selector => page.locator(selector).first().waitFor()
  const click = selector => page.locator(selector).click()
  for (const version of ['html', 'vue']) {
    const route = id => new URL(version + '/#/' + id, base).href
    await page.goto(base.href)
    await visible('.status[data-state="online"]')
    const counts = await page.locator('#pages, #total, #operations, #logCount').allTextContents()
    assert.equal(counts.length, 4)
    counts.forEach((value, i) => {
      const n = Number(value.replaceAll(',', ''))
      assert.ok(value.trim() && Number.isSafeInteger(n) && n >= (i < 2 ? 1 : 0), '入口统计异常 ' + value)
    })
    const card = page.locator('article[aria-label="' + (version === 'html' ? 'HTML' : 'Vue') + ' 版"]')
    for (const [name, id] of [['工作台', 'p1'], ['全景大屏', 'panorama']]) {
      assert.equal(await card.getByRole('link', { name }).evaluate(a => a.href), route(id))
    }
    await card.locator('a.cta').click()
    await page.waitForURL(route('login'))
    assert.ok(await page.getByLabel('账号', { exact: true }).getAttribute('readonly') !== null)
    await click('.portal-submit')
    await page.waitForURL(route('panorama'))
    await visible('.es-feed button')
    await click('[data-e="navigate:nav"]')
    await click('.portal-console')
    await page.waitForURL(route('p1'))
    await visible('.hm-plot canvas')
    await visible('.hm-orders tbody tr')
    for (const [branch, id, selector] of [
      [['g2', 'g3'], 'p4', '.wb-card'],
      [['g18', 'g19'], 'p20', '.wb-table tbody tr']
    ]) {
      for (const key of [...branch, id]) await click('.wb-entry[data-id="' + key + '"]')
      await page.waitForURL(route(id))
      await visible('.wb-page[data-page="' + id + '"] ' + selector)
    }
    if (version === 'vue') {
      await click('.wb-desk-entry')
      await page.waitForURL(route('ai-desk'))
      await visible('.energy-desk .identity[data-role]')
      await visible('.energy-desk [data-skill]')
      await click('.energy-desk .end button:last-child')
      await page.waitForURL(route('p1'))
      await visible('.hm-orders tbody tr')
    }
    await click('.wb-ontology-entry')
    await visible('[data-back]')
    if (version === 'vue') {
      assert.equal(page.url(), route('ontology'))
      await visible('#draft')
    } else {
      assert.equal(new URL(page.url()).pathname, base.pathname + 'shared/ontology-demo/index.html')
    }
    await click('[data-back]')
    await page.waitForURL(route('p1'))
    await visible('.hm-orders tbody tr')
    await click('.wb-chat-mode')
    await visible('.oc-root [data-status] i.ok')
    console.log(version, '页面', counts[0], '记录', counts[1], await page.locator('.oc-root [data-status]').innerText())
  }
  await context.close()
  assert.equal(errors.size, 0, '部署检查发现异常')
  console.log('入口统计、双版本登录、全景、工作台、点位、项目、AI 工作台、本体往返和对话连接检查通过')
} finally {
  await browser.close()
  for (const error of errors) console.error(error)
}
