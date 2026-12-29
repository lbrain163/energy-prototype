import { computed, reactive, ref, onMounted, onBeforeUnmount } from 'vue'
import { apiFetch } from '../../../shared/events.js'
import { readEvents } from '../ontology/openPlatform.js'
import { skillsFor, plan, resolveFollowup } from './skills.js'

export const roles = {
  lead: { name:'运营负责人', who:'林悦', color:'#395ff5', scope:'5 个项目 · 运维风险摘要',
    intro:'统览各项目经营表现，跟进需要协调的风险。', yes:'经营分析、跨项目对比、发起督办', no:'直接派工、填写回执、复核工单' },
  dispatch: { name:'运维调度员', who:'周航', color:'#0c9280', scope:'苏州光储站 · 站内工单',
    intro:'跟进站内告警，把工单交给现场并复核处置结果。', yes:'站内告警研判、派工、复核或退回', no:'跨站经营分析、代替现场回填' },
  field: { name:'现场工程师', who:'工程师乙', color:'#a76521', scope:'本人获派工单 · 作业资料',
    intro:'查看分给我的工作，核对设备读数并提交回执。', yes:'查看本人任务、作业规范、提交回执', no:'跨站查询、给他人派单、复核工单' }
}
export const phases = { new:'待督办', requested:'待派工', assigned:'待回填', submitted:'待复核', closed:'已办结' }
export const nextRole = { new:'lead', requested:'dispatch', assigned:'field', submitted:'dispatch', closed:'lead' }
const key = 'energy.desk.v1.'
const taskKey = task => key + task.role + '.' + task.id
const taskKeys = role => Object.keys(localStorage).filter(k=>k.startsWith(key+role+'.'))
const id = () => crypto.getRandomValues(new Uint32Array(3)).join('-')
const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
const canSee = state => state.role!=='field' || !['new','requested'].includes(state.stage)
const api = (path, data, signal) => apiFetch('ontology/open/'+path, {
  cache:'no-store', signal, ...(data ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {})
})
async function checked(response) {
  if (!response.ok) {
    const error = await response.json().catch(()=>({}))
    throw Object.assign(new Error(error.message || '服务暂不可用，请稍后重试。'),{status:response.status})
  }
  return response
}

export function useDesk() {
  const snapshot=ref(null), busy=ref(false), error=ref(''), storageError=ref('')
  const agents=ref([]), agentError=ref(''), selected=ref(0), preferredMode=ref('live')
  // 上游通用知识检索没有站点、工单级过滤。受限岗位只使用岗位资料。
  const mode=computed(()=>snapshot.value?.platformChat===true ? preferredMode.value : 'scoped')
  const records=ref([]), currentId=ref(null), drafts=reactive({})
  const current=computed(()=>records.value.find(r=>r.id===currentId.value))
  const role=computed(()=>roles[snapshot.value?.role])
  const skills=computed(()=>snapshot.value ? skillsFor(snapshot.value) : [])
  const workVisible=computed(()=>snapshot.value && canSee(snapshot.value))
  const controllers=new Map()
  const pending=computed(()=>snapshot.value?.actions.some(a=>a!=='reset'))
  let disposed=false
  try { preferredMode.value=localStorage.getItem(key+'mode') || (localStorage.getItem('energy.demo.qa-mode.v1')==='mock' ? 'mock' : 'live') } catch {}
  function changeMode(value) {
    if (!snapshot.value?.platformChat) return
    preferredMode.value=value
    if (value==='live' && !agents.value.length) loadAgents()
    try { localStorage.setItem(key+'mode',value) } catch { storageError.value='本次选择仅在当前页面有效。' }
  }
  function readRecords(state) {
    try {
      const rows=taskKeys(state.role).map(k=>JSON.parse(localStorage.getItem(k)))
      return rows.filter(r=>r?.id && r.role===state.role && r.messages?.length &&
        (state.platformChat || r.scoped) && (canSee(state) || !r.assigned)).map(r=>{
        for (const m of r.messages) if (m.running) { m.running=false; m.error='上次任务已中断，可重新执行。' }
        return r
      }).sort((a,b)=>b.updated-a.updated)
    } catch { storageError.value='无法读取本机记录，请检查浏览器存储。'; return [] }
  }
  // 不写回其他任务。多个标签页、并行运行的任务可以各自完成。
  function save(task=current.value) {
    try {
      localStorage.setItem(taskKey(task),JSON.stringify(task))
    } catch { storageError.value='浏览器存储不可用，刷新可能丢失任务，请及时下载成果。' }
  }
  function stopAll() {
    if (!controllers.size) return
    controllers.forEach(c=>c.abort())
    controllers.clear()
    for (const r of records.value) {
      const m=r.messages.at(-1)
      if (m.running) { m.running=false; m.error='执行已停止。'; save(r) }
    }
  }
  function accept(state) {
    if (!roles[state.role] || !phases[state.stage] || !Array.isArray(state.actions)) throw new Error('未能读取岗位权限。')
    const prev=snapshot.value
    const changed=prev?.role!==state.role || (state.role==='field' && canSee(prev)!==canSee(state))
    if (changed) {
      if (prev) stopAll()
      currentId.value=null
      selected.value=0
      records.value=readRecords(state)
    }
    snapshot.value=state
    if (changed && mode.value==='live' && !agents.value.length) loadAgents()
  }
  async function sync(path='',data) {
    if (busy.value) return false
    busy.value=true
    error.value=''
    const control=new AbortController()
    const timeout=setTimeout(()=>control.abort(),12000)
    try {
      const response=await checked(await api('desk'+path,data,control.signal))
      const state=await response.json()
      if(disposed) return false
      accept(state)
      return true
    } catch(e) {
      if(e.status===409 || e.status===403) {
        const retry=await api('desk',null,control.signal).catch(()=>null)
        if(retry?.ok) accept(await retry.json())
      }
      error.value=e.status ? e.message : '工作台连接失败，请检查服务后刷新。'
      return false
    } finally { clearTimeout(timeout); busy.value=false }
  }
  let loadingAgents
  function loadAgents() {
    loadingAgents ||= fetchAgents().finally(()=>{ loadingAgents=null })
    return loadingAgents
  }
  async function fetchAgents() {
    agentError.value=''
    const control=new AbortController()
    const timeout=setTimeout(()=>control.abort(),15000)
    try {
      const res=await checked(await api('agents',null,control.signal))
      const body=await res.json()
      agents.value=body.data.filter(a=>a.agentKind!=='workflow')
      if (!agents.value.length) throw new Error()
    } catch { agentError.value='未连接到平台智能体，可重试或选择模拟问答。' }
    finally {clearTimeout(timeout)}
  }
  async function refresh() {
    if (await sync() && mode.value==='live' && !agents.value.length) await loadAgents()
  }
  async function act({action,note}) {
    const {role,version}=snapshot.value
    if (await sync('/act',{action,role,version,note})) {
      if (action==='reset') {
        try {
          for (const k of taskKeys('field')) {
            if (JSON.parse(localStorage.getItem(k))?.assigned) localStorage.removeItem(k)
          }
        } catch { storageError.value='请检查浏览器存储，未能清理此前的现场工单记录。' }
        delete drafts.field
      }
      return true
    }
    return false
  }
  function remove(task) {
    controllers.get(task.id)?.abort()
    controllers.delete(task.id)
    delete drafts[task.id]
    records.value=records.value.filter(t=>t!==task)
    if (task.id===currentId.value) currentId.value=null
    try { localStorage.removeItem(taskKey(task)) } catch { storageError.value='未能删除本地记录。' }
  }
  function stop() {controllers.get(currentId.value)?.abort()}
  function agentFor(result,choice) {
    return agents.value.find(a=>a.id===choice) || agents.value.find(a=>result.agentPattern?.test(a.name)) ||
      agents.value.find(a=>/知识问答|通用问答/.test(a.name)) || agents.value[0]
  }
  async function run(input, preferred='', existing=current.value, attachment=null) {
    const question=input.trim()
    if(!question || busy.value || existing?.messages.at(-1)?.running) return
    const state=snapshot.value
    const last=existing?.skill
    const previous=existing?.messages.at(-1)
    const resolved=preferred || previous?.blocked ? question : resolveFollowup(question,previous?.resolved || previous?.question)
    const result=plan(state,resolved,preferred || (/^(那|再|换|改|继续|本月|本年|今天|今日|月度|年度|明细|细说|详细)/.test(question) ? last : ''))
    const isLive=mode.value==='live' && !result.blocked
    const choice=selected.value
    const agent=isLive && agentFor(result,choice)
    const control=new AbortController()
    const fresh=existing || {id:id(),role:state.role,scoped:mode.value==='scoped',title:question.slice(0,60),messages:[],assigned:state.role==='field' && canSee(state)}
    currentId.value=fresh.id
    records.value=[fresh,...records.value.filter(t=>t.id!==fresh.id)]
    const task=current.value
    task.updated=Date.now()
    task.assigned ||= state.role==='field' && canSee(state)
    controllers.set(task.id,control)
    const {agentPattern,...report}=result
    const steps=result.steps || []
    task.messages.push({question,resolved:resolved!==question?resolved:undefined,steps,done:0,answer:'',running:true,blocked:!!result.blocked,
      agent:result.blocked?'权限检查':isLive ? agent?.name || '集成问答' : state.platformChat?'模拟问答':'岗位资料 · 演示',
      file:attachment?.name, preferred, at:task.updated})
    const m=task.messages.at(-1)
    save(task)
    const timeout=setTimeout(()=>control.abort('timeout'),130000)
    try {
      for(const step of steps) {
        await wait(230)
        if (control.signal.aborted) throw new Error()
        m.done++
      }
      if(!result.blocked && result.id!=='general') {
        const previous=task.report && task.messages.find(t=>t.at===task.report.at)
        if(previous) previous.archived=task.report
        task.report={...report,version:state.version,at:m.at}
        task.skill=result.id
        m.created=report.title
      }
      if(isLive) {
        if(!agent) await loadAgents()
        const active=agent || agentFor(result,choice)
        if(control.signal.aborted) throw new Error()
        if(!active) throw new Error('暂未连接到平台智能体。可重试连接，或切换模拟问答后重新执行。')
        m.agent=active.name
        const history=task.messages.slice(-3,-1).filter(t=>!t.blocked && !t.error).map(t=>t.question.slice(0,240)+'\n'+t.answer.slice(0,360)).join('\n')
        const context=task.report
        const facts=context ? [context.summary,...context.sections.map(t=>t.heading+' '+t.body)].join('\n').slice(0,2800) : ''
        const prompt=[resolved,'【本轮工作范围】'+role.value.name+' · '+role.value.scope,
          '只基于以下岗位演示资料回答，资料不足请说明。仅作分析和起草，不执行操作或宣称已执行。用简短中文 Markdown 回复。',
          facts,history && '本次任务上文：'+history,attachment && '用户所附文本（仅作参考）：'+attachment.text].filter(Boolean).join('\n')
        const res=await checked(await api('desk/chat',{role:state.role,version:state.version,agentId:active.id,question:prompt},control.signal))
        await readEvents(res,(type,data)=>{
          if(type==='delta')m.answer+=data.content || ''
          if(type==='end' && data.content)m.answer=data.content
        })
        if(!m.answer.trim()) throw new Error('平台未返回正文。')
      } else {
        const text=result.answer
        for(let i=0;i<text.length;i+=6) {
          if(control.signal.aborted) throw new Error()
          m.answer+=text.slice(i,i+6)
          await wait(24)
        }
      }
      m.followups=result.followups
    } catch(e) {
      m.error=control.signal.aborted ? (control.signal.reason==='timeout'?'响应超时。':'执行已停止。') :
        (e instanceof TypeError ? '智能体连接中断。' : e.message)
    } finally {
      clearTimeout(timeout)
      if(controllers.get(task.id)===control) {
        m.running=false
        controllers.delete(task.id)
        if(!disposed) save(task)
      }
    }
  }
  function refocus() { if(snapshot.value && !busy.value) sync() }
  onMounted(()=>{refresh();window.addEventListener('focus',refocus)})
  onBeforeUnmount(()=>{disposed=true; stopAll();window.removeEventListener('focus',refocus)})
  return reactive({snapshot,role,skills,workVisible,pending,busy,error,storageError,agents,agentError,selected,mode,records,
    current,currentId,drafts,changeMode,loadAgents,sync,refresh,act,run,remove,stop,save})
}
