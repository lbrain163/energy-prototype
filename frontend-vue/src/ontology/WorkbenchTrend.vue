<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({
  labels: {type:Array, required:true},
  series: {type:Array, required:true},
  unit: {type:String, default:''},
  type: {type:String, default:'line'}
})
const plot = ref(null)
const width = ref(400)
const cursor = ref(null)
const muted = ref([])
const uid = 'bench-' + useId()
const bar = computed(() => props.type === 'bar')
const last = computed(() => props.labels.length - 1)
const visible = computed(() => props.series.filter(row => !muted.value.includes(row.name)))
const format = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:3}).format
const reading = v => Number.isFinite(v) ? format(v) + ' ' + props.unit : '暂无数据'
let observer
onMounted(() => {
  observer = new ResizeObserver(([{contentRect}]) => { width.value = Math.max(140, Math.round(contentRect.width)) })
  observer.observe(plot.value)
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => props.series.map(row=>row.name).join('|'), () => { muted.value = [] })
watch([last,bar], () => { cursor.value = null })

function toggle(name) {
  if (muted.value.includes(name)) muted.value = muted.value.filter(n=>n!==name)
  else if (visible.value.length>1) muted.value.push(name)
}

// 柱形图从零起算。折线变化较小时缩小纵轴范围，缺测值不参与刻度计算。
const ticks = computed(() => {
  const values = visible.value.flatMap(row => row.values).filter(Number.isFinite)
  const max = Math.max(...values, 0) || 1
  const min = bar.value ? 0 : Math.min(...values)
  const floor = min > .55*max && min < max ? min - (max-min)*.15 : 0
  const rough = (max-floor)/4
  const base = 10**Math.floor(Math.log10(rough))
  const step = [1,1.2,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*base>=rough)*base
  const start = Math.floor(floor/step)
  return Array.from({length:Math.ceil(max/step)-start+1}, (_,i)=>(start+i)*step)
})
const top = 10, bottom = 156
const left = computed(()=>Math.max(...ticks.value.map(v=>format(v).length))*6.4 + 10)
const right = computed(()=>width.value - 17)
const stride = computed(()=>(right.value-left.value)/Math.max(1,last.value+(bar.value?1:0)))
const x = i => left.value+(i+(bar.value ? .5 : 0))*stride.value
const y = v => bottom-(v-ticks.value[0])*(bottom-top)/(ticks.value.at(-1)-ticks.value[0])
const labelsAt = computed(()=>{
  const spacing = props.labels[0]?.includes(':') ? 52 : 38
  const step = [1,2,3,4,5,6,8,10,12,15].find(n=>n*stride.value>=spacing) || last.value
  const labels = [0]
  for (let i=step;i<last.value && x(last.value)-x(i)>spacing*.8;i+=step) labels.push(i)
  if (last.value>0) labels.push(last.value)
  return labels
})

// 每段有效数据独立作图，缺测时留白。极值点的切线置平，避免虚假峰值。
function segments(values) {
  const paths = []
  let points = []
  function finish() {
    if (!points.length) return
    const first = points[0], end = points.at(-1)
    const dx = stride.value/3
    const slopes = points.map(({y},i) => {
      const a = y - (points[i-1]?.y ?? y), b = (points[i+1]?.y ?? y) - y
      if (i===0) return b
      if (i===points.length-1) return a
      return a*b>0 ? 2*a*b/(a+b) : 0
    })
    const line = points.map(({x,y},i) => i===0 ? 'M'+x+' '+y :
      'C'+(x-2*dx)+' '+(points[i-1].y+slopes[i-1]/3)+' '+(x-dx)+' '+(y-slopes[i]/3)+' '+x+' '+y).join(' ')
    paths.push({line, area:line+' V'+bottom+' H'+first.x+' Z', end})
    points = []
  }
  props.labels.forEach((_,i) => {
    if (Number.isFinite(values[i])) points.push({x:x(i),y:y(values[i])})
    else finish()
  })
  finish()
  return paths
}
const plots = computed(() => {
  const group = Math.min(stride.value*.8,64)
  const slot = group/visible.value.length
  return visible.value.map((row,j) => ({
    ...row, id:uid+'-'+j,
    lines:bar.value ? [] : segments(row.values),
    columns:bar.value ? row.values.flatMap((value,i)=>!Number.isFinite(value) ? [] : [{
      i, x:x(i)-group/2+slot*(j+.06), y:y(value), width:slot*.88, height:bottom-y(value)
    }]) : []
  }))
})
function seek(i) {
  cursor.value = Math.max(0,Math.min(i,last.value))
}
function inspect(e) {
  const pos = e.clientX-plot.value.getBoundingClientRect().left
  seek(Math.round((pos-x(0))/stride.value))
}
const ariaValue = computed(() => {
  const i = cursor.value ?? last.value
  return [props.labels[i], ...visible.value.map(s => s.name+' '+reading(s.values[i]))].join('，')
})
</script>

<template>
  <div class="bench-trend">
    <div class="keys">
      <button type="button" v-for="row in series" :key="row.name" :style="{color:row.color}"
        :aria-pressed="!muted.includes(row.name)" :disabled="visible.length===1 && !muted.includes(row.name)"
        :aria-label="'图例 '+row.name" :title="row.name" @click="toggle(row.name)">
        <i :class="{bar, dashed:!bar && row.dashed}"/><span>{{ row.name }}</span>
      </button>
      <small>{{ unit }}</small>
    </div>
    <div ref="plot" class="plot" tabindex="0" role="slider" aria-label="查看各时段的数据"
      aria-valuemin="1" :aria-valuemax="labels.length" :aria-valuenow="(cursor ?? last)+1" :aria-valuetext="ariaValue"
      @keydown.left.down.prevent="seek((cursor ?? last)-1)" @keydown.right.up.prevent="seek((cursor ?? -1)+1)"
      @keydown.home.prevent="seek(0)" @keydown.end.prevent="seek(last)" @keydown.esc="cursor=null"
      @pointerdown="inspect" @pointermove="inspect" @pointerleave="$event.pointerType!=='touch' && (cursor=null)"
      @pointercancel="cursor=null" @blur="cursor=null">
      <svg :viewBox="'0 0 '+width+' 182'" aria-hidden="true">
        <defs>
          <linearGradient v-for="row in plots" :key="row.id" :id="row.id" x1="0" x2="0" y1="0" y2="1">
            <stop :stop-color="row.color" :stop-opacity="bar ? 1 : .19"/>
            <stop offset="1" :stop-color="row.color" :stop-opacity="bar ? .68 : .01"/>
          </linearGradient>
        </defs>
        <g v-for="(v,i) in ticks" :key="v">
          <line :x1="left" :x2="right" :y1="y(v)" :y2="y(v)" stroke="var(--line)" :stroke-dasharray="i?'3 4':null"/>
          <text :x="left-8" :y="y(v)" dy=".35em" text-anchor="end">{{ format(v) }}</text>
        </g>
        <text v-for="i in labelsAt" :key="i" :x="x(i)" y="177" text-anchor="middle">{{ labels[i] }}</text>
        <g v-for="row in plots" :key="row.id">
          <rect v-for="col in row.columns" :key="col.i" :fill="'url(#'+row.id+')'" :x="col.x" :y="col.y"
            :width="col.width" :height="col.height" :rx="Math.min(3,col.width/4)" :opacity="cursor==null || cursor===col.i ? 1 : .52"/>
          <g v-for="part in row.lines" :key="part.end.x">
            <path v-if="!row.dashed" :d="part.area" :fill="'url(#'+row.id+')'"/>
            <path :d="part.line" :stroke="row.color" :stroke-dasharray="row.dashed?'5 5':null"
              :stroke-width="row.dashed ? 1.9 : 2.4" stroke-linecap="round" fill="none"/>
            <circle :cx="part.end.x" :cy="part.end.y" r="3.6" :fill="row.color" stroke="white" stroke-width="1.5"/>
          </g>
        </g>
        <g v-if="cursor!=null && !bar">
          <line :x1="x(cursor)" :x2="x(cursor)" :y1="top" :y2="bottom" stroke="#8295b1" stroke-dasharray="3 3"/>
          <template v-for="row in plots" :key="row.id">
            <circle v-if="Number.isFinite(row.values[cursor])" :cx="x(cursor)" :cy="y(row.values[cursor])" r="4.5"
              :fill="row.color" stroke="white" stroke-width="2"/>
          </template>
        </g>
      </svg>
      <div v-if="cursor!=null" class="tip" :class="{start:x(cursor)>width/2}" aria-hidden="true">
        <strong>{{ labels[cursor] }}</strong>
        <div v-for="row in visible" :key="row.name">
          <i :style="{background:row.color}"/><span>{{ row.name }}</span><b>{{ reading(row.values[cursor]) }}</b>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bench-trend { min-width:0; font-variant-numeric:tabular-nums }
.keys,.keys button,.tip div { display:flex; align-items:center; gap:6px }
.keys { min-height:38px; padding:7px 0; flex-wrap:wrap; gap:3px 13px; font-size:12px }
.keys button { font-size:inherit; min-height:22px; max-width:100% }
.keys button[aria-pressed=false] { opacity:.48; text-decoration:line-through }
.keys button:disabled { cursor:default }
.keys span { color:#526483; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.keys small { margin-left:auto; font-size:11px; color:var(--muted) }
.keys i { width:16px; border-top:2.5px solid; flex:none }
.keys .dashed { border-top-style:dashed }
.keys .bar { width:9px; height:10px; border:none; border-radius:2px; background:currentColor }
.plot { position:relative; height:182px; width:100%; cursor:crosshair; touch-action:pan-y; border-radius:4px }
svg { display:block; width:100%; height:100%; pointer-events:none }
text { fill:var(--muted); font:11px Arial,sans-serif }
.tip { position:absolute; top:0; right:0; max-width:100%; padding:9px 12px; pointer-events:none; color:white; background:#192540f5; box-shadow:0 5px 18px #1724421c; font-size:12px; border-radius:9px }
.tip.start { left:0; right:auto }
.tip div { margin-top:4px }
.tip i { flex:none; width:7px; height:7px; border-radius:50% }
.tip span { color:#d7def2; overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.tip b { margin-left:auto; padding-left:6px; white-space:nowrap; font-weight:550 }
</style>
