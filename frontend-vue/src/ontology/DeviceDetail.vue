<script setup>
import { computed, nextTick, ref } from 'vue'
import { log } from './opsLog.js'
import Icon from './Icon.vue'
import DeviceVisual from './DeviceVisual.vue'
import SignalMonitor from './SignalMonitor.vue'
import {
  DEVICES, PROJECTS, SITES, ALARMS, WORK_ORDERS, DEVICE_COMMANDS,
  deviceStatus, basicInfo, signalRows, answerQuestion
} from './energy.js'

const props = defineProps({ energy: Object, deviceId: String, session: Object })
const emit = defineEmits(['ops'])
const device = computed(() => DEVICES.find(d => d.id === props.deviceId) || DEVICES[0])
const site = computed(() => SITES.find(s => s.id === device.value.siteId))
const project = computed(() => PROJECTS.find(p => p.id === site.value.projectId))
const status = computed(() => deviceStatus(props.energy, device.value))
const ready = computed(() => props.energy.onboarded.has(device.value.id))
const connected = computed(() => ready.value && device.value.online)
const signals = computed(() => signalRows(props.energy, device.value.id))
const anomalies = computed(() => signals.value.filter(row => row.abnormal))
const info = computed(() => basicInfo(props.energy, device.value))
const events = computed(() => ALARMS.filter(a => a.deviceCode === device.value.id))
const commands = computed(() => DEVICE_COMMANDS[device.value.type] || [])
const tab = ref('信号量'), query = ref(''), note = ref('')
const sidebar = ref(null)
const panel = ref(connected.value ? 'monitor' : '')
const tabs = computed(() => [
  ['信号量', signals.value.length], ['基础信息'], ['命令', commands.value.length],
  ['事件', events.value.length], ['驱动日志']
])
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return signals.value.filter(row => [row.name, row.key, row.type, row.unit, '遥测']
    .some(value => value.toLowerCase().includes(q)))
})

const updated = computed(() => new Date(props.energy.monitoring[device.value.id].time)
  .toLocaleTimeString('zh-CN', { hour12:false }))

function chat(draft) {
  if (draft) props.session.draft = draft
  panel.value = 'chat'
  nextTick(() => sidebar.value.focusChat())
}
function run(command) {
  const id = device.value.id
  note.value = answerQuestion(props.energy, `执行 ${id} 命令 ${command.name}`, id).text
}
function simulate(message) {
  note.value = `${device.value.id} · ${message}`
  log(props.energy,note.value)
}
function exportSample() {
  const sample = {
    ...device.value, attributes: props.energy.extraAttrs[device.value.type] || [], basicInfo: info.value,
    metrics: connected.value ? props.energy.metrics[device.value.id] : null,
    signals: signals.value.map(({key,name,type,value,unit,range,abnormal}) => ({key,name,type,value,unit,range,abnormal}))
  }
  const link = document.createElement('a')
  link.download = device.value.id + '.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
</script>

<template>
  <div class="device-detail" :class="{ monitoring:panel }">
    <div class="path">
      <Icon name="folder" :size="15"/>{{ project.name }}<Icon name="chevronRight" :size="13"/>
      {{ site.name }}<Icon name="chevronRight" :size="13"/>{{ device.id }}
    </div>
    <section class="overview" aria-label="设备概览">
      <DeviceVisual :device="device" :status="status" :connected="connected"/>
      <div class="summary">
        <header>
          <div class="title">
            <h1>{{ device.name }}</h1>
            <span class="state" :data-status="status">{{ status }}</span>
            <span class="muted">{{ ready ? '已接入' : '待接入' }}</span>
          </div>
          <div class="actions">
            <button class="btn" @click="emit('ops', device.id)"><Icon name="ops" :size="15"/>查看运维</button>
            <button class="btn primary" @click="chat()"><Icon name="chat" :size="15"/>会话询问</button>
          </div>
        </header>
        <div class="meta">
          <div>设备类型<strong>{{ device.typeName }}</strong></div>
          <div>协议驱动<strong>{{ device.protocol }}</strong></div>
          <div>通信地址<strong>{{ device.connection.host }}:{{ device.connection.port }}</strong></div>
          <div>从站地址<strong>{{ device.connection.addr }}</strong></div>
        </div>
        <div v-if="!device.online" class="hint">设备离线，暂无实时信号量读数。</div>
        <div v-else-if="!ready" class="hint">
          设备尚未接入，信号量未上报。
          <button @click="chat('接入 ' + device.id)">去会话接入 <Icon name="arrowRight" :size="14"/></button>
        </div>
        <div v-for="row in anomalies" :key="row.key" class="anomaly">
          <div class="alarm-type">
            <Icon name="warning" :size="21"/>
            <div>异常信号量<strong>{{ row.name }}{{ row.high ? '偏高' : '偏低' }}</strong></div>
          </div>
          <div>当前值（模拟）<strong class="reading">{{ row.display }}</strong></div>
          <div>正常范围<strong>{{ row.range }}</strong></div>
          <div>{{ row.high ? '超出上限' : '低于下限' }}<strong>{{ row.difference }} {{ row.unit }}</strong></div>
        </div>
      </div>
    </section>
    <nav aria-label="设备详情">
      <button v-for="[name, count] in tabs" :key="name" :aria-pressed="tab === name" @click="tab = name; note = ''">
        {{ name }}<small v-if="count != null">{{ count }}</small>
      </button>
    </nav>

    <div v-if="tab === '信号量'" class="tools">
      <label class="search"><Icon name="search" :size="16"/><input v-model="query" type="search" placeholder="搜索信号量名称、编码或类型" aria-label="搜索信号量名称、编码或类型"></label>
      <div v-if="connected" class="actions">
        <span class="sync"><Icon name="activity" :size="16"/>模拟数据 · 每 2 秒刷新</span>
        <button v-if="!panel" class="btn view-trend" @click="panel = 'monitor'"><Icon name="chart" :size="16"/>打开信号监测</button>
      </div>
    </div>
    <SignalMonitor ref="sidebar" v-show="panel" :active="panel" :session="session" :connected="connected"
                   :device="device" :energy="energy" :signals="signals" @select="panel=$event" @close="panel=''"/>
    <template v-if="tab === '信号量'">
      <div class="signal-table">
        <table aria-label="设备信号量">
          <thead><tr><th>信号量名称</th><th>信号类型</th><th>当前值</th><th>单位</th><th>正常范围</th><th>通信质量</th><th>更新时间</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="row in filtered" :key="row.key" :data-abnormal="row.abnormal">
              <td>{{ row.name }}<span v-if="row.abnormal" class="direction">{{ row.high ? '偏高' : '偏低' }}</span><small>{{ row.key }}</small></td>
              <td class="muted">遥测 · {{ row.type }}</td>
              <td><b v-if="row.value !== null">{{ row.value }}</b><span v-else class="muted">未上报</span></td>
              <td>{{ row.unit }}</td>
              <td>{{ row.range || '—' }}</td>
              <td>
                <span v-if="row.value !== null" class="state" data-status="在线">良好</span>
                <span v-else class="muted">{{ device.online ? '—' : '离线' }}</span>
              </td>
              <td class="muted">{{ row.value !== null ? updated : '—' }}</td>
              <td>
                <button v-if="row.value !== null" class="link" @click="chat('读取 ' + device.id + ' ' + row.name)">会话读取</button>
                <span v-else class="muted">—</span>
              </td>
            </tr>
            <tr v-if="!filtered.length"><td colspan="8" class="empty">没有匹配的信号量</td></tr>
          </tbody>
        </table>
      </div>
    </template>

    <template v-else-if="tab === '基础信息'">
      <dl class="basic-info">
        <div v-for="(value, name) in info" :key="name">
          <dt>{{ name }}</dt><dd>{{ value }}</dd>
        </div>
      </dl>
      <button class="link" @click="chat('查看 ' + device.id + ' 的基础信息')">在会话中查看基础信息</button>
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
          <b>{{ event.name }}</b> · 触发时{{ event.variable }} {{ event.value }}
          <small>{{ event.id }} · {{ event.occurTime }} · {{ event.severity }} · 工单 {{ energy.links[device.id] || WORK_ORDERS.find(o => o.alarmId === event.id)?.id || '暂无' }}</small>
        </div>
        <span>{{ energy.alarmStatus[event.id] }}</span>
        <button class="link" @click="chat('查看 ' + device.id + ' 事件')">会话查看</button>
      </div>
      <p v-if="!events.length" class="empty">该设备暂无事件</p>
    </template>

    <template v-else>
      <p class="muted">全部设备的最近操作</p>
      <div v-for="(entry, index) in energy.logs" :key="index" class="entry"><Icon name="activity" :size="16"/>{{ entry.time }} · {{ entry.message }}</div>
      <p v-if="!energy.logs.length" class="empty">暂无驱动日志</p>
    </template>
  </div>
</template>

<style scoped>
.device-detail { position:relative; min-height:100%; container-type:inline-size; padding:clamp(18px,2.5vw,36px); font-size:13px; color:#18243e; font-variant-numeric:tabular-nums; --edge:var(--line,#e6eaf2); --ink:var(--accent,#5455e7) }
@container device-view (min-width:930px) {
  .device-detail.monitoring {
    --monitor-width:clamp(312px,24vw,396px); --gap:clamp(16px,2.1cqw,32px);
    padding:var(--gap) calc(var(--monitor-width) + var(--gap)) var(--gap) var(--gap)
  }
}
button { cursor:pointer }
.view-trend { color:var(--accent) }
.path,.muted,small,.meta,.search { color:var(--muted,#758198) }
.path,header,.title,.actions,.btn,.hint,.hint button,nav,nav button,.tools,.search,.entry,.state { display:flex; align-items:center; gap:8px }
.path,header,.title,.tools,.hint,.actions,.entry { flex-wrap:wrap }
.path { font-size:12px }
.overview { display:grid; grid-template-columns:23% minmax(0,1fr); gap:24px; margin:17px 0 8px; padding:16px; background:white; border:1px solid var(--edge); border-radius:16px; box-shadow:0 3px 10px #19316004 }
.summary { display:grid; gap:18px; align-content:space-between; padding:4px 6px 4px 0 }
.summary:not(:has(.anomaly,.hint)) { align-content:center; gap:30px }
header,.tools { justify-content:space-between; gap:12px }
.tools { margin:18px 0 }
header .state { font-weight:600; font-size:12px; padding:3px 9px; border-radius:6px; background:#f0f3f8 }
header .state[data-status="在线"] { background:#e3f9f1 }
header .state[data-status="异常"] { color:var(--danger); background:#ffe7e9 }
.anomaly { display:grid; align-items:center; grid-template-columns:1.25fr 1fr 1.25fr 1fr; padding:11px 0; color:#83535c; background:#fff5f5; border:1px solid #ffd5d9; border-radius:10px; font-size:12px }
.anomaly > div { padding:0 clamp(8px,1.6cqw,24px) }
.anomaly > div + div { border-left:1px solid #f6d9dd }
.anomaly strong { display:block; font-weight:600; font-size:15px; line-height:23px; margin-top:2px; color:#392e3a; white-space:nowrap }
.anomaly .reading { font-size:19px; color:var(--danger) }
.alarm-type { display:flex; align-items:center; gap:10px }
.alarm-type svg,.alarm-type strong,.anomaly > div:last-child strong { color:var(--danger) }
h1 { font-size:23px; line-height:1.35; margin:0 2px 0 0; font-weight:650; letter-spacing:-.4px }
.state { display:inline-flex; gap:5px; color:#7a859a }
.state::before { content:''; width:6px; height:6px; background:currentColor; border-radius:50% }
.state[data-status="在线"] { color:#128661 }
.btn,.search { padding:0 12px; height:34px; background:white; border:1px solid var(--edge); border-radius:8px }
.btn:hover,.search:focus-within { border-color:var(--ink) }
.btn.primary { background:var(--ink); color:white; border-color:var(--ink) }
.btn.primary:hover { filter:brightness(.94) }
.btn.danger { color:#ba424c }
.hint { padding:10px 14px; background:#f3f5ff; border-radius:8px }
.link,.hint button { color:var(--ink); font-weight:500 }
.link:hover,.hint button:hover { text-decoration:underline }
.meta { display:grid; grid-template-columns:1fr 1.15fr 1.5fr .8fr; font-size:12px; row-gap:12px }
.meta div + div { padding-left:2cqw; border-left:1px solid var(--edge) }
.meta strong { display:block; color:#24304a; margin-top:5px; font-weight:550; font-size:14px; overflow-wrap:anywhere }
nav { gap:26px; margin-top:14px; border-bottom:1px solid var(--edge); overflow:auto }
nav button { white-space:nowrap; font-size:14px; padding:15px 0 13px; border-bottom:2px solid transparent }
nav button:hover,nav [aria-pressed="true"] { color:var(--ink) }
nav [aria-pressed="true"] { font-weight:600; border-color:currentColor }
nav small { padding:1px 5px; border-radius:5px; background:#f1f3f8; font-size:11px }
.sync { display:flex; align-items:center; gap:6px; color:var(--muted); font-size:12px }
.sync svg { color:#129972 }
.search input { outline:none; width:192px; color:#18243e }
.signal-table { border:1px solid var(--edge); border-radius:10px; background:white; overflow:auto }
table { border-collapse:collapse; width:100%; white-space:nowrap; text-align:left }
td,th { padding:11px 16px; font-weight:400 }
th { background:#f7f9fc; color:#5b6981; font-size:12px }
td { border-top:1px solid var(--edge) }
td:first-child { font-weight:500 }
td:last-child,th:last-child { text-align:right }
tr:hover td { background:#fafbff }
tr[data-abnormal="true"] td { background:#fff6f6 }
tr[data-abnormal="true"] :is(td:first-child,td:nth-child(3),td:nth-child(4)) { color:var(--danger) }
.direction { display:inline-block; padding:0 5px; margin-left:7px; background:#ffe4e7; font-size:11px; border-radius:4px }
td b { font-size:15px }
td small,.entry small { display:block; margin-top:3px; font-size:12px }
b { font-weight:600 }
.basic-info { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:1px; border:1px solid var(--edge); border-radius:10px; margin:20px 0; overflow:hidden; background:white }
.basic-info div { padding:16px 18px; box-shadow:0 0 0 1px var(--edge); overflow-wrap:anywhere }
.basic-info dt { font-size:12px; color:var(--muted) }
.basic-info dd { margin:6px 0 0; font-size:14px; font-weight:550 }
.entry { padding:17px 0; border-bottom:1px solid var(--edge); gap:14px }
.entry div { flex:1; min-width:150px }
.entry svg { color:var(--ink) }
td.empty,.empty { text-align:center; padding:44px 0; color:var(--muted,#758198) }
@container (max-width:920px) {
  .overview { grid-template-columns:21% minmax(0,1fr); gap:16px; padding:12px }
  .summary { padding-right:0 }
  h1 { font-size:20px }
  .btn { padding:0 8px; gap:5px }
  td,th { padding:10px 8px }
  .alarm-type { gap:5px }
  .anomaly strong { font-size:14px }
  .anomaly .reading { font-size:17px }
}
@container (max-width:780px) {
  .overview { grid-template-columns:170px 1fr }
  .summary { display:contents }
  .overview :deep(.device-visual) { grid-row:span 2; min-height:140px }
  .anomaly,.hint { grid-column:1/-1 }
  .meta { grid-template-columns:repeat(2,1fr) }
  .meta div:nth-child(odd) { padding-left:0; border:none }
  .meta strong { margin-top:2px; font-size:13px }
  .title { gap:6px }
  .signal-table th:first-child,.signal-table td:first-child { position:sticky; left:0; background:white }
  .signal-table tr[data-abnormal="true"] td:first-child { background:#fff6f6 }
  .signal-table td.empty { position:static }
}
@container (min-width:556px) and (max-width:690px) {
  .signal-table th,.signal-table td { padding:10px 6px; font-size:12px }
  td b { font-size:14px }
  .direction { margin-left:4px; padding:0 3px }
}
@container (max-width:555px) {
  .overview { grid-template-columns:32% 1fr; gap:14px 10px }
  .overview :deep(.device-visual) { grid-row:auto; min-height:118px }
  header { gap:8px }
  h1 { width:100%; font-size:17px }
  .actions { gap:6px }
  .actions .btn { padding:0 7px; font-size:12px; height:30px }
  .actions .btn svg { display:none }
  .meta { grid-column:1/-1; grid-template-columns:1.25fr 1fr }
  .anomaly { grid-template-columns:1.1fr 1fr; row-gap:12px }
  .anomaly > div { padding:0 10px }
  .anomaly > div:nth-child(odd) { border:none }
  .alarm-type svg { display:none }
  nav { gap:16px; margin-top:4px }
  .sync { font-size:11px }
  .tools { margin:12px 0; gap:8px }
  .basic-info { grid-template-columns:repeat(2, minmax(0,1fr)) }
  .basic-info div { padding:12px 10px }
}
</style>
