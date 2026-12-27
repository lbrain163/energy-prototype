<script setup>
import ChartTooltip from './ChartTooltip.vue'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({ points:Array, signal:Object, limits:Object, large:Boolean, markSamples:Boolean, probeTime:Number })
const emit = defineEmits(['probe'])
const root = ref(null)
const gradient = 'area-' + useId()
const width = ref(280)
const height = computed(() => props.large ? 224 : 102)
const bottom = computed(() => height.value - 21)
const left = 35, top = 10
const right = computed(() => width.value - 7)
let observer
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { width.value = Math.max(120, Math.round(entry.contentRect.width)) })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

const first = computed(() => props.points[0])
const last = computed(() => props.points.at(-1))
const duration = computed(() => last.value.time - first.value.time)
const clock = (time, seconds = false) => new Date(time).toTimeString().slice(0, seconds ? 8 : 5)
const crossesDate = computed(() => new Date(first.value.time).toDateString() !== new Date(last.value.time).toDateString())
function displayTime(time, seconds) {
  const date = new Date(time)
  const prefix = crossesDate.value ? (date.getMonth() + 1) + '/' + date.getDate() + ' ' : ''
  return prefix + clock(time, seconds)
}
const sampleLabels = computed(() => props.markSamples && props.points.length <= 3)
const labels = computed(() => sampleLabels.value ? props.points.map(p => clock(p.time)) : [0, .5, 1].map(f => {
  const time = first.value.time + duration.value * f
  return f === .5 ? clock(time, duration.value < 60000) : displayTime(time, duration.value < 60000)
}))
const x = time => left + (right.value - left) * (time - first.value.time) / (duration.value || 1)

// 只把曲线经过或当前越过的阈值纳入纵轴，避免远端阈值压平局部波动。
const scale = computed(() => {
  const values = props.points.map(p => p.value)
  let min = Math.min(...values), max = Math.max(...values)
  const lines = []
  for (const k of ['max','min']) {
    const v = props.limits?.[k]
    if (v == null || (k === 'max' ? max < v : min > v)) continue
    lines.push({ value:v, key:k })
    min = Math.min(min, v)
    max = Math.max(max, v)
  }
  const span = max - min
  const pad = span ? span * .14 : Math.max(.5, Math.abs(min) * .01)
  const step = 10 ** (Math.floor(Math.log10(span || pad)) - 1)
  const low = min >= 0 ? Math.max(0, Math.floor((min - pad) / step) * step) : min - pad
  let high = Math.ceil((max + pad) / step) * step
  if (props.signal.key === 'soc') high = Math.min(100, high)
  return { low, high, lines }
})
function y(value) {
  const { low, high } = scale.value
  return top + (bottom.value - top) * (high - value) / (high - low || 1)
}
// 用同一纵轴标出正常段和越限段，切换时段后分界线仍与阈值重合。
const stops = computed(() => {
  const { lines } = scale.value
  const normal = props.signal.abnormal ? 'var(--accent)' : 'var(--series)'
  const danger = 'var(--danger)'
  const levels = [{ offset:0, color:lines.some(l => l.key === 'max') ? danger : normal }]
  for (const line of lines) {
    const offset = (y(line.value) - top) / (bottom.value - top)
    levels.push({ offset, color:levels.at(-1).color }, { offset, color:line.key === 'max' ? normal : danger })
  }
  return [...levels, { offset:1, color:levels.at(-1).color }]
})
const ticks = computed(() => {
  const { low, high, lines } = scale.value
  const count = props.large ? 4 : 2
  return Array.from({ length:count + 1 }, (_,i) => low + (high - low) * i / count)
    .filter(v => lines.every(l => Math.abs(y(v) - y(l.value)) > 13))
})
const path = computed(() => props.points.map((p,i) =>
  (i ? 'L' : 'M') + x(p.time).toFixed(2) + ' ' + y(p.value).toFixed(2)
).join(' '))
const cursor = ref(null)
const pointer = ref(null)
const inspected = computed(() => cursor.value == null ? null : props.points[cursor.value])
// 运维多图按同一时刻联动，只展示实际存在的采样点。
watch(() => inspected.value?.time, time => emit('probe', time))
const point = computed(() => inspected.value || (props.probeTime == null
  ? null : props.points.find(p => p.time === props.probeTime)))
watch(duration, () => { cursor.value = null })
function inspect(event) {
  const rect = root.value.getBoundingClientRect()
  const position = event.clientX - rect.left
  pointer.value = {x:position,y:event.clientY - rect.top}
  const ratio = (position - left) / (right.value - left)
  const time = first.value.time + duration.value * ratio
  let nearest = 0
  props.points.forEach((sample,i) => {
    if (Math.abs(time - sample.time) < Math.abs(time - props.points[nearest].time)) nearest = i
  })
  cursor.value = nearest
}
function stepBy(delta) {
  pointer.value = null
  cursor.value = Math.max(0, Math.min(props.points.length - 1, (cursor.value ?? props.points.length - 1) + delta))
}
</script>

<template>
  <div ref="root" class="plot" :style="{height:height+'px'}" @pointermove="inspect" @pointerdown="inspect"
       @pointerleave="cursor=null" @blur="cursor=null" @keydown.left.prevent="stepBy(-1)" @keydown.right.prevent="stepBy(1)"
       @keydown.esc="cursor=null" tabindex="0" role="img"
       :aria-label="signal.name + '趋势，' + labels[0] + ' 至 ' + labels.at(-1) + '，从 ' + first.value + ' 到 ' + last.value + ' ' + signal.unit">
    <svg class="trend-plot" :viewBox="'0 0 ' + width + ' ' + height" aria-hidden="true">
      <defs>
        <linearGradient v-for="mode in ['fill','stroke']" :key="mode" gradientUnits="userSpaceOnUse"
                        :id="gradient + mode" x1="0" x2="0" :y1="top" :y2="bottom">
          <stop v-for="({ offset,color },i) in stops" :key="i" :offset="offset" :stop-color="color"
                :stop-opacity="mode === 'stroke' ? 1 : .25 - .235 * offset"/>
        </linearGradient>
      </defs>
      <g v-for="v in ticks" :key="v">
        <line :x1="left" :x2="right" :y1="y(v)" :y2="y(v)" stroke="#e9edf5"/>
        <text :x="left - 6" :y="y(v)" dy=".35em" text-anchor="end">{{ +v.toFixed(2) }}</text>
      </g>
      <path :d="path + ' V' + bottom + ' H' + left + ' Z'" :fill="'url(#' + gradient + 'fill)'"/>
      <path :d="path" :stroke="'url(#' + gradient + 'stroke)'" stroke-width="2" stroke-linejoin="round" fill="none"/>
      <g v-for="line in scale.lines" :key="line.key" class="limit">
        <line :x1="left" :x2="right" :y1="y(line.value)" :y2="y(line.value)" stroke="var(--danger)" stroke-dasharray="4 3" opacity=".8"/>
        <text :x="left - 6" :y="y(line.value)" dy=".35em" text-anchor="end">{{ line.value }}</text>
      </g>
      <g v-if="markSamples">
        <circle v-for="p in points.slice(0,-1)" :key="p.time" :cx="x(p.time)" :cy="y(p.value)"
                r="4" :fill="'url(#' + gradient + 'stroke)'" stroke="white" stroke-width="1.5"/>
      </g>
      <circle :cx="right" :cy="y(last.value)" r="5.5" fill="var(--series)" opacity=".16"/>
      <circle :cx="right" :cy="y(last.value)" r="3.5" fill="var(--series)" stroke="white" stroke-width="1.5"/>
      <text v-for="(label,i) in labels" :key="i" :x="sampleLabels ? x(points[i].time) : left+(right-left)*i/2" :y="height-3"
            :text-anchor="i===0 ? 'start' : i===labels.length-1 ? 'end' : 'middle'">{{ label }}</text>
      <g v-if="point">
        <line :x1="x(point.time)" :x2="x(point.time)" :y1="top" :y2="bottom" stroke="#8490aa" stroke-dasharray="3 3"/>
        <circle :cx="x(point.time)" :cy="y(point.value)" r="4" :fill="'url(#' + gradient + 'stroke)'" stroke="white" stroke-width="1.5"/>
      </g>
    </svg>
    <ChartTooltip v-if="point" class="tooltip" :x="inspected && pointer ? pointer.x : x(point.time)"
      :y="inspected && pointer ? pointer.y : y(point.value)">
      {{ displayTime(point.time,true) }} <strong>{{ point.value }} {{ signal.unit }}</strong>
    </ChartTooltip>
  </div>
</template>

<style scoped>
.plot { position:relative; cursor:crosshair; width:100%; touch-action:pan-y; font-variant-numeric:tabular-nums }
svg { display:block; height:100%; width:100%; overflow:visible }
text { font:10.5px Arial,sans-serif; fill:#727f99 }
.limit text { fill:var(--danger); font-weight:600 }
.tooltip {border-radius:6px; padding:4px 7px; font-size:11px}
.tooltip strong { margin-left:4px }
</style>
