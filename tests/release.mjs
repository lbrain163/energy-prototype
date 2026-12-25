// Run on the locally built archive only. All mutations happen in the temporary extracted copy.
import { chromium } from 'playwright'
import {mkdtempSync,rmSync,existsSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:net'
import assert from 'node:assert/strict'
mkdirSync('output',{recursive:true})
const dir=mkdtempSync('output/验收-')
const cwd=dir+'/energy-review'
const server=createServer()
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const port=server.address().port
await new Promise(resolve=>server.close(resolve))
const base='http://127.0.0.1:'+port
const options={cwd,env:{...process.env,PORT:String(port),DB_FILE:'database/demo.sqlite',CATALOG_FILE:'reference/catalog.json'},stdio:'inherit'}
let live=false,browser
const errors=[]
try{
 if(process.platform==='darwin')execFileSync('ditto',['-x','-k','energy-review.zip',dir])
 else execFileSync('unzip',['-q','energy-review.zip','-d',dir])
 for(const f of ['启动演示.command','reports/验收说明.md','docs/接口与数据.md','database/demo.sqlite','backend/target/energy.jar'])assert.ok(existsSync(cwd+'/'+f), f)
 assert.equal(existsSync(cwd+'/node_modules'),false)
 execFileSync('./scripts/start.sh',[],options)
 live=true
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
 const p=await browser.newPage({viewport:{width:1366,height:768},locale:'zh-CN'})
 p.setDefaultTimeout(9000)
 await p.route('**/*',r=>{
   if (r.request().url().startsWith(base+'/'))return r.continue()
   errors.push('unexpected nonlocal request')
   return r.abort()
 })
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+new URL(r.url()).pathname)})
 const events=[]
 p.on('request',r=>{
   const path=new URL(r.url()).pathname
   if(!path.startsWith('/api/'))return
   const client=r.headers()['x-demo-client']
   if(!['html','vue','hub'].includes(client))errors.push('missing demo client '+path)
   if(path!=='/api/events')return
   const event=r.postDataJSON()
   if(event.client!==client)errors.push('inconsistent event client')
   if(Object.keys(event).some(k=>!['action','pageId','label','client','recordId'].includes(k)))errors.push('unexpected event field')
   events.push(event)
 })
 const logCount=async()=>Number((await p.locator('#logCount').innerText()).replaceAll(',',''))
 await p.goto(base+'/',{waitUntil:'networkidle'})
 assert.deepEqual(await p.locator('dd').allTextContents(),['260','6,235','0'])
 for (const v of ['html','vue']){
   await p.locator('a[href$="/'+v+'/#/login"]').click()
   await p.locator('.portal-submit').click()
   await p.locator('.es-screen').waitFor()
   await p.locator('.es-header [data-e="navigate:照明节能"]').click()
   await p.locator('.es-energy-plot canvas').first().waitFor()
   // The initial sample rows are replaced once the SQLite query finishes.
   await p.waitForLoadState('networkidle')
   await p.locator('.es-results button').nth(5).waitFor({state:'visible'})
   assert.equal(await p.locator('.es-energy-plot canvas').count(),2)
   const last=await p.locator('.es-results button').last().boundingBox(),box=await p.locator('.es-results').boundingBox()
   assert.ok(last.y+last.height<box.y+box.height+1,'末行可见')
   await p.locator('.es-results button').first().click()
   await p.locator('.es-pop').waitFor()
   await p.goto(base+'/'+v+'/#/p20')
   await p.locator('.wb-table tbody td').first().dblclick()
   await p.locator('.wb-details').waitFor()
   await p.goto(base+'/',{waitUntil:'networkidle'})
   const sent=events.filter(e=>e.client===v)
   assert.deepEqual(sent.filter(e=>e.action==='visit').map(e=>e.pageId),['login','panorama','照明节能','p20'])
   assert.deepEqual(sent.filter(e=>e.action==='detail').map(e=>e.pageId),['照明节能'],'GET 读取详情时不重复记录前端事件')
   console.log(v+' offline release ok')
 }
 assert.deepEqual(errors,[])
 const res=await fetch(base+'/api/records/p20',{method:'POST',headers:{'Content-Type':'application/json','X-Demo-Client':'hub'},body:JSON.stringify({项目名称:'解压验收'})})
 assert.ok(res.ok)
 await p.reload({waitUntil:'networkidle'})
 assert.equal(await p.locator('#operations').innerText(),'1')
 const beforeReset=await logCount()
 assert.ok(beforeReset>=events.length+1,'操作日志应包含前端事件与新增记录')
 await p.locator('#reset').click()
 await p.locator('.confirm').click()
 await p.waitForFunction(()=>document.querySelector('#operations').textContent==='0')
 assert.equal(await p.locator('#operations').innerText(),'0')
 assert.equal(await p.locator('#total').innerText(),'6,235')
 const afterReset=await logCount()
 assert.ok(afterReset>beforeReset,'重置演示数据后应保留历史日志并记录本次重置')
 execFileSync('./scripts/reset.sh',[],options)
 const check=execFileSync('sqlite3',['database/demo.sqlite','pragma integrity_check; pragma user_version; select count(*) from oss_records; select count(*) from oss_operation_log;'],{cwd,encoding:'utf8'})
 const [integrity,version,count,logged]=check.trim().split('\n')
 assert.equal(integrity,'ok')
 assert.equal(version,'3')
 assert.equal(count,'6235')
 assert.ok(Number(logged)>afterReset,'脚本重置也应追加日志')
 assert.deepEqual(errors,[])
 console.log('sqlite validation, reset, retained logs and hub passed')
}finally{
 await browser?.close()
 if(live)execFileSync('./scripts/stop.sh',[],options)
 rmSync(dir,{recursive:true,force:true})
}
