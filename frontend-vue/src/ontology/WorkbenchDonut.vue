<script setup>
import {computed, ref} from 'vue'
import {fmt, share, sum} from './workbenchStats.js'

const props = defineProps({items:Array, unit:String, label:String})
const total = computed(() => sum(props.items.map(item=>item.value)))
const slices = computed(() => {
  let start = 0
  return props.items.map(item => {
    const size = total.value ? 100 * item.value / total.value : 0
    // 仅在分段内留白，避免数值很小时整段被间隙吃掉。
    const gap = size < 100 ? Math.min(.65, size * .15) : 0
    const offset = start + gap / 2
    start += size
    return {...item, offset, length:size-gap, percent:share(item.value,total.value)}
  })
})

const pinned = ref('')
const hover = ref('')
const focus = ref('')
const active = computed(() => slices.value.find(s=>s.name===(hover.value || focus.value || pinned.value)))
const center = computed(() => active.value?.percent ?? fmt(total.value))
function toggle(name) {
  pinned.value = pinned.value === name ? '' : name
}
function reset() {
  hover.value = focus.value = pinned.value = ''
}
</script>

<template>
  <div class="donut" @keydown.esc="reset">
    <div class="layout">
      <div class="figure" aria-hidden="true">
        <svg viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="79" stroke="#f1f4fa" />
          <template v-for="s in slices" :key="s.name">
            <circle v-if="s.length" class="arc" cx="100" cy="100" r="79" pathLength="100"
              transform="rotate(-90 100 100)" :stroke="s.color" :stroke-dasharray="s.length+' 100'"
              :stroke-dashoffset="-s.offset" :class="{current:s===active, muted:active && s!==active}"
              @pointerenter="$event.pointerType!=='touch' && (hover=s.name)" @pointerleave="hover=''" @click="toggle(s.name)"/>
          </template>
        </svg>
        <div class="center">
          <span>{{ active?.name ?? label }}</span>
          <strong :class="{long:center.length>7}">{{ center }}</strong>
          <small>{{ active ? fmt(active.value)+' ' : '' }}{{ unit }}</small>
        </div>
      </div>
      <div class="legend" role="group" :aria-label="label+' '+fmt(total)+' '+unit">
        <button v-for="s in slices" :key="s.name" type="button" :aria-pressed="pinned===s.name"
          :class="{selected:s===active}" :style="{'--mark':s.color}" :title="s.name"
          @pointerenter="$event.pointerType!=='touch' && (hover=s.name)" @pointerleave="hover=''"
          @focus="$event.target.matches(':focus-visible') && (focus=s.name)" @blur="focus=''"
          @click="toggle(s.name)">
          <i></i><span>{{ s.name }}</span><b>{{ fmt(s.value) }} <small>{{ unit }}</small></b>
          <em>{{ s.percent }}</em>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.donut { container:donut / inline-size; font-variant-numeric:tabular-nums; width:100%; margin-block:auto }
.layout { display:grid; grid-template-columns:min(46%,200px) minmax(0,1fr); align-items:center; gap:clamp(6px,3cqw,24px); max-width:600px; margin:auto; min-height:210px }
.figure { position:relative; container:figure / inline-size; width:100%; aspect-ratio:1 }
svg { width:100%; height:100%; display:block; fill:none; stroke-width:25 }
.arc { cursor:pointer; transition:stroke-width .16s, opacity .16s }
.arc.current { stroke-width:33 }
.arc.muted { opacity:.5 }
.center { position:absolute; inset:0 20%; display:grid; justify-items:center; align-content:center; text-align:center; font-size:clamp(11px,7cqw,13px); color:#63728c; line-height:1.3; pointer-events:none }
.center span, button span { text-wrap:balance }
.center strong { color:var(--ink); font-size:min(14cqw,26px); margin:3px 0 }
.center strong.long { font-size:9cqw }
.center small { font-size:min(6.7cqw,12px); white-space:nowrap }
.legend { container:legend / inline-size; display:grid; gap:3px; min-width:0 }
button { display:grid; grid-template-columns:8px 1fr auto; align-items:center; column-gap:7px; padding:4px 6px; font-size:12px; line-height:1.3; border-radius:7px; color:#465873; text-align:left }
button.selected { background:color-mix(in srgb,var(--mark) 8%,white) }
i { width:8px; height:8px; border-radius:50%; background:var(--mark) }
button span { grid-column:2/-1 }
b { grid-column:2; color:var(--ink); font-weight:600; white-space:nowrap }
b small,em { font:inherit; font-weight:400; color:#687994 }
b small { font-size:11px }
em { text-align:right }
.legend:has(button:nth-child(5)) button { padding-block:2px }
@container legend (min-width:275px) {
  button { grid-template-columns:8px 1fr auto 43px; min-height:34px; font-size:13px }
  button span,b { grid-column:auto }
}
@container donut (max-width:329px) {
  .layout { grid-template-columns:minmax(0,1fr); gap:4px }
  .figure { width:150px; justify-self:center }
  button { grid-template-columns:8px 1fr auto 41px; min-height:30px }
  button span,b { grid-column:auto }
}
</style>
