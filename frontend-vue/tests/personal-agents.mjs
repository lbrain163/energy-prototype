// 在仓库根目录启动 Vite，再运行 node frontend-vue/tests/personal-agents.mjs。
// 使用隔离浏览器与模拟 OpenAPI，任何未声明的智能体管理或对话请求都会导致失败。
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:5173/#/ontology?view=settings&section=agents'
const name = '西站交接班助手'
const instructions = '交班单先列未完成事项，再按优先级标注负责人。'
const starter = '汇总当前待处理告警'
const agents = [
  {id:12,name:'平台知识问答',category:'通用',model:'deepseek-flash',agentKind:'config'},
  {id:28,name:'平台设备诊断',category:'运维',model:'deepseek-flash',agentKind:'config'}
]
const docs = [
  {id:'5',spaceId:7,name:'西站交班.md',snippet:'交班编号 XZ-741',canAsk:true},
  {id:'6',spaceId:7,name:'未选手册.md',snippet:'未选编号 XY-888',canAsk:true}
]
const event = (type,data)=>'event: '+type+'\ndata: '+JSON.stringify(data)+'\n\n'
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})

async function exercise(mock) {
  const page = await browser.newPage({viewport:{width:1440,height:810},locale:'zh-CN',reducedMotion:'reduce'})
  page.setDefaultTimeout(5500)
  let offline = false
  const errors = [], chats = [], history = [], messages = []
  page.on('pageerror',e=>errors.push(e.message))
  if (mock) await page.addInitScript(()=>localStorage.setItem('energy.demo.qa-mode.v1','mock'))
  await page.route('**/api/ontology/**',route=>{
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/ontology/open/','')
    const key = req.method()+' '+path
    const ok = data=>route.fulfill({json:{code:0,data}})
    if (!mock) {
      if (key==='GET agents') return offline ? route.fulfill({status:503,json:{message:'平台暂时不可用'}}) : ok(agents)
      if (key==='GET knowledge/spaces') return ok([{id:7,name:'交班规程'}])
      if (key==='GET knowledge/files') return ok(docs)
      if (key==='GET sessions') return ok(history)
      if (key==='GET sessions/91/messages') return ok(messages)
      if (key==='POST agents/28/chat') {
        const body = req.postDataJSON()
        chats.push(body)
        const answer = '**已核实** 第 '+chats.length+' 轮'
        if (!body.sessionId) history.push({id:91,agentId:28,title:body.question})
        messages.push({question:body.question,answer})
        return route.fulfill({contentType:'text/event-stream',body:
          event('start',{sessionId:91,agentId:28})+event('delta',{content:answer})+event('end',{sessionId:91,agentId:28})})
      }
    }
    errors.push('未预期的平台调用 '+key)
    return route.fulfill({status:404,json:{code:404,message:'未知接口'}})
  })

  const loc = selector=>page.locator(selector)
  const click = label=>page.getByRole('button',{name:label,exact:true}).click()
  const settings = async ()=>{
    await loc('[data-go=settings]').click()
    await loc('.preferences-nav').getByRole('button',{name:'智能体',exact:true}).click()
  }
  const editor = page.getByRole('dialog')
  const field = label=>editor.getByLabel(label,{exact:true})
  const cards = loc('article[data-personal]')
  const draft = loc('#draft')
  const agent = loc('.composer .context')
  const openHistory = async ()=>{
    await page.reload()
    await loc('[data-session]').filter({hasText:starter}).click()
    await loc('.reply strong').first().waitFor()
    assert.ok((await agent.innerText()).includes(name))
    assert.doesNotMatch(await loc('.thread').innerText(),/交班单先列|能源管家关联资料/)
  }
  await page.goto(url)
  if (!mock) {
    await loc('.tabs button').last().filter({hasText:'2'}).click()
    await loc('.catalog article').filter({hasText:agents[1].name}).getByRole('button',{name:'用作基础'}).click()
    assert.equal(await field('基础智能体').inputValue(),'28')
    await click('取消')
    await click('使用模板设备诊断助手')
    assert.equal(await field('基础智能体').inputValue(),'28')
    await click('取消')
  }
  await click('新建智能体')
  await field('智能体名称').fill(name)
  await field('简介').fill('整理西站的告警和工单。')
  await field('角色指令').fill(instructions)
  await field('推荐问题 1').fill(starter)
  if (!mock) {
    await field('基础智能体').selectOption('28')
    await click('关联知识文件')
    await editor.getByText(docs[0].name,{exact:false}).click()
    assert.ok(await editor.getByRole('checkbox',{name:/西站交班/}).isChecked())
  }
  await click('创建智能体')
  await editor.waitFor({state:'hidden'})
  await cards.filter({hasText:name}).waitFor()
  await page.reload()
  await cards.filter({hasText:name}).waitFor()
  assert.equal(await cards.count(),1)
  if (!mock) {
    await cards.getByRole('button',{name:'开始对话'}).click()
    assert.ok((await agent.innerText()).includes(name))
    await click(starter)
    assert.equal(await draft.inputValue(),starter)
    assert.equal(chats.length,0)
    await click('发送')
    await loc('.reply strong').waitFor()
    assert.ok((await loc('.thread h3').innerText()).includes(name))
    assert.deepEqual(Object.keys(chats[0]),['question'])
    assert.ok(chats[0].question.startsWith(starter))
    await openHistory()
    await draft.fill('下一班需要跟进什么？')
    await click('发送')
    await loc('.reply strong').nth(1).waitFor()
    assert.equal(chats[1].sessionId,91)
    for (const {question} of chats) {
      assert.ok(question.includes(instructions))
      assert.ok(question.includes(docs[0].snippet))
      assert.ok(!question.includes(docs[1].snippet))
    }
    await settings()
    await page.getByRole('switch',{name:'启用'+name}).click()
    await loc('[data-go=chat]').click()
    await openHistory()
    await draft.fill('已停用，不应发送')
    await click('发送')
    await page.getByRole('alert').filter({hasText:/停用/}).waitFor()
    assert.equal(chats.length,2)
    assert.equal(await draft.inputValue(),'已停用，不应发送')
    console.log('通过 · 基础选择、模板匹配、每轮角色与资料、刷新续问、停用阻止回退')

    offline = true
    await page.goto(url)
    await page.reload()
    await loc('.sync').filter({hasText:'平台暂时不可用'}).waitFor()
    await click('编辑'+name)
    await field('简介').fill('离线编辑交班助手')
    await click('保存修改')
    await click('使用模板运维交接助手')
    await click('创建智能体')
    assert.equal(await cards.count(),2)
    await click('使用模板运维交接助手')
    await click('创建智能体')
    await editor.getByRole('alert').filter({hasText:'名称已存在'}).waitFor()
    await click('取消')
    await loc('.sync').getByRole('button',{name:'问答模式'}).click()
    await click('模拟问答')
    await loc('.preferences-nav').getByRole('button',{name:'智能体',exact:true}).click()
    assert.match(await cards.filter({hasText:name}).innerText(),/0 份知识文件/)
    offline = false
    await loc('.preferences-nav').getByRole('button',{name:'问答模式',exact:true}).click()
    await click('集成问答')
    await loc('.preferences-nav').getByRole('button',{name:'智能体',exact:true}).click()
    await click('编辑'+name)
    await editor.locator('.chips').filter({hasText:docs[0].name}).waitFor()
    assert.equal(await field('基础智能体').inputValue(),'28')
    assert.equal(await field('简介').inputValue(),'离线编辑交班助手')
    assert.equal(chats.length,2)
    console.log('通过 · 断网新建与修改、重名检查、切换模式隔离资料、恢复后保留关联')
  } else {
    const renamed = '晚班工单助手'
    await click('使用模板运维交接助手')
    assert.equal(await field('智能体名称').inputValue(),'运维交接助手')
    assert.ok((await field('角色指令').inputValue()).includes('值班交接'))
    await page.keyboard.press('Escape')
    await click('编辑'+name)
    await field('智能体名称').fill(renamed)
    await click('保存修改')
    await page.reload()
    await cards.filter({hasText:renamed}).waitFor()
    await page.keyboard.press('Control+k')
    const search = page.getByRole('combobox',{name:'全局搜索'})
    await search.fill(renamed)
    await search.press('Enter')
    assert.ok((await agent.innerText()).includes(renamed))
    await click('新建会话')
    assert.equal(await agent.count(),0)
    await draft.fill('@')
    await loc('.picker .choice').filter({hasText:renamed}).click()
    assert.equal(await draft.inputValue(),'')
    await click(starter)
    await click('发送')
    assert.ok((await loc('.thread h3').innerText()).includes(renamed))
    assert.match(await loc('.reply').innerText(),/待处理告警/)
    await settings()
    await click('删除'+renamed)
    await click('取消')
    assert.equal(await cards.count(),1)
    await click('删除'+renamed)
    await click('确认删除')
    await page.reload()
    await page.getByRole('button',{name:'新建智能体'}).waitFor()
    assert.equal(await cards.count(),0)
    await loc('[data-go=chat]').click()
    await click('关联智能体')
    await loc('.picker .choice').first().waitFor()
    assert.equal(await loc('.picker .choice').filter({hasText:renamed}).count(),0)
    console.log('通过 · 模拟模式离线创建、修改、全局搜索与 @ 选择、个人问答及删除')
  }
  assert.deepEqual(errors,[])
  await page.close()
}

try {
  await exercise(false)
  await exercise(true)
} finally {
  await browser.close()
}
