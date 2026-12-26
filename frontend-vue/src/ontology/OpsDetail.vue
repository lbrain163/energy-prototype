<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import Icon from './Icon.vue'
import Chat from './Chat.vue'
import OpsRecord from './OpsRecord.vue'
import OpsTasks from './OpsTasks.vue'
import OpsInsights from './OpsInsights.vue'
import { ALARMS, WORK_ORDERS, DEVICES, SITES, tick } from './energy.js'

const props = defineProps({ energy: Object, selection: Object, getSession: Function })
const section = computed(() => props.selection.section)
const query = computed(() => props.selection.query)
const emit = defineEmits(['select', 'update:query', 'device'])
const titles = { reports:'数据报表', logs:'日志中心' }
const tabs = { events:'事件中心', orders:'运维工单', rules:'告警规则', links:'联动动作', tasks:'定时任务' }
const filters = { events:['全部','待处理','已确认','已恢复'], orders:['全部','待处理','处理中','已完成'] }
const levels = [...new Set(ALARMS.map(a => a.severity))]
const status = ref('全部')
const level = ref('')
const expanded = ref('')
const drawer = shallowRef(null)
const chat = ref(null)
const main = ref(null)
const counts = computed(() => ({
  events:ALARMS.length, orders:WORK_ORDERS.length, rules:Object.keys(props.energy.rules).length,
  links:Object.keys(props.energy.links).length, tasks:props.energy.tasks.length
}))
const cards = computed(() => {
  const states = Object.values(props.energy.alarmStatus)
  const pending = states.filter(s => s === '待处理').length
  return [
    ['events','告警总数','bell','#e44556', counts.value.events, '已恢复 ' + states.filter(s => s === '已恢复').length + ' 条'],
    ['pending','待处理','clock','#e48a17', pending, pending ? '等待确认' : '暂无待确认告警'],
    ['rules','告警规则','rules','#8159ec', counts.value.rules, '设备越限规则'],
    ['links','联动动作','bolt','#0aa77f', counts.value.links, '告警关联工单'],
    ['tasks','定时任务','orders','#447ce8', counts.value.tasks, '已启用 ' + props.energy.tasks.filter(t => t.enabled).length + ' 个']
  ]
})
const byId = (list, id) => list.find(item => item.id === id)
const rows = computed(() => {
  const { section } = props.selection
  const { energy } = props
  function row(deviceId, alarm, order = WORK_ORDERS.find(o => o.alarmId === alarm?.id)) {
    const device = byId(DEVICES, deviceId)
    const site = byId(SITES, device.siteId)
    const rule = energy.rules[deviceId]
    const title = { events:alarm?.name, orders:order?.name, rules:rule, links:order?.name }[section]
    const state = section === 'events' ? energy.alarmStatus[alarm.id] : order && energy.orderStatus[order.id]
    const text = [deviceId, device.name, site.name, alarm?.id, alarm?.name, alarm?.variable,
      alarm?.severity, order?.id, order?.name, order?.assignee, state, title].join(' ').toLowerCase()
    return { device, site, alarm, order, rule, state, text, title, key:alarm?.id || deviceId }
  }
  if (section === 'events') return ALARMS.map(a => row(a.deviceCode, a))
  if (section === 'orders') return WORK_ORDERS.map(o => {
    const alarm = byId(ALARMS,o.alarmId)
    return row(alarm.deviceCode, alarm, o)
  })
  if (section === 'rules') return Object.keys(energy.rules).map(id => row(id, ALARMS.find(a => a.deviceCode === id)))
  if (section === 'links') return Object.entries(energy.links).map(([id, orderId]) => {
    const order = byId(WORK_ORDERS,orderId)
    return row(id, byId(ALARMS,order.alarmId), order)
  })
  return []
})
const matches = computed(() => rows.value.filter(row => row.text.includes(query.value.trim().toLowerCase())
  && (!level.value || row.alarm?.severity === level.value)))
const filtered = computed(() => matches.value.filter(row => status.value === '全部' || row.state === status.value))
const count = key => matches.value.filter(row => key === '全部' || row.state === key).length
function reset() {
  status.value = '全部'
  level.value = ''
  expanded.value = ''
  drawer.value = null
}
// 从侧栏、搜索或通知重新定位时，即使目标页签没变，也需要移除旧筛选。
watch(() => props.selection, () => {
  reset()
  main.value.scrollTop = 0
})
async function jump(key, query = '') {
  emit('select', key === 'pending' ? 'events' : key, query)
  await nextTick()
  if (key === 'pending') status.value = '待处理'
}
function ask(row, command) {
  const { device, alarm, order, key } = row
  const question = alarm ? '请排查 ' + device.id + ' 的告警 ' + alarm.id
    + (order ? '，结合工单 ' + order.id : '') + '，给出处置建议。' : '查看 ' + device.id + ' 告警规则'
  const session = props.getSession(key, device.id, question)
  if (command) session.draft = command
  drawer.value = { device, alarm, order, key, session }
  nextTick(() => chat.value?.focus())
}
const refreshed = ref('')
function refresh() {
  tick(props.energy)
  refreshed.value = new Date().toLocaleTimeString('zh-CN',{hour12:false})
}
</script>

<template>
  <section class="ops-detail">
    <div class="ops-main" ref="main">
      <header class="ops-head">
        <h2>{{ titles[section] || '告警与任务' }}</h2>
        <span aria-live="polite">模拟数据{{ refreshed ? ' · ' + refreshed + ' 已刷新' : '' }}</span>
        <button @click="refresh"><Icon name="refresh" :size="15"/>刷新</button>
      </header>
      <OpsInsights v-if="titles[section]" :key="section" :section="section" :energy="energy"
        @device="emit('device',$event)" @select="jump"/>
      <template v-else>
        <div class="ops-kpis">
          <button v-for="[key,label,icon,color,n,note] in cards" :key="key"
            :style="{'--tone':color}" @click="jump(key)">
            <span><Icon :name="icon" :size="21"/></span>
            <div><b>{{ n }}</b><strong>{{ label }}</strong><small>{{ note }}</small></div>
          </button>
        </div>
        <div class="ops-list">
          <nav class="ops-tabs" aria-label="告警与任务">
            <button v-for="(label,key) in tabs" :key="key" :aria-current="section === key ? 'page' : undefined" @click="jump(key)">
              {{ label }}<small>{{ counts[key] }}</small>
            </button>
          </nav>
          <div v-if="section === 'tasks'" class="task-body"><OpsTasks :energy="energy"/></div>
          <template v-else>
            <div class="tools">
              <div v-if="filters[section]" class="filters" role="group" aria-label="按状态筛选">
                <button v-for="key in filters[section]" :key="key" :aria-pressed="status === key" @click="status = key">
                  {{ key }}<small>{{ count(key) }}</small>
                </button>
              </div>
              <strong v-else>{{ tabs[section] }}</strong>
              <div class="find">
                <select v-if="section === 'events'" v-model="level" aria-label="告警级别">
                  <option value="">全部级别</option>
                  <option v-for="key in levels" :key="key">{{ key }}</option>
                </select>
                <label class="search">
                  <Icon name="search" :size="16" />
                  <input :value="query" :placeholder="section === 'orders' ? '搜索工单、设备或负责人' : '搜索站点、设备或编号'"
                    aria-label="搜索运维记录" @input="emit('update:query', $event.target.value)" @keydown.esc="emit('update:query', '')">
                  <button v-if="query" aria-label="清空搜索" @click="emit('update:query', '')"><Icon name="close" :size="15"/></button>
                </label>
              </div>
            </div>
            <OpsRecord v-for="row in filtered" :key="section + row.key" :row="row" :section="section"
              :energy="energy" :selected="drawer?.key === row.key" v-model:expanded="expanded"
              @ask="ask(row, $event)" @select="jump" @device="emit('device',row.device.id)" />
            <div v-if="!filtered.length" class="empty">
              <Icon name="search" :size="22" />{{ rows.length ? '没有符合条件的记录' : '暂无' + tabs[section] }}
              <button v-if="query || status !== '全部' || level" @click="jump(section)">清除筛选</button>
            </div>
          </template>
        </div>
      </template>
    </div>
    <template v-if="drawer">
      <div class="shade" @click="drawer=null"></div>
      <aside class="ops-chat" aria-label="会话处置" @keydown.esc="drawer=null">
        <div class="drawer-title">
          <strong><Icon name="chat" :size="19"/>会话处置</strong>
          <button aria-label="关闭会话处置" @click="drawer=null"><Icon name="close" :size="20"/></button>
          <p v-if="drawer.alarm">{{ drawer.alarm.name }} · {{ drawer.key }}{{ drawer.order ? ' · '+drawer.order.id : '' }}</p>
        </div>
        <Chat ref="chat" :key="drawer.key" :session="drawer.session" :energy="energy"
          :device="drawer.device" :alarm="drawer.alarm" />
      </aside>
    </template>
  </section>
</template>

<style scoped>
.ops-detail { height:100%; display:grid; grid-template-columns:minmax(0,1fr) auto; grid-template-rows:minmax(0,1fr); position:relative; container:ops-screen / inline-size; font-size:14px; color:var(--ink) }
.ops-main { min-width:0; overflow:auto; padding:20px clamp(14px,2vw,32px) 34px; container:ops-main / inline-size; --edge:20px }
.ops-head,.ops-head button,.ops-head span,.tools,.find,.filters,.search,.search button,.ops-tabs,.drawer-title,.drawer-title strong,.drawer-title button { display:flex; align-items:center }
.ops-head { gap:15px; margin-bottom:17px }
.ops-head h2 { font-size:21px; margin:0 auto 0 0 }
.ops-head span { gap:6px; font-size:12px; color:#71809b }
.ops-head span::before { content:''; width:6px; height:6px; background:#14ae87; border-radius:50% }
.ops-head button,.find select,.search { background:white; border:1px solid #dfe4ef; border-radius:8px; gap:7px; height:34px; padding:0 11px; color:#485a79; font-size:13px }
.ops-head button:hover,.find select:hover,.search:focus-within { color:var(--accent); border-color:#aeb6fa }
.ops-kpis { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:14px; margin-bottom:18px }
.ops-kpis button { display:flex; align-items:center; justify-content:center; gap:14px; text-align:left; position:relative; padding:14px 7px 13px; background:linear-gradient(115deg,color-mix(in srgb,var(--tone) 5%,white),#fff 80%); border-radius:12px; border:1px solid var(--line); overflow:hidden; transition:box-shadow .15s,border-color .15s }
.ops-kpis button::before { content:''; position:absolute; inset:0 0 auto; height:3px; background:var(--tone) }
.ops-kpis button:hover { border-color:var(--tone); box-shadow:0 4px 14px #2c3d6710 }
.ops-kpis span { flex:none; display:grid; place-items:center; width:40px; height:40px; border-radius:12px; background:color-mix(in srgb,var(--tone) 11%,white); color:var(--tone) }
.ops-kpis b,.ops-kpis strong,.ops-kpis small { display:block }
.ops-kpis b { font:700 27px/1.08 system-ui }
.ops-kpis strong { font-size:13px; margin:3px 0; font-weight:600 }
.ops-kpis small { font-size:12px; color:#74809b }
.ops-list { background:white; border:1px solid var(--line); border-radius:14px; overflow:clip }
.ops-tabs { background:#fafbfe; border-bottom:1px solid var(--line) }
.ops-tabs button { flex:1; height:50px; color:#576782; font-weight:550; white-space:nowrap; position:relative }
.ops-tabs button + button::before { content:''; position:absolute; left:0; top:18px; height:14px; width:1px; background:#e6e9f1 }
.ops-tabs small,.filters small { display:inline-block; font-variant-numeric:tabular-nums; margin-left:6px; font-size:11px }
.ops-tabs small { border-radius:6px; padding:1px 6px; background:#edf0f7 }
.ops-tabs button:hover,.ops-tabs button[aria-current] { color:var(--accent); background:#f0f1ff }
.ops-tabs [aria-current]::after { content:''; position:absolute; bottom:-1px; height:3px; inset-inline:15%; border-radius:3px 3px 0 0; background:currentColor }
.ops-tabs [aria-current] small { background:#e1e3ff }
.tools { padding:14px var(--edge); gap:10px; justify-content:space-between; flex-wrap:wrap }
.filters { border-radius:9px; padding:3px; background:#f4f6fb }
.filters button { color:#62728e; border-radius:6px; padding:6px 12px; font-size:13px; white-space:nowrap }
.filters button:hover,.filters [aria-pressed=true] { color:var(--accent); background:white; box-shadow:0 2px 6px #34446916 }
.find { gap:10px; min-width:0 }
.find select { cursor:pointer }
.search { width:210px; color:var(--muted) }
.search input { min-width:0; width:100%; color:var(--ink); outline:none }
.task-body { padding:var(--edge) }
.empty { display:grid; justify-items:center; gap:10px; padding:65px 15px; color:var(--muted) }
.empty button { color:var(--accent) }
.ops-chat { display:flex; flex-direction:column; min-height:0; width:clamp(340px,26vw,410px); max-width:100%; border-left:1px solid var(--line); background:#f7f8ff }
.drawer-title { padding:14px 16px; flex-wrap:wrap; gap:6px; border-bottom:1px solid var(--line); background:white }
.drawer-title strong { gap:8px; font-size:16px }
.drawer-title strong svg { color:var(--accent) }
.drawer-title button { margin-left:auto; color:#657491; padding:4px; border-radius:6px }
.drawer-title button:hover { color:var(--accent); background:var(--wash) }
.drawer-title p { width:100%; font-size:12px; margin:0; color:#61708b }
.ops-chat :deep(.chat-screen) { min-height:0; flex:1 }
.shade { display:none }
@container ops-screen (max-width:945px) {
  .ops-chat,.shade { position:absolute; inset:0 0 0 auto; z-index:4 }
  .shade { display:block; left:0; background:#18244233 }
  .ops-chat { width:min(400px,100%); box-shadow:-8px 0 30px #17254812 }
}
@container ops-main (max-width:840px) {
  .ops-kpis { gap:8px }
  .ops-kpis button { gap:8px }
  .ops-kpis span { width:32px; height:32px; border-radius:9px }
  .ops-list { --edge:14px }
  .filters button { padding-inline:9px }
}
@container ops-main (max-width:695px) {
  .ops-kpis span,.ops-kpis small { display:none }
  .ops-kpis button { text-align:center; padding:11px 2px 6px }
  .ops-kpis b { font-size:22px }
  .ops-tabs button { font-size:13px }
  .find { flex:1 1 100% }
  .search { flex:1; min-width:0 }
}
@container ops-main (max-width:520px) {
  .ops-head { gap:7px; flex-wrap:wrap; margin-bottom:12px }
  .ops-head h2 { font-size:18px }
  .ops-kpis { gap:4px; margin-bottom:12px }
  .ops-kpis strong { font-size:12px }
  .ops-list { --edge:10px }
  .ops-tabs small,.filters small { display:none }
  .ops-tabs button { font-size:12px; height:43px }
  .tools { padding-block:10px }
  .filters { width:100% }
  .filters button { flex:1; padding-inline:4px }
}
</style>
