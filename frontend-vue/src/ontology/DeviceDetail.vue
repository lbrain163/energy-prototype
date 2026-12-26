<script setup>
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import {
  DEVICES, PROJECTS, SITES, ALARMS, WORK_ORDERS, DEVICE_COMMANDS, TYPE_ATTRS,
  deviceStatus, metricLabel, metricUnit, answerQuestion
} from './energy.js'

const props = defineProps({ energy: Object, deviceId: String })
const emit = defineEmits(['chat', 'ops'])
const device = computed(() => DEVICES.find(d => d.id === props.deviceId) || DEVICES[0])
const site = computed(() => SITES.find(s => s.id === device.value.siteId))
const project = computed(() => PROJECTS.find(p => p.id === site.value.projectId))
const status = computed(() => deviceStatus(props.energy, device.value))
const ready = computed(() => props.energy.onboarded.has(device.value.id))
const metrics = computed(() => props.energy.metrics[device.value.id] || device.value.metrics)
const extra = computed(() => props.energy.extraAttrs[device.value.type] || [])
const events = computed(() => ALARMS.filter(a => a.deviceCode === device.value.id))
const commands = computed(() => DEVICE_COMMANDS[device.value.type] || [])
const tab = ref('点位'), kind = ref('全部'), query = ref(''), note = ref(''), updated = ref('')
const tabs = computed(() => [
  ['点位', points.value.length], ['命令', commands.value.length], ['事件', events.value.length], ['驱动日志']
])
const points = computed(() => {
  const d = device.value
  const measured = Object.entries(metrics.value).map(([key, value]) => ({
    key, name: metricLabel(key), type: '测量值', value: ready.value ? value : '未上报',
    unit: ready.value ? metricUnit(key) : '', readable: ready.value
  }))
  const attrs = [
    ['code', '设备编码', d.id], ['type', '对象类型', d.type],
    ['protocol', '通信协议', d.protocol], ['pointNo', '点位编号', d.pointNo || '未设置']
  ].map(([key, name, value]) => ({ key, name, value, type: '设备属性', readable: true }))
  return [...measured, ...attrs, ...extra.value.map(name => ({
    key: 'extra:' + name, name, value: '未设置', type: '设备属性', readable: false
  }))]
})
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return points.value.filter(row => (kind.value === '全部' || row.type === kind.value)
    && (row.name + ' ' + row.key).toLowerCase().includes(q))
})

watch(device, () => {
  tab.value = '点位'
  kind.value = '全部'
  query.value = note.value = ''
})
watch([metrics, ready], () => {
  updated.value = ready.value ? new Date().toLocaleTimeString('zh-CN', { hour12: false }) : '—'
}, { deep: true, immediate: true })

function chat(draft) {
  emit('chat', device.value.id, draft)
}
function run(command) {
  const id = device.value.id
  note.value = answerQuestion(props.energy, `执行 ${id} 命令 ${command.name}`, id).text
}
function simulate(message) {
  note.value = `${device.value.id} · ${message}`
  props.energy.logs.unshift(note.value)
  props.energy.logs.splice(12)
}
function exportSample() {
  const sample = { ...device.value, metrics: ready.value ? metrics.value : null, attributes: extra.value }
  const link = document.createElement('a')
  link.download = device.value.id + '.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
</script>

<template>
  <div class="device-detail">
    <div class="path">
      <Icon name="folder" :size="15"/>{{ project.name }}<Icon name="chevronRight" :size="13"/>
      {{ site.name }}<Icon name="chevronRight" :size="13"/>{{ device.id }}
    </div>
    <header>
      <div class="title">
        <div class="symbol"><Icon name="devices" :size="24"/></div>
        <h1>{{ device.name }}</h1>
        <span class="state" :data-status="status">{{ status }}</span>
        <span class="muted">{{ ready ? '已接入' : '待接入' }}</span>
      </div>
      <div class="actions">
        <button class="btn" @click="emit('ops', device.id)"><Icon name="ops" :size="15"/>查看运维</button>
        <button class="btn primary" @click="chat()"><Icon name="chat" :size="15"/>去会话询问</button>
      </div>
    </header>
    <div v-if="!ready" class="hint">
      设备尚未接入，测量值未上报。
      <button @click="chat('接入 ' + device.id)">去会话接入 <Icon name="arrowRight" :size="14"/></button>
    </div>
    <div class="meta">
      <div>设备类型<strong>{{ device.typeName }}</strong></div>
      <div>协议驱动<strong>{{ device.protocol }}</strong></div>
      <div>通信地址<strong>{{ device.connection.host }}:{{ device.connection.port }}</strong></div>
      <div>从站地址<strong>{{ device.connection.addr }}</strong></div>
    </div>
    <nav aria-label="设备详情">
      <button v-for="[name, count] in tabs" :key="name" :aria-pressed="tab === name" @click="tab = name; note = ''">
        {{ name }}<small v-if="count != null">{{ count }}</small>
      </button>
    </nav>

    <template v-if="tab === '点位'">
      <div class="tools">
        <div class="filters">
          <button v-for="type in ['全部', '测量值', '设备属性']" :key="type" :aria-pressed="kind === type" @click="kind = type">{{ type }}</button>
        </div>
        <label class="search"><Icon name="search" :size="15"/><input v-model="query" type="search" placeholder="搜索点位名称或编码" aria-label="搜索点位名称或编码"></label>
      </div>
      <div class="point-table">
        <table>
          <thead><tr><th>点位名称</th><th>类型</th><th>当前值</th><th>通信质量</th><th>更新时间</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="row in filtered" :key="row.key">
              <td>{{ row.name }}<small v-if="!row.key.startsWith('extra:')">{{ row.key }}</small></td>
              <td class="muted">{{ row.type }}</td>
              <td><b>{{ row.value }}</b> <span class="muted">{{ row.unit }}</span></td>
              <td><span v-if="row.type === '测量值' && ready" class="state" :data-status="device.online ? '在线' : '离线'">{{ device.online ? '良好' : '离线' }}</span><span v-else class="muted">—</span></td>
              <td class="muted">{{ row.type === '测量值' ? updated : '—' }}</td>
              <td><button v-if="row.readable" class="link" @click="chat('读取 ' + device.id + ' ' + row.name)">会话读取</button><span v-else>—</span></td>
            </tr>
            <tr v-if="!filtered.length"><td colspan="6" class="empty">没有匹配的点位</td></tr>
          </tbody>
        </table>
      </div>
      <div class="fields">对象属性 <code v-for="field in [...TYPE_ATTRS[device.type], ...extra]" :key="field">{{ field }}</code></div>
    </template>

    <template v-else-if="tab === '命令'">
      <div v-for="command in commands" :key="command.id" class="entry">
        <Icon name="bolt" :size="18"/>
        <div><b>{{ command.name }}</b><small>{{ command.desc }}</small></div>
        <button class="btn" @click="run(command)">模拟执行</button>
        <button class="link" @click="chat('执行 ' + device.id + ' 命令 ' + command.name)">去会话</button>
      </div>
      <div class="tools">
        <div class="actions">
          <button class="btn" @click="simulate('已模拟加入复用清单')">入库复用</button>
          <button class="btn" @click="exportSample">导出样例</button>
          <button class="btn danger" @click="simulate('已模拟删除，演示样例保留')">模拟删除</button>
        </div>
        <span role="status">{{ note }}</span>
      </div>
    </template>

    <template v-else-if="tab === '事件'">
      <div v-for="event in events" :key="event.id" class="entry">
        <Icon name="activity" :size="18"/>
        <div>
          <b>{{ event.name }}</b> · {{ event.value }}
          <small>{{ event.id }} · {{ event.occurTime }} · {{ event.severity }} · 工单 {{ energy.links[device.id] || WORK_ORDERS.find(o => o.alarmId === event.id)?.id || '暂无' }}</small>
        </div>
        <span>{{ energy.alarmStatus[event.id] }}</span>
        <button class="link" @click="chat('查看 ' + device.id + ' 事件')">会话查看</button>
      </div>
      <p v-if="!events.length" class="empty">该设备暂无事件</p>
    </template>

    <template v-else>
      <p class="muted">全部设备的最近操作</p>
      <div v-for="(log, index) in energy.logs" :key="index" class="entry"><Icon name="activity" :size="16"/>{{ log }}</div>
      <p v-if="!energy.logs.length" class="empty">暂无驱动日志</p>
    </template>
  </div>
</template>

<style scoped>
.device-detail { padding:clamp(18px,3vw,40px); font-size:13px; color:#18243e; font-variant-numeric:tabular-nums; --edge:var(--line,#e6eaf2); --ink:var(--accent,#5455e7) }
button { cursor:pointer }
.path,.muted,small,.meta,.fields,.search { color:var(--muted,#758198) }
.path,header,.title,.actions,.btn,.hint,.hint button,nav,nav button,.tools,.search,.filters,.entry,.fields,.state { display:flex; align-items:center; gap:8px }
.path,header,.title,.tools,.hint,.actions,.entry,.fields { flex-wrap:wrap }
.path { font-size:12px }
header,.tools { justify-content:space-between; gap:14px; margin:20px 0 }
.symbol { display:grid; place-items:center; background:#eeefff; color:var(--ink); width:42px; height:42px; border-radius:12px }
h1 { font-size:24px; line-height:1.35; margin:0 4px; font-weight:650; letter-spacing:-.4px }
.state { display:inline-flex; gap:5px; color:#7a859a }
.state::before { content:''; width:6px; height:6px; background:currentColor; border-radius:50% }
.state[data-status="在线"] { color:#128661 }
.state[data-status="异常"] { color:#d86d25 }
.btn,.search { padding:0 12px; height:34px; background:white; border:1px solid var(--edge); border-radius:8px }
.btn:hover,.search:focus-within { border-color:var(--ink) }
.btn.primary { background:var(--ink); color:white; border-color:var(--ink) }
.btn.primary:hover { filter:brightness(.94) }
.btn.danger { color:#ba424c }
.hint { padding:10px 14px; margin-bottom:16px; background:#f3f5ff; border-radius:8px }
.link,.hint button { color:var(--ink); font-weight:500 }
.link:hover,.hint button:hover { text-decoration:underline }
.meta { display:grid; grid-template-columns:1fr 1fr 1.35fr .8fr; padding:17px 0; background:#f7f9fc; border-radius:10px; font-size:12px; row-gap:16px }
.meta div { padding:0 18px; border-left:1px solid var(--edge) }
.meta div:first-child { border:none }
.meta strong { display:block; color:#24304a; margin-top:5px; font-weight:550; font-size:14px; overflow-wrap:anywhere }
nav { gap:26px; margin-top:14px; border-bottom:1px solid var(--edge); overflow:auto }
nav button { white-space:nowrap; font-size:14px; padding:15px 0 13px; border-bottom:2px solid transparent }
nav button:hover,nav [aria-pressed="true"] { color:var(--ink) }
nav [aria-pressed="true"] { font-weight:600; border-color:currentColor }
nav small { padding:1px 5px; border-radius:5px; background:#f1f3f8; font-size:11px }
.filters { padding:3px; gap:2px; background:#f3f5f9; border-radius:8px }
.filters button { padding:5px 12px; border-radius:6px; color:#596780 }
.filters [aria-pressed="true"] { color:var(--ink); background:white; box-shadow:0 1px 4px #21345a1a; font-weight:550 }
.search input { outline:none; width:150px; color:#18243e }
.point-table { border:1px solid var(--edge); border-radius:10px; overflow:auto }
table { border-collapse:collapse; width:100%; white-space:nowrap; text-align:left }
td,th { padding:11px 16px; font-weight:400 }
th { background:#f7f9fc; color:#5b6981; font-size:12px }
td { border-top:1px solid var(--edge) }
td:first-child { font-weight:500 }
td:last-child,th:last-child { text-align:right }
tr:hover td { background:#fafbff }
td small,.entry small { display:block; margin-top:3px; font-size:12px }
b { font-weight:600 }
.fields { padding:16px 0; font-size:12px }
code { background:#f3f5f9; padding:3px 7px; border-radius:5px }
.entry { padding:17px 0; border-bottom:1px solid var(--edge); gap:14px }
.entry div { flex:1; min-width:150px }
.entry svg { color:var(--ink) }
td.empty,.empty { text-align:center; padding:44px 0; color:var(--muted,#758198) }
@media (max-width:1050px) {
  .meta { grid-template-columns:repeat(2,1fr) }
  .meta div:nth-child(odd) { border:none }
  td,th { padding:10px }
}
@media (max-width:600px) {
  h1 { font-size:20px }
  nav { gap:18px }
  .symbol { display:none }
  .meta div { padding:0 10px }
}
</style>
