import { markRaw } from 'vue'
import { DEVICES, signalRows } from './signals.js'

// 30 秒和 5 分钟共用原始采样，其余窗口各保存约 180 个样本。
const interval = { 30: 2, 300: 2, 1800: 10, 7200: 40, 86400: 480 }
const steps = [...new Set(Object.values(interval))].map(seconds => seconds * 1000)
const capacity = 198
const decimals = { fanRpm: 0, irr: 0, soc: 2 }

// t 为相对于本次演示起点的秒数。刻意分开近期故障演变和当前的小幅波动，
// 使补齐的历史与实时读数平滑衔接，不改写接入文档及诊断用的三条样本。
function sample(device, t) {
  const values = { ...device.metrics }
  const age = Math.min(1, Math.max(0, -t / 300))
  const ramp = age * age * (3 - 2 * age)
  const wave = x => 0.5 * Math.sin(x / 31) + 0.28 * Math.sin(x / 9) +
    0.14 * Math.sin(x / 3.7) + 0.08 * Math.sin(x / 1.8)
  const load = wave(t) + 0.6 * Math.sin(t / 410)
  const round = n => Math.round(n * 10) / 10
  if (values.soc != null) {
    values.soc = Math.round((values.soc - 1.6 * ramp + 0.6 * Math.sin(t / 105) + 0.04 * load) * 100) / 100
    values.tempC = round(values.tempC - (device.limits.tempC.max < values.tempC ? 3.8 : 1) * ramp + 0.58 * wave(t * 0.74))
  }
  if (values.fanRpm != null) values.fanRpm += Math.round(650 * ramp + 82 * wave(t * 1.3))
  if (values.irr != null) {
    // 初始样例按日照峰值模拟。跨日窗口内，辐照度与光伏功率同步归零。
    const sun = Math.max(0, Math.cos(Math.PI * t / 43200))
    values.irr = Math.round(values.irr * sun * (1 + load * 0.042))
    const ratio = values.irr / device.metrics.irr
    values.powerKw = round(values.powerKw * ratio * (1 + wave(t * 1.7) * 0.005))
  } else if (values.powerKw != null) {
    values.powerKw = round(values.powerKw * (1 + load * 0.07 - ramp * 0.14))
  }
  if (values.outputKw != null) values.outputKw = round(values.outputKw * (1 + load * 0.07))
  return values
}

// 每台设备只跟踪最新时间的响应式变更，历史帧不交给 Vue 深层代理。
export function createMonitoring() {
  const time = Date.now()
  return Object.fromEntries(DEVICES.map(device => {
    const frames = markRaw(Object.fromEntries(steps.map(step => {
      const history = Array.from({ length: capacity }, (_, i) => {
        const offset = (i + 1 - capacity) * step
        return { time: time + offset, values: sample(device, offset / 1000) }
      })
      return [step, history]
    })))
    return [device.id, { origin: time, time, frames }]
  }))
}

export function refresh(energy, id, now = Date.now()) {
  const device = DEVICES.find(d => d.id === id)
  if (!device?.online || !energy.onboarded.has(id)) return
  const stream = energy.monitoring[id]
  const time = Math.max(now, stream.time + 1)
  const values = sample(device, (time - stream.origin) / 1000)
  const frame = { time, values }
  for (const step of steps) {
    const frames = stream.frames[step]
    // 最细粒度始终保存，包括两次定时采样间的手动刷新。
    if (step > 2000 && time - frames.at(-1).time < step - 250) continue
    frames.push(frame)
    if (frames.length > capacity) frames.shift()
  }
  Object.assign(energy.metrics[id], values)
  stream.time = time
}

export function readSeries(energy, deviceId, key, seconds) {
  const stream = energy.monitoring[deviceId]
  const step = interval[seconds] * 1000
  if (!stream || !step) return []
  const current = signalRows(energy, deviceId).find(row => row.key === key)?.value
  if (current == null) return []
  const device = DEVICES.find(d => d.id === deviceId)
  const start = stream.time - seconds * 1000
  const points = []
  const frames = stream.frames[step]
  // 起点落在两次采样之间时只插值边界，保留各信号原有的显示精度。
  let prior
  for (const { time, values } of frames) {
    if (time <= start) prior = { time, value: values[key] }
    else if (time < stream.time) points.push({ time, value: values[key] })
  }
  points.push({ time: stream.time, value: current })
  const first = points[0]
  const boundary = prior && first.time - prior.time <= step * 2
    ? prior.value + (first.value - prior.value) * (start - prior.time) / (first.time - prior.time)
    : sample(device, (start - stream.origin) / 1000)[key]
  const result = [{ time: start, value: Number(boundary.toFixed(decimals[key] ?? 1)) }]
  // 以演示起点为固定网格补齐浏览器休眠产生的长空档。
  for (const point of points) {
    const last = result.at(-1).time
    if (point.time - last > step * 1.5) {
      const next = stream.origin + (Math.floor((last - stream.origin) / step) + 1) * step
      for (let time = next; time < point.time - step / 2; time += step) {
        result.push({ time, value: sample(device, (time - stream.origin) / 1000)[key] })
      }
    }
    result.push(point)
  }
  if (result.length <= 200) return result
  return Array.from({ length: 200 }, (_, i) => result[Math.round(i * (result.length - 1) / 199)])
}

// 手动刷新和后台恢复可能产生不等时距，时段均值与电量共用时间权重。
function integrate(points) {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    total += (a.value + b.value) / 2 * (b.time - a.time)
  }
  return total
}

export function energyKwh(points) {
  return integrate(points) / 3600000
}

export function timeAverage(points) {
  if (!points.length) return null
  const duration = points.at(-1).time - points[0].time
  return duration ? integrate(points) / duration : points[0].value
}
