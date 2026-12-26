<script setup>
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import TrendPlot from './TrendPlot.vue'
import { evaluateRange, signalRows } from './signals.js'
import { energyKwh, readSeries, timeAverage } from './monitoring.js'

const props = defineProps({ energy:Object, device:Object, alarm:Object })
const periods = { 30:'30秒', 300:'5分钟', 1800:'30分钟', 7200:'2小时', 86400:'1天' }
const colors = { soc:'#0a977f', irr:'#ce7316', outputKw:'#3575e3' }
const seconds = ref(300)
const history = ref(false)
const focus = ref('')
const panel = ref(null)
const probe = ref()
watch([history,seconds,focus], () => { probe.value = undefined })
watch([focus,history], () => {
  if (focus.value || history.value) panel.value?.scrollIntoView({block:'nearest'})
}, {flush:'post'})
const connected = computed(() => props.device.online && props.energy.onboarded.has(props.device.id))
const live = computed(() => connected.value && !history.value)
const rows = computed(() => signalRows(props.energy, props.device.id).sort((a,b) =>
  Number(b.name === props.alarm.variable) - Number(a.name === props.alarm.variable)))

// 原始记录只有时分，按采样间隔绘图。告警触发时间单独标注，不补点、不延长曲线。
const samples = computed(() => props.device.history.map(row => {
  const [hour, minute] = row.time.split(':').map(Number)
  return { ...row, timestamp:new Date(2000, 0, 1, hour, minute).getTime() }
}))
const charts = computed(() => rows.value.flatMap(row => {
  if (focus.value && focus.value !== row.key) return []
  const { key, unit } = row
  const limits = props.device.limits[key]
  const points = live.value ? readSeries(props.energy, props.device.id, key, seconds.value)
    : samples.value.filter(p => Number.isFinite(p[key])).map(p => ({ time:p.timestamp, value:p[key] }))
  if (!points.length) return []
  const value = points.at(-1).value
  const signal = { ...row, value, ...evaluateRange(value, unit, limits) }
  const values = points.map(p => p.value)
  const delta = +(value - values[0]).toFixed(2)
  return [{
    key, signal, points, limits,
    color:signal.abnormal ? 'var(--danger)' : colors[key] || 'var(--accent)',
    min:Math.min(...values), max:Math.max(...values), mean:+timeAverage(points).toFixed(2),
    kwh:unit === 'kW' && points.length > 1 ? energyKwh(points).toFixed(2) : null,
    change:(delta > 0 ? '+' : '') + delta + (key === 'soc' ? ' 个百分点' : ' ' + unit)
  }]
}))
</script>

<template>
  <section ref="panel" class="ops-trends" :data-mode="live ? 'live' : 'history'" :aria-label="device.name + '信号量趋势'" @keydown.esc="focus=''">
    <div class="controls">
      <div v-if="connected" role="group" aria-label="趋势数据来源" class="source">
        <button :aria-pressed="live" @click="history=false"><Icon name="activity" :size="15"/>模拟实时</button>
        <button :aria-pressed="!live" @click="history=true"><Icon name="orders" :size="15"/>历史采样</button>
      </div>
      <span v-else class="offline"><Icon name="orders" :size="16"/>历史采样 · {{ device.online ? '设备未接入' : '设备离线' }}</span>
      <div v-if="live" class="periods" role="group" aria-label="趋势对比时段">
        <button v-for="(name,period) in periods" :key="period" :aria-pressed="seconds===Number(period)"
                @click="seconds=Number(period)">{{ name }}</button>
      </div>
      <span v-else-if="samples.length" class="caption">共 {{ samples.length }} 次采样 · 末次 {{ samples.at(-1).time }}</span>
    </div>

    <div class="curves" v-if="charts.length" :class="{ single:charts.length===1 }">
      <div v-for="c in charts" :key="c.key" class="curve" :data-key="c.key" :style="{ '--series':c.color }">
        <div class="name">
          <i></i><strong>{{ c.signal.name }}</strong>
          <span v-if="c.signal.abnormal" class="fault">{{ c.signal.high ? '偏高' : '偏低' }}</span>
          <button v-if="rows.length>1" class="zoom" :aria-label="focus ? '恢复对比' : '放大'+c.signal.name+'趋势'"
                  :title="focus ? '恢复对比' : '放大'+c.signal.name+'趋势'" @click="focus=focus ? '' : c.key">
            <Icon :name="focus ? 'work' : 'expand'" :size="16"/>{{ focus ? '恢复对比' : '' }}
          </button>
        </div>
        <div class="reading">
          <strong :class="{ over:c.signal.abnormal }">{{ c.signal.value }} <small>{{ c.signal.unit }}</small></strong>
          <span v-if="c.kwh">估算电量 <b>{{ c.kwh }} kWh</b></span>
          <span v-else-if="c.signal.range">正常范围 <b>{{ c.signal.range }}</b></span>
          <span v-else>较期初 <b>{{ c.change }}</b></span>
        </div>
        <TrendPlot v-if="c.points.length>1" :key="live" :points="c.points" :limits="c.limits" :signal="c.signal"
                   :large="charts.length===1" :mark-samples="!live" :probe-time="probe" @probe="probe=$event"/>
        <p v-else>仅有一次采样，暂无趋势</p>
        <div class="summary">
          <span>最低 <b>{{ c.min }}</b></span><span>均值 <b>{{ c.mean }}</b></span><span>最高 <b>{{ c.max }}</b></span>
        </div>
      </div>
    </div>
    <p v-else>暂无信号量采样数据</p>

    <div v-if="!live && samples.length" class="records">
      <div class="record-head">
        <strong>原始采样记录</strong>
        <span>告警触发于 {{ alarm.occurTime }} · {{ alarm.variable }} {{ alarm.value }}</span>
      </div>
      <table aria-label="历史采样明细">
        <thead><tr><th scope="col">采样时间</th>
          <th v-for="r in rows" :key="r.key" scope="col">{{ r.name }} <small>{{ r.unit }}</small></th>
        </tr></thead>
        <tbody><tr v-for="s in samples" :key="s.time">
          <th scope="row">{{ s.time }}</th>
          <td v-for="r in rows" :key="r.key" :class="{ over:evaluateRange(s[r.key], r.unit, device.limits[r.key]).abnormal }">
            {{ s[r.key] ?? '—' }}
          </td>
        </tr></tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.ops-trends { scroll-margin:14px 0; container:ops-trends / inline-size; color:#18243e; font-size:13px; font-variant-numeric:tabular-nums }
.controls,.source,.periods,.controls button,.offline,.name,.zoom,.reading,.summary,.record-head { display:flex; align-items:center; gap:6px }
.controls,.reading,.record-head { justify-content:space-between; flex-wrap:wrap }
.controls { margin-bottom:10px; gap:8px }
button { cursor:pointer; background:none; border:0; color:#596881; font:inherit; white-space:nowrap }
.controls button { justify-content:center; min-height:30px; padding:0 10px; border-radius:6px; font-size:12px }
button:hover,.controls [aria-pressed=true] { color:var(--accent) }
.source,.periods { gap:1px }
.source [aria-pressed=true] { background:#e7e9ff; font-weight:600 }
.periods [aria-pressed=true] { background:white; font-weight:600; box-shadow:0 1px 4px #2839631c }
.offline { color:#566783; font-weight:550 }
.caption,.summary,.reading span,.record-head span { font-size:12px; color:#677690 }
.curves,.records { background:white; border:1px solid var(--line); border-radius:12px; overflow:hidden }
.curves { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)) }
.curves.single { grid-template-columns:minmax(0,1fr) }
.curve { min-width:0; padding:13px 16px; container:curve / inline-size }
.curve + .curve { border-left:1px solid var(--line) }
.name { min-height:26px }
.name strong { font-size:14px; font-weight:600 }
.name i { width:7px; height:7px; border-radius:50%; background:var(--series) }
.fault { color:var(--danger); background:#ffecee; border-radius:4px; padding:1px 6px; font-size:11px }
.zoom { margin-left:auto; border-radius:6px; padding:5px; font-size:12px; color:var(--muted) }
.zoom:hover { color:var(--accent); background:#f2f3ff }
.reading { margin:6px 0 15px }
.reading strong { font-size:23px; line-height:1.3; font-weight:650; white-space:nowrap }
.reading small { font-size:13px; font-weight:500 }
.reading span { text-align:right; flex:1; font-size:11.5px }
b { color:#364661; font-weight:550; white-space:nowrap }
.summary { justify-content:space-between; margin-top:12px; padding-top:9px; border-top:1px solid var(--line); font-size:11.5px }
.single .summary { justify-content:center; gap:clamp(9px,7cqw,64px) }
.records { margin-top:10px }
.record-head { padding:11px 16px }
table { width:100%; border-collapse:collapse; text-align:right; font-size:12px }
th,td { padding:7px 16px; border-top:1px solid var(--line); font-weight:450 }
th { text-align:left }
thead { background:#fafbfe; color:#62728d }
thead th:not(:first-child) { text-align:right }
thead small { font-size:11px; color:var(--muted) }
.over { color:var(--danger); font-weight:600 }
@container ops-trends (min-width:548px) and (max-width:845px) {
  .curves:not(.single) { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .curve:first-child { grid-column:1 / -1 }
  .curve + .curve { border-top:1px solid var(--line) }
  .curve:nth-child(2) { border-left:0 }
}
@container ops-trends (max-width:547px) {
  .curves { grid-template-columns:minmax(0,1fr) }
  .curve + .curve { border-left:0; border-top:1px solid var(--line) }
  .controls button { flex:1; padding:0 4px }
  .periods,.source { width:100% }
  .controls .caption { margin:auto }
  .curve,.record-head { padding:10px 12px }
  th,td { padding:6px 4px; font-size:11px }
  th:first-child { padding-left:9px }
  th:last-child,td:last-child { padding-right:9px }
  thead small { display:block }
}
@container curve (max-width:270px) {
  .reading b { display:block }
  .summary,.single .summary { font-size:11px; gap:3px; justify-content:space-between }
  .summary b { display:block; font-size:12px }
}
</style>
