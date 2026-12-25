// Traverse each locally configured route. This test never opens the reference site.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'

const tmp=mkdtempSync(join(tmpdir(),'energy-routes-'))
const server=createServer()
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const port=server.address().port
await new Promise(resolve=>server.close(resolve))
const env={...process.env,PORT:String(port),DB_FILE:join(tmp,'routes.sqlite'),CATALOG_FILE:'reference/catalog.json'}
const origin='http://127.0.0.1:'+port
const status=[],errors=[]
let browser,started=false

async function visit(version,pages){
  const p=await browser.newPage({viewport:{width:1366,height:768},locale:'zh-CN',serviceWorkers:'block'})
  p.setDefaultTimeout(5000)
  await p.route('**/*',r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue()
    errors.push('外部依赖 '+version+' '+p.url())
    return r.abort()
  })
  p.on('pageerror',err=>errors.push(version+' '+p.url()+' '+err.message))
  p.on('response',res=>{if(res.status()>=400)errors.push(version+' '+p.url()+' HTTP '+res.status())})
  await p.goto(origin+'/'+version+'/#/p1')
  await p.locator('.hm-grid').waitFor()
  for(const row of pages){
    const {id,kind}=row
    const hit={version,id,title:[...row.path,row.title].join(' / '),kind,source:row.source,status:'通过'}
    try{
      await p.evaluate(id=>location.hash='/'+encodeURIComponent(id),id)
      const scope=p.locator('.wb-page[data-page="'+id+'"]')
      if(kind==='home')await p.locator('.hm-plot canvas').waitFor()
      else if(kind==='screen')await p.locator('.es-root .es-screen').waitFor()
      else{
        await scope.locator(id==='g16'?'.wb-empty':kind==='cards'?'.wb-card':'.wb-table tbody tr').first().waitFor()
        if(kind==='chart')await scope.locator('.wb-chart canvas').first().waitFor()
        if(kind==='tree')await scope.locator('.wb-tree>aside button').nth(1).waitFor()
        assert.equal(await p.locator('.wb-entry.active').getAttribute('data-id'),id)
        assert.equal(await scope.locator('.wb-query [name]').count(),Math.min(row.collapsed||row.filters.length,row.filters.length))
        if(id!=='g16'){
          const values=await scope.locator('.wb-table tbody tr:first-child td,.wb-card:first-child strong').allInnerTexts()
          assert.ok(values.some(x=>x.trim()&&x!=='1'),'无样本数据')
          if(kind!=='cards'){
            assert.equal(await scope.locator('th[data-sort],th[title]').count(),row.columns.length)
            await scope.locator('.wb-table tbody tr:first-child td').first().dispatchEvent('dblclick')
            await p.locator('.wb-dialog .wb-details').waitFor()
            await p.locator('.wb-dialog footer button').first().click()
          }
        }
      }
      assert.equal(await p.locator('[role=alert]:visible').count(),0)
    }catch(e){hit.status='异常';hit.error=e.message.slice(0,240);console.error(version,id,hit.error)}
    status.push(hit)
  }
  await p.close()
}
try{
  execFileSync('./scripts/start.sh',{env,stdio:'inherit'})
  started=true
  const {pages}=await (await fetch(origin+'/api/catalog')).json()
  const topics=['监测告警','油机发电','照明节能','能耗计量','供暖节能','路灯节能','光伏发电','备电管理','汽车充电','换电管理','低速充电','视频监控','全景大屏']
  const all=[...pages,...topics.map(id=>({id,path:['大屏展示'],title:id,kind:'screen',source:'专题模拟'}))]
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
  await Promise.all(['html','vue'].map(v=>visit(v,all)))
  mkdirSync('reports',{recursive:true})
  writeFileSync('reports/routes.json',JSON.stringify({timestamp:new Date().toISOString(),errors,status},null,2))
  const map=new Map(status.map(r=>[r.version+r.id,r]))
  const lines=all.map(p=>[p.id,[...p.path,p.title].join(' / '),p.source,p.kind,[...(p.actions||[]),...(p.rowActions||[])].join('、'),...['html','vue'].map(v=>map.get(v+p.id)?.status||'未完成')])
  writeFileSync('reports/routes.md',[
    '# 菜单覆盖与双版本检查','',
    '工作台包含 260 个页面和 1 个空分组，另检查 13 个专题入口。表格页检查首行、列数、筛选控件和双击详情，卡片、图表与树形页面检查相应组件。专题检查路由与大屏容器加载。功能按钮列为本地可用入口，单项业务逻辑与原站一致性需另行核对。','',
    '本次检查 '+status.length+' 次，通过 '+status.filter(x=>x.status==='通过').length+' 次。运行异常 '+errors.length+' 条。','',
    '| 编号 | 菜单路径 | 参考来源 | 布局 | 本地按钮 | HTML | Vue |','|---|---|---|---|---|---|---|',
    ...lines.map(l=>'| '+l.map(v=>String(v).replaceAll('|','／')).join(' | ')+' |')
  ].join('\n'))
  console.log(status.length,'checks',errors.length,'errors',status.filter(x=>x.status!=='通过').length,'failures')
  assert.equal(status.filter(x=>x.status!=='通过').length+errors.length,0)
}finally{
  await browser?.close()
  if(started)execFileSync('./scripts/stop.sh',{env,stdio:'inherit'})
  rmSync(tmp,{recursive:true,force:true})
}
