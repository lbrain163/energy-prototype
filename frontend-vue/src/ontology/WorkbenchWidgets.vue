<script setup>
import { computed, ref, useId } from 'vue'
import { ALARMS, WORK_ORDERS, DEVICES, alarmReading } from './energy.js'
import { projectList, projectSnapshot } from './projects.js'
import Icon from './Icon.vue'

const props = defineProps({energy:Object, item:Object})
const emit = defineEmits(['project','device','ops'])
const show = index => props.item.modules.includes(index)
const period = ref('day')
const periods = {day:'今日', month:'本月', year:'本年'}
const name = computed(() => periods[period.value])
const kind = computed(() => props.item.kind)
const area = computed(() => props.item.scope)
const projects = computed(() => projectList.filter(p=>area.value.includes(p.id)))
const project = computed(() => projects.value[0])
const snapshot = computed(() => projectSnapshot(project.value,period.value))
const solar = computed(() => kind.value === 'solar')
const generated = computed(() => snapshot.value.series[1])
const total = points => points.reduce((a,b)=>a+b,0)
const fmt = n => n.toLocaleString('zh-CN')
const share = (n, d) => (100*n/d).toFixed(1)+'%'
const ratio = computed(() => share(total(generated.value.values),total(snapshot.value.series[0].values)))
const ranked = computed(() => projects.value.map(p => ({
  ...p, usage:total(projectSnapshot(p, period.value).series[0].values)
})).sort((a,b)=>b.usage-a.usage))
const alarms = computed(() => ALARMS.filter(a => area.value.includes('all') ||
  area.value.includes(DEVICES.find(d=>d.id===a.deviceCode)?.siteId)))
const orders = computed(() => WORK_ORDERS.filter(o => alarms.value.some(a=>a.id===o.alarmId)))
const metrics = computed(() => {
  if (kind.value === 'project') return snapshot.value.metrics
  if (solar.value) {
    const peak = Math.max(...generated.value.values)
    return [
      snapshot.value.metrics[1],
      {label:'当前光伏功率',value:project.value.nodes.find(n=>n.id==='solar').value,note:'并网运行'},
      {label:'单' + ({day:'小时',month:'日',year:'月'})[period.value] + '最大发电量',value:fmt(peak),unit:'kWh',note:snapshot.value.labels[generated.value.values.indexOf(peak)]},
      {label:'用电覆盖率',value:ratio.value,note:'光伏发电占比'}
    ]
  }
  if (kind.value === 'panorama') {
    const hours = period.value==='day' && area.value.includes('wuhan') ? '武汉基地计至 18:00' : ''
    const count = total(projects.value.map(p=>p.total))
    const online = total(projects.value.map(p=>p.online))
    return [
      {label:'项目数量',value:projects.value.length,unit:'个'},
      {label:'合计用电量',value:fmt(total(ranked.value.map(p=>p.usage))),unit:'kWh',note:hours},
      {label:'设备在线率',value:share(online,count),note:online+' / '+count+' 台'},
      {label:'项目告警',value:total(projects.value.map(p=>p.alerts.length)),unit:'条'}
    ]
  }
  return [
    {label:'告警总数',value:alarms.value.length,unit:'条'},
    {label:'待处理',value:alarms.value.filter(a=>props.energy.alarmStatus[a.id] === '待处理').length,unit:'条'},
    {label:'当前越限',value:alarms.value.filter(a=>alarmReading(props.energy,a)?.abnormal).length,unit:'项'},
    {label:'关联工单',value:orders.value.length,unit:'单'}
  ]
})
const curve = computed(()=> solar.value ? generated.value : snapshot.value.series[0])
const peak = computed(()=>Math.max(1, ...curve.value.values, ...curve.value.previous))
const line = values => values.map((value,i) => (400*i/(values.length-1))+','+(140-136*value/peak.value)).join(' ')
const gradient = 'graph-' + useId()
const point = ref(null)
const index = computed(() => point.value ?? curve.value.values.indexOf(Math.max(...curve.value.values)))
function inspect(e) {
  const box = e.currentTarget.getBoundingClientRect()
  const fraction = Math.max(0, Math.min(1,(e.clientX-box.left)/box.width))
  point.value = Math.round((curve.value.values.length-1)*fraction)
}
</script>

<template>
  <div class="widgets">
    <nav v-if="kind !== 'alarm'" aria-label="工作台统计周期">
      <button v-for="(title,id) in periods" :key="id" :aria-pressed="period===id" @click="point=null;period=id">{{ title }}</button>
    </nav>
    <div v-if="show(0)" class="metrics">
      <section v-for="metric in metrics" :key="metric.label">
        <div>{{ metric.label }}</div>
        <strong>{{ metric.value }} <small>{{ metric.unit }}</small></strong>
        <small>{{ metric.note }}</small>
      </section>
    </div>

    <template v-if="kind==='project'||solar">
      <section v-if="show(1)" class="graph">
        <header>
          <h2>{{ solar ? '光伏发电趋势' : '用电趋势' }} <small>kWh</small></h2>
          <button @click="emit('project', project)">查看项目<Icon name="chevronRight" :size="15"/></button>
        </header>
        <div class="legend" aria-live="polite">
          <b>{{ snapshot.labels[index] }}</b>
          <span>{{ name }} {{ fmt(curve.values[index]) }}</span>
          <span>{{ snapshot.before }} {{ fmt(curve.previous[index]) }}</span>
        </div>
        <div class="series">
          <span v-for="i in [1,.75,.50,.25,0]" :key="i" :style="{top:(1-i)*100+'%'}"><small>{{ fmt(Math.round(peak*i)) }}</small></span>
          <svg viewBox="0 0 400 140" preserveAspectRatio="none" @pointermove="inspect" @pointerleave="point=null">
            <defs>
              <linearGradient :id="gradient" x1="0" y1="0" x2="0" y2="1">
                <stop stop-color="var(--tone)" stop-opacity=".25"/>
                <stop offset="1" stop-color="var(--tone)" stop-opacity=".02"/>
              </linearGradient>
            </defs>
            <polygon :points="'0,140 '+line(curve.values)+' 400,140'" :fill="'url(#'+gradient+')'"/>
            <polyline :points="line(curve.previous)" stroke="#a5b4cf" stroke-dasharray="4 6"/>
            <polyline :points="line(curve.values)" stroke="var(--tone)"/>
          </svg>
          <i :style="{left:(100*index/(curve.values.length-1))+'%',bottom:97.14*curve.values[index]/peak+'%'}"></i>
          <div class="labels">
            <small v-for="t in [0,.25,.5,.75,1]" :key="t">{{ snapshot.labels[Math.round(t*(snapshot.labels.length-1))] }}</small>
          </div>
        </div>
      </section>
      <section v-if="show(2) && solar" class="coverage">
        <h2>用电覆盖率</h2>
        <div class="ring" :style="{'--share':ratio}"><b>{{ ratio }}</b></div>
        <p>光伏发电 {{ snapshot.metrics[1].value }} kWh</p>
        <p>项目用电 {{ snapshot.metrics[0].value }} kWh</p>
      </section>
      <section v-else-if="show(2)">
        <h2>项目告警</h2>
        <button v-for="a in project.alerts" :key="a.title" class="row" @click="emit('project',project)">
          <span><b>{{ a.area }} · {{ a.title }}</b><small>{{ a.detail }}</small></span>
          <Icon name="arrowRight" :size="16"/>
        </button>
        <p v-if="!project.alerts.length">当前暂无项目告警。</p>
      </section>
    </template>

    <template v-if="kind==='panorama'">
      <section v-if="show(1)">
        <h2>项目用电排名 <small>kWh</small></h2>
        <button v-for="p in ranked" :key="p.id" class="row rank" @click="emit('project',p)">
          {{ p.name }}<b>{{ fmt(p.usage) }}</b>
          <span><i :style="{width:100*p.usage/ranked[0].usage+'%'}"></i></span>
        </button>
      </section>
      <section v-if="show(2)">
        <h2>项目概览</h2>
        <button class="row" v-for="p in projects" :key="p.id" @click="emit('project',p)">
          <Icon :name="p.icon || p.id"/>
          <span><b>{{ p.name }}</b><small>在线 {{ p.online }} / {{ p.total }} 台　告警 {{ p.alerts.length }} 条</small></span>
          <Icon name="arrowRight" :size="16"/>
        </button>
      </section>
    </template>

    <template v-if="kind==='alarm'">
      <section v-if="show(1)">
        <h2>事件明细</h2>
        <div class="event" v-for="a in alarms" :key="a.id">
          <button class="row" @click="emit('ops','events',a.id)">
            <span><b>{{ a.name }}</b><small>{{ a.occurTime }} · {{ a.severity }}</small></span>
            <em :class="{pending:energy.alarmStatus[a.id]==='待处理'}">{{ energy.alarmStatus[a.id] }}</em>
            <Icon name="arrowRight" :size="16"/>
          </button>
          <button class="device" @click="emit('device', a.deviceCode)">
            <Icon name="devices" :size="15"/>{{ a.deviceCode }} · {{ a.variable }} {{ alarmReading(energy,a)?.display }}
          </button>
        </div>
      </section>
      <section v-if="show(2)">
        <h2>关联工单</h2>
        <button v-for="o in orders" :key="o.id" class="row" @click="emit('ops','orders',o.id)">
          <span><b>{{ o.name }}</b><small>{{ o.id }} · {{ o.assignee }}</small></span>
          <em :class="{pending:energy.orderStatus[o.id]==='待处理'}">{{ energy.orderStatus[o.id] }}</em>
          <Icon name="arrowRight" :size="16"/>
        </button>
        <p v-if="!orders.length">该站点暂无关联工单。</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.widgets { display:grid; grid-template-columns:1fr; gap:16px; font-variant-numeric:tabular-nums }
.widgets:has(>section+section) { grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) }
nav,.metrics { grid-column:1/-1 }
nav { justify-self:start; display:flex; gap:3px; background:#edf1f8; padding:3px; border-radius:8px; font-size:13px }
nav button { padding:6px 16px; border-radius:6px }
nav button[aria-pressed=true] { color:var(--tone); background:white; font-weight:550; box-shadow:0 2px 5px #18264810 }
section { min-width:0; color:#536582; font-size:13px; padding:18px; border:1px solid var(--line); border-radius:14px; background:white }
.metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px }
strong { display:block; margin:4px 0; font-size:clamp(20px,2.5cqw,28px); font-weight:650; color:var(--ink) }
small { font-size:12px; color:var(--muted); font-weight:400 }
h2 { color:var(--ink); font-size:16px; font-weight:600; margin:0 }
header,.legend,.row,header button,.labels,.device { display:flex; align-items:center; gap:8px }
header,.labels { justify-content:space-between; flex-wrap:wrap }
header button,.device { color:var(--accent); font-size:12px; gap:4px }
button:hover { color:var(--accent) }
.row { width:100%; text-align:left; min-height:68px; padding:11px 0; gap:12px }
.row+.row,.event+.event { border-top:1px solid var(--line) }
.row span { flex:1 }
.row b { display:block; font-size:14px; font-weight:550; color:var(--ink); margin-bottom:4px }
.row:hover b { color:var(--accent) }
.row svg { color:var(--accent) }
em { font:inherit; color:#09766a; background:#e4f8ef; border-radius:5px; padding:3px 7px; white-space:nowrap }
em.pending { color:var(--danger); background:#fff2f4 }
.device { margin-bottom:13px }
.rank { display:grid; grid-template-columns:1fr auto; gap:4px }
.rank span { grid-column:1/-1; height:6px; background:#eef3fb; border-radius:6px }
.rank i { display:block; height:100%; background:#5184ed; border-radius:6px }
.legend { margin:17px 0; flex-wrap:wrap; font-size:12px }
.legend span::before { content:''; display:inline-block; margin:0 5px 3px 4px; width:14px; border-top:2px solid var(--tone) }
.legend span:last-child::before { border-color:#a5b4cf; border-top-style:dashed }
.series { position:relative; height:164px; margin:25px 18px 29px 62px }
.series>span { position:absolute; width:100%; border-top:1px dashed var(--line); pointer-events:none }
.series>span small { position:absolute; right:calc(100% + 9px); transform:translateY(-50%); white-space:nowrap; font-size:11px }
.series svg { position:absolute; width:100%; height:100% }
polyline { stroke-width:2.2; stroke-linecap:round; stroke-linejoin:round; fill:none; vector-effect:non-scaling-stroke }
.series i { position:absolute; pointer-events:none; transform:translate(-50%,50%); width:10px; height:10px; background:var(--tone); border:2px solid white; border-radius:50%; box-shadow:0 0 0 4px color-mix(in srgb,var(--tone) 14%,transparent) }
.labels { position:absolute; top:calc(100% + 10px); left:-12px; right:-12px }
.coverage p { margin:6px auto; text-align:center }
.ring { margin:18px auto; width:142px; aspect-ratio:1; border-radius:50%; display:grid; place-items:center; background:conic-gradient(var(--tone) var(--share), #ecf0fa 0) }
.ring b { display:grid; place-items:center; width:80%; height:80%; border-radius:50%; background:white; font-size:22px; color:var(--ink) }
@container bench (max-width:780px) {
  .widgets:has(>section+section) {grid-template-columns:minmax(0,1fr)}
  .metrics { grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px }
  section { padding:13px }
  .labels small:nth-child(even) { display:none }
}
@container bench (max-width:420px) {
  section { padding:10px }
  strong { font-size:18px }
  .row { gap:6px; flex-wrap:wrap }
  .row b { font-size:13px }
}
</style>
