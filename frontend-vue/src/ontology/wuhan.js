// 武汉基地示意数据截至 18:00。故障设备仍可在线，在线数只扣除离线设备。
const states = { running: 428, standby: 65, fault: 2, offline: 0 }
const orders = [
  { name: '巡检', done: 31, total: 33 },
  { name: '维修', done: 7, total: 8 },
  { name: '保养', done: 15, total: 19 }
]
const sum = values => values.reduce((s, value) => s + value, 0)
const format = value => value.toLocaleString('zh-CN')
const total = sum(Object.values(states))
const orderTotal = sum(orders.map(o => o.total))
const orderDone = sum(orders.map(o => o.done))

function shop(number, power, usage, pending, detail) {
  const name = number + '号厂房'
  return { id: 'shop' + number, name, power, value: format(power) + ' kW', usage, pending, detail,
    question: name + '运行情况如何？' }
}
const nodes = [
  shop(1, 4162, 58467, 2, '冷冻水系统供水温度偏高，需关注制冷负荷。'),
  shop(2, 3114, 43282, 1, '生产线与通风系统运行正常。'),
  shop(3, 2589, 39054, 3, '制水系统产水电导率偏高，水质告警正在处理。'),
  shop(4, 2146, 29743, 1, '生产设备与厂房公用系统运行正常。')
]

export const wuhan = {
  id: 'wuhan', name: '武汉基地智慧厂务', type: '工业园区', icon: 'load',
  description: '智慧厂务能源平台，查看四栋厂房负荷、水电气用量、设备运行、告警及运维工单。',
  nodes, states, total, online: total - states.offline, loadKw: sum(nodes.map(n => n.power)),
  orders, orderTotal, orderDone, completion: (100 * orderDone / orderTotal).toFixed(1) + '%',
  alerts: [
    { area: '1号厂房', title: '冷冻水供水温度过高', detail: '供水温度 10.0 ℃，上限 7.5 ℃。',
      level: '紧急', status: '待确认', time: '17:58:07' },
    { area: '3号厂房', title: '产水电导率偏高', detail: '产水电导率 10.7 μS/cm，上限 10.0 μS/cm。',
      level: '一般', status: '处理中', time: '17:25:07' }
  ]
}

// 今日与昨日取相同的 18 个完整小时，月、年与其余项目共用演示周期。
export const wuhanSample = {
  usage: { day: [sum(nodes.map(n => n.usage)), 175911], month: [6782500, 6978100], year: [78540000, 82230000] },
  water: { day: [3795, 3605], month: [145280, 138450], year: [1723520, 1662750] },
  gas: { day: [5792, 5500], month: [226800, 209720], year: [2645300, 2456000] },
  areas: Object.fromEntries(nodes.map(n => [n.name, n.usage])),
  prompts: ['哪栋厂房负荷最高？', '各厂房用电排名如何？', '运维工单完成情况如何？']
}

export const wuhanProfiles = {
  wuhan: {
    day: [65,64,59,50,51,55,72,93,115,127,114,126,95,104,128,128,127,123],
    year: [95,82,99,97,101,110,125,122,105,90,97,104], weekend: 0.83
  },
  water: {
    day: [24,21,18,18,17,28,41,68,75,83,72,64,48,56,72,79,67,60],
    year: [80,68,91,94,102,115,129,128,110,96,91,87], weekend: 0.75
  },
  gas: {
    day: [54,53,48,46,47,60,80,87,85,98,102,95,73,91,98,106,104,96],
    year: [138,110,98,86,82,85,88,91,90,101,123,140], weekend: 0.9
  }
}

function alertText(a) {
  return a.area + ' · ' + a.level + ' · ' + a.title + '，' + a.detail + ' ' + a.time + '，' + a.status + '。'
}

export function normalizeWorkshop(text) {
  return text.replace('哪一栋', '哪栋').replace(/([0-9一二三四五六七八九十]+)[号#栋]?(?:厂房|车间|厂)/g, (_, n) => {
    const i = '一二三四五六七八九十'.indexOf(n)
    return (n.length === 1 && i !== -1 ? i + 1 : n) + '号厂房'
  })
}

// 处理厂务特有的查询，分期累计量、趋势和用电排名由项目通用逻辑回答。
export function factoryAnswer(text, { current, unsupported, scope, ranking }) {
  const { alerts, online, loadKw, completion } = wuhan
  const shops = text.match(/[0-9一二三四五六七八九十]+号厂房/g)
  const node = nodes.find(n => n.name === shops?.[0])
  if (shops && (!node || shops.length > 1)) return unsupported()
  if (!node && /(?:几个|几栋|多少|哪些|多少栋)(?:厂房|车间)(?:[？?。]|$)/.test(text)) {
    return current('基地共有 ' + nodes.length + ' 栋厂房，分别为' + nodes.map(n => n.name).join('、') + '。')
  }
  const issues = alerts.filter(a => !node || node.name === a.area)
  if (/告警|报警|预警|异常|温度|冷冻水|电导率|阈值|上限|待确认|处理中/.test(text) ||
      (/故障/.test(text) && /厂房|车间/.test(text))) {
    const signal = /温度|冷冻水/.test(text) ? '温度' : /电导率/.test(text) ? '电导率' : ''
    const status = text.match(/待确认|处理中/)?.[0]
    const level = text.match(/紧急|一般/)?.[0]
    const found = issues.filter(a => a.title.includes(signal) && (!status || status === a.status) && (!level || level === a.level))
    if (signal && !found.length) return unsupported()
    return current([(node?.name || '全项目') + '有 ' + found.length + ' 条告警。', ...found.map(alertText)].join('\n'))
  }
  if (/工单|巡检|维修|保养/.test(text)) {
    const order = orders.find(o => text.includes(o.name))
    if (node) return order ? unsupported() : current(node.name + '未完成工单 ' + node.pending + ' 单。')
    if (/厂房|车间/.test(text)) {
      if (order) return unsupported()
      return current('各厂房未完成工单共 ' + (orderTotal - orderDone) + ' 单。\n' +
        nodes.map(n => n.name + ' ' + n.pending + ' 单').join('，') + '。')
    }
    const describe = o => o.name + '工单已完成 ' + o.done + ' / ' + o.total + ' 单，未完成 ' + (o.total - o.done) + ' 单。'
    if (order) return current(describe(order))
    return current('共 ' + orderTotal + ' 单，已完成 ' + orderDone + ' 单，未完成 ' + (orderTotal - orderDone) +
      ' 单，完成率 ' + completion + '。\n' + orders.map(describe).join('\n'))
  }
  if (/在线|离线|设备|待机|故障|运行中/.test(text)) {
    if (node) return unsupported()
    return current('共 ' + total + ' 台设备，' + online + ' 台在线，在线率 ' + (100 * online / total).toFixed(1) + '%。\n' +
      states.running + ' 台运行中，' + states.standby + ' 台待机，' + states.fault + ' 台故障，' + states.offline + ' 台离线。')
  }
  if (/负荷|功率|负载/.test(text)) {
    if (/趋势|时段|峰值|何时/.test(text)) return unsupported()
    if (node) return current(node.name + '当前负荷 ' + node.value + '。')
    const sorted = [...nodes].sort((a, b) => b.power - a.power)
    const describe = n => n.name + ' ' + n.value
    if (/最[高大多]|第一/.test(text)) return current('负荷最高的是' + describe(sorted[0]) + '。')
    if (/最[低小少]/.test(text)) return current('负荷最低的是' + describe(sorted.at(-1)) + '。')
    return current('基地用电负荷 ' + (loadKw / 1000).toFixed(2) + ' MW（' + format(loadKw) + ' kW）。\n' + sorted.map(describe).join('，') + '。')
  }
  if (node && /运行|概况|情况|状态/.test(text) && !/用电|用水|燃气|气量|天然气/.test(text)) {
    const area = ranking.find(row => row.name === node.name)
    return current(node.name + '负荷 ' + node.value + '，' + scope + '用电量 ' + format(area.value) + ' kWh，未完成工单 ' +
      node.pending + ' 单。\n' + (issues.map(alertText).join('\n') || '暂无告警。'))
  }
  if (/水费|气费/.test(text) || (node && /趋势|变化|用水|气量|燃气|天然气|水电气|环比|同比|上期|昨日|昨天|上个月|上月|去年/.test(text))) return unsupported()
}
