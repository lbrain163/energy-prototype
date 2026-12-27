import { wuhan, wuhanSample, wuhanProfiles, factoryAnswer, normalizeWorkshop } from './wuhan.js'
import { charging, chargingSample, chargingProfiles, chargingBusiness } from './charging.js'
import { chargingAnswer } from './chargingAnswers.js'

// 仅用于本地演示。瞬时功率以 kW 计，储能放电为正。
const sum = values => values.reduce((total, value) => total + value, 0)
const format = value => value.toLocaleString('zh-CN')
const percent = (part, total, digits = 1) => (100 * part / total).toFixed(digits)
const sources = { line: 320, solar: 186, storage: 56, diesel: 0 }
const soc = 76
const price = 0.82
const node = (id, name, power, detail, question) => ({ id, name, value: power + ' kW', detail, question })

export const projectList = [
  {
    id: 'hospital', name: '五莲县医院', type: '医疗建筑',
    description: '查看门诊和住院分区用电、屋顶光伏与备用电源。', online: 126, total: 128,
    alerts: [{ area: '门诊部', title: '空调回风温度偏高', detail: '二层回风温度 28.4 ℃，超过设定上限 28 ℃。' }],
    nodes: [
      node('clinic', '门诊部', 216, '诊室与候诊区正常供电。二层空调回风温度偏高。', '门诊部当前用电功率是多少？'),
      node('ward', '住院部', 282, '病区双路供电正常。重症监护区接入应急回路。', '住院部目前供电情况如何？'),
      node('solar', '屋顶光伏', 86, '逆变器并网运行。发电优先供院内使用。', '屋顶光伏当前发电功率是多少？'),
      node('backup', '备用电源', 0, '应急机组待机。保障手术室和重症监护区供电。', '备用电源保障哪些区域？')
    ]
  },
  {
    id: 'office', name: '南岸分公司能源管控', type: '办公楼宇',
    description: '按楼层比较办公用电，查看空调能耗和电费。', online: 83, total: 84,
    alerts: [{ area: '六层办公区', title: '照明超时运行', detail: '会议室照明超过计划关闭时间 35 分钟。' }],
    nodes: [
      node('ac', '屋顶空调', 68, '两台主机运行。冷冻水供水温度 7.2 ℃。', '屋顶空调运行情况如何？'),
      node('upper', '六层办公区', 39, '办公插座供电正常。会议室照明超时运行。', '六层办公区当前负荷是多少？'),
      node('lower', '一层大厅', 14, '照明按时段运行。新风机处于低速模式。', '一层大厅当前用电情况如何？')
    ]
  },
  {
    id: 'grid', name: '雅下微电网能源监控平台', type: '微电网',
    description: '查看市电、光伏、储能和油机如何共同供电。', online: 58, total: 58,
    alerts: [{ area: '储能', title: '电池簇温差偏大', detail: '2 号电池簇温差 5.6 ℃，超过设定上限 5 ℃。' }],
    nodes: [
      node('line', '市电', sources.line, '并网点正在购电。母线频率 50.0 Hz。', '市电当前输入功率是多少？'),
      node('solar', '光伏', sources.solar, '光伏阵列并网发电。电能就地消纳。', '光伏当前出力如何？'),
      node('storage', '储能', sources.storage, '储能正在放电，荷电状态 ' + soc + '%。2 号电池簇温差偏大。', '储能正在充电还是放电？'),
      node('diesel', '油机', sources.diesel, '油机待机。当前负荷由市电、光伏和储能承担。', '油机为什么没有出力？'),
      node('load', '负荷', sum(Object.values(sources)), '负荷由三路电源共同供应。重要回路供电正常。', '当前负荷有多大？')
    ]
  },
  wuhan, charging
]

const periods = {
  day: { name: '今日', before: '昨日', count: 24, label: i => String(i).padStart(2, '0') + ':00' },
  month: { name: '本月', before: '上月', count: 30, label: i => i + 1 + '日' },
  year: { name: '本年', before: '上年', count: 12, label: i => i + 1 + '月' }
}

// 每组依次为本期、上期累计电量。光伏为自用电量，办公空调已计入楼层用电。
const samples = {
  charging: chargingSample,
  wuhan: wuhanSample,
  hospital: {
    usage: { day: [12480, 12096], month: [362750, 376180], year: [4263960, 4382500] },
    solar: { day: [568, 604], month: [15480, 16950], year: [183500, 175240] },
    areas: { 住院部: 39, 门诊部: 31, 医技楼: 19, 后勤区: 11 },
    prompts: ['哪个分区用电最多？', '备用电源保障哪些区域？', '屋顶光伏发了多少电？']
  },
  office: {
    usage: { day: [1840, 1976], month: [46520, 49280], year: [546730, 569420] },
    ac: { day: [692, 758], month: [17842, 20350], year: [185620, 197580] },
    areas: { 六层办公区: 23, 四层办公区: 20, 五层办公区: 18, 三层办公区: 16, 二层办公区: 14, 一层大厅: 9 },
    prompts: ['各楼层用电排名如何？', '用电量比上期变化多少？', '用电费用是多少？']
  },
  grid: {
    usage: { day: [10420, 9980], month: [308610, 293720], year: [3684500, 3529120] },
    solar: { day: [1260, 1328], month: [35240, 38200], year: [422800, 403230] },
    storage: { day: [446, 408], month: [12810, 11690], year: [148920, 137340] },
    diesel: { day: 0, month: 560, year: 6340 },
    prompts: ['当前供需功率平衡吗？', '储能还剩多少电？', '当前有哪些告警？']
  }
}

// 按累计权重取整，保证图表和分区即使显示到整数也能精确加总。
function distribute(total, weights) {
  const scale = total / sum(weights)
  let weight = 0
  return weights.map(value => {
    const before = Math.round(weight * scale)
    weight += value
    return Math.round(weight * scale) - before
  })
}

const profiles = {
  ...wuhanProfiles, ...chargingProfiles,
  hospital: {
    day: [32,31,30,29,30,32,38,53,66,72,71,67,55,54,63,69,68,62,56,54,52,47,40,35],
    year: [95,88,92,89,98,110,121,119,104,93,90,101], weekend: 0.87
  },
  office: {
    day: [12,11,11,11,11,12,16,48,126,159,168,154,108,129,163,174,160,142,88,56,37,23,18,14],
    year: [90,62,88,86,98,117,133,127,111,85,84,95], weekend: 0.28
  },
  grid: {
    day: [32,31,31,30,29,30,34,39,45,51,50,49,43,46,53,56,55,54,52,51,47,44,39,34],
    year: [108,96,104,98,95,101,110,105,94,91,98,112], weekend: 0.95
  },
  solar: {
    day: [0,0,0,0,0,0,2,12,34,65,84,92,100,95,81,58,33,11,1,0,0,0,0,0],
    year: [61,72,98,106,126,120,135,121,109,96,75,63], weekend: 1
  },
  ac: {
    day: [1,1,1,1,1,1,6,30,54,62,74,75,48,60,79,84,78,63,42,16,8,4,2,1],
    year: [85,46,62,56,95,148,180,171,118,57,50,97], weekend: 0.17
  },
  storage: {
    day: [0,0,0,0,0,0,0,4,25,54,59,32,0,0,18,56,68,63,54,37,22,7,0,0],
    year: [94,86,101,92,99,113,121,115,109,88,93,102], weekend: 0.82
  }
}

function curve(kind, period, total, offset) {
  const profile = profiles[kind]
  const weights = Array.from({ length: profile[period]?.length ?? periods[period].count }, (_, i) => {
    const weekend = (i + offset) % 7 >= 5
    const base = period === 'month' ? (weekend ? profile.weekend : 1) : profile[period][i]
    if (period === 'day' && offset) return base * (1 + 0.12 * Math.cos(i * 0.63))
    const spread = period === 'month' && kind === 'solar' ? 0.4 : 0.06
    return base * (1 + spread * Math.sin((i + offset) * 2.4))
  })
  return distribute(total, weights)
}

function projectSeries(id, period) {
  const data = samples[id]
  function energy(label, kind, totals, unit = 'kWh') {
    const [current, previous] = totals[period]
    return { label, unit, values: curve(kind, period, current, 0), previous: curve(kind, period, previous, 3) }
  }
  if (id === 'charging') return [
    energy('充电量', id, data.usage), energy('充电订单', 'sessions', data.sessions, '单'), energy('充电收入', 'income', data.income, '元')
  ]
  const usage = energy('用电量', id, data.usage)
  if (id === 'wuhan') return [usage, energy('用水量', 'water', data.water, 'm³'), energy('天然气用量', 'gas', data.gas, 'm³')]
  const solar = data.solar && energy('光伏发电量', 'solar', data.solar)
  if (id === 'grid') return [usage, solar, energy('储能放电量', 'storage', data.storage)]

  function bill(key) {
    const imports = usage[key].map((value, i) => value - (solar?.[key][i] ?? 0))
    return distribute(Math.round(sum(imports) * price), imports)
  }
  const cost = { label: '用电费用', unit: '元', values: bill('values'), previous: bill('previous') }
  return solar ? [usage, solar, cost] : [usage, cost, energy('空调用电量', 'ac', data.ac)]
}

function rankAreas(id, period, series) {
  const data = samples[id]
  const [total, solar, storage] = series.map(row => sum(row.values))
  let areas = data.areas
  if (id === 'grid') {
    const diesel = data.diesel[period]
    areas = { 市电: total - solar - storage - diesel, 光伏: solar, 储能: storage, 油机: diesel }
  }
  const values = distribute(total, Object.values(areas))
  return Object.keys(areas).map((name, i) => ({ name, value: values[i] })).sort((a, b) => b.value - a.value)
}

export function projectSnapshot(project, period = 'day') {
  const { id, online, total } = project
  const series = projectSeries(id, period)
  const before = id === 'wuhan' && period === 'day' ? '昨日同期' : periods[period].before
  const labels = series[0].values.map((_, i) => periods[period].label(i))
  const metrics = series.map(({ label, unit, values, previous }) => {
    const value = sum(values)
    const baseline = sum(previous)
    const diff = value - baseline
    const note = '较' + before + (diff > 0 ? ' +' : ' ') + percent(diff, baseline, id === 'wuhan' ? 2 : 1) + '%'
    return { label, value: format(value), unit, note }
  })
  if (id === 'charging') metrics.push({ label:'插座在线率', value:percent(online, total), unit:'%', note:'当前 ' + online + '/' + total + ' 个' })
  else if (id === 'wuhan') metrics.push({ label: '用电负荷', value: (project.loadKw / 1000).toFixed(2), unit: 'MW', note: '当前 · 18:00' })
  else metrics.push(id === 'grid'
    ? { label: '荷电状态', value: String(soc), unit: '%', note: '当前放电中' }
    : { label: '设备在线率', value: percent(online, total), unit: '%', note: '当前 ' + online + '/' + total + ' 台' })
  const snapshot = { metrics, series, labels, before, ranking: rankAreas(id, period, series), prompts: samples[id].prompts }
  if (id === 'charging') snapshot.business = chargingBusiness(period)
  return snapshot
}

const projectNames = { charging: /裕兴北路|古镇|低速充电站/, hospital: /五莲|医院/, office: /南岸|分公司/, grid: /雅下|微电网|微网/, wuhan: /武汉|智慧厂务|厂房|车间/ }
const nodeNames = {
  clinic: /门诊/, ward: /住院|病房/, solar: /光伏|太阳能/, backup: /备电|备用|应急|保障|保电/,
  ac: /空调|暖通/, upper: /六层/, lower: /一层|大厅/,
  line: /市电/, storage: /储能|电池|荷电|SOC/i, diesel: /油机|柴油/, load: /负荷|负载/
}

function requestedPeriod(text, selected) {
  if (/今天|今日|本日|当日|昨天|昨日|日用电|日度/.test(text)) return 'day'
  if (/本月|这个月|当月|上个?月|月度|月用电/.test(text)) return 'month'
  if (/今年|当年|本年|去年|上年|年度|年用电/.test(text)) return 'year'
  return selected
}

function extrema(values, labels, unit) {
  const reading = value => labels[values.indexOf(value)] + '（' + format(value) + ' ' + unit + '）'
  return '最高点在 ' + reading(Math.max(...values)) + '，最低点在 ' + reading(Math.min(...values)) + '。'
}

const periodOnly = /^(?:那么?|换成|再看)?(?:今天|今日|昨天|昨日|本月|这个月|上个?月|今年|本年|去年|上年|上期)(?:的)?(?:呢|如何|怎么样)?[？?。!！]*$/

export function projectAnswer(project, period, question, previousQuestion = '') {
  const { id, name, nodes, alerts, total, online } = project
  // 短追问只继承主题，期间仍取自本次提问。项目名随主题保存，避免误用其他项目的上下文。
  const time = question.replace(/\s/g, '')
  const inherit = periodOnly.test(time) && previousQuestion
  const topic = inherit || question
  const normalized = topic.replace(/\s/g, '')
  const text = id === 'wuhan' ? normalizeWorkshop(normalized) : normalized.replace('哪一层', '哪层').replace(/([1-6一二三四五六])[楼层]/g,
    (_, floor) => ('一二三四五六'[Number(floor) - 1] || floor) + '层')
  const other = projectList.find(item => item.id !== id && projectNames[item.id].test(text))
  const selected = requestedPeriod(time, period)
  const { name: scope } = periods[selected]
  const snapshot = projectSnapshot(project, selected)
  const { metrics, series, ranking, labels, prompts, before } = snapshot
  const reply = (body, range = scope, remember = true) => ({
    text: '## ' + name + ' · ' + range + '\n\n' + body,
    followups: prompts.filter(prompt => prompt !== question),
    contextQuestion: remember ? (topic.startsWith(name) ? topic : name + ' ' + topic) : ''
  })
  const unsupported = () => reply('样例未提供这项数据。可查询' + series.map(row => row.label).join('、') + '、当前设备状态和告警。', scope, false)
  if (other) return reply('请切换到“' + other.name + '”后再提问。', scope, false)
  if (/启动|关闭|关掉|下发|执行|停机|开机/.test(text)) return reply('本地项目问答只支持查询，不支持控制设备。', scope, false)
  if (/明[天日年月]|下个?月|周(?!期)|季度|预测|\d+[年月日天]|前年|前天|厂家|型号|品牌|天气/.test(text)) return unsupported()
  if (selected !== 'year' && /同比|去年同期/.test(text)) return unsupported()

  const past = /昨天|昨日|上个?月|去年|上年|上期|上一?周期/.test(time)
  const current = body => past ? reply('样例未提供历史状态。' + body, '当前') : reply(body, '当前')
  const previous = past && !/比|较|变化|增|降|和|与/.test(time.replace('占比', ''))
  if (id === 'charging') return chargingAnswer(text, {
    project, snapshot, scope, ranking, series, labels, before, previous, past, current, reply, unsupported
  })
  if (id === 'wuhan') {
    const answer = factoryAnswer(text, { current, unsupported, scope, ranking })
    if (answer) return answer
  }
  const point = nodes.find(item => nodeNames[item.id]?.test(text))
  const area = ranking.find(item => text.includes(item.name) || item.name === point?.name ||
    (id === 'office' && text.includes(item.name.slice(0, 2))))
  const floor = text.match(/[0-9一二三四五六七八九十]+[楼层]/)?.[0]
  if (floor && (id !== 'office' || !area?.name.startsWith(floor))) return unsupported()
  if (/告警|报警|预警|异常/.test(text)) {
    const region = point?.name || area?.name
    const list = alerts.filter(item => !region || item.area === region)
    return current((region || '全项目') + '有 ' + list.length + ' 条告警。' +
      list.map(item => '\n- ' + item.area + ' · ' + item.title + '，' + item.detail).join(''))
  }
  if (!point && Object.values(nodeNames).some(pattern => pattern.test(text))) return unsupported()
  if (/在线|离线|设备数量|多少台设备|设备状态/.test(text)) {
    if (point || area) return unsupported()
    return current('共 ' + total + ' 台设备，' + online + ' 台在线，' + (total - online) + ' 台离线，在线率 ' + percent(online, total) + '%。')
  }
  if (id === 'grid' && /平衡|供需|功率构成|供电情况|供电缺口|满足负荷/.test(text)) {
    const supply = nodes.filter(item => item.id !== 'load').map(item => item.name + ' ' + item.value)
    return current(supply.join(' + ') + ' = 负荷 ' + nodes.find(item => item.id === 'load').value + '。\n储能正在放电，供需平衡。')
  }

  const cost = /电费|费用|支出|花费|电价|成本|多少钱/.test(text)
  if (id === 'wuhan' && !area && !cost && /水电气|电水气|用能概况|各项能耗|用水.*用气|用水.*天然气/.test(text)) {
    return reply(series.map((row, i) => previous
      ? row.label + ' ' + format(sum(row.previous)) + ' ' + row.unit
      : row.label + ' ' + metrics[i].value + ' ' + row.unit + '，' + metrics[i].note).join('\n'), previous ? before : scope)
  }
  const utility = /用水|水量|用了多少水/.test(text) ? '用水量' : /天然气|燃气|气量|用气|用了多少气/.test(text) ? '天然气用量' : null
  const energy = utility || /电量|发电|用电|耗电|能耗|用了多少电|多少度|放了多少电|发了多少电|用能/.test(text)
  const trend = /趋势|高峰|峰值|变化|低谷|时段|几点|何时|什么时候/.test(text)
  const breakdown = /排行|排名|分布|分区|楼层|占比|哪层|供电来源/.test(text) || (energy && !trend && /最[高低多少]/.test(text))
  const instant = /功率|出力|运行|实时|状态|保障|剩余|储能电量|还剩/.test(text) ||
    (/现在|当前/.test(text) && !text.includes('电量'))
  if (!point && /功率|出力/.test(text)) return unsupported()
  if (/充电电?量|充了多少|充电多少/.test(text)) return unsupported()
  if (point && !cost && !breakdown && (instant || !energy)) {
    return current(point.name + ' ' + point.value + '。' + point.detail)
  }
  if (point?.id === 'backup' || (!point && /发电|放电|充电/.test(text))) return unsupported()

  if (utility && (point || area || breakdown || /厂房|车间/.test(text))) return unsupported()
  const index = utility ? series.findIndex(row => row.label === utility)
    : cost ? series.findIndex(row => row.unit === '元') : { solar: 1, storage: 2, ac: 2 }[point?.id] ?? 0
  if (index < 0 || (cost && (point || area))) return unsupported()
  if (index === 0 && (area || breakdown)) {
    if (previous) return unsupported()
    const kind = id === 'grid' ? '供电量' : '用电量'
    const usage = sum(series[0].values)
    const describe = row => row.name + kind + ' ' + format(row.value) + ' kWh，占比 ' + percent(row.value, usage) + '%。'
    if (area) return reply(describe(area))
    if (/最[高多大]|第一/.test(text)) return reply('排名第一的是' + ranking[0].name + '。' + describe(ranking[0]))
    if (/最[低少小]/.test(text)) return reply(describe(ranking.at(-1)))
    return reply(ranking.map(row => '- ' + describe(row)).join('\n'))
  }

  if (!cost && !energy && !breakdown && !/概况|趋势|对比|环比|变化/.test(text)) return unsupported()
  const row = series[index]
  const metric = metrics[index]
  const oldValue = format(sum(row.previous)) + ' ' + row.unit
  const key = previous ? 'previous' : 'values'
  let answer = previous ? row.label + '为 ' + oldValue + '。'
    : row.label + '为 ' + metric.value + ' ' + metric.unit + '，' + metric.note + '（' + before + ' ' + oldValue + '）。'
  if (cost) answer += '\n费用按模拟购电均价 ' + price + ' 元/kWh 估算。'
  if (breakdown && !cost) answer += '\n占项目用电量的 ' + percent(sum(row[key]), sum(series[0][key])) + '%。'
  if (trend) answer += '\n' + extrema(row[key], labels, row.unit)
  return reply(answer, previous ? before : scope)
}
