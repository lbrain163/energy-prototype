// Build a portable directory from published assets and a clean seed. Never copy the reviewer's database.
import {cpSync, mkdirSync, mkdtempSync, rmSync, renameSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer} from 'node:net'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
mkdirSync('output',{recursive:true})
const dir=mkdtempSync(join(process.cwd(),'output','release-'))
const name='energy-review'
const root=join(dir,name)
const zip=join(dir,'energy-review.zip')
const server=createServer()
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const port=server.address().port
await new Promise(resolve=>server.close(resolve))
const env={...process.env,PORT:String(port),DB_FILE:'database/demo.sqlite',CATALOG_FILE:'reference/catalog.json',COPYFILE_DISABLE:'1'}
const invoke=script=>execFileSync('./scripts/'+script+'.sh',{cwd:root,env,stdio:'inherit'})
let live=false
try {
  for(const part of [
    'README.md','启动演示.command','index.html','package.json','package-lock.json',
    'frontend-html','frontend-vue/src','frontend-vue/dist','frontend-vue/index.html','frontend-vue/vite.config.js',
    'shared','reference','reports','tests','docs','scripts',
    'backend/src','backend/pom.xml','backend/target/energy.jar'
  ]){
    cpSync(part, join(root,part), {recursive:true,filter:f=>!f.endsWith('.DS_Store')})
  }
  invoke('start')
  live=true
  const stats=await (await fetch('http://127.0.0.1:'+port+'/api/stats')).json()
  assert.equal(stats.operations,0)
  assert.ok(stats.total>0)
  invoke('stop')
  live=false
  rmSync(join(root,'.run'),{recursive:true,force:true})
  if (process.platform==='darwin'){
    execFileSync('ditto',['-c','-k','--norsrc','--keepParent',root,zip],{env})
  }else{
    execFileSync('zip',['-qr',zip,name],{cwd:dir,env})
  }
  execFileSync('unzip',['-tq',zip],{stdio:'inherit'})
  renameSync(zip,'energy-review.zip')
  console.log('energy-review.zip · '+stats.total+' initial records')
} finally {
  if(live)invoke('stop')
  rmSync(dir,{recursive:true,force:true})
}
