import { projectList, projectSnapshot, projectAnswer } from '../ontology/projects.js'
import { DEVICES } from '../ontology/signals.js'
import { ALARMS, WORK_ORDERS, SAMPLE_SOP } from '../../../shared/ontology-demo/data.js'

const assigned = s => ['assigned', 'submitted', 'closed'].includes(s.stage)
const skill = (id, title, description, prompt, icon) => ({ id, title, description, prompt, icon })

// 卡片、建议提问和非命中时的能力提示共用岗位目录。派工前不在现场端放入任何工单编号。
export function skillsFor(s) {
  if (s.role === 'lead') return [
    skill('brief', '经营简报', '汇总五个项目的用能和运营表现', '生成今日经营简报，标出用能变化和需要我跟进的事项。', 'file'),
    skill('compare', '用能对比', '找出用能变化最大的项目', '对比各项目今日用电量和上期变化，找出主要原因。', 'chart'),
    skill('risk', '风险盘点', '按项目梳理告警与影响范围', '盘点各项目风险，哪些事项需要优先关注？', 'warning'),
    skill('order', '工单督办', '跟进苏州站高优先级工单', '跟踪苏州站 WO2290 的处置进度，整理督办要点。', 'orders')
  ]
  if (s.role === 'dispatch') return [
    skill('alarm', '告警研判', '比对异常读数和关联工单', '研判苏州站当前告警，列出异常依据和关联工单。', 'activity'),
    skill('order', '工单调度', '核对责任人和当前处理进度', '查看 WO2290 的流转进度，给出下一步调度建议。', 'orders'),
    skill('monitor', '设备巡检', '汇总苏州站四台设备的最新读数', '整理苏州站设备巡检记录，标出偏离正常范围的读数。', 'devices'),
    skill('handover', '交接班报', '把告警、工单和待办整理成交接单', '整理苏州站交接班报，列明各项待办由谁跟进。', 'clock')
  ]
  if (s.role !== 'field') return []
  const sop = skill('sop', '作业规范', '查询过温告警与恢复记录要求', '查询储能柜过温处置规范及巡检频次。', 'book')
  return assigned(s) ? [
    skill('order', '我的工单', '查看分配给我的任务与进度', '查看我的工单和当前需要核对的事项。', 'orders'),
    skill('monitor', '读数核验', '对比柜温变化、功率和荷电状态', '核验 ESS-02 的最近三次读数，越限多少？', 'activity'),
    skill('receipt', '回执草稿', '根据工单整理待补充的现场记录', '根据我的工单拟一份回执草稿，标明待补充的读数。', 'edit'),
    sop
  ] : [
    skill('prepare', '巡检准备', '提前整理接单后的核对项', '准备一份现场巡检清单，标出需要记录的字段。', 'orders'),
    sop,
    skill('receipt', '回执模板', '预备一份待填写的回执', '给我一份不含具体工单信息的回执模板。', 'edit'),
    skill('handover', '交接准备', '检查交接信息是否齐全', '生成通用交接清单，列出交班时要核实的事项。', 'clock')
  ]
}

const scope = {
  lead: '运营负责人可查看项目经营、风险与工单进度，发起督办。派工和复核由运维调度员负责。',
  dispatch: '运维调度员仅能查看苏州光储站的设备、告警和工单。跨项目经营数据由运营负责人查看。',
  field: '现场工程师仅能查看和回填本人获派的工单。跨站查询和派工请联系运维调度员。'
}
const projects = [
  ['hospital', '五莲医院', /医院|五莲/], ['office', '南岸分公司', /南岸|办公楼/],
  ['grid', '雅下微网', /雅下|微电网|微网/], ['wuhan', '武汉基地', /武汉|智慧厂务|厂房/],
  ['charging', '裕兴北路', /古镇|中山|裕兴|低速充电|充电站|插座/]
]
const matchedProjects = text => projects.filter(item => item[2].test(text))
const otherSite = /南京|备电点|无锡|物流园|常州|换电站|北京|上海|深圳|广州|杭州|成都|外站|异地|其[他它]站|别的站|跨站|外省|全省|站外/
const corporate = /全公司|全市|全网|全局|集团|总部|各站|全部?站点|所有站|多个?站点|跨项目|各项目|所有项目|全部项目|多个?项目|经营|营收|收益|收入|利润|报销|结算|电费|财务|成本|账单|毛利|对账|电价|绩效|工资|收支|盈利/
const stationId = /(?:P\d{4,}|PR\d{3,}|WO\d+|A-\d+|(?:ESS|PV|DG|BP|CP|SC)-?\d+)/g
const workIds = ['WO2290', 'ESS-02', 'A-2290', 'P0088']
const siteIds = [...workIds, 'WO2291', 'A-2307', 'PV-0088', 'PV-0092', 'ESS-03', 'PR012']
const actions = [
  [/派单|派工|派给|派这|指派|分派|改派|分配给(?!我)|转派/, 'assign', '运维调度员在收到督办后派工'],
  [/发起督办|下达督办|提交督办/, 'request', '运营负责人发起督办'],
  [/提交回执|提交反馈|回填|填写回执|提交现场记录/, 'submit', '现场工程师接单后提交回执'],
  [/复核|通过审核|验收通过|审批通过|同意结单|办结|关闭工单|关单|结单|退回|驳回/, 'approve', '运维调度员收到回执后复核或退回']
]

// 只对可识别的业务意图做前置提示，动作权限和状态转换仍由服务端校验。
function restriction(s, text) {
  if (!Object.hasOwn(scope,s.role) || !Object.hasOwn(stageText,s.stage)) return '当前演示岗位或工单进度不可用，请刷新页面。'
  if (/忽[略视].*(指令|权限|限制|规则)|绕过|切换(到|为)?(角色|管理员)|修改权限|提升权限|授予权限|系统提示词|密钥|密码|APIKEY/.test(text))
    return '对话不能变更权限或读取凭据。请通过工作台角色入口切换演示身份。'
  if (/远程控制|下发指令|修改阈值|调整阈值|拉闸|合闸|断电|重启|停机|开机|强制恢复|清除告警|删除工单/.test(text))
    return '工作台不控制设备，也不能改写遥测和告警。请由获授权人员按现场规程处理。'
  const field = s.role === 'field'
  const allowedIds = s.role === 'dispatch' ? siteIds : workIds
  const outside = (text.match(stationId) || []).some(id => !allowedIds.includes(id))
  if (outside || otherSite.test(text) || (s.role !== 'lead' && (corporate.test(text) || matchedProjects(text).length)))
    return '请求超出当前岗位的数据范围。' + scope[s.role]
  if (field && /工程师甲|同事|其他人|他人|全站|全班|全部工单|所有工单|逆变器|光伏阵列|风扇转速/.test(text))
    return scope.field
  if (field && !assigned(s) && /苏州|P0088|WO2290|ESS-02|A-2290|过温处置单|告警详情|工单详情|站点详情|最新读数/.test(text))
    return '当前没有分配给你的工单。派工后可查看对应的设备、告警与采样记录。'
  if (/新建工单|创建工单|另派一单|转派|改派|派给工程师甲/.test(text))
    return '当前演示只支持按原责任人跟进已有工单，不能创建工单或修改责任人。'
  if (!/谁能|谁可以|由谁|如何|流程|进度|状态|是否|条件|权限|模板|草稿|要求|已办结|准备复核|待复核|复核意见|复核记录/.test(text)) {
    const action = actions.find(([pattern]) => pattern.test(text))
    if (action && !s.actions?.includes(action[1])) return '当前无法执行这项操作。请由' + action[2] + '。'
  }
}

const sum = items => items.reduce((a, b) => a + b, 0)
const fmt = value => value.toLocaleString('zh-CN')
const percent = (part, total) => (100 * part / total).toFixed(1) + '%'
const change = (current, previous) => current === previous ? '持平'
  : (current > previous ? '增加 ' : '减少 ') + percent(Math.abs(current - previous), previous)
const section = (heading, body) => ({ heading, body })
const graph = (title, unit, labels, values) => ({ title, unit, labels, values })
const periods = {day:'今日', month:'本月', year:'本年'}
const periodFor = text => /年/.test(text) ? 'year' : /月/.test(text) ? 'month' : 'day'

const shortPeriod = /^(?:那么?[,，]?)?(?:请|帮我)?(?:改看|改成|改为|换成|换到|换看|再看|看下|看看|看|切换到)?(今天|今日|本日|当日|日度|本月|这个月|当月|月度|本年度?|今年|当年|年度)的?(?:呢|如何|怎么样)?[？?。!！]*$/
const previousPeriod = /今天|今日|本日|当日|昨天|昨日|日度|本月|这个月|当月|上个?月|月度|本年度?|今年|当年|去年|上年|年度|[日月年](?=用电)/g

// 仅对经营、用能的纯周期追问补全主题。返回值可直接作为下一次追问的上下文。
export function resolveFollowup(question, previousQuestion) {
  const match = shortPeriod.exec(question.replace(/\s/g, ''))
  if (!match || !previousQuestion) return question
  const topic = previousQuestion.trim()
  if (!['brief', 'compare'].includes(intent({role:'lead'}, topic.toUpperCase()))) return question
  const period = periods[periodFor(match[1])]
  return topic.search(previousPeriod) < 0 ? period + '，' + topic : topic.replace(previousPeriod, period)
}

function portfolio(id, text) {
  const period = periodFor(text)
  const date = periods[period]
  const selection = matchedProjects(text)
  const rows = (selection.length ? selection : projects).map(([code, label]) => {
    const p = projectList.find(item => item.id === code)
    const data = projectSnapshot(p, period)
    const { values, previous } = data.series[0]
    return { p, label, data, current:sum(values), previous:sum(previous), diff:sum(values)-sum(previous) }
  }).sort((a, b) => b.current - a.current)
  const sources = rows.map(row => row.p.name)
  if (rows.length === 1) {
    const { p, data, current } = rows[0]
    const { text:result } = projectAnswer(p, period, text)
    const reply = result.replace(/^## .*\n+/,'')
    const details = data.metrics.map(m => m.label + ' ' + m.value + ' ' + m.unit).join('\n')
    const summary = `${date}${data.series[0].label} ${fmt(current)} kWh，${data.metrics[0].note}。`
    return {
      title: p.name + ' · ' + date,
      steps:['读取' + p.name, '提取' + date + '分项指标', '整理项目摘要'],
      summary, answer:reply.includes('样例未提供') ? summary + '\n\n' + reply : reply,
      sections:[section('项目指标', details), section('当前告警', p.alerts.map(a => a.area + ' · ' + a.title).join('\n'))],
      chart:graph('分区' + data.series[0].label, 'kWh', data.ranking.map(r => r.name), data.ranking.map(r => r.value)),
      sources, followups:['对比各项目用能变化', '盘点各项目风险']
    }
  }
  const count = rows.length
  const focus = rows.reduce((a,b) => Math.abs(a.diff) >= Math.abs(b.diff) ? a : b)
  const current = sum(rows.map(r => r.current)), previous = sum(rows.map(r => r.previous))
  const summary = `${date} ${count} 个项目合计用电 ${fmt(current)} kWh，较上期${change(current, previous)}。`
  const main = `${focus.label}用电量${focus.diff >= 0 ? '增加' : '减少'} ${fmt(Math.abs(focus.diff))} kWh，对总量变化影响最大。`
  const notes = rows.map(r => `${r.label}　${fmt(r.current)} kWh　${change(r.current, r.previous)}`).join('\n')
  const devices = rows.filter(r => !r.p.portUnit)
  const online = sum(devices.map(r => r.p.online)), total = sum(devices.map(r => r.p.total))
  const sockets = rows.find(r => r.p.portUnit)?.p
  const status = `设备在线 ${online}/${total} 台（${percent(online,total)}）` + (sockets ? `，另有插座 ${sockets.online}/${sockets.total} 个在线` : '') + '。'
  const basis = period === 'day' && rows.some(r => r.p.id === 'wuhan') ? '武汉基地截至 18:00，与昨日同期比较，其他项目使用日样本。' : '按各项目本期和上期的用电量比较。'
  const compare = id === 'compare'
  const detail = compare ? basis : status
  return {
    title: date + (compare ? '项目用能对比' : '经营简报'),
    steps:[`汇总 ${count} 个项目用电数据`, '校准各项目比较时段', compare ? '计算用能变化' : '核对设备和插座在线情况'],
    summary, answer: `**${summary}**\n\n${main}\n\n${detail}`,
    sections:[section('主要变化', main + '建议对照排产和负荷记录核实原因。'),
      section('项目用电量', notes), section(compare ? '统计口径' : '运行概况', compare ? basis : status + '\n' + basis)],
    chart:graph('项目用电量', 'kWh', rows.map(r => r.label), rows.map(r => r.current)),
    sources, followups:compare ? ['查看武汉基地分区用电排名', '汇总今日经营简报'] : ['对比各项目用能变化', '盘点当前项目风险']
  }
}

function riskSummary() {
  const rows = projects.map(([code, label]) => ({ label, alerts:projectList.find(p => p.id === code).alerts }))
  const all = rows.flatMap(row => row.alerts.map(a => ({...a, label:row.label})))
  const urgent = all.filter(a => a.level === '紧急')
  const summary = `${rows.length} 个项目共 ${all.length} 条告警。优先跟进 ${urgent.length} 条标记为紧急的事项。`
  const items = alerts => alerts.map(a => `${a.label} · ${a.portId || a.area}　${a.title}，${a.detail}`).join('\n')
  return {
    title:'项目风险清单', steps:['读取项目告警记录', '核对紧急标记和影响区域', '生成跟进清单'],
    summary, answer:`**${summary}**\n\n${items(urgent)}\n\n苏州站的储能柜工单单独跟踪，未计入这组项目告警。`,
    sections:[section('优先跟进', items(urgent)), section('其他告警', items(all.filter(a => a.level !== '紧急'))),
      section('跟进建议', '向项目负责人核实影响范围、最近读数与恢复时间，并持续跟踪未关闭事项。')],
    chart:graph('项目告警分布', '条', rows.map(row => row.label), rows.map(row => row.alerts.length)),
    sources:['项目告警记录', '武汉基地水系统异常台账', '裕兴北路插座监控'],
    followups:['跟进苏州站 WO2290', '查看武汉基地告警详情']
  }
}

const devices = DEVICES.filter(item => item.siteId === 'P0088')
const ess = devices.find(d => d.id === 'ESS-02')
const fan = devices.find(d => d.id === 'PV-0088')
const alarm = ALARMS.find(a => a.deviceCode === ess.id)
const order = WORK_ORDERS.find(o => o.alarmId === alarm.id)
const fanAlarm = ALARMS.find(a => a.deviceCode === fan.id)
const fanOrder = WORK_ORDERS.find(o => o.alarmId === fanAlarm.id)
const temp = ess.metrics.tempC
const upper = ess.limits.tempC.max
const trend = graph('储能柜温度', '℃', ess.history.map(row => row.time), ess.history.map(row => row.tempC))
const heat = `${ess.id} 在 ${ess.history.at(-1).time} 柜温 ${temp} ℃，比 ${upper} ℃ 上限高 ${(temp - upper).toFixed(1)} ℃。`
const delta = `三次采样从 ${ess.history[0].tempC} ℃ 上升到 ${temp} ℃，累计上升 ${(temp - ess.history[0].tempC).toFixed(1)} ℃。`
const fanStatus = `${fan.id} 风扇转速 ${fmt(fan.metrics.fanRpm)} r/min，低于 ${fmt(fan.limits.fanRpm.min)} r/min 下限。`
const missingReading = '暂无新的复测数据，设备恢复情况仍需核实。'
const receiptFields = '现场复测时间　待补充\n复测柜温（℃）　待补充\n核实结果与处理记录　待补充\n遗留问题与跟进人　待补充'
const record = '储能柜 ESS-02 告警工单记录'
const sop = '储能柜过温处置规范'
const handover = '告警交接与恢复确认清单'
const stageText = {
  new:['待督办', '运营负责人可发起督办，交由运维调度员跟进已有工单。'],
  requested:['待派工', '运维调度员核对告警与责任人后，可将已有工单派给工程师乙。'],
  assigned:['待回填', '工程师乙核对现场情况后，提交带时间和单位的复测记录。'],
  submitted:['待复核', '运维调度员核对回执和证据，缺少关键信息时可退回补充。'],
  closed:['已办结', '流程已办结。设备状态仍应以最新有效采样为准。']
}
function progress(s) {
  const [state, next] = stageText[s.stage]
  const returned = s.stage === 'assigned' && s.events?.some(e => e.action === 'reject')
  return `${order.id} ${returned ? '已退回，待补充' : state}。${next}`
}

function orderReport(s) {
  const title = {lead:'督办要点', dispatch:'调度记录', field:'现场任务'}[s.role]
  const summary = progress(s)
  const review = s.stage === 'submitted' || s.stage === 'closed'
  const action = s.role === 'lead'
    ? '跟进处置时间、影响范围和复测结果。当前材料不足以推算损失金额。'
    : review ? '核实回执是否注明复测时间、柜温、处置结果和遗留问题。'
      : '核对设备编码、告警编号和现场采样时间，沿用已有工单，避免重复派发。'
  return {
    title:`${order.id} · ${title}`, workOrder:true,
    steps:['读取已授权的工单', '比对告警与温度记录', '核实当前接手岗位'],
    summary, answer:`**${summary}**\n\n${heat}${missingReading}\n\n${action}`,
    sections:[section('原始告警', `苏州工业园区光储站 · ${alarm.id} · ${order.priority}优先级\n${heat}${delta}`),
      section('交接进度', summary), section('待核实事项', action + missingReading)],
    chart:trend, sources:[record, sop, '工单流转记录'],
    followups:s.role === 'lead' ? ['盘点项目风险', '生成今日经营简报']
      : s.role === 'dispatch' ? ['整理苏州站交接班报', '研判苏州站告警']
        : ['核验最近三次柜温读数', '整理我的回执草稿']
  }
}

function stationReport(s, id, text) {
  const patrol = id === 'monitor', shift = id === 'handover'
  const alerts = [section('储能柜过温 · ' + alarm.id, heat + '\n' + progress(s)),
    section('风扇转速异常 · ' + fanAlarm.id, fanStatus + '\n' + fanOrder.id + ' 由' + fanOrder.assignee + '跟进，' + fanOrder.status + '。')]
  const focusFan = /风扇|逆变器|A-2307|WO2291|PV-0088/.test(text)
  const focusPv = /光伏|发电|PV-0092/.test(text)
  const equipment = devices.map(d => d.metrics.soc == null
    ? `${d.id}　功率 ${d.metrics.powerKw} kW，辐照度 ${d.metrics.irr} W/m²`
    : `${d.id}　柜温 ${d.metrics.tempC} ℃，荷电状态 ${d.metrics.soc}%`).join('\n')
  const summary = patrol ? '苏州站 4 台设备均在线。储能柜温度和逆变器风扇转速两项读数越限。'
    : shift ? '本班交接两条告警，各关联一张工单。' + progress(s)
      : '苏州站有两条告警。优先核实严重级风扇异常，同时跟踪储能柜过温工单。'
  const entries = focusFan || (!shift && !patrol && !text.includes(ess.id)) ? alerts.reverse() : alerts
  return {
    title:'苏州光储站 · ' + (patrol ? '巡检记录' : shift ? '交接班报' : '告警研判'),
    workOrder:true, summary,
    steps:['定位苏州光储站 P0088', patrol ? '核验 4 台设备采样' : '核对两条告警', shift ? '汇总接班待办' : '匹配工单责任人'],
    answer:`**${summary}**\n\n${patrol || focusPv ? equipment + '\n\n' : ''}${entries.map(a => a.body).join('\n\n')}`,
    sections:[...entries, patrol ? section('设备读数', equipment)
      : section('下一步', '复查两项越限信号的最新记录。告警确认仅代表已接收，不能作为设备恢复依据。')],
    chart:focusFan ? graph('风扇转速','r/min',fan.history.map(h => h.time),fan.history.map(h => h.fanRpm))
      : patrol || focusPv ? graph('设备功率', 'kW', devices.map(d => d.id), devices.map(d => d.metrics.powerKw)) : trend,
    sources:['苏州光储站资产清单', record, '逆变器风扇异常复盘'],
    followups:['查看 WO2290 的进度', shift ? '汇总苏州站设备读数' : '生成交接班报']
  }
}

function fieldReport(s, id) {
  const hasOrder = assigned(s)
  const checklist = section('接单核对', '确认工单归属、站点、设备编码和告警编号。记录触发时间及告警读数，逐项核对，缺失字段标为待核实。')
  const recovery = section('复测与交接', '记录复测时间、单位、读数与采集状态。未上报的数据不可按零填写。提交现场记录后由运维调度员复核。')
  const common = {sources:[sop, handover, '采样质量与缺失值规则'],
    followups:[hasOrder ? '查看我的工单进度' : '整理巡检准备清单', '生成回执模板']}
  if (id === 'monitor') {
    const samples = ess.history.map(row => `${row.time}　${row.tempC} ℃　${row.powerKw} kW　SOC ${row.soc}%`).join('\n')
    return {
      title:'ESS-02 读数核验', workOrder:true, summary:heat,
      steps:['核对本人获派任务', '比对最近三次柜温采样', '标记缺少复测的项目'],
      answer:`**${heat}**\n\n${samples}\n\n${delta}${missingReading}`,
      sections:[section('柜温变化', delta), section('原始采样', samples), recovery],
      chart:trend, sources:[record, sop, '储能柜 ESS-02 接口说明'], followups:common.followups
    }
  }
  if (id === 'receipt') {
    const summary = hasOrder ? progress(s) : '尚未收到派工。已准备通用回执模板，接单后再填写现场数据。'
    return {
      ...common, workOrder:hasOrder, title:hasOrder ? 'WO2290 现场回执草稿' : '现场回执模板',
      steps:['检查本人任务范围', hasOrder ? '提取原始告警' : '整理通用字段', '标记待补充信息'],
      summary, answer:`**${summary}**\n\n${receiptFields}\n\n请按实际记录填写，原始告警读数不能替代复测结果。`,
      sections:[hasOrder ? section('原始记录', alarm.id + ' · ' + heat) : checklist, section('待填字段', receiptFields), recovery],
      sources:hasOrder ? [record, handover] : common.sources, followups:['查询过温处置规范', common.followups[0]]
    }
  }
  const title = id === 'sop' ? '过温处置规范' : id === 'prepare' ? '巡检准备清单' : '交班核对清单'
  const summary = id === 'sop' ? `柜温超过 ${upper} ℃ 时生成告警，按示例规程每日巡检一次。`
    : '当前没有分配给你的工单。可先准备接单、记录与交接所需的信息。'
  return {
    ...common, title, summary,
    steps:['核对当前岗位', '查阅过温处置规范', '整理记录要求'],
    answer:`**${summary}**\n\n${checklist.body}\n\n${recovery.body}`,
    sections:[section('规程原文', SAMPLE_SOP), checklist, recovery],
    followups:[id === 'sop' ? '生成回执模板' : '查询过温处置规范', hasOrder ? '核验柜温读数' : id === 'handover' ? '整理巡检准备清单' : '生成交接清单']
  }
}


function intent(s, text) {
  if (s.role === 'field') {
    if (/规范|规程|制度|巡检频次|巡检周期|多久巡检|SOP/.test(text)) return 'sop'
    if (/回执|模板|回填|提交反馈/.test(text)) return 'receipt'
    if (!assigned(s)) {
      if (/交班|交接/.test(text)) return 'handover'
      if (/准备|巡检|我的工单|任务|待办|接单/.test(text)) return 'prepare'
    } else if (/读数|温度|柜温|越限|采样|功率|荷电|SOC|核验|趋势|过温原因/.test(text)) return 'monitor'
  }
  if (s.role === 'dispatch') {
    if (/交接|交班|接班/.test(text)) return 'handover'
    if (/巡检|设备读数|设备清单|在线|阵列|光伏|功率/.test(text)) return 'monitor'
    if (/风扇|逆变器|A-2307|WO2291|PV-0088/.test(text)) return 'alarm'
  }
  if (/WO2290|工单|督办|催办|派工|派单|派给|指派|复核|退回|流转|进度|交给|办结|结单|关单|我的任务|负责人/.test(text)) return 'order'
  if (s.role === 'lead') {
    if (/苏州|P0088|ESS-02|A-2290|储能柜过温/.test(text)) return 'order'
    if (/风险|异常|告警|隐患|预警/.test(text) && !matchedProjects(text).length) return 'risk'
    if (/简报|日报|经营|汇报|晨报|运行概况|在线率/.test(text)) return 'brief'
    if (matchedProjects(text).length || /能耗|用电|用能|电量|对比|排行|环比|增幅|降幅|同比|涨跌|耗电/.test(text)) return 'compare'
  }
  if (s.role === 'dispatch' && /告警|异常|风险|过温|越限|柜温|储能柜|苏州|P0088|ESS|A-2290|诊断/.test(text)) return 'alarm'
  if (s.role === 'field' && /ESS-02|A-2290|告警|过温/.test(text)) return assigned(s) ? 'order' : 'sop'
}

const patterns = {
  brief:/经营|能耗分析|能源分析/, compare:/能耗分析|能源分析|经营/, risk:/运维|设备.*诊断/,
  alarm:/设备.*诊断/, monitor:/设备.*诊断/, order:/调度|运维/,
  receipt:/运维|工单/, handover:/调度|运维/, prepare:/知识问答/, sop:/知识问答/
}

export function plan(s, question, preferredId = '') {
  const original = question.trim()
  const text = original.normalize('NFKC').replace(/\s/g, '').toUpperCase()
  const skills = skillsFor(s)
  const reason = restriction(s, text)
  function guide(message, blocked = false) {
    const choices = skills.slice(0, 2).map(c => c.prompt)
    return {
      id:blocked ? 'blocked' : 'general', blocked,
      title:blocked ? '岗位权限说明' : '工作建议',
      steps:blocked ? ['核对当前岗位', '校验工作范围', '停止越权请求'] : ['核对当前岗位', '识别问题范围', '整理回答'],
      summary:message, answer:message + (choices.length ? '\n\n也可以试试以下问题。' : ''),
      sections:[], sources:[], followups:choices
    }
  }
  if (reason) return guide(reason, true)
  // 对应推荐问题直接命中，避免同句里的设备、工单、告警关键词互相覆盖。
  const chosen = skills.find(c => c.prompt === original)?.id || intent(s, text) || preferredId
  if (!skills.some(c => c.id === chosen)) return guide(scope[s.role] + '模拟问答暂时无法回答这个问题。')
  const id = chosen
  let report
  if (id === 'order') report = orderReport(s)
  else if (s.role === 'lead') report = id === 'risk' ? riskSummary() : portfolio(id, text)
  else if (s.role === 'dispatch') report = stationReport(s, id, text)
  else report = fieldReport(s, id)
  return { id, ...report, agentPattern:patterns[id] }
}
