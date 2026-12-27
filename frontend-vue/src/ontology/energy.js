import { reactive } from 'vue'
import {
  ALARMS, CUSTOMERS, PRICE_PLANS, PROJECTS,
  PROTOCOL_LIBRARY, QUALITY_ISSUES, SAMPLE_SOP, SITES, WORK_ORDERS
} from '../../../shared/ontology-demo/data.js'

import { DEVICES, DEVICE_COMMANDS, basicInfo, signalRows, metricLabel, metricUnit, cabinetRule, fanRule } from './signals.js'
import { createMonitoring, refresh } from './monitoring.js'
import { log } from './opsLog.js'
import { createTasks, runDueTasks } from './opsTasks.js'

export { ALARMS, PROJECTS, SAMPLE_SOP, SITES, WORK_ORDERS }
export { NAMEPLATES } from '../../../shared/ontology-demo/data.js'
export * from './signals.js'

const byId = (items, id) => items.find(item => item.id === id)
const alarmsOf = id => ALARMS.filter(alarm => alarm.deviceCode === id)
const orderOf = alarm => WORK_ORDERS.find(order => order.alarmId === alarm?.id)

export function createEnergy() {
  const energy = reactive({
    alarmStatus: Object.fromEntries(ALARMS.map(alarm => [alarm.id, alarm.status])),
    orderStatus: Object.fromEntries(WORK_ORDERS.map(order => [order.id, order.status])),
    rules: { 'ESS-02': cabinetRule, 'PV-0088': fanRule },
    links: { 'ESS-02': 'WO2290' },
    onboarded: new Set(['ESS-02', 'PV-0088']),
    metrics: Object.fromEntries(DEVICES.map(device => [device.id, { ...device.metrics }])),
    monitoring: createMonitoring(),
    tasks: createTasks(),
    extraAttrs: {},
    logs: []
  })
  log(energy, '本地模拟已就绪，ESS-02、PV-0088 已接入。','系统')
  return energy
}

export function deviceStatus(energy, device) {
  if (!device.online) return '离线'
  // 确认告警只改变处置进度，设备是否恢复取决于当前读数。
  return signalRows(energy, device.id).some(row => row.abnormal) ? '异常' : '在线'
}

export function tick(energy) {
  const now = Date.now()
  for (const device of DEVICES) refresh(energy, device.id, now)
  runDueTasks(energy, now)
}

export function alarmReading(energy, alarm) {
  return signalRows(energy, alarm.deviceCode).find(row => row.name === alarm.variable)
}

function alarmLine(energy, alarm, includeCurrent = true) {
  const order = orderOf(alarm)
  const work = order ? `${order.id} ${order.name}（${energy.orderStatus[order.id]}），负责人为${order.assignee}` : '暂无关联工单'
  const signal = includeCurrent && alarmReading(energy, alarm)
  const live = signal?.abnormal ? `当前${signal.name} ${signal.display}，正常范围 ${signal.range}，${signal.deviation}。` : ''
  return `${alarm.deviceCode} · ${alarm.id} ${alarm.name}（${energy.alarmStatus[alarm.id]}），触发时${alarm.variable} ${alarm.value}。${live}\n${work}。`
}

function sitePath(site) {
  const project = byId(PROJECTS, site.projectId)
  const customer = byId(CUSTOMERS, project.customerId)
  return [customer, project, site].map(item => `${item.id} ${item.name}`).join(' → ')
}

function relations(site) {
  const devices = DEVICES.filter(item => item.siteId === site.id)
  const plans = PRICE_PLANS.filter(plan => plan.siteId === site.id)
  const issue = QUALITY_ISSUES.find(item => item.target === site.id)
  const lines = ['## 站点关系', sitePath(site), '', `**站点下共有 ${devices.length} 台设备**，以下按设备、告警和工单列出。\n`]
  for (const device of devices) {
    const events = alarmsOf(device.id).map(item => [item.id, orderOf(item)?.id].filter(Boolean).join(' → '))
    lines.push('- ' + [device.name.includes(device.id) ? device.name : device.name + ' ' + device.id, ...events].join(' → '))
  }
  lines.push('')
  if (plans.length) lines.push(`电价方案 ${plans.map(plan => plan.id).join('、')}，谷段 ${plans[0].valley}，峰段 ${plans[0].peak}。`)
  else lines.push('暂无分时电价方案。')
  if (issue) lines.push(`\n> ${issue.rule}待核实，${issue.desc.replace(/^点位 /,'站点 ')}。`)
  return lines.join('\n')
}

function samples(device, key) {
  const rows = device.history.slice(-3)
  const title = `${device.id} 最近 ${rows.length} 次历史采样`
  if (key && rows.length > 1) {
    const unit = metricUnit(key)
    const first = rows[0][key]
    const delta = rows.at(-1)[key] - first
    const ratio = first ? `（${(100 * Math.abs(delta) / first).toFixed(1)}%）` : ''
    return [
      '## ' + title, '',
      `| 采样时间 | ${metricLabel(key)} |`,
      '| --- | ---: |',
      ...rows.map(row => `| ${row.time} | ${row[key]} ${unit} |`), '',
      delta ? `末次比首次**${delta > 0 ? '上升' : '下降'} ${+Math.abs(delta).toFixed(2)} ${unit}**${ratio}。` : '末次与首次持平。'
    ].join('\n')
  }
  const lines = rows.map(({ time, ...values }) => time + '  ' + Object.entries(values)
    .filter(([name]) => !key || name === key)
    .map(([name, value]) => `${metricLabel(name)} ${value} ${metricUnit(name)}`).join('，'))
  return [title,...lines].join('\n')
}

const hints = {
  diagnosis: '分析 ESS-02 的过温原因',
  operations: '汇总当前待处理告警',
  analysis: '对比 PV-0088 近三次采样的发电功率',
  knowledge: '查看 P0088 的设备和业务关系'
}

export function answerQuestion(energy, text, boundDeviceId = '', agentId = '', fixedDevice = false) {
  text = text.trim().replace('刷新点位', '刷新信号量')
  if (!text) return { text: '请先输入问题。' }
  const upper = text.toUpperCase()
  const mentioned = item => upper.includes(item.id)
  const site = SITES.find(item => mentioned(item) || text.includes(item.name))
  const order = WORK_ORDERS.find(mentioned)
  const alarm = ALARMS.find(item => mentioned(item) || item.id === order?.alarmId)
  const explicit = DEVICES.find(mentioned) || byId(DEVICES, alarm?.deviceCode)
  // 设备侧栏固定关联当前设备，避免对其他设备误执行模拟命令。
  const bound = byId(DEVICES, boundDeviceId)
  if (fixedDevice && bound && explicit && explicit.id !== bound.id) {
    return { text: '此会话关联 ' + bound.name + '，请在设备目录切换到 ' + explicit.name + ' 后再询问。' }
  }
  const device = explicit || bound
  const id = device?.id
  const reply = (text, options) => ({
    text, deviceId: id,
    followups: [`查看 ${id} 事件`, `查询 ${id} 命令`, `生成 ${id} 运行看板`],
    ...options
  })

  // 站点和全局汇总不应被上一次对话绑定的设备限制。
  if (/关系|图谱|电价/.test(text) || (site && !explicit && /设备/.test(text))) {
    const target = site || byId(SITES, device?.siteId || 'P0088')
    return { text: relations(target), followups: DEVICES.filter(d => d.siteId === target.id && (!fixedDevice || d.id === id)).slice(0, 3).map(d => `查询 ${d.id}`) }
  }
  if (/待处理|汇总|全部/.test(text) && /告警|工单|事件/.test(text)) {
    const pending = text.includes('待处理')
    const scope = fixedDevice ? device : explicit
    const list = ALARMS.filter(item => (!pending || energy.alarmStatus[item.id] === '待处理')
      && (!scope || scope.id === item.deviceCode) && (!site || byId(DEVICES, item.deviceCode).siteId === site.id))
    return {
      text: [`当前共 **${list.length} 条${pending ? '待处理' : ''}告警**。`,
        ...list.map(item => '- ' + alarmLine(energy, item).replace('\n', '\n  '))].join('\n\n'),
      followups: list.map(item => `排查 ${item.deviceCode} 的告警原因`)
    }
  }
  if (!fixedDevice && /接入引导|开始接入|接入设备/.test(text) && !explicit) {
    return { text: '请填写设备编号、连接信息或粘贴铭牌、技术文档。', onboard: true }
  }
  if (/处置规范|巡检周期|SOP/i.test(text)) return { text: SAMPLE_SOP }
  if (!device) {
    const example = hints[agentId]
    return {
      text: '请用 @ 选择业务分组和设备，或在问题中写明设备编号。' + (example ? `例如“${example}”。` : ''),
      followups: example ? [example] : Object.values(hints)
    }
  }

  const host = byId(SITES, device.siteId)
  const events = alarmsOf(id)
  const board = /看板|数据大屏/.test(text)
  // 看板的即时读数由信号量卡片持续更新，只在正文回顾触发时的样本。
  const report = events.map(item => alarmLine(energy, item, !board)).join('\n') || `${id} 暂无告警事件。`
  const ready = device.online && energy.onboarded.has(id)
  const signals = signalRows(energy, id)
  const attrs = basicInfo(energy, device)
  const field = upper.split(id + '.')[1]?.match(/^[\w\u4e00-\u9fa5]+/)?.[0]
  const match = name => field ? field === name.toUpperCase() : upper.includes(name.toUpperCase())
  const signal = signals.find(row => match(row.key) || match(row.name) || match(row.type))
  const attr = Object.keys(attrs).find(match) || (match('点位编号') && '安装点位编号')

  if (!field && /铭牌|文档|接入|设备编码[：:]|接口说明/.test(text)) {
    const protocol = PROTOCOL_LIBRARY.find(item => upper.replace(/\s/g, '').includes(item.name.toUpperCase().replace(/\s/g, '')))
    if (!energy.onboarded.has(id)) {
      energy.onboarded.add(id)
      refresh(energy, id)
    }
    const result = `已在本地模拟接入 ${id}，协议 ${protocol?.name || device.protocol}，信号量已对齐。`
    log(energy, result)
    return reply(`${result}\n${sitePath(host)} → ${device.name}（${device.type}）`)
  }
  if (board) return reply(`${device.name} 运行看板 · ${host.name}\n${report}`, { board: true })
  if (/采样|延迟|趋势|对比|历史/.test(text)) {
    if (attr) return reply(attr + '属于基础信息，当前为 ' + attrs[attr] + '，没有信号量趋势。')
    const key = signal && device.history.every(row => signal.key in row) ? signal.key : null
    const status = !ready ? '\n以上为历史样例，当前没有实时上报数据。'
      : /质量|延迟/.test(text) ? '\n本地样例采样正常，未记录传输延迟。' : ''
    return reply(samples(device, key) + status)
  }
  if (/命令|启动驱动|刷新信号量/.test(text)) {
    const commands = DEVICE_COMMANDS[device.type] || []
    const hit = commands.find(command => text.includes(command.name))
    if (hit && !/查询|查看|如何|能否/.test(text)) {
      if (hit.id === 'refresh-points') {
        if (!ready) return reply(id + ' 尚未连接，无法刷新信号量。')
        refresh(energy, id)
      }
      const result = `已在本地模拟执行 ${id} 的命令“${hit.name}”。`
      log(energy, result)
      return reply(result)
    }
    const commandNames = commands.map(command => command.name)
    return reply(`${id} 可用命令有${commandNames.join('、')}。`, { commandNames })
  }
  if (/扩展|二开|增加.+属性|新增.+属性/.test(text)) {
    const name = text.match(/(?:增加|新增|扩展)\s*(.+?)属性/)?.[1]?.trim() || '过温阈值'
    const fields = energy.extraAttrs[device.type] ??= []
    if (!fields.includes(name)) fields.push(name)
    return reply(`已为 ${device.type} 增加行业属性“${name}”，可在 ${id} 的基础信息中查看。`)
  }
  if (/规则/.test(text)) {
    if (/启用|创建|新增|设置|配置/.test(text)) {
      energy.rules[id] = device.type === 'StorageCabinet' ? cabinetRule : energy.rules[id] || '关键运行指标越限时生成告警'
      log(energy, id + ' 已启用告警规则','告警工单')
      return reply(`${id} 已启用规则“${energy.rules[id]}”。`)
    }
    return reply(energy.rules[id] ? `${id} 当前规则为“${energy.rules[id]}”。` : `${id} 尚未配置告警规则。`)
  }
  if (/联动/.test(text)) {
    const linked = orderOf(events[0])
    if (!linked) return reply(`${id} 暂无可联动的工单。`)
    energy.links[id] = linked.id
    log(energy, id + ' 已联动工单 ' + linked.id,'告警工单')
    return reply(`已联动 ${id} → ${events[0].id} → ${linked.id}。`)
  }
  if (/排障|故障|原因|排查|处置|过温|诊断/.test(text)) {
    if (id === 'PV-0088') return reply([
      report, samples(device,'fanRpm'),
      '建议对照同一时段的风扇运行记录和转速采样，核实低转速持续时间，将复核结果补充到关联工单。'
    ].join('\n'))
    if (id === 'DG003') return reply([
      report,
      '最后一条历史采样早于告警触发时间。建议补查告警前后的功率记录，核对恢复时间，并在巡检记录中注明采样缺口。'
    ].join('\n'))
    if (id !== 'ESS-02') return reply(report)
    const first = device.history.at(-3)
    const last = device.history.at(-1)
    return reply([
      '## ESS-02 储能柜过温排查',
      report,
      `近三次历史采样中，柜温从 ${first.tempC}℃ 升至 **${last.tempC}℃**，超过 40℃ 阈值。功率同期从 ${first.powerKw} kW 升至 **${last.powerKw} kW**。`,
      '负荷上升可能与升温有关，现有数据不足以确定根因。',
      '**处置建议**',
      '1. 由工单负责人核对同一时段的负荷和散热记录。\n2. 按处置规范复核柜温并回写工单状态。'
    ].join('\n\n'))
  }
  if (/告警|事件|工单|负责人/.test(text) || alarm) return reply(report)
  if (attr) return reply(`${id} 的${attr}为 ${attrs[attr]}。`)
  if (/基础信息|基本信息|属性/.test(text)) {
    return reply(id + ' 基础信息\n' + Object.entries(attrs).map(([name, value]) => name + '  ' + value).join('\n'))
  }
  if (/额定容量|额定功率|仓位数/.test(text)) return reply(id + ' 的基础信息中未配置该参数。')
  if (signal) {
    const quality = signal.value === null ? '请检查设备接入和在线状态。' : '通信质量良好。'
    const limits = signal.range ? '正常范围 ' + signal.range + '。' : ''
    return reply(id + ' 的' + signal.name + '（' + signal.key + '）' + signal.display + '。' + limits +
      (signal.abnormal ? '当前异常，' + signal.deviation + '。' : quality))
  }
  if (field) return reply(id + ' 未找到该字段，请查看信号量或基础信息。')
  if (/信号量|测点|点位|测量值/.test(text)) {
    const abnormalOnly = /异常|越限/.test(text)
    const lines = signals.filter(row => !abnormalOnly || row.abnormal).map(row => row.name + '（遥测 · ' + row.type + '）' +
      (row.value === null ? '未上报，单位 ' + row.unit : row.display) +
      (row.abnormal ? ' · 异常，正常范围 ' + row.range + '，' + row.deviation : ''))
    if (abnormalOnly && !ready) return reply(id + ' 暂无实时读数，无法判断。')
    return reply(id + ' 共 ' + lines.length + ' 个' + (abnormalOnly ? '异常' : '') + '信号量\n' + lines.join('\n'))
  }
  const summary = signals.map(row => row.name + ' ' + row.display).join('，')
  return reply(`${sitePath(host)} → ${device.name}（${deviceStatus(energy, device)}）\n${summary}。\n${report}`)
}
