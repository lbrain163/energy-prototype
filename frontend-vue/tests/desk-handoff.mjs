// 真实本机 Java 服务 + Vite。仅模拟智能体目录，无模型调用，不关联用户浏览器。
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = new URL(process.env.DESK_URL || 'http://127.0.0.1:5176/#/ai-desk')
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'协作测试仅在本机运行')
const endpoint = new URL('../api/ontology/open/desk',url).href
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const context = await browser.newContext({viewport:{width:1366,height:768},locale:'zh-CN',reducedMotion:'reduce',serviceWorkers:'block'})
  const errors = []
  await context.addInitScript(()=>localStorage.setItem('energy.desk.v1.mode','mock'))
  await context.route('**/*',route=>{
    const target = new URL(route.request().url())
    if (target.origin===url.origin) {
      if (target.pathname.endsWith('/api/ontology/open/agents')) {
        return route.fulfill({json:{code:0,data:[{id:1,name:'本地测试',agentKind:'config'}]}})
      }
      if (!target.pathname.includes('/api/ontology/') || [endpoint,endpoint+'/switch',endpoint+'/act'].includes(target.href)) {
        return route.continue()
      }
    }
    errors.push('未预期的请求 '+target.pathname)
    return route.abort()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if (r.status()>=400) errors.push(r.status()+' '+new URL(r.url()).pathname)})
  const drawer = page.locator('.handoff')
  const action = key=>drawer.locator('[data-action="'+key+'"]')
  const checkButtons = async keys=>{
    const actual = await drawer.locator('[data-action]').evaluateAll(nodes=>nodes.map(el=>el.dataset.action))
    assert.deepEqual(actual.sort(),[...keys].sort())
  }
  const read = async (client=context.request)=>{
    const response=await client.get(endpoint,{maxRedirects:0})
    assert.equal(response.status(),200)
    return response.json()
  }
  const denied = async (state,verb,status)=>{
    const {role,version}=state
    const response=await context.request.post(endpoint+'/act',{data:{role,version,action:verb,note:'权限校验'},maxRedirects:0})
    assert.equal(response.status(),status)
  }
  const open = async ()=>{
    if (page.url()==='about:blank') await page.goto(url.href)
    else await page.reload()
    await page.locator('[data-desk="handoff"]').click()
    await drawer.waitFor()
  }
  const transition = async (path,btn,role,stage,keys)=>{
    const pending=page.waitForResponse(r=>r.url()===endpoint+path && r.request().method()==='POST')
    await btn.click()
    const response=await pending
    assert.equal(response.status(),200)
    const next=await response.json()
    assert.equal(next.role,role)
    assert.equal(next.stage,stage)
    assert.deepEqual([...next.actions].sort(),[...keys].sort())
    if (keys.length) await action(keys[0]).waitFor()
    else await drawer.locator('[data-switch]').waitFor()
    await checkButtons(keys)
    return next
  }
  const switchTo = (role,stage,keys)=>transition('/switch',drawer.locator('[data-switch="'+role+'"]'),role,stage,keys)
  const act = async (verb,note,role,stage)=>{
    await action(verb).click()
    const confirm=drawer.locator('[data-confirm="'+verb+'"]')
    if (verb!=='reset') {
      const field=drawer.locator('textarea')
      assert.ok((await field.inputValue()).trim())
      if (verb==='submit'||verb==='reject') {
        await field.fill('   ')
        assert.ok(await confirm.isDisabled(),'现场回执、退回原因不能为空')
      }
      await field.fill(note)
    }
    const next=await transition('/act',confirm,role,stage,verb==='reset'?['request']:[])
    if (verb==='reset') assert.deepEqual(next.events,[])
    else {
      assert.equal(next.events.at(-1).note,note)
      assert.equal(next.events.at(-1).action,verb)
      await drawer.locator('.history').getByText(note,{exact:true}).waitFor()
    }
    return next
  }

  await open()
  const initial=await read()
  assert.equal(initial.role,'lead')
  await checkButtons(['request'])
  await denied(initial,'assign',403)
  await action('request').click()
  await drawer.getByRole('button',{name:'取消',exact:true}).click()
  assert.deepEqual(await read(),initial)
  await act('request','请核对本次过温记录','lead','requested')
  await denied(initial,'request',409)
  // 继承相同浏览器身份，但在派工前切换为现场角色，不应泄露督办信息。
  const change=async role=>{
    const response=await context.request.post(endpoint+'/switch',{data:{role},maxRedirects:0})
    assert.equal(response.status(),200)
    return response.json()
  }
  const before=await change('field')
  assert.equal(before.visible,false)
  assert.deepEqual(before.actions,[])
  assert.deepEqual(before.events,[])
  await denied(before,'submit',403)
  await open()
  assert.doesNotMatch(await page.locator('body').innerText(),/WO2290|A-2290|请核对本次过温记录/)
  await change('lead')
  await open()
  await drawer.locator('.history').getByText('请核对本次过温记录').waitFor()
  console.log('通过 · 取消无变更、越权及过期版本拦截、派工前岗位隔离、刷新恢复')

  await switchTo('dispatch','requested',['assign'])
  await act('assign','指派工程师乙复核温度','dispatch','assigned')
  await switchTo('field','assigned',['submit'])
  await act('submit','已核对采样记录','field','submitted')
  await switchTo('dispatch','submitted',['approve','reject'])
  await act('reject','请补充采样时间','dispatch','assigned')
  await switchTo('field','assigned',['submit'])
  await act('submit','补充记录，08:55 柜温为 41.5 ℃','field','submitted')
  await switchTo('dispatch','submitted',['approve','reject'])
  const closed=await act('approve','回执已复核，仍需持续观察','dispatch','closed')
  assert.deepEqual(closed.events.map(event=>event.action),['request','assign','submit','reject','submit','approve'])
  assert.match(await drawer.innerText(),/已办结/)
  await denied(closed,'reset',403)
  const separate=await browser.newContext()
  assert.equal((await read(separate.request)).stage,'new')
  await separate.close()
  console.log('通过 · 督办、派工、回填、退回、补充、复核与跨浏览器状态隔离')

  await switchTo('lead','closed',['reset'])
  await act('reset','','lead','new')
  assert.doesNotMatch(await drawer.innerText(),/请补充采样时间|指派工程师乙复核温度/)
  assert.deepEqual(errors,[])
  console.log('通过 · 只有运营负责人可重置已办结的演示，并清空协作记录')
} finally {
  await browser.close()
}
