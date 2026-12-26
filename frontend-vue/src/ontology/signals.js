import {
  DEVICES as samples, DEVICE_COMMANDS as commands, TECH_DOCS as docs, CUSTOMERS, PROJECTS, SITES
} from '../../../shared/ontology-demo/data.js'

const definitions = {
  soc:      { name: 'SOC',      type: '荷电状态', unit: '%' },
  powerKw:  { name: '功率',     type: '电功率', unit: 'kW' },
  tempC:    { name: '柜温',     type: '温度', unit: '℃' },
  irr:      { name: '辐照度',   type: '辐照度', unit: 'W/m²' },
  fanRpm:   { name: '风扇转速', type: '转速', unit: 'r/min' },
  outputKw: { name: '输出功率', type: '电功率', unit: 'kW' }
}
export const metricLabel = key => definitions[key].name
export const metricUnit = key => definitions[key].unit

// 使用本地处置规范中的单侧上限。逆变器原样例只有风扇故障描述，转速及区间为演示数据。
const cabinetLimit = { max: 40 }
const fanLimit = { min: 1200, max: 3000 }
export const cabinetRule = `柜温超过 ${cabinetLimit.max}℃ 生成过温告警`
export const fanRule = `风扇转速低于 ${fanLimit.min} 或高于 ${fanLimit.max} r/min 生成转速告警（演示）`

export function evaluateRange(value, unit, limits) {
  if (!limits) return { abnormal:false, range:'' }
  const { min, max } = limits
  const range = (min == null ? '≤ ' + max : min + '–' + max) + ' ' + unit
  const high = value !== null && value > max
  const low = value !== null && min != null && value < min
  if (!high && !low) return { abnormal:false, range }
  const difference = Number(Math.abs(value - (high ? max : min)).toFixed(2))
  const deviation = (high ? '超出上限 ' : '低于下限 ') + difference + ' ' + unit
  return { abnormal:true, range, high, difference, deviation }
}

// 共享样本把铭牌参数和读数放在同一个对象里。油机的 powerKw 是额定功率，实际输出由 outputKw 上报。
export const DEVICES = samples.map(device => {
  const { capacityKwh, capacityKw, slotCount, ...measurements } = device.metrics
  const ratings = {}
  if (capacityKwh != null) ratings.capacityKwh = capacityKwh
  if (capacityKw != null) ratings.capacityKw = capacityKw
  if (slotCount != null) ratings.slotCount = slotCount
  if (device.type === 'DieselGen') {
    ratings.capacityKw = measurements.powerKw
    delete measurements.powerKw
  }
  const metrics = Object.fromEntries(Object.entries(measurements).filter(([key]) => Object.hasOwn(definitions, key)))
  const history = device.history.map(row => Object.fromEntries(
    Object.entries(row).filter(([key]) => key === 'time' || Object.hasOwn(metrics, key))
  ))
  const limits = {}
  if (device.type === 'StorageCabinet') limits.tempC = cabinetLimit
  if (device.id === 'PV-0088') {
    metrics.fanRpm = 840
    limits.fanRpm = fanLimit
    const speeds = [1480, 1150, 840]
    history.forEach((row,i) => { row.fanRpm = speeds[i] })
  }
  return { ...device, ratings, metrics, history, limits }
})

export const DEVICE_COMMANDS = Object.fromEntries(Object.entries(commands).map(([type, list]) =>
  [type, list.map(c => c.id === 'refresh-points' ? { ...c, name: '刷新信号量' } : c)]
))
export const TECH_DOCS = Object.fromEntries(Object.entries(docs).map(([id, text]) =>
  [id, text.replace('采集点：', '信号量：')]
))

export function basicInfo(energy, device) {
  const site = SITES.find(item => item.id === device.siteId)
  const project = PROJECTS.find(item => item.id === site.projectId)
  const { capacityKwh, capacityKw, slotCount } = device.ratings
  const fields = {
    设备编码: device.id, 设备名称: device.name, 设备类型: device.typeName,
    所属客户: CUSTOMERS.find(item => item.id === project.customerId).name,
    所属项目: project.name, 所属站点: site.name,
    安装点位编号: device.pointNo || '未设置'
  }
  if (capacityKwh != null) fields.额定容量 = capacityKwh + ' kWh'
  if (capacityKw != null) fields.额定功率 = capacityKw + ' kW'
  if (slotCount != null) fields.仓位数 = slotCount + ' 个'
  fields.对象类型 = device.type
  fields.通信协议 = device.protocol
  fields.通信地址 = device.connection.host + ':' + device.connection.port
  fields.从站地址 = device.connection.addr
  for (const name of energy.extraAttrs[device.type] || []) {
    if (!(name in fields)) fields[name] = '未设置'
  }
  return fields
}

// 无读数时仍展示信号定义和单位，避免将离线样本的 0 显示成实测值。
export function signalRows(energy, id) {
  const device = DEVICES.find(d => d.id === id)
  const connected = energy.onboarded.has(id) && device.online
  return Object.entries(energy.metrics[id]).map(([key, raw]) => {
    const { name, type, unit } = definitions[key]
    const value = connected && Number.isFinite(raw) ? raw : null
    const display = value === null ? '未上报' : value + ' ' + unit
    return { key, name, type, unit, value, display, ...evaluateRange(value, unit, device.limits[key]) }
  })
}
