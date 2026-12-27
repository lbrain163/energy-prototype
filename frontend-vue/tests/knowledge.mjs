import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:5173/#/ontology'
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'reduce'})
  await page.addInitScript(()=>localStorage.setItem('energy.demo.qa-mode.v1','mock'))
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{ if (['warning','error'].includes(m.type())) errors.push(m.text()) })
  page.on('request',req=>{ if (req.method()!=='GET' || !req.url().startsWith('http://127.0.0.1:5173/')) errors.push(req.url()) })
  const loc = s=>page.locator(s)
  const button = name=>page.getByRole('button',{name,exact:true})
  const click = name=>button(name).click()
  const go = id=>loc('[data-go='+id+']').click()
  const draft = loc('#draft')
  const ask = async text=>{
    await draft.fill(text)
    await click('发送')
    return loc('.reply').last().innerText()
  }
  const numbers = async ()=>(await loc('.knowledge-insights .metrics strong').allTextContents()).map(t=>parseInt(t.replaceAll(',','')))
  const original = {name:'测试站点交接记录.md',mimeType:'text/markdown',buffer:Buffer.from('广场路站专用设备编号 LAND-198，巡检班次是清晨六点半。')}
  const pdf = {name:'归档记录.pdf',mimeType:'application/pdf',buffer:Buffer.from([0x25,0x50,0x44,0x46,0,17,180])}
  const upload = async files=>{
    await click('上传文件')
    await page.getByLabel('上传至本体分类').selectOption('ops')
    await loc('dialog[open] input[type=file]').setInputFiles(files)
    await click('确认上传')
  }
  const checkDownload = async (label,file)=>{
    const downloaded = page.waitForEvent('download')
    await click(label)
    const download = await downloaded
    assert.equal(download.suggestedFilename(),file.name)
    assert.deepEqual(await readFile(await download.path()),file.buffer)
  }

  await page.goto(url+'?view=knowledge')
  await loc('.knowledge-insights').waitFor()
  const [refs,chats,count,searchable] = await numbers()
  assert.ok(count>=30 && searchable===count)
  const categories = loc('[aria-label="知识库目录"] button[title]')
  const totals = [0,0,0,0]
  for (const category of await categories.all()) {
    await category.click()
    const current = await numbers()
    current.forEach((n,i) => totals[i]+=n)
  }
  assert.deepEqual(totals,[refs,chats,count,searchable])
  await click('数据看板')
  await click('近30天')
  assert.ok((await numbers())[0]>refs)
  await click('近7天')
  await click('知识问答')
  assert.match(await ask('储能柜过温如何处置？'), /40℃/)
  assert.match(await loc('.sources').innerText(),/储能柜过温处置规范/)
  await loc('.sources summary').first().click()
  assert.match(await loc('.sources p').first().innerText(),/巡检周期/)
  await click('关闭知识问答')
  assert.deepEqual(await numbers(),[refs+1,chats+1,count,searchable])
  await upload([original,pdf])
  await loc('dialog[open]').waitFor({state:'hidden'})
  await checkDownload('下载 '+pdf.name,pdf)
  await checkDownload('下载 '+original.name,original)
  await upload([original])
  await loc('dialog[open] [role=alert]').waitFor()
  assert.match(await loc('dialog[open]').innerText(),/同名/)
  await click('取消')
  await page.reload()
  await loc('[data-doc^=attachment-]').first().waitFor()
  assert.deepEqual(await numbers(),[refs+1,chats+1,count+2,searchable+1])
  await click('询问 '+original.name)
  assert.equal(await loc('.reply').count(),0)
  assert.match(await ask('广场路站的巡检班次是什么？'),/六点半/)
  await loc('.sources summary').first().click()
  await checkDownload('下载原件',original)
  assert.doesNotMatch(await ask('储能柜过温如何处置？'), /40℃/)
  await click('关闭知识问答')
  await page.keyboard.press('Control+k')
  const box = page.getByLabel('全局搜索',{exact:true})
  await box.fill(original.name)
  await box.press('Enter')
  await page.getByRole('dialog').waitFor()
  assert.match(await page.getByRole('dialog').innerText(),/LAND-198/)
  await click('关闭窗口')
  await go('chat')
  await click('添加附件')
  await loc('.picker').getByRole('button',{name:'知识库'}).click()
  await page.getByLabel('搜索知识库资料').fill('LAND-198')
  await loc('.picker .choice').click()
  assert.match(await ask('概括这份资料的主要内容'), /清晨六点半/)
  await go('knowledge')
  await loc('.ai-pane').getByText('我的上传',{exact:false}).first().click()
  await loc('.file .name').filter({hasText:original.name}).click()
  await click('移除文件')
  await click('确认移除')
  await loc('dialog[open]').waitFor({state:'hidden'})
  await page.reload()
  await loc('[data-doc^=attachment-]').first().waitFor()
  assert.equal((await numbers())[2],count+1)
  console.log('通过 · 统计联动、知识引用、上传与去重、文本与二进制原件下载、刷新、移除和全局搜索')

  await go('chat')
  await click('选择提示词')
  await page.getByLabel('搜索个人提示词').fill('分时电价查询')
  await loc('.picker .choice').click()
  assert.match(await draft.inputValue(),/P0088/)
  const note='湖畔园区看板优先显示本月用电量'
  await ask(note)
  await click('记住这条提问')
  await page.reload()
  assert.ok((await ask('我的记忆有哪些？')).includes(note))
  await go('settings')
  assert.ok((await loc('.settings-page').innerText()).includes(note))
  await page.getByRole('switch',{name:'在对话中使用记忆'}).click()
  await go('chat')
  assert.match(await ask('我的记忆有哪些？'), /关闭/)
  console.log('通过 · 对话中使用提示词、保存并检索记忆、设置暂停生效')

  for (const width of [1280,1024,768,390,320]) {
    await page.setViewportSize({width,height:810})
    await page.goto(url+'?view=knowledge')
    await loc('.knowledge-insights').waitFor()
    for (const selector of ['.ai-rail','.library-main','.files','.knowledge-insights','.trend']) {
      assert.ok(await loc(selector).evaluate(el=>el.scrollWidth <= el.clientWidth+1),selector+' 横向溢出 '+width)
    }
    await click('知识问答')
    await ask('五莲县医院哪一个分区用电最多？')
    assert.ok(await loc('.library-chat').evaluate(el=>el.scrollWidth <= el.clientWidth+1))
    await click('关闭知识问答')
    await click('上传文件')
    assert.ok(await page.getByRole('dialog').evaluate(el=>el.scrollWidth <= el.clientWidth+1))
    await click('取消')
  }
  for (const [width,height] of [[1024,520],[820,390],[320,600]]) {
    await page.setViewportSize({width,height})
    assert.ok(await loc('.ai-rail').evaluate(el=>el.scrollHeight <= el.clientHeight+1))
    await go('settings')
    if(width<=940) await click('收起个人设置')
    await loc('.settings-page').waitFor()
    await go('knowledge')
    if(width<=940) await click('收起知识库')
  }
  assert.deepEqual(errors,[])
  console.log('通过 · 五种视口的看板、问答和上传，无浏览器异常或外部请求')
} finally {
  await browser.close()
}
