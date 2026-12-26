// Run independently of the browser: node --test frontend-vue/tests/signals.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { createEnergy, deviceStatus, DEVICES, signalRows } from '../src/ontology/energy.js'

const cabinet = DEVICES.find(d => d.id === 'ESS-02')
const inverter = DEVICES.find(d => d.id === 'PV-0088')

test('柜温上限和风扇转速两端均包含边界，越界时区分偏高与偏低', () => {
  const energy = createEnergy()
  for (const [device, key, value, direction] of [
    [cabinet, 'tempC', 40], [cabinet, 'tempC', 40.1, 'high'],
    [inverter, 'fanRpm', 1199, 'low'], [inverter, 'fanRpm', 1200],
    [inverter, 'fanRpm', 3000], [inverter, 'fanRpm', 3001, 'high']
  ]) {
    energy.metrics[device.id][key] = value
    const row = signalRows(energy, device.id).find(r => r.key === key)
    assert.equal(row.abnormal, !!direction, key + '=' + value)
    if (direction) assert.equal(row.high, direction === 'high')
    assert.equal(deviceStatus(energy, device), direction ? '异常' : '在线')
  }
})

test('确认告警不掩盖越限，读数恢复后解除异常', () => {
  const energy = createEnergy()
  energy.alarmStatus['A-2290'] = '已确认'
  assert.equal(deviceStatus(energy, cabinet), '异常')
  energy.metrics[cabinet.id].tempC = 39.9
  assert.equal(deviceStatus(energy, cabinet), '在线')
})

test('未接入和离线设备均不使用缓存读数判断异常', () => {
  const energy = createEnergy()
  const offline = DEVICES.find(d => !d.online)
  energy.onboarded.delete(cabinet.id)
  energy.onboarded.add(offline.id)
  for (const device of [cabinet, offline]) {
    const rows = signalRows(energy, device.id)
    assert.ok(rows.length && rows.every(r => r.value === null && !r.abnormal))
  }
  assert.notEqual(deviceStatus(energy, cabinet), '异常')
  assert.equal(deviceStatus(energy, offline), '离线')
})
