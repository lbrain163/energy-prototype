<script setup>
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { ALARMS, WORK_ORDERS, DEVICES, SITES, metricLabel, metricUnit, alarmReading } from './energy.js'

const props = defineProps({ energy: Object, section: String, query: String })
const emit = defineEmits(['select', 'update:query', 'chat', 'device'])
const names = { events: '告警事件', orders: '运维工单', rules: '告警规则', links: '联动动作' }
const filters = { events: ['全部', '待处理', '已确认', '已恢复'], orders: ['全部', ...new Set(WORK_ORDERS.map(o => o.status))] }
const status = ref('全部')
const expanded = ref('')
const byId = (list, id) => list.find(item => item.id === id)
const rows = computed(() => {
  const { section, energy } = props
  function row(deviceId, alarm, order) {
    const device = byId(DEVICES, deviceId)
    const site = byId(SITES, device.siteId)
    const rule = energy.rules[deviceId]
    const title = { events: alarm?.name, orders: order?.name, rules: rule, links: order?.name ?? energy.links[deviceId] }
    const state = section === 'events' ? energy.alarmStatus[alarm.id] ?? alarm.status : order?.status
    const text = [deviceId, device.name, site?.name, alarm?.id, alarm?.name, alarm?.variable,
      alarm?.severity, order?.id, order?.name, order?.assignee, state, title[section]].join(' ').toLowerCase()
    const signal = alarm && alarmReading(energy, alarm)
    return { device, site, alarm, order, rule, state, text, signal, title: title[section] }
  }
  if (section === 'events') return ALARMS.map(a => row(a.deviceCode, a, WORK_ORDERS.find(o => o.alarmId === a.id)))
  if (section === 'orders') return WORK_ORDERS.map(o => {
    const alarm = byId(ALARMS, o.alarmId)
    return row(alarm.deviceCode, alarm, o)
  })
  if (section === 'rules') return Object.keys(energy.rules).map(id => row(id, ALARMS.find(a => a.deviceCode === id)))
  return Object.entries(energy.links).map(([id, orderId]) => {
    const order = byId(WORK_ORDERS, orderId)
    return row(id, byId(ALARMS, order?.alarmId), order)
  })
})
const matches = computed(() => rows.value.filter(row => row.text.includes(props.query.trim().toLowerCase())))
const filtered = computed(() => matches.value.filter(row => status.value === '全部' || row.state === status.value))
const count = key => matches.value.filter(row => key === '全部' || row.state === key).length
watch(() => props.section, () => { status.value = '全部'; expanded.value = '' })
watch(() => props.query, q => { if (byId(ALARMS, q) || byId(WORK_ORDERS, q)) status.value = '全部' })

function related(section, id) {
  emit('select', section)
  emit('update:query', id)
}
function confirmAlarm(alarm) {
  props.energy.alarmStatus[alarm.id] = '已确认'
  props.energy.logs.unshift('已确认告警 ' + alarm.id + ' · ' + alarm.name)
}
function toggle(key) {
  expanded.value = expanded.value === key ? '' : key
}
function trend(history) {
  return Object.keys(history[0] || {}).filter(key => key !== 'time').map(key => {
    const values = history.map(h => h[key])
    const min = Math.min(...values), range = Math.max(...values) - min
    const points = values.map((v, i) => [4 + i * 80 / Math.max(1, values.length - 1), range ? 20 - (v - min) / range * 16 : 12])
    return { key, values, points }
  })
}
</script>

<template>
  <section class="ops-detail">
    <div class="toolbar">
      <h2>{{ names[section] }}<small aria-live="polite">{{ filtered.length }} 条</small></h2>
      <label class="search">
        <Icon name="search" :size="16" />
        <input :value="query" :placeholder="section === 'orders' ? '搜索工单、设备或负责人' : '搜索名称、设备或编号'"
          aria-label="搜索运维记录" @input="emit('update:query', $event.target.value)" @keydown.esc="emit('update:query', '')">
        <button v-if="query" aria-label="清空搜索" @click="emit('update:query', '')"><Icon name="close" :size="15" /></button>
      </label>
    </div>
    <div v-if="filters[section]" class="filters" role="group" aria-label="按状态筛选">
      <button v-for="key in filters[section]" :key="key" :aria-pressed="status === key" @click="status = key">
        {{ key }}<small>{{ count(key) }}</small>
      </button>
    </div>

    <article v-for="{ device, site, alarm, order, rule, state, title, signal } in filtered" :key="order?.id || alarm?.id || device.id">
      <div class="heading">
        <h3>{{ title }}</h3>
        <span v-if="section === 'events'" class="severity" :class="{ severe: alarm.severity === '严重' }">{{ alarm.severity }}</span>
        <span v-if="state" class="status" :data-state="state">{{ state }}</span>
        <time v-if="section === 'events'">{{ alarm.occurTime }}</time>
      </div>
      <div class="facts">
        <span><Icon name="site" :size="15" />{{ site.name }}</span>
        <button @click="emit('device', device.id)"><Icon name="devices" :size="15" />{{ device.name }}</button>
        <template v-if="section === 'events'">
          <span>{{ alarm.alarmType }} · 触发时{{ alarm.variable }} <b>{{ alarm.value }}</b></span>
        </template>
        <template v-else-if="order">
          <span>负责人 <b>{{ order.assignee }}</b></span>
          <span>优先级 <b>{{ order.priority }}</b></span>
        </template>
      </div>
      <div v-if="signal?.abnormal" class="live">
        <strong><Icon name="warning" :size="16"/> 当前{{ signal.name }} {{ signal.display }}</strong>
        <span>正常范围 {{ signal.range }}</span>
        <span>{{ signal.deviation }}</span>
        <small>模拟数据</small>
      </div>
      <div v-if="alarm" class="relations">
        <span v-if="section === 'events'">{{ alarm.id }}</span>
        <button v-else @click="related('events', alarm.id)">{{ alarm.id }} · {{ alarm.name }}</button>
        <template v-if="order">
          <Icon name="arrowRight" :size="14" />
          <span v-if="section === 'orders'">{{ order.id }}</span>
          <button v-else @click="related('orders', order.id)">{{ order.id }}<template v-if="section === 'events'"> · {{ order.name }}</template></button>
        </template>
      </div>
      <template v-if="section === 'events'">
        <div v-if="expanded === 'rule-' + alarm.id" class="expand">
          {{ rule || '该设备尚未配置告警规则' }}
          <button v-if="rule" @click="related('rules', device.id)">查看规则详情</button>
          <button v-else @click="emit('chat', device.id, '启用 ' + device.id + ' 告警规则')">去会话配置</button>
        </div>
        <div v-if="expanded === 'trend-' + alarm.id" class="expand">
          <table v-if="device.history?.length">
            <thead><tr><th>信号量名称</th><th>单位</th><th>趋势</th><th v-for="h in device.history" :key="h.time">{{ h.time }}</th></tr></thead>
            <tbody><tr v-for="{ key, values, points } in trend(device.history)" :key="key">
              <th>{{ metricLabel(key) }}</th>
              <td>{{ metricUnit(key) }}</td>
              <td><svg width="88" height="24" viewBox="0 0 88 24" aria-hidden="true">
                <polyline :points="points.join(' ')" fill="none" stroke="currentColor" stroke-width="1.8" />
                <circle v-for="([x, y], i) in points" :key="i" :cx="x" :cy="y" r="2.6" fill="currentColor" />
              </svg></td>
              <td v-for="(value, i) in values" :key="i">{{ value }}</td>
            </tr></tbody>
          </table>
          <span v-else>暂无信号量历史数据</span>
        </div>
      </template>
      <div class="actions">
        <template v-if="section === 'events'">
          <button v-if="state === '待处理'" class="primary" @click="confirmAlarm(alarm)"><Icon name="check" :size="15" />确认告警</button>
          <button :aria-expanded="expanded === 'rule-' + alarm.id" @click="toggle('rule-' + alarm.id)">查看规则</button>
          <button :aria-expanded="expanded === 'trend-' + alarm.id" @click="toggle('trend-' + alarm.id)"><Icon name="chart" :size="15" />查看趋势</button>
        </template>
        <button v-if="section === 'orders' && !energy.links[device.id]" @click="emit('chat', device.id, '联动 ' + device.id + ' 工单 ' + order.id)">配置联动</button>
        <button @click="emit('device', device.id)">去设备监控<Icon name="arrowRight" :size="14" /></button>
        <button class="chat" @click="emit('chat', device.id, '故障排查 ' + device.id + (alarm ? ' ' + alarm.id : '') + (order ? ' ' + order.id : ''))">
          <Icon name="chat" :size="15" />去会话处置
        </button>
      </div>
    </article>
    <div v-if="!filtered.length" class="empty">
      <Icon name="search" :size="22" />{{ rows.length ? '没有符合条件的记录' : '暂无' + names[section] }}
      <button v-if="query || status !== '全部'" @click="status = '全部'; emit('update:query', '')">清除筛选</button>
    </div>
  </section>
</template>

<style scoped>
.ops-detail { padding:clamp(18px,3vw,40px); color:#18243e; font-size:14px; --ink:var(--accent,#5455e7); --soft:var(--muted,#758198); --edge:var(--line,#e6eaf2) }
.ops-detail button, .toolbar, .filters, .heading, .facts, .relations, .actions, .search, .facts span, .status { display:flex; align-items:center; gap:6px }
.ops-detail button { cursor:pointer; font-size:13px; text-align:left }
.ops-detail button:hover, .ops-detail button[aria-expanded="true"] { color:var(--ink) }
.toolbar, .filters, .heading, .facts, .relations, .actions { flex-wrap:wrap }
.toolbar { justify-content:space-between; gap:14px; margin-bottom:20px }
.toolbar h2, .heading h3 { font-size:24px; font-weight:600; margin:0; line-height:1.4 }
.toolbar small { color:var(--soft); font-size:13px; font-weight:400; margin-left:12px; vertical-align:middle }
.search { width:min(100%,250px); height:36px; border:1px solid var(--edge); border-radius:8px; padding:0 10px; background:white; color:var(--soft) }
.search:focus-within { border-color:var(--ink) }
.search input { flex:1; width:0; color:#18243e; outline:none; font-size:13px }
.search input::placeholder { color:var(--soft) }
.filters { gap:4px; margin-bottom:16px }
.filters button { color:#657189; border-radius:7px; padding:7px 11px }
.filters small { font-size:12px; opacity:.8 }
.filters button:hover, .filters [aria-pressed="true"] { background:#eeefff; color:var(--ink); font-weight:600 }
.ops-detail article { background:white; border:1px solid var(--edge); border-radius:12px; padding:18px 20px; margin-bottom:12px; overflow-wrap:anywhere }
.heading { gap:9px }
.heading h3 { font-size:16px }
.heading time { margin-left:auto; font-size:12px; color:var(--soft); font-variant-numeric:tabular-nums }
.severity, .status { font-size:12px; border-radius:5px; padding:3px 7px; font-weight:500 }
.severity { background:#fff5e9; color:#ae620d }
.severe { background:#fff0ef; color:#c6443a }
.status { background:#f0f5ff; color:#415db9 }
.status[data-state="待处理"] { color:#c6443a; background:#fff0ef }
.status[data-state="已恢复"] { color:#14816c; background:#e8f9f3 }
.facts, .relations { font-size:13px; color:#66738a; gap:8px 22px; margin-top:12px }
.facts b { color:#263652; font-weight:500 }
.live { display:flex; flex-wrap:wrap; align-items:center; gap:4px 18px; background:#fff5f5; color:var(--danger); margin-top:12px; padding:8px 12px; border-radius:7px; font-size:13px; font-variant-numeric:tabular-nums }
.live small { margin-left:auto; color:#83535c }
.relations { gap:8px; color:var(--soft) }
.relations button, .expand button, .actions .chat, .empty button { color:var(--ink) }
.relations button:hover, .expand button:hover, .empty button:hover { text-decoration:underline }
.actions { border-top:1px solid var(--edge); padding-top:12px; gap:8px; margin-top:16px }
.actions button { padding:6px 10px; border:1px solid var(--edge); border-radius:7px; color:#46536c }
.actions .chat { margin-left:auto; border-color:transparent; background:#f1f2ff }
.actions button:hover, .actions button[aria-expanded="true"] { background:#eeefff; border-color:#d9dafa }
.actions button.primary { background:var(--ink); color:white; border-color:var(--ink) }
.actions button.primary:hover { filter:brightness(.93) }
.expand { background:#f7f9fd; border-radius:8px; margin-top:14px; padding:12px; font-size:13px; overflow:auto; color:#46536c }
.expand button { margin-top:8px }
.expand table { width:100%; white-space:nowrap; border-collapse:collapse; text-align:left; font-variant-numeric:tabular-nums }
.expand th, .expand td { padding:4px 10px; font-weight:500 }
.expand thead { color:var(--soft); font-size:12px }
.expand svg { color:var(--ink); display:block }
.empty { display:grid; justify-items:center; gap:12px; padding:60px 0; color:var(--soft) }
@media(max-width:800px) {
  .ops-detail article { padding:14px }
  .heading time { width:100%; margin-left:0 }
  .actions .chat { margin-left:0 }
}
</style>
