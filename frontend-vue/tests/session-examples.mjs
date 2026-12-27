// 本地 Vite 5173。使用全新浏览器上下文，避免改动个人会话、记忆和资料。
import assert from 'node:assert/strict'
import { toRaw } from 'vue'
import { chromium } from 'playwright'
import { models } from '../src/ontology/catalog.js'
import { createEnergy } from '../src/ontology/energy.js'
import { examples, exampleGroups, exampleAnswer, loadExample } from '../src/ontology/sessionExamples.js'

const energy = createEnergy()
const original = structuredClone(toRaw(energy))
assert.deepEqual(exampleGroups.map(group=>group.list.length),[5,5,5,5,5])
assert.equal(new Set(examples.map(item=>item.name)).size,examples.length)
for (const scenario of examples) {
  const session = {scenario,example:true,deviceId:scenario.deviceId || '',model:models[0],messages:[]}
  loadExample(session,energy)
  loadExample(session,energy)
  assert.deepEqual(session.messages.map(m=>m.question),scenario.questions)
  const followups = session.messages.at(-1).answer.followups
  assert.ok(followups.length)
  for (const {question,answer} of [...session.messages,
    ...followups.map(question=>({question,answer:exampleAnswer(session,energy,question)}))]) {
    assert.ok(answer.text?.trim(),question)
    assert.doesNotMatch(answer.text,/NaN|undefined|请用 @|未找到对应原文|当前工作台没有这项数据|样例未提供这项数据/,question)
    if (scenario.group==='knowledge' || scenario.site) assert.ok(answer.sources[0]?.text,question)
    if (scenario.deviceId && answer.deviceId) assert.equal(answer.deviceId,scenario.deviceId,question)
  }
}
assert.deepEqual(toRaw(energy),original)

const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage({locale:'zh-CN',reducedMotion:'reduce',viewport:{width:1440,height:900}})
  await page.addInitScript(()=>localStorage.setItem('energy.demo.qa-mode.v1','mock'))
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(4500)
  const loc = selector=>page.locator(selector)
  const click = name=>page.getByRole('button',{name,exact:true}).click()
  const replies = loc('.thread .reply')
  const title = loc('.scene strong')
  const open = async name=>{
    const scene = examples.find(item=>item.name===name)
    const section = loc('[data-category="'+scene.group+'"]')
    if (await section.locator('.category').getAttribute('aria-expanded')==='false') {
      await section.locator('.category').click()
    }
    await section.getByRole('button',{name,exact:true}).click()
    assert.equal(await title.innerText(),name)
    assert.equal(await replies.count(),2)
  }
  const back = ()=>loc('[data-go=chat]').click()

  await page.goto('http://127.0.0.1:5173/#/ontology')
  await loc('#draft').fill('保留首页草稿')
  await click('全部展开')
  assert.equal(await loc('.examples [data-session]').count(),examples.length)
  for (const scene of examples) {
    await open(scene.name)
    assert.deepEqual((await loc('.thread .question').allInnerTexts()).map(text=>text.trim()),scene.questions)
    if (scene.group==='knowledge' || scene.site) assert.equal(await loc('.sources').count(),2)
  }
  await click('全部收起')
  assert.equal(await loc('.examples [data-session]').count(),0)

  await click('搜索会话')
  await loc('.ai-find-session').fill('住院部')
  assert.equal(await loc('.examples [data-session]').count(),1)
  await open('五莲县医院分区用电')
  const question = '屋顶光伏今天发了多少电？'
  await click(question)
  assert.equal(await loc('#draft').inputValue(),question)
  await click('发送')
  assert.equal(await replies.count(),3)
  assert.match(await replies.last().innerText(),/568 kWh/)
  await open('五莲县医院分区用电')
  await click('查看项目')
  await page.waitForURL('**/#/ontology?project=hospital')
  await back()
  await loc('.session-list').getByRole('button',{name:question,exact:true}).click()
  assert.equal(await replies.count(),3)
  await loc('[data-session="1"]').click()
  assert.equal(await loc('#draft').inputValue(),'保留首页草稿')

  await open('光伏逆变器采样质量')
  await click('查看设备')
  assert.match(await loc('.device-view h1').innerText(),/PV-0088/)
  await back()
  await open('苏州光储站工单跟进')
  await click('查看运维')
  assert.equal(await page.getByLabel('搜索运维记录').inputValue(),'苏州工业园区光储站')
  await back()

  const search = page.getByLabel('全局搜索',{exact:true})
  await search.fill('光伏发电与用电覆盖')
  await search.press('Enter')
  assert.equal(await title.innerText(),'光伏发电与用电覆盖')
  assert.match(await replies.last().innerText(),/4\.3%/)
  await click('打开工作台')
  await page.waitForURL('**/#/ontology?view=workbench&preview=solar')
  assert.equal(await loc('.widgets nav [aria-pressed=true]').innerText(),'本月')
  await back()
  await open('从设备编码追溯工单')
  const source = (await loc('.sources summary').first().innerText()).split('] ').at(-1)
  await click('查看原文')
  assert.ok((await loc('dialog[open]').innerText()).includes(source))
  await click('关闭窗口')
  await back()

  await page.setViewportSize({width:375,height:750})
  await click('展开工作会话')
  await open('武汉基地运维交接')
  assert.match(await replies.last().innerText(),/未完成 7 单/)
  assert.equal(await loc('.ai-pane').isVisible(),false)
  assert.ok(await loc('.chat-screen').evaluate(el=>el.scrollWidth<=el.clientWidth))
  assert.deepEqual(errors,[])
  console.log('通过 · 五类示例、两轮问答与推荐追问、保留原版及个人草稿、搜索、业务跳转和窄屏')
} finally {
  await browser.close()
}
