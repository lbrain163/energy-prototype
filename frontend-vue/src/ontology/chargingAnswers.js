const format = value => value.toLocaleString('zh-CN')
const sum = values => values.reduce((a, b) => a + b, 0)
const percent = (count, total) => (100 * count / total).toFixed(1) + '%'
const statuses = ['充电中', '空闲', '故障', '离线', '停用']

function describePort(port) {
  const { id, zone, status, power, minutes, energy, temp, updated, reason } = port
  const readings = [zone + ' ' + id + ' 插座' + status]
  if (status !== '离线') readings.push('功率 ' + power + ' W')
  if (status === '充电中') readings.push('已充电 ' + minutes + ' 分钟', '本次电量 ' + energy + ' kWh')
  if (temp != null) readings.push('温度 ' + temp + ' ℃')
  return readings.join('，') + '。' + (reason || '') + '\n最后更新 ' + updated + '。'
}

function overview(ports, name, power) {
  const count = status => ports.filter(p => p.status === status).length
  const online = ports.length - count('离线')
  return name + '共 ' + ports.length + ' 个插座，' + online + ' 个在线，在线率 ' + percent(online, ports.length) +
    '，当前功率 ' + power + '。\n' + statuses.map(s => s + ' ' + count(s) + ' 个').join('，') + '。'
}

function metricAnswer(row, metric, { previous, labels, before }, trend) {
  const old = format(sum(row.previous)) + ' ' + row.unit
  let answer = row.label + '为 ' + (previous ? old : metric.value + ' ' + row.unit) + '。'
  if (!previous) answer += metric.note + '（' + before + ' ' + old + '）。'
  if (trend) {
    const values = previous ? row.previous : row.values
    const point = v => labels[values.indexOf(v)] + '（' + format(v) + ' ' + row.unit + '）'
    answer += '\n最高点在 ' + point(Math.max(...values)) + '，最低点在 ' + point(Math.min(...values)) + '。'
  }
  return answer
}

function statusList(ports, name, status) {
  const found = ports.filter(p => p.status === status)
  const ids = found.map(p => p.id + (p.reason ? '（' + p.reason + '）' : '')).join('、')
  return name + status + '插座 ' + found.length + ' 个。' + (ids ? '\n' + ids : '')
}

// 只有全站充电量、订单和收入有分时数据。分区只有本期电量，插座只有当前快照。
export function chargingAnswer(text, context) {
  const { project, snapshot, scope, ranking, series, before, previous, past, current, reply, unsupported } = context
  const { nodes, alerts, ports } = project
  const { business, metrics } = snapshot
  const query = text.replaceAll(project.name, '').normalize('NFKC').toUpperCase().replace(project.stationId, '')
  const targets = [...query.matchAll(/([A-Z])(?:分?区的?(?:插座)?第?|[-#]?)(\d+)|([A-Z])分?区/g)]
  const [, letter, number, area] = targets[0] || []
  const port = number && ports.find(p => p.id === letter + number.padStart(2, '0'))
  const zone = nodes.find(n => n.name === (letter || area) + '区')
  if (targets.length > 1 || (targets.length && !zone) || (number && !port) ||
      (!port && /\d+号(?:插座|端口)|插座\d+/.test(query))) return unsupported()
  if (/光伏|发电|储能|放电|用水|燃气|工单|序列号|电流|电压|电池|SOC|充满|电价|单价|费率|收费标准|余额|剩余电量|剩余时间|还剩多少电|还要多久|额定|容量|功率余量/.test(query)) return unsupported()

  const selected = zone ? ports.filter(p => p.zone === zone.name) : ports
  const name = port?.id || zone?.name || '全站'
  const trend = /趋势|曲线|高峰|峰值|低谷|时段|时间分布|几点|何时|什么时候|哪天|哪个月/.test(query)
  const compare = past || /环比|同比|对比|变化|增长|下降/.test(query)
  const alarm = /告警|报警|预警|异常|有问题|需.*处理|待处理|待确认|处理中|已恢复/.test(query)
  if (alarm || (port && /原因|为什么|怎么了/.test(query))) {
    const state = query.match(/待确认|处理中|已恢复/)?.[0]
    const signal = query.match(/温度|通信/)?.[0]
    const list = alerts.filter(a => (!zone || zone.name === a.area) && (!port || port.id === a.portId) &&
      (!state || state === a.status) && (!signal || a.title.includes(signal) || a.detail.includes(signal)))
    if (!alarm && !list.length) return current(describePort(port))
    return current([name + '有 ' + list.length + ' 条告警。', ...list.map(a =>
      '- ' + a.area + ' ' + a.portId + ' · ' + a.title + '，' + a.detail + ' ' + a.time + '，' + a.status + '。')].join('\n'))
  }
  const orders = /订单|多少单|几单|充电次数/.test(query)
  const income = /收入|营收|营业额|流水|收了多少/.test(query)
  const energy = /用电|电量|能耗|耗电|多少度|充了多少(?!单|次)|充电多少(?!单|次)/.test(query)
  const finance = /成本|电费|场租|租金|维护费|收益|利润|毛利|盈利|赚了多少/.test(query)
  const operation = finance || /利用率|使用率|用户|人数|多少人|平均.*时长/.test(query)
  if (port) {
    if (trend || orders || income || operation || /累计|今日|今天|本月|今年|本年/.test(query)) return unsupported()
    if ((/温度/.test(query) && port.temp == null) || (/功率/.test(query) && port.status === '离线')) return unsupported()
    return current(describePort(port))
  }

  const byZone = /分区|各区|每个区|哪一个区|哪个?区|区域/.test(query)
  const duration = /时长|多久|多长时间|最久/.test(query)
  if (operation || (duration && !/最[长短久]/.test(query))) {
    if (zone || byZone || trend || compare) return unsupported()
    const { utilization, users, avgMinutes, electricity, rent, maintenance, profit, margin } = business
    if (finance) {
      return reply('充电收入 ' + metrics[2].value + ' 元，成本合计 ' + format(electricity + rent + maintenance) +
        ' 元（电费 ' + format(electricity) + ' 元、场租 ' + format(rent) + ' 元、维护费 ' + format(maintenance) +
        ' 元）。\n收益 ' + format(profit) + ' 元，毛利率 ' + margin + '%。')
    }
    const extras = [energy, orders, income].flatMap((show, i) => show ? [metrics[i].label + ' ' + metrics[i].value + ' ' + metrics[i].unit] : [])
    return reply('插座利用率 ' + utilization + '%，充电用户 ' + format(users) + ' 人，平均充电时长 ' + avgMinutes + ' 分钟。' +
      (extras.length ? '\n' + extras.join('，') + '。' : ''))
  }
  if (energy || orders || income || (trend && /充电|高峰|低谷/.test(query) && !/功率|负荷|温度|在线/.test(query))) {
    if (zone || byZone || /占比|排名|排行/.test(query)) {
      if (compare || trend || orders || income) return unsupported()
      const total = sum(series[0].values)
      const describe = r => r.name + '充电量 ' + format(r.value) + ' kWh，占比 ' + percent(r.value, total) + '。'
      if (zone) return reply(describe(ranking.find(r => r.name === zone.name)))
      if (/最[高多大]|第一/.test(query)) return reply('排名第一的是' + ranking[0].name + '。' + describe(ranking[0]))
      if (/最[低少小]/.test(query)) return reply(describe(ranking.at(-1)))
      return reply(ranking.map(r => '- ' + describe(r)).join('\n'))
    }
    const requested = [energy || (!orders && !income), orders, income]
    const lines = series.flatMap((row, i) => requested[i] ? [metricAnswer(row, metrics[i], context, trend)] : [])
    return reply(lines.join('\n'), previous ? before : scope)
  }
  if (trend) return unsupported()

  const filters = [
    ['空闲', /空闲|空位|空余|余量|可用|可以用|可供充|可充|可以充|还能充|空着|闲置|还有空|还剩.*插座/],
    ['充电中', /充电中|正在充|在充电的|插座.*在充|还在充|个在充|使用中|正在使用|占用/],
    ['离线', /离线|掉线|断线/], ['停用', /停用|禁用/], ['故障', /故障|损坏/]
  ]
  const matches = filters.filter(([, pattern]) => pattern.test(query))
  if (/最[高大长低小短久]/.test(query) && /功率|负荷|温度|时长|多久|最久/.test(query)) {
    const key = duration ? 'minutes' : /温度/.test(query) ? 'temp' : 'power'
    const direction = /最[低小短]/.test(query) ? 1 : -1
    if (!zone && byZone) {
      if (key !== 'power') return unsupported()
      const first = [...nodes].sort((a, b) => direction * (a.power - b.power))[0]
      return current(first.name + '当前功率' + (direction === 1 ? '最低' : '最高') + '，为 ' + first.value + '。')
    }
    const active = selected.filter(p => key === 'temp' ? p.temp != null : p.status === '充电中')
    active.sort((a, b) => direction * (a[key] - b[key]))
    return active.length ? current(describePort(active[0])) : unsupported()
  }
  if (matches.length && !/在线/.test(query)) {
    if (!zone && byZone && matches.length === 1) {
      const status = matches[0][0]
      const count = n => ports.filter(p => p.zone === n.name && p.status === status).length
      const sorted = [...nodes].sort((a, b) => count(b) - count(a))
      return current(sorted.map(n => statusList(ports.filter(p => p.zone === n.name), n.name, status)).join('\n'))
    }
    return current(matches.map(([status]) => statusList(selected, name, status)).join('\n'))
  }
  if (!zone && /档案|站点信息|基本信息|基础信息|地址|位置|在哪|编号|站点编码|站点ID|介绍|几个分区|多少个?分区/.test(query)) {
    return current('站点编号 ' + project.stationId + '，地址为' + project.address + '。\n' +
      '共 ' + nodes.length + ' 个分区（' + nodes.map(n => n.name).join('、') + '），' + project.total + ' 个插座。')
  }
  if (/在线|插座|设备|分区|各区|运行|情况|状态|概况|功率|负荷|负载/.test(query) || query === zone?.name) {
    if (!zone && byZone) return current(nodes.map(n => overview(ports.filter(p => p.zone === n.name), n.name, n.value)).join('\n'))
    return current(overview(selected, name, zone?.value || project.loadKw + ' kW'))
  }
  return unsupported()
}
