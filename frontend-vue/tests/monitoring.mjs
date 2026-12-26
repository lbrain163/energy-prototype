import assert from 'node:assert/strict'
import test from 'node:test'
import { computed } from 'vue'
import { createEnergy, DEVICES, deviceStatus, signalRows, answerQuestion, tick } from '../src/ontology/energy.js'
import { readSeries, energyKwh, timeAverage } from '../src/ontology/monitoring.js'

const cabinet = 'ESS-02', inverter = 'PV-0088'
const windows = [30, 300, 1800, 7200, 86400]
function clock(t) {
  let now = 1800000000000
  t.mock.method(Date, 'now', () => now)
  return ms => { now += ms }
}

function checkWindow(energy, id, { key, value }, seconds) {
  const points = readSeries(energy, id, key, seconds)
  assert.ok(points.length >= 15 && points.length <= 200)
  assert.equal(points.at(-1).time - points[0].time, seconds * 1000)
  assert.equal(points.at(-1).value, value)
  const digits = { fanRpm: 0, irr: 0, soc: 2 }[key] ?? 1
  for (const [i, point] of points.entries()) {
    assert.ok(Number.isFinite(point.value))
    assert.equal(point.value, Number(point.value.toFixed(digits)))
    if (i) assert.ok(point.time > points[i - 1].time)
  }
  return points
}

test('所有窗口里的模拟曲线连续滚动，端点与当前信号量一致，补齐数据可复现', t => {
  const advance = clock(t)
  const energy = createEnergy()
  const twin = createEnergy()
  for (const id of [cabinet, inverter]) {
    for (const row of signalRows(energy, id)) {
      const points = checkWindow(energy, id, row, 300)
      assert.deepEqual(points, readSeries(twin, id, row.key, 300))
      assert.ok(new Set(points.map(p => p.value)).size > 20)
      if (row.key === 'tempC') assert.ok(points[0].value < 40 && row.value > 40)
      if (row.key === 'fanRpm') assert.ok(points[0].value > 1200 && row.value < 1200)
    }
  }
  advance(2187)
  tick(energy)
  for (const id of [cabinet, inverter]) {
    for (const row of signalRows(energy, id)) {
      assert.notEqual(row.value, twin.metrics[id][row.key])
      for (const seconds of windows) checkWindow(energy, id, row, seconds)
    }
  }
})

test('定时与手动采样均保留，数值不变时 Vue 仍能观察到时间前进', t => {
  const advance = clock(t)
  const energy = createEnergy()
  const series = computed(() => readSeries(energy, cabinet, 'tempC', 30))
  const original = series.value.at(-1)
  advance(2000)
  tick(energy)
  const scheduled = series.value.at(-1)
  advance(1)
  answerQuestion(energy, '执行 ESS-02 命令 刷新信号量')
  const manual = series.value.at(-1)
  assert.equal(manual.time, Date.now())
  assert.equal(manual.value, scheduled.value)
  advance(1999)
  tick(energy)
  assert.deepEqual(series.value.slice(-4, -1), [original, scheduled, manual])
})

test('无数据时不显示历史；新接入的在线设备开始更新，离线设备仍无曲线', t => {
  const advance = clock(t)
  const energy = createEnergy()
  for (const d of DEVICES) {
    if (energy.onboarded.has(d.id)) continue
    const key = Object.keys(d.metrics)[0]
    assert.deepEqual(readSeries(energy, d.id, key, 300), [])
    advance(45000)
    answerQuestion(energy, '接入 ' + d.id)
    if (d.online) assert.equal(readSeries(energy, d.id, key, 300).at(-1).time, Date.now())
    advance(2000)
    tick(energy)
    if (!d.online) assert.deepEqual(readSeries(energy, d.id, key, 300), [])
    else for (const row of signalRows(energy, d.id)) checkWindow(energy, d.id, row, 300)
  }
  assert.deepEqual(readSeries(energy, cabinet, 'capacityKwh', 300), [])
  energy.metrics[cabinet].tempC = null
  assert.deepEqual(readSeries(energy, cabinet, 'tempC', 300), [])
})

test('长时运行及休眠恢复后容量有界，不改变告警规则和诊断样本', t => {
  const advance = clock(t)
  const history = DEVICES.map(d => structuredClone(d.history))
  const energy = createEnergy()
  for (const elapsed of [2000, 10000, 40000, 480000]) {
    for (let i = 0; i < 220; i++) {
      advance(elapsed)
      tick(energy)
    }
  }
  for (const d of DEVICES.filter(d => energy.onboarded.has(d.id))) {
    assert.equal(deviceStatus(energy, d), '异常')
    for (const frames of Object.values(energy.monitoring[d.id].frames)) assert.ok(frames.length <= 200)
    for (const seconds of windows) {
      for (const row of signalRows(energy, d.id)) checkWindow(energy, d.id, row, seconds)
    }
  }
  assert.deepEqual(DEVICES.map(d => d.history), history)
  assert.match(answerQuestion(energy, '对比光伏逆变器 PV-0088 近三次采样的发电功率。').text, /790.*832.*860/s)
})

test('一日光伏曲线包含无日照区段，夜间模拟功率为零', () => {
  const energy = createEnergy()
  const solar = readSeries(energy, inverter, 'irr', 86400)
  const power = readSeries(energy, inverter, 'powerKw', 86400)
  assert.ok(solar.some(p => p.value === 0))
  assert.ok(solar.some(p => p.value > 0))
  for (const [i,p] of solar.entries()) {
    if (!p.value) assert.equal(power[i].value, 0)
  }
})

test('功率以 kW 计，按不等时距用梯形积分得到 kWh，单点无电量', () => {
  assert.equal(energyKwh([]), 0)
  assert.equal(energyKwh([{ time: 0, value: 5 }]), 0)
  const points = [{ time: 0, value: 1 }, { time: 900000, value: 3 }, { time: 3600000, value: 5 }]
  assert.equal(energyKwh(points), 3.5)
  assert.equal(timeAverage(points), 3.5)
  assert.equal(timeAverage([]), null)
  assert.equal(timeAverage(points.slice(0,1)), 1)
})
