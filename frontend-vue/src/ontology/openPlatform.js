import {computed, reactive, ref} from 'vue'
import {apiFetch} from '../../../shared/events.js'

const key = 'energy.demo.qa-mode.v1'
const mode = ref(true)
try { mode.value = localStorage.getItem(key)!=='mock' } catch {}
export const integrated = computed(()=>mode.value)
export const platform = reactive({
  agents:[], history:[], spaces:[], docs:[], activity:[], ready:false, busy:false,
  error:'', historyError:'', libraryError:'', preferenceError:'', updated:''
})
export function setIntegrated(enabled) {
  if (enabled===mode.value) return
  try {
    localStorage.setItem(key,enabled ? 'open' : 'mock')
    platform.preferenceError=''
  } catch { platform.preferenceError='浏览器禁用了本地存储，本次选择仅在当前页面有效。' }
  mode.value=enabled
  if (!enabled) {
    for (const controller of requests) controller.abort()
    generation++
    Object.assign(platform,{busy:false,ready:false,agents:[],history:[],spaces:[],docs:[],error:'',libraryError:'',historyError:'',updated:''})
  }
}

let generation = 0
const requests = new Set()
const fallback = '本体平台暂不可用，请稍后重试。'
async function request(path, options={}, read=r=>r.json()) {
  if (!integrated.value) throw new Error('请先开启集成问答。')
  const controller = new AbortController()
  const cancel = ()=>controller.abort()
  const timeout = setTimeout(cancel,options.signal ? 180000 : 35000)
  requests.add(controller)
  options.signal?.addEventListener('abort',cancel)
  try {
    const res=await apiFetch('ontology/open/'+path,{...options,cache:'no-store',signal:controller.signal})
    if (!res.ok) {
      const body=await res.json().catch(()=>null)
      throw new Error(body?.message || (res.status===429 ? '请求过于频繁，请稍后重试。' : fallback+'（'+res.status+'）'))
    }
    return await read(res)
  } catch(e) {
    if (e.name==='AbortError') throw new Error('请求超时或已中止。')
    if (e instanceof TypeError || e instanceof SyntaxError) throw new Error(fallback)
    throw e
  } finally {
    clearTimeout(timeout)
    options.signal?.removeEventListener('abort',cancel)
    requests.delete(controller)
  }
}
async function data(path,options) {
  const body=await request(path,options)
  if (body.code!==0) throw new Error(body.message || fallback)
  return body.data
}
function normalizeDoc(d) {
  return {...d, id:String(d.id),category:String(d.spaceId), filename:d.name, size:d.sizeBytes || 0,
    text:d.snippet || d.description || '', searchable:d.canAsk, uploaded:d.owned,
    updated:String(d.updated || '').slice(0,10),refs:0,remote:true}
}
export async function connect() {
  if (!integrated.value || platform.busy) return
  const attempt=++generation
  Object.assign(platform,{busy:true,error:'',historyError:'',libraryError:''})
  try {
    // 先建立 HttpOnly 浏览器身份，再并行读取此身份下的资源。
    const agents=await data('agents')
    if (attempt!==generation) return
    platform.agents=agents.map(a=>{
      const model=a.model?.toLowerCase()==='deepseek-flash' ? 'deepseek-flash' : a.model
      return {...a,model,icon:'bot',info:[a.category,model,a.description].filter(Boolean).join(' · ')}
    })
    platform.ready=true
    await Promise.all([
      data('sessions').then(rows=>{
        if (attempt===generation) platform.history=rows
      }).catch(e=>{ if (attempt===generation) platform.historyError=e.message }),
      Promise.all([data('knowledge/spaces'),data('knowledge/files')]).then(([spaces,docs])=>{
        if (attempt!==generation) return
        platform.spaces=spaces.map(s=>({...s,id:String(s.id),entity:'知识空间',icon:'book'}))
        const refs=new Map(platform.docs.map(d=>[d.id,d.refs]))
        platform.docs=docs.map(d=>({...normalizeDoc(d),refs:refs.get(String(d.id)) || 0}))
      }).catch(e=>{ if (attempt===generation) platform.libraryError=e.message })
    ])
    if (attempt===generation) platform.updated=new Date().toLocaleTimeString('zh-CN',{hour12:false})
  } catch (e) {
    if (attempt===generation) Object.assign(platform,{error:e.message,ready:false,agents:[],history:[],spaces:[],docs:[]})
  } finally {
    if (attempt===generation) platform.busy=false
  }
}
export async function searchKnowledge(q,spaceId) {
  const params=new URLSearchParams({q})
  if (spaceId) params.set('spaceId',spaceId)
  return (await data('knowledge/files?'+params)).map(normalizeDoc)
}
export const messagesFor = id=>data('sessions/'+encodeURIComponent(id)+'/messages')
export async function upload(file,spaceId) {
  if (!file.size || file.size>5*1024*1024) throw new Error('请选择非空且不超过 5 MB 的文件。')
  const body=new FormData()
  body.set('spaceId',spaceId)
  body.set('file',file)
  const doc=await data('knowledge/files',{method:'POST',body})
  platform.docs.unshift(normalizeDoc(doc))
}
export async function remove(id) {
  await data('knowledge/files/'+encodeURIComponent(id),{method:'DELETE'})
  platform.docs=platform.docs.filter(d=>d.id!==id)
}
export async function download(doc) {
  const file=await request('knowledge/files/'+encodeURIComponent(doc.id)+'/download',{},r=>r.blob())
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file)
  a.download=doc.filename
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

// 按 SSE 事件边界解码。网络分块可能切断中文、换行符或同一条 JSON。
export async function readEvents(response,onEvent) {
  if (!response.headers.get('content-type')?.includes('text/event-stream')) throw new Error(fallback)
  const reader=response.body.getReader()
  const decoder=new TextDecoder()
  let buffer=''
  try {
    for (;;) {
      const {value,done}=await reader.read()
      buffer+=decoder.decode(value,{stream:!done})
      if (done) buffer+='\n\n'
      let boundary
      while ((boundary=/\r?\n\r?\n/.exec(buffer))) {
        const lines=buffer.slice(0,boundary.index).split(/\r?\n/)
        buffer=buffer.slice(boundary.index+boundary[0].length)
        const type=lines.find(l=>l.startsWith('event:'))?.slice(6).trim()
        if (!['start','delta','end','error'].includes(type)) continue
        const payload=JSON.parse(lines.filter(l=>l.startsWith('data:')).map(l=>l.slice(5)).join('\n'))
        if (type==='error') throw new Error(payload.message || '智能体未能完成回答。')
        onEvent(type,payload)
        if (type==='end') return
      }
      if (done) throw new Error('响应已中断，请检查连接后重试。')
    }
  } finally { await reader.cancel().catch(()=>{}) }
}
export function streamAnswer(agentId,question,sessionId,signal,onEvent) {
  return request('agents/'+agentId+'/chat',{
    method:'POST',signal,headers:{'Content-Type':'application/json','Accept':'text/event-stream'},
    body:JSON.stringify({question,sessionId})
  },res=>readEvents(res,onEvent))
}
