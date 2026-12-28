import {computed,inject} from 'vue'
import {platform,streamAnswer} from './openPlatform.js'
import {knowledge} from './librarySource.js'
import {personalDocs,rememberPersonalSession} from './personalAgents.js'
import {DEVICES,signalRows} from './energy.js'

const divider='\n\n【能源管家关联资料，仅供参考】\n'
export function displayQuestion(text) {
  const question=text.split(divider)[0]
  // 平台会话标题只保留前 30 字，分隔符可能不完整。
  const tail=question.lastIndexOf('\n\n【')
  return tail>=0 && divider.startsWith(question.slice(tail)) ? question.slice(0,tail) : question
}

function snapshot(props,session) {
  const lines=[]
  const device=props.device || DEVICES.find(d=>d.id===session.deviceId)
  if (device) {
    const rows=signalRows(props.energy,device.id)
    lines.push('演示设备 '+device.name+' '+device.id, ...rows.map(r=>[r.name,r.display,r.range].filter(Boolean).join(' ')))
  }
  if (props.alarm) {
    const a=props.alarm
    lines.push(['演示告警',a.id,a.name,a.variable,props.energy.alarmStatus[a.id]].filter(Boolean).join(' '))
  }
  const view=props.project || props.workbench
  if (view) {
    lines.push(['演示数据',view.name,view.range,view.scope].filter(Boolean).join(' '),
      ...view.metrics.map(m=>[m.label,m.value,m.unit,m.note].filter(x=>x!=null).join(' ')))
  }
  if (view?.station) lines.push(...view.station)
  if (view?.operations) {
    const {total,states,orders,orderTotal,orderDone,completion}=view.operations
    lines.push('设备运行（当前）共 '+total+' 台，运行中 '+states.running+' 台，待机 '+states.standby+' 台，故障 '+states.fault+' 台，离线 '+states.offline+' 台',
      `运维工单共 ${orderTotal} 单，已完成 ${orderDone} 单，未完成 ${orderTotal-orderDone} 单，完成率 ${completion}。`,
      '分项工单（已完成/总数）'+orders.map(o=>o.name+' '+o.done+'/'+o.total).join('，'))
  }
  if (props.library) lines.push('知识范围 '+props.library.name)
  return lines
}

export function useLiveChat(props,session,progress,personal) {
  const register=inject('registerConversation',()=>{})
  const target=computed(()=>{
    const agents=platform.agents
    if (session.agent) {
      const id=session.agent.personal ? personal.value?.baseId : session.agent.id
      return agents.find(a=>a.id===id)
    }
    if (session.remoteId) return null
    const preferred=props.device ? /诊断|运维/ : /知识问答|通用问答/
    return agents.find(a=>preferred.test(a.name)) || agents[0]
  })
  async function send(question) {
    const agent=target.value
    if (!agent) throw new Error(platform.error || '暂无可用的智能体，请在设置中刷新或重新选择。')
    const profile=personal.value
    const refs=session.references.slice()
    if (props.library?.bound && !refs.some(d=>d.id===props.library.bound.id)) refs.push(props.library.bound)
    if (profile) {
      for (const doc of personalDocs(profile)) {
        if (!refs.some(d=>d.id===doc.id)) refs.push(doc)
      }
    } else if (props.library && !refs.length) {
      const available=props.library.docs.filter(d=>d.searchable)
      const relevant=available.filter(d=>question.includes(d.name))
      // 仅在用户明确选中或点名时把演示资料发给平台。
      const matches=relevant.length ? relevant : available.filter(d=>!d.sample)
      refs.push(...matches.slice(0,3))
    }
    if (refs.some(d=>!knowledge.value.docs.some(item=>item.id===d.id && item.searchable))) {
      throw new Error('资料已不可用，请移除后重选。')
    }
    const context=snapshot(props,session)
    // 角色指令作为本轮用户偏好，仅附在请求的关联资料内。平台配置和授权保持不变。
    if (profile) context.unshift('个人智能体「'+profile.name+'」的角色指令\n'+profile.instructions)
    for (const doc of refs) context.push('《'+doc.name+'》'+doc.text.slice(0,1200))
    const files=[...session.files]
    const limit='问题和资料合计超过 8000 字，请精简后重试。'
    const prompt=()=>question+(context.length ? divider+context.join('\n') : '')
    if (prompt().length>8000) throw new Error(limit)
    const control=new AbortController()
    const playback={live:true,active:true,cancel:()=>control.abort()}
    session.messages.push({question,answer:{text:''},playback,live:true,agent:profile?.name || agent.name,model:agent.model || '平台模型',
      attachments:files.map(f=>f.name),references:refs})
    if (session.messages.length===1) session.name=question.slice(0,36)
    const item=session.messages.at(-1)
    session.draft=''
    session.references=[]
    session.files=[]
    progress()
    try {
      for (const file of files) {
        const text=(await file.slice(0,4800).text()).slice(0,1200)
        if (text.includes('\0') || !text.trim()) throw new Error('附件无法读取，请选择 UTF-8 文本。')
        context.push('附件《'+file.name+'》节选\n'+text)
      }
      const payload=prompt()
      if (payload.length>8000) throw new Error(limit)
      if (control.signal.aborted) return
      await streamAnswer(agent.id,payload,session.remoteId,control.signal,(type,data)=>{
        if (data.sessionId && !session.remoteId) {
          // 平台确认创建会话后才绑定实际应答的智能体。
          session.agent=profile || agent
          session.remoteBaseId=agent.id
          session.remoteId=data.sessionId
          if (profile && !rememberPersonalSession(data.sessionId,profile)) {
            item.warning='无法保存个人智能体关联，刷新后将按基础智能体恢复会话。'
          }
          register(session)
        }
        if (type==='delta') item.answer.text+=data.content || ''
        if (type==='end' && data.content) item.answer.text=data.content
        progress()
      })
      if (!item.answer.text.trim()) throw new Error('本次没有返回回答正文。')
      if (refs.length || props.library) {
        const {docs,activity}=knowledge.value
        const date=new Date()
        const day=[date.getFullYear(),date.getMonth()+1,date.getDate()].map(v=>String(v).padStart(2,'0')).join('-')
        // 引用数分到资料所属空间，一次问答只计入一个空间。
        const counts=new Map()
        for (const ref of refs) {
          const entry=docs.find(d=>d.id===ref.id)
          if (!entry) continue
          entry.refs++
          counts.set(entry.category,(counts.get(entry.category)||0)+1)
        }
        const category=props.library?.category || refs[0]?.category || 'all'
        if (!counts.has(category)) counts.set(category,0)
        for (const [space,count] of counts) {
          activity.push({date:day,refs:count,chats:space===category ? 1 : 0,category:space})
        }
      }
    } catch (e) {
      item.warning=e.message
    } finally {
      if (control.signal.aborted) item.warning='已停止接收回答'
      item.playback=null
      progress()
    }
  }
  return {target,send}
}
