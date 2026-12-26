<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({ project:Object, snapshot:Object, period:String })
const emit = defineEmits(['ask'])
const metric = ref(0)
const series = computed(() => props.snapshot.series[metric.value])
const periods = computed(() => [({ day:'今日', month:'本月', year:'本年' })[props.period], props.snapshot.before])
const rankingTitle = computed(() => ({ hospital:'区域用电排名', office:'楼层用电排名', grid:'供电来源占比', wuhan:'厂房用电排名' })[props.project.id])
const total = computed(() => props.snapshot.ranking.reduce((sum, row) => sum + row.value, 0))
const format = new Intl.NumberFormat('zh-CN').format
function question(name) {
  const measure = props.project.id === 'grid' ? '供电量' : '用电量'
  return name + periods.value[0] + '的' + measure + '和占比是多少？'
}

const plot = ref(null)
const gradient = 'project-fill-' + useId()
const width = ref(400), height = ref(184)
let observer
onMounted(() => {
  observer = new ResizeObserver(([{contentRect}]) => {
    width.value = Math.round(contentRect.width)
    height.value = Math.round(contentRect.height)
  })
  observer.observe(plot.value)
})
onBeforeUnmount(() => observer?.disconnect())

// 两个时段共用刻度。月、年数据波动较小时保留局部范围，以便辨识变化。
const ticks = computed(() => {
  const { values, previous } = series.value
  const min = Math.min(...values, ...previous)
  const max = Math.max(1, ...values, ...previous)
  const low = min > max * .55 ? min - (max - min) * .15 : 0
  const target = (max - low || max) / 4
  const base = 10 ** Math.floor(Math.log10(target))
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => n * base >= target) * base
  const start = Math.max(0, Math.min(Math.floor(low / step), Math.ceil(max / step) - 4))
  const count = Math.ceil(max / step) - start
  return Array.from({length:count + 1}, (_,i) => (start + i) * step)
})
const top = 9
const bottom = computed(() => height.value - 25)
const left = computed(() => 12 + format(ticks.value.at(-1)).length * 6.3)
const right = computed(() => width.value - 16)
const last = computed(() => props.snapshot.labels.length - 1)
const x = i => left.value + (right.value - left.value) * i / last.value
const y = v => top + (bottom.value - top) * (ticks.value.at(-1) - v) / (ticks.value.at(-1) - ticks.value[0])
const times = computed(() => {
  const steps = { day:[2,3,4,6,8,12], month:[5,10,15], year:[1,2,3,4] }[props.period]
  const space = props.period === 'day' ? 52 : 38
  const step = steps.find(n => x(n) - left.value >= space) || last.value
  const indices = [0]
  for (let i = props.period === 'month' ? step-1 : step; i < last.value; i += step) {
    if (right.value - x(i) >= space * .78) indices.push(i)
  }
  return [...indices, last.value]
})

// 在极值点使用水平切线，避免平滑后出现负发电量或虚假的峰值。
function curve(values) {
  const ys = values.map(y)
  const dx = (x(1) - x(0)) / 3
  const slopes = ys.map((v,i) => {
    const a = v - ys[i - 1], b = ys[i + 1] - v
    if (i === 0) return b
    if (i === last.value) return a
    return a * b > 0 ? 2 * a * b / (a + b) : 0
  })
  return ys.map((v,i) => i === 0 ? `M${x(i)} ${v}` :
    `C${x(i-1)+dx} ${ys[i-1]+slopes[i-1]/3} ${x(i)-dx} ${v-slopes[i]/3} ${x(i)} ${v}`).join(' ')
}
const current = computed(() => curve(series.value.values))
const previous = computed(() => curve(series.value.previous))
const cursor = ref(null)
const reading = computed(() => [series.value.values, series.value.previous].map(values => format(values[cursor.value ?? last.value])))
watch(() => props.project.id, () => { metric.value = 0 })
watch([series, () => props.period], () => { cursor.value = null })
function seek(index) {
  cursor.value = Math.min(last.value, Math.max(0, index))
}
function inspect(event) {
  const offset = event.clientX - plot.value.getBoundingClientRect().left - left.value
  seek(Math.round(offset * last.value / (right.value - left.value)))
}
</script>

<template>
  <div class="project-analysis">
    <section class="trend">
      <header>
        <h3>用能趋势 <small>{{ series.unit }}</small></h3>
        <div class="legend">
          <span v-for="label in periods" :key="label">{{ label }}</span>
        </div>
        <label class="select">
          <select v-model="metric" aria-label="趋势指标">
            <option v-for="(item,i) in snapshot.series" :key="item.label" :value="i">{{ item.label }}</option>
          </select>
          <Icon name="chevronDown" :size="14"/>
        </label>
      </header>
      <div class="plot" ref="plot" tabindex="0" role="slider" aria-orientation="horizontal"
           :aria-label="series.label + '趋势采样'" :aria-valuemin="0" :aria-valuemax="last" :aria-valuenow="cursor ?? last"
           :aria-valuetext="snapshot.labels[cursor ?? last] + '，' + periods.map((p,i) => p + reading[i] + series.unit).join('，')"
           @pointerdown="inspect" @pointermove="inspect" @pointerleave="$event.pointerType !== 'touch' && (cursor=null)" @blur="cursor=null"
           @keydown.left.down.prevent="seek((cursor ?? last)-1)" @keydown.right.up.prevent="seek((cursor ?? -1)+1)"
           @keydown.home.prevent="seek(0)" @keydown.end.prevent="seek(last)" @keydown.esc="cursor=null">
        <svg :viewBox="'0 0 ' + width + ' ' + height" aria-hidden="true">
          <defs>
            <linearGradient :id="gradient" x1="0" x2="0" y1="0" y2="1">
              <stop stop-color="var(--accent)" stop-opacity=".22"/>
              <stop offset="1" stop-color="var(--accent)" stop-opacity=".015"/>
            </linearGradient>
          </defs>
          <g v-for="(value,i) in ticks" :key="value">
            <text :x="left-10" :y="y(value)" dy=".35em" text-anchor="end">{{ format(value) }}</text>
            <line :x1="left" :x2="right" :y1="y(value)" :y2="y(value)" stroke="var(--line)" :stroke-dasharray="i ? '4 4' : null"/>
          </g>
          <text v-for="i in times" :key="i" :x="x(i)" :y="height-4" text-anchor="middle">{{ snapshot.labels[i] }}</text>
          <path :d="current + ' V' + bottom + ' H' + left + ' Z'" :fill="'url(#' + gradient + ')'"/>
          <path :d="previous" fill="none" stroke="var(--reference)" stroke-width="2" stroke-dasharray="5 5" stroke-linecap="round"/>
          <path :d="current" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>
          <g v-if="cursor != null">
            <line :x1="x(cursor)" :x2="x(cursor)" :y1="top" :y2="bottom" stroke="#8792b2" stroke-dasharray="3 3"/>
            <circle :cx="x(cursor)" :cy="y(series.previous[cursor])" r="4" fill="var(--reference)" stroke="white" stroke-width="1.5"/>
          </g>
          <g :transform="'translate(' + x(cursor ?? last) + ' ' + y(series.values[cursor ?? last]) + ')'">
            <circle r="8" fill="var(--accent)" opacity=".14"/>
            <circle r="4.5" fill="var(--accent)" stroke="white" stroke-width="2"/>
          </g>
        </svg>
        <div v-if="cursor != null" class="tooltip" :class="{start:x(cursor)>width/2}">
          <b>{{ snapshot.labels[cursor] }}</b>
          <span v-for="(label,i) in periods" :key="label">{{ label }}<strong>{{ reading[i] }} {{ series.unit }}</strong></span>
        </div>
      </div>
    </section>

    <section class="ranking">
      <header><h3>{{ rankingTitle }}</h3><small>单位 kWh</small></header>
      <div class="rows">
        <button v-for="({name,value},i) in snapshot.ranking" :key="name" :title="question(name)"
                @click="emit('ask',question(name))">
          <i>{{ i+1 }}</i><span>{{ name }}</span>
          <strong>{{ format(value) }}</strong>
          <small>{{ (100 * value / total).toFixed(1) }}%</small>
          <span class="track"><span :style="{width:100 * value / total + '%'}"/></span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.project-analysis { container:analysis / inline-size; display:grid; grid-template-columns:62fr 38fr; gap:14px; font-variant-numeric:tabular-nums }
section { min-width:0; height:274px; display:flex; flex-direction:column; padding:16px 18px; border:1px solid var(--line); border-radius:14px; background:white; color:var(--ink) }
header,.legend,.legend span,.tooltip span { display:flex; align-items:center; gap:14px }
header { justify-content:space-between; min-height:30px; white-space:nowrap }
h3 { margin:0; font-size:16px; font-weight:600 }
small { font-weight:400; font-size:12px; color:var(--muted) }
h3 small { margin-left:5px }
.trend { container:trend / inline-size; --reference:#a4b2cf }
.legend { margin-left:auto; color:#61708c; font-size:12px }
.legend span { gap:6px }
.legend span::before { content:''; width:20px; border-top:2.5px solid var(--accent) }
.legend span + span::before { border-top:2px dashed var(--reference) }
.select { position:relative }
select { appearance:none; font:inherit; padding:0 27px 0 10px; height:30px; font-size:12px; background:white; border:1px solid var(--line); border-radius:7px; color:#344563; cursor:pointer }
select:hover { border-color:#bbc1e7 }
.select svg { position:absolute; right:8px; top:8px; pointer-events:none; color:var(--muted) }
.plot { flex:1; min-height:0; margin-top:17px; position:relative; cursor:crosshair; touch-action:pan-y }
.plot svg { position:absolute; width:100%; height:100%; overflow:visible }
.plot text { font:11.5px Arial,sans-serif; fill:var(--muted) }
.tooltip { position:absolute; top:0; right:0; display:grid; gap:4px; padding:9px 12px; color:white; font-size:12px; background:#172442ed; border-radius:8px; pointer-events:none }
.tooltip.start { left:0; right:auto }
.tooltip span { justify-content:space-between; color:#d8def4 }
.tooltip strong { color:white; font-weight:550 }
.rows { flex:1; display:grid; margin-top:8px; grid-auto-rows:1fr }
button { --bar:var(--accent); display:grid; grid-template-columns:auto 1fr auto 45px; gap:4px 8px; align-items:center; align-content:center; font-size:13px; white-space:nowrap; text-align:left; border-radius:6px }
button:nth-child(2) { --bar:#438cef }
button:nth-child(3) { --bar:#1aad9e }
button:nth-child(4) { --bar:#efa845 }
button:nth-child(5) { --bar:#a78be9 }
button:nth-child(6) { --bar:#90a1bf }
button i { display:grid; place-items:center; width:17px; height:17px; border-radius:5px; font:600 11px Arial,sans-serif; color:color-mix(in srgb,var(--bar),#172442 20%); background:color-mix(in srgb,var(--bar) 12%,white) }
button strong { font-weight:600; font-size:14px }
button small { text-align:right; color:#61708c }
.track { grid-column:2/-1; height:5px; border-radius:4px; background:#f0f3f9 }
.track span { display:block; height:100%; border-radius:inherit; background:var(--bar) }
button:is(:hover,:focus-visible) { color:var(--accent); background:#f8f9ff; box-shadow:0 0 0 4px #f8f9ff }
@container trend (max-width:375px) {
  header { flex-wrap:wrap; row-gap:7px }
  .legend { order:1; width:100%; justify-content:center }
  .plot { margin-top:8px }
}
@container analysis (max-width:779px) {
  section { padding-inline:13px }
  button { gap:4px 6px; grid-template-columns:auto 1fr auto 39px; font-size:12px }
  button strong { font-size:13px }
}
@container analysis (max-width:639px) {
  section { grid-column:1/-1 }
}
</style>
