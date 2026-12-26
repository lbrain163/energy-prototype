import { log } from './opsLog.js'
import { ALARMS } from '../../../shared/ontology-demo/data.js'
import { DEVICES, signalRows } from './signals.js'

export const periods = { 30000: '每 30 秒', 60000: '每分钟', 300000: '每 5 分钟', 900000: '每 15 分钟', 3600000: '每小时' }
export const kinds = { inspection: '设备巡检', alarms: '告警汇总' }

export function makeTask(id, { name, kind, deviceId, intervalMs, enabled = true }, now = Date.now()) {
  return { id, name, kind, deviceId, intervalMs, enabled, nextAt: enabled ? now + intervalMs : null, lastAt: null, result: '' }
}

export function createTasks(now = Date.now()) {
  return [
    makeTask(1, { name: '储能柜运行巡检', kind: 'inspection', deviceId: 'ESS-02', intervalMs: 60000 }, now),
    makeTask(2, { name: '光伏逆变器巡检', kind: 'inspection', deviceId: 'PV-0088', intervalMs: 300000 }, now),
    makeTask(3, { name: '全站告警汇总', kind: 'alarms', deviceId: '', intervalMs: 900000, enabled: false }, now)
  ]
}

function inspect(energy, deviceId) {
  const devices = DEVICES.filter(d => !deviceId || d.id === deviceId)
  let checked = 0, abnormal = 0
  for (const device of devices) {
    const rows = signalRows(energy, device.id).filter(row => row.value !== null)
    if (!rows.length) {
      if (deviceId) return !device.online ? '离线' : energy.onboarded.has(device.id) ? '未上报' : '未接入'
      continue
    }
    checked++
    const alerts = rows.filter(row => row.abnormal)
    if (alerts.length) abnormal++
    if (deviceId) {
      if (alerts.length) return alerts.map(r => r.name + ' ' + r.display + '，' + r.deviation).join('；')
      if (!rows.some(row => row.range)) return `已读取 ${rows.length} 项信号，未配置阈值`
      return '未发现越限'
    }
  }
  return `已巡检 ${checked} 台，${abnormal} 台越限，${devices.length - checked} 台无读数`
}

function summarize(energy, deviceId) {
  const alarms = ALARMS.filter(a => !deviceId || a.deviceCode === deviceId)
  const count = state => alarms.filter(a => energy.alarmStatus[a.id] === state).length
  return `共 ${alarms.length} 条，待处理 ${count('待处理')} 条，已确认 ${count('已确认')} 条，已恢复 ${count('已恢复')} 条`
}

export function runTask(energy, task, now = Date.now(), source = '手动') {
  task.result = (task.kind === 'alarms' ? summarize : inspect)(energy, task.deviceId)
  task.lastAt = now
  log(energy, `${source}运行 · ${task.name}（${task.deviceId || '全部设备'}）· ${task.result}`, '任务运行', now)
}

export function runDueTasks(energy, now) {
  for (const task of energy.tasks) {
    if (!task.enabled || task.nextAt > now) continue
    runTask(energy, task, now, '定时')
    // 浏览器恢复后只检查一份当前数据，跳过错过的周期，保留原来的执行节奏。
    task.nextAt += (Math.floor((now - task.nextAt) / task.intervalMs) + 1) * task.intervalMs
  }
}
