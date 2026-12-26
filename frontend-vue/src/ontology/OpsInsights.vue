<script setup>
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { logLimit } from './opsLog.js'
import { ALARMS, DEVICES, SITES, deviceStatus } from './energy.js'

const props = defineProps({ section: String, energy: Object })
const emit = defineEmits(['device', 'select'])
const siteId = ref(''), category = ref(''), search = ref('')
const states = ['待处理', '已确认', '已恢复']
const categories = ['任务运行', '任务管理', '告警工单', '设备操作', '系统']
const matches = text => text.toLowerCase().includes(search.value.trim().toLowerCase())
const statusOf = alarm => props.energy.alarmStatus[alarm.id] ?? alarm.status
const counts = alarms => states.map(state => alarms.filter(alarm => statusOf(alarm) === state).length)
const devices = computed(() => DEVICES.flatMap(device => {
  if (siteId.value && device.siteId !== siteId.value) return []
  const site = SITES.find(s => s.id === device.siteId)
  const alarms = ALARMS.filter(a => a.deviceCode === device.id)
  if (!matches([site.name, site.id, device.name, device.id, ...alarms.map(a => a.id + ' ' + a.name)].join(' '))) return []
  return [{ device, site, alarms, counts: counts(alarms), status: deviceStatus(props.energy, device) }]
}))
const sites = computed(() => SITES.flatMap(site => {
  const rows = devices.value.filter(row => row.site.id === site.id)
  const alarms = rows.flatMap(row => row.alarms)
  return rows.length ? [{ ...site, total: alarms.length, counts: counts(alarms) }] : []
}))
const max = computed(() => Math.max(1, ...sites.value.map(s => s.total)))
const alarms = computed(() => devices.value.flatMap(row => row.alarms))

function download() {
  const table = [
    ['站点编号', '站点名称', '设备编号', '设备名称', '设备状态', '告警总数', ...states, '告警明细'],
    ...devices.value.map(({ site, device, alarms, counts, status }) => [
      site.id, site.name, device.id, device.name, status, alarms.length, ...counts,
      alarms.map(a => [a.id, a.name, a.occurTime, statusOf(a)].join(' ')).join('；')
    ])
  ]
  const csv = table.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  link.download = '站点告警报表-' + (siteId.value || '全部站点') + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

const logs = computed(() => props.energy.logs.filter(entry => (!category.value || category.value === entry.kind)
  && matches([entry.time, entry.message, entry.kind].join(' '))))
</script>

<template>
  <section class="ops-insights">
    <div class="toolbar">
      <select v-if="section === 'reports'" v-model="siteId" aria-label="筛选站点">
        <option value="">全部站点</option>
        <option v-for="site in SITES" :key="site.id" :value="site.id">{{ site.name }}</option>
      </select>
      <select v-else v-model="category" aria-label="筛选日志类型">
        <option value="">全部类型</option>
        <option v-for="name in categories" :key="name">{{ name }}</option>
      </select>
      <label class="search">
        <Icon name="search" :size="15"/>
        <input v-model="search" type="search" :placeholder="section === 'reports' ? '搜索设备、站点或告警' : '搜索日志内容或时间'"
               :aria-label="section === 'reports' ? '搜索报表' : '搜索日志'">
      </label>
      <button v-if="section === 'reports'" class="download" :disabled="!devices.length" @click="download">
        <Icon name="download" :size="15"/>下载 CSV 报表
      </button>
      <span v-else class="info" aria-live="polite">共 {{ logs.length }} 条 · 保留最近 {{ logLimit }} 条</span>
    </div>

    <template v-if="section === 'reports'">
      <template v-if="devices.length">
        <div class="heading">
          <h3>站点告警统计 <small>{{ alarms.length }} 条</small></h3>
          <div class="legend"><span v-for="(count,i) in counts(alarms)" :key="i"><i :class="'c' + i"/>{{ states[i] }} {{ count }}</span></div>
        </div>
        <div v-for="site in sites" :key="site.id" class="station">
          <button :aria-label="'筛选' + site.name" @click="siteId = siteId === site.id ? '' : site.id">{{ site.name }}</button>
          <div class="bars" role="img" :aria-label="states.map((label,i) => label + site.counts[i] + ' 条').join('，')">
            <i v-for="(count,i) in site.counts" :key="i" :class="'c' + i" :style="{ width: count / max * 100 + '%' }" :title="states[i] + ' ' + count + ' 条'"/>
          </div>
          <b>{{ site.total }}</b>
        </div>
        <h3 class="details">设备明细 <small>{{ devices.length }} 台</small></h3>
        <div class="row labels"><span>设备名称</span><span>所属站点</span><span>设备状态</span><span>告警数</span><span>告警明细</span></div>
        <article v-for="{ device, site, status, alarms: items } in devices" :key="device.id" class="row">
          <button class="link" @click="emit('device', device.id)">{{ device.name }}<small v-if="!device.name.includes(device.id)">{{ device.id }}</small></button>
          <span class="location">{{ site.name }}</span>
          <span class="state" :data-status="status">{{ status }}</span>
          <span class="number">{{ items.length }}</span>
          <div class="events">
            <button v-for="alarm in items" :key="alarm.id" class="link" @click="emit('select', 'events', alarm.id)">
              {{ alarm.name }} · {{ statusOf(alarm) }}
            </button>
            <small v-if="!items.length">—</small>
          </div>
        </article>
      </template>
      <p v-else class="empty">没有符合条件的设备<button @click="search = ''; siteId = ''">清除筛选</button></p>
    </template>

    <template v-else>
      <div class="log labels"><span>时间</span><span>类型</span><span>操作内容</span></div>
      <article v-for="(log, i) in logs" :key="i" class="log">
        <time>{{ log.time || '—' }}</time>
        <span>{{ log.kind }}</span>
        <div>{{ log.message }}</div>
      </article>
      <p v-if="!logs.length" class="empty">暂无匹配日志<button v-if="search || category" @click="search = ''; category = ''">清除筛选</button></p>
    </template>
  </section>
</template>

<style scoped>
.ops-insights { container-type:inline-size; color:#263652; font-size:13px; line-height:1.55; font-variant-numeric:tabular-nums; padding:clamp(14px,2vw,24px); border:1px solid var(--line); background:white; border-radius:13px }
button { cursor:pointer; text-align:left }
.toolbar,.search,.download,.heading,.legend,.legend span,.bars,.state { display:flex; align-items:center; gap:8px }
.toolbar,.heading,.legend { flex-wrap:wrap; gap:12px }
.toolbar { margin-bottom:20px }
select,.search,.download { font:inherit; border-radius:8px; padding:0 11px; height:34px; border:1px solid var(--line); color:#42506a; background:white; max-width:100% }
select { cursor:pointer }
.search { flex:1; min-width:170px; max-width:268px; color:var(--muted) }
.search input { flex:1; min-width:0; width:0; outline:none; color:#18243e }
.search:focus-within { border-color:var(--accent) }
.download,.info { margin-left:auto }
.download { background:var(--accent); color:white; border-color:transparent }
.download:hover { filter:brightness(.94) }
.download:disabled { opacity:.5; cursor:default }
.info,.labels,.legend,small,time,.location { font-size:12px; color:var(--muted) }
.heading { justify-content:space-between; margin-bottom:14px }
h3 { margin:0; color:#18243e; font-size:15px; font-weight:600 }
h3 small { margin-left:5px; font-weight:400 }
.legend span { gap:5px }
.legend i,.state::before { width:7px; height:7px; border-radius:50% }
.c0 { background:#ee8246 }
.c1 { background:var(--accent) }
.c2 { background:#2bad8a }
.station { display:grid; align-items:center; grid-template-columns:155px 1fr 22px; gap:14px; margin:12px 0 }
.station b { text-align:right }
.bars { height:10px; background:#f1f3fa; gap:0; border-radius:4px; overflow:hidden }
.bars i { height:100% }
.details { margin:26px 0 12px }
.row,.log { display:grid; gap:14px; align-items:center; padding:14px 12px; overflow-wrap:anywhere }
.row { grid-template-columns:1.2fr 1.15fr 78px 60px 1.6fr }
.log { grid-template-columns:86px 85px 1fr }
.labels { background:#f6f8fc; border-radius:7px; padding-block:10px }
article + article { border-top:1px solid var(--line) }
.link,.empty button,.station button:hover { color:var(--accent) }
.link:hover,.empty button:hover { text-decoration:underline }
.link small { display:block }
.state { gap:5px }
.state::before { content:''; background:#24a87f }
.state[data-status="异常"]::before { background:var(--danger,#e06647) }
.state[data-status="离线"]::before { background:#aab3c6 }
.empty { text-align:center; color:var(--muted); margin:46px 0 }
.empty button { margin-left:10px }
@container (max-width:690px) {
  .row.labels,.log.labels { display:none }
  article.row { grid-template-columns:minmax(0,1fr) auto; padding:14px 0; gap:4px 10px }
  .state { grid-column:2; grid-row:1; justify-self:end }
  .number { justify-self:end; color:var(--muted); font-size:12px }
  .number::before { content:'告警 ' }
  .events { grid-column:1/-1 }
  .events:has(>small) { display:none }
  article.log { grid-template-columns:auto 1fr; gap:5px 16px; padding:14px 0 }
  article.log > div { grid-column:1/-1 }
  .toolbar { gap:8px }
}
@container (max-width:480px) {
  .station { grid-template-columns:minmax(0,1fr) auto; gap:4px 10px }
  .bars { grid-row:2; grid-column:1/-1 }
  .search,select { flex:1 1 100%; max-width:none; width:100%; min-width:0 }
  .info,.download { margin-left:0 }
}
</style>
