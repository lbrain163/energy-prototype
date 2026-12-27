import { alarmReading, SITES } from './energy.js'
import { templateFor } from './workbench.js'
import { projectAnswer } from './projects.js'
import { boardStats, periods, fmt, share, sum, solarSegments } from './workbenchStats.js'

export function boardPrompts(item) {
  const parts = templateFor(item.kind,item.scope).modules
  const question = id=>parts.find(m=>m.id===id).question
  switch (item.kind) {
    case 'alarm': return ['当前有哪些待处理告警？', '哪些信号量当前越限？', '工单处置进展如何？']
    case 'panorama': return [question('mix'),question('change'),question('online')]
    case 'solar': return ['光伏发电量比上期变化多少？', '光伏发电峰值是多少？', '光伏发电覆盖了多少用电？']
    default: return [item.scope[0]==='grid' ? '供电来源占比如何？' : question('areas'),question('usage'),question('alerts')]
  }
}

const names = {hospital:/五莲|医院/,office:/南岸|分公司/,grid:/雅下|微电网|微网/,wuhan:/武汉|厂房|厂务|车间/,charging:/古镇|裕兴|两轮|低速充电/}
const outside = '不在当前工作台的数据范围内，请切换工作台或编辑关联范围。'
const shorter = /^(?:那么?|换成|再看)?(?:今天|今日|昨天|昨日|本月|这个月|上个?月|今年|本年|去年|上年|上期)(?:的)?(?:呢|如何|怎么样)?[？?。!！]*$/
const overview = /概览|概况|综述|总结|总览|概括|简报|运行情况|核心指标|主要指标|看板情况|工作台(情况|数据|指标)|分析.*(看板|工作台)/
const summary = metrics => metrics.map(m=>m.label+' '+m.value+(m.unit ? ' '+m.unit : '')).join('，')+'。'
function choosePeriod(text, fallback) {
  if (/今日|今天|当日|本日|昨天|昨日/.test(text)) return 'day'
  if (/本月|这个月|当月|上个?月|月度/.test(text)) return 'month'
  if (/今年|本年|当年|去年|上年|年度/.test(text)) return 'year'
  return fallback
}

function alarmsAnswer(stats, energy, text) {
  let {alarms, orders} = stats
  const ids = text.toUpperCase().match(/(?:A-|ESS-|PV-|DG|BP-|CP-|SC-|WO)\d+/g) || []
  if (ids.some(id => !alarms.some(a=>a.id===id || a.deviceCode===id) && !orders.some(o=>o.id===id))) return outside
  const order = /工单|负责人|派单|WO\d/i.test(text)
  const state = text.match(/待处理|处理中|已恢复|已确认|已完成|已关闭/)?.[0]
  const level = text.match(/严重|重要|一般|紧急/)?.[0]
  alarms = alarms.filter(a =>
    (!ids.length || ids.includes(a.id) || ids.includes(a.deviceCode) || orders.some(o=>o.alarmId===a.id && ids.includes(o.id))) &&
    (!level || a.severity===level) && (order || !state || energy.alarmStatus[a.id]===state))
  const distribution = get => [...new Set(alarms.map(get))].map(key=>key+' '+alarms.filter(a=>get(a)===key).length+' 条').join('，')
  if (order) {
    orders = orders.filter(o=>alarms.some(a=>a.id===o.alarmId) && (!state || energy.orderStatus[o.id]===state))
    return ['关联工单 '+orders.length+' 单。', ...orders.map(o=>o.id+' · '+o.name+' · '+energy.orderStatus[o.id]+' · 负责人 '+o.assignee)].join('\n')
  }
  if (/越限|超限|信号量|读数/.test(text)) {
    const rows = alarms.flatMap(a=>{
      const row = alarmReading(energy,a)
      return row?.abnormal ? [a.deviceCode+' · '+row.name+' '+row.display+'，正常范围 '+row.range+'，'+row.deviation+'。'] : []
    })
    return ['当前越限 '+rows.length+' 项。', ...rows].join('\n')
  }
  if (!alarms.length) return '没有符合条件的告警。'
  if (/时间|先后|顺序/.test(text)) {
    return alarms.sort((a,b)=>a.occurTime.localeCompare(b.occurTime)).map(a=>
      a.occurTime+' · '+a.deviceCode+' · '+a.name+'（'+energy.alarmStatus[a.id]+'）').join('\n')
  }
  if (/级别|等级|严重程度/.test(text)) return '按告警级别统计，'+distribution(a=>a.severity)+'。'
  if (/状态|进度|分布/.test(text)) return '按处置状态统计，'+distribution(a=>energy.alarmStatus[a.id])+'。'
  if (/告警|报警|异常|事件|待处理/.test(text) || ids.length) {
    return ['共 '+alarms.length+' 条'+(state || '')+'告警。', ...alarms.map(a=>a.deviceCode+' · '+a.name+' · '+a.severity+' · '+energy.alarmStatus[a.id])].join('\n')
  }
  if (overview.test(text) || /汇总/.test(text)) return summary(stats.metrics)
}

function panoramaAnswer(stats, text, previous) {
  const {ranked, projects, metrics} = stats
  const total = key => sum(ranked.map(p=>p[key]))
  if (/告警|异常|报警/.test(text)) {
    return ['当前共 '+metrics[3].value+' 条告警。', ...projects.flatMap(p=>p.alerts.map(a=>p.name+' · '+a.area+' · '+a.title))].join('\n')
  }
  if (/在线|离线|设备/.test(text)) {
    const direction = /最低|最少/.test(text) ? 1 : -1
    const sorted = projects.filter(p=>!p.portUnit || !/设备/.test(text))
      .sort((a,b)=>direction*(a.online/a.total-b.online/b.total))
    return [metrics[2].label+' '+metrics[2].value+'，在线 '+metrics[2].note+'。', ...sorted.map(p=>p.name+' · '+p.online+'/'+p.total+' '+(p.portUnit || '台')+'在线，'+share(p.online,p.total))].join('\n')
  }
  if (overview.test(text) || /几个项目|多少个?项目|项目数量/.test(text)) return summary(metrics)+'\n'+projects.map(p=>p.name).join('、')
  if (!/用电|电量|能耗|占比|排名|排行|环比|对比|变化|增长|增幅|降幅|上升|下降|趋势|高峰|峰值/.test(text)) return
  const field = previous ? 'previous' : 'usage'
  const usage = total(field)
  const lines = ['**合计用电量 '+fmt(usage)+' kWh**。']
  if (!previous && /变化|增长|下降|上升|环比|对比|相比|比上期|增幅|降幅/.test(text)) {
    const delta = p=>p.usage-p.previous
    const describe = n=>n===0?'持平':(n>0?'增加 ':'减少 ')+fmt(Math.abs(n))+' kWh'
    lines.push('较上期'+describe(usage-total('previous'))+'。')
    const direction = /降|减/.test(text) ? 1 : -1
    const sortBy = /增幅|降幅|增长率/.test(text) ? p=>delta(p)/p.previous : delta
    for (const p of [...ranked].sort((a,b)=>direction*(sortBy(a)-sortBy(b)))) {
      lines.push('- '+p.name+' · '+describe(delta(p))+'（'+share(delta(p),p.previous)+'）')
    }
  } else if (/趋势|高峰|峰值/.test(text)) {
    // 武汉按实际采样范围取峰值，不能把 18:00 后的缺失数据补成零。
    for (const p of ranked) {
      const values = p.snapshot.series[0][previous?'previous':'values']
      const peak = Math.max(...values)
      lines.push('- '+p.name+' · 峰值 '+fmt(peak)+' kWh（'+p.snapshot.labels[values.indexOf(peak)]+'）')
    }
  } else {
    for (const p of [...ranked].sort((a,b)=>b[field]-a[field])) {
      lines.push('- '+p.name+' · '+fmt(p[field])+' kWh，占比 '+share(p[field],usage))
    }
  }
  return lines.join('\n')
}

// 只在当前工作台的数据范围内查数。周期短追问继承上个主题，不继承上次的数值。
export function boardAnswer(item, period, energy, question, previousQuestion='') {
  const time = question.replace(/\s/g,'')
  const text = shorter.test(time) && previousQuestion || time
  const selected = choosePeriod(time, period)
  const previous = /昨天|昨日|上个?月|去年|上年|上期/.test(time) && !/比(?!例)|较|变化|增|降|和|与/.test(time.replace('占比',''))
  const prompts = boardPrompts(item)
  const reply = (body, topic=text) => ({text:body, topic, contextQuestion:topic, followups:prompts.filter(q=>q!==text).slice(0,2)})
  const unsupported = () => reply('当前工作台没有这项数据，可以试试「'+prompts[0]+'」。','')
  if (/关闭|下发|执行|停机|开机|启动|派发|删除/.test(text)) return reply('工作台问答仅用于查询，未执行任何操作。','')
  if (/明[天日年月]|下个?月|预测|周(?!期)|季度|\d+[年月日天]|前年|前天|天气/.test(time)) return unsupported()
  const projects = Object.keys(names).filter(id=>names[id].test(text))
  if (!projects.length && item.kind==='panorama' && /充电站|插座|充电量|充电订单|充电收入|\b[A-D][#-]?\d{1,2}\b/i.test(text)) projects.push('charging')
  const siteIds = text.toUpperCase().match(/P\d+/g) || []
  if (siteIds.some(id=>!SITES.some(s=>s.id===id))) return reply(outside,'')
  const sites = SITES.filter(s=>siteIds.includes(s.id) || text.includes(s.area))
  const alarm = item.kind==='alarm'
  if (projects.some(id=>!item.scope.includes(id)) || sites.some(s=>!item.scope.includes('all') && !item.scope.includes(s.id))) return reply(outside,'')
  // A-03 是插座编号的写法，仍需拦截 A-2290 等运维告警编号。
  const codes = item.scope.includes('charging') ? text.replace(/\bA-(\d{1,2})\b/gi,'A$1') : text
  if (!alarm && /(?:A-|ESS-|PV-|DG|BP-|CP-|SC-|WO|P)\d+/i.test(codes)) return reply(outside,'')
  if (item.modules && /(?:哪些|什么|几个|查看|展示|包括|包含|显示|配置|关联|绑定).*(?:组件|图表|站点|项目|数据源)|数据范围|项目范围|统计范围|工作台配置/.test(text) &&
      !/能耗|用电|发电|变化|排名|占比|告警|工单|在线率/.test(text)) {
    const template = templateFor(item.kind,item.scope)
    const scope = template.scopes.filter(s=>item.scope.includes(s.id)).map(s=>s.name)
    const parts = item.modules.map(index=>template.modules[index].name)
    return reply(item.name+' · '+(alarm?'当前':periods[period])+'\n关联范围为'+scope.join('、')+'。\n'+
      '已展示 '+parts.length+' 个组件，依次为'+parts.join('、')+'。','')
  }
  if (alarm) {
    const scope = sites.length ? sites.map(s=>s.id) : item.scope
    const title = sites.map(s=>s.name).join('、') || SITES.find(s=>scope.includes(s.id))?.name || '全部告警站点'
    const body = alarmsAnswer(boardStats({...item,scope}, selected, energy), energy, text)
    return body ? reply('## '+title+' · 当前\n\n'+body) : unsupported()
  }
  const scope = previous ? {day:'昨日',month:'上月',year:'上年'}[selected] : periods[selected]
  const stationAreas = projects[0]==='charging' && /分区|[A-D]区/i.test(text)
  const multiple = item.kind==='panorama' && (projects.length!==1 || (!stationAreas && /占比|排行|排名/.test(text)))
  const range = projects.length && !(multiple && projects.length===1) ? projects : item.scope
  const stats = boardStats({...item, scope:range}, selected, energy)
  const cutoff = selected==='day' && range.includes('wuhan') ? '\n\n武汉基地日数据截至 18:00。' : ''
  if (multiple) {
    const body = panoramaAnswer(stats,text,previous)
    const now = /告警|异常|报警|在线|离线|设备/.test(text)
    return body ? reply('## '+(now?'当前':scope)+' · '+stats.projects.length+' 个项目\n\n'+body+(now?'':cutoff)) : unsupported()
  }
  const project = stats.projects[0]
  if (/节点.*功率/.test(text)) {
    return reply(project.name+' · 当前\n'+project.nodes.map(n=>n.name+' · '+n.value).join('\n'))
  }
  if (overview.test(text) && !previous && stats.project && !/厂房|门诊|住院|楼层|空调/.test(text)) {
    return reply(project.name+' · '+scope+'\n'+summary(stats.metrics)+cutoff)
  }
  if (item.kind==='solar' && /时段|分布/.test(text) && !/最[高大多]|峰值/.test(text)) {
    const values = stats.generated[previous?'previous':'values']
    const parts = solarSegments(values,selected)
    return reply(project.name+' · '+scope+'光伏发电量 '+fmt(sum(values))+' kWh\n'+
      parts.map(p=>p.name+' · '+fmt(p.value)+' kWh，占比 '+share(p.value,sum(values))).join('\n'))
  }
  if (item.kind==='solar' && /覆盖|占比|自用|外购/.test(text)) {
    const key = previous ? 'previous' : 'values'
    const generated = sum(stats.generated[key])
    const usage = sum(stats.snapshot.series[0][key])
    return reply('## '+project.name+' · '+scope+'\n\n光伏发电 '+fmt(generated)+' kWh，项目用电 '+fmt(usage)+' kWh，用电覆盖率 '+share(generated,usage)+'。\n\n> 按光伏全部自用估算，可减少外购电 '+fmt(generated)+' kWh。')
  }
  let query = text
  if (item.kind==='solar' && !/用电|告警|设备|储能/.test(text)) {
    if (/发电|电量|趋势|功率|出力|峰值|高峰|对比|环比|发了多少/.test(text) && !/光伏/.test(text)) query='光伏发电量'+text
    if (/发电|电量/.test(query) && /最[高大多]/.test(query)) query=query.replace(/最[高大多]/,'峰值')
  }
  const answer = projectAnswer(project,selected,time===text ? query : time,query)
  return reply(answer.text+cutoff,answer.contextQuestion ? text : '')
}
