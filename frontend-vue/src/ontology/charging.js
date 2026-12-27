// 每排对应一座雨棚，按从左到右的顺序记录各插座当前功率（W）。
const watts = {
  A: [226, 194, 248, 265, 184, 0, 218, 250, 0, 0],
  B: [206, 252, 0, 220, 196, 0, 0, 286, 0, 242],
  C: [264, 190, 212, 0, 180, 239, 246, 0, 304, 0],
  D: [240, 0, 221, 244, 208, 175, 0, 205, 280, 0]
}
const exceptions = {
  B06: { status:'故障', temp:68, updated:'23:42', reason:'插座温度达到 68 ℃，已触发过温保护并断电。' },
  D07: { status:'离线', temp:null, updated:'23:26', reason:'与主机通信中断，暂无最新读数。' },
  D10: { status:'停用', updated:'14:00', reason:'计划检修中，暂停开放。' }
}
const ports = Object.entries(watts).flatMap(([key, values], row) => values.map((power, i) => {
  const id = key + String(i + 1).padStart(2, '0')
  const minutes = power ? 18 + (power * 7 + i * 41) % 247 : 0
  return {
    id, zone:key + '区', power, minutes, energy:+(power * minutes / 60000).toFixed(2),
    status:power ? '充电中' : '空闲', temp:power ? 31 + power % 13 : 26 + (row + i) % 3,
    updated:'23:55', reason:'', ...exceptions[id]
  }
}))
const load = list => list.reduce((sum, p) => sum + p.power, 0) / 1000
const nodes = Object.keys(watts).map(key => {
  const name = key + '区'
  const list = ports.filter(p => p.zone === name)
  const power = load(list)
  const idle = list.filter(p => p.status === '空闲').length
  return { id:'zone' + key, name, idle, power, value:power + ' kW',
    detail:name + '共 ' + list.length + ' 个插座，空闲 ' + idle + ' 个。', question:name + '当前运行情况如何？' }
})
const alerts = ports.filter(p => ['故障','离线'].includes(p.status)).map(p => ({
  portId:p.id, area:p.zone, title:p.status === '故障' ? '插座温度异常' : '插座通信中断',
  detail:p.reason, time:p.updated, status:'待确认', level:p.status === '故障' ? '紧急' : '一般'
}))

export const charging = {
  id:'charging', name:'古镇裕兴北路充电站', type:'低速充电', icon:'plug',
  stationId:'ZS-GZ-0040', address:'广东省中山市古镇镇裕兴北路10号',
  description:'广东省中山市古镇裕兴北路充电站，集中式两轮电动车低速充电项目。',
  portUnit:'个插座', online:ports.filter(p => p.status !== '离线').length, total:ports.length,
  loadKw:load(ports), ports, nodes, alerts
}

export const chargingSample = {
  usage: { day:[78,71], month:[2236,2098], year:[25860,23270] },
  sessions: { day:[94,87], month:[2658,2521], year:[31560,28403] },
  income: { day:[148,137], month:[4253,3980], year:[49728,44781] },
  areas: { A区:27, B区:23, C区:26, D区:24 },
  prompts:['现在有哪些空闲插座？','哪些插座需要处理？','充电高峰在什么时候？']
}

const seasonal = { year:[94,78,97,98,105,98,97,101,107,106,113,118], weekend:1.12 }
export const chargingProfiles = {
  charging: { ...seasonal, day:[47,40,29,20,13,8,9,14,22,26,22,28,35,34,27,25,36,47,58,81,93,82,65,52] },
  sessions: { ...seasonal, day:[12,8,5,3,4,14,33,47,37,25,24,52,61,28,18,26,38,65,96,122,89,58,32,22] },
  income: { ...seasonal, day:[35,26,15,10,7,12,18,29,40,46,39,47,59,61,54,40,53,67,81,95,122,108,86,62] }
}

export function chargingBusiness(period) {
  const { usage, sessions, income } = chargingSample
  const [days, users, avgMinutes] = { day:[1,81,245], month:[30,528,232], year:[365,2856,237] }[period]
  const utilization = +(100 * sessions[period][0] * avgMinutes / (charging.total * days * 1440)).toFixed(1)
  const electricity = +(usage[period][0] * 0.65).toFixed(2)
  const rent = 22 * days, maintenance = 8 * days
  const revenue = income[period][0]
  const profit = +(revenue - electricity - rent - maintenance).toFixed(2)
  return { utilization, users, avgMinutes, electricity, rent, maintenance, profit, margin:+(100 * profit / revenue).toFixed(1) }
}

export function chargingContext({ business:b, ranking, series, labels, before }) {
  const { address, stationId, loadKw, ports, alerts, nodes } = charging
  return [
    address + '，站点编号 ' + stationId + '，集中式两轮车充电，对外开放。当前功率 ' + loadKw + ' kW。',
    '分区充电量 ' + ranking.map(r => r.name + ' ' + r.value + ' kWh').join('，'),
    '当前分区功率 ' + nodes.map(n => n.name + ' ' + n.value).join('，'),
    '插座利用率 ' + b.utilization + '%，充电用户 ' + b.users + ' 人，平均充电 ' + b.avgMinutes + ' 分钟。',
    '电费、场租、维护费、收益（元）' + [b.electricity,b.rent,b.maintenance,b.profit].join('、') + '，毛利率 ' + b.margin + '%。',
    '趋势时点 ' + labels.join(' '),
    ...series.map(s => s.label + '(' + s.unit + ') 本期 ' + s.values.join(' ') + '，' + before + ' ' + s.previous.join(' ')),
    '告警 ' + alerts.map(a => a.time + ' ' + a.portId + ' ' + a.detail + a.status).join('，'),
    '当前插座（编号首字母对应分区、状态、功率W、已充分钟、本次kWh、温度℃、更新时间、备注）',
    ...ports.map(p => [p.id,p.status,p.status === '离线' ? '—' : p.power,p.minutes,p.energy,p.temp ?? '—',p.updated,p.reason].join(' '))
  ]
}
