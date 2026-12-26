<script setup>
import {fmt,share} from './workbenchStats.js'
defineProps({value:Number,total:Number,name:String,unit:String,lines:Array})
</script>
<template>
  <div class="dial">
    <div class="face">
      <svg viewBox="0 0 200 128" aria-hidden="true">
        <path d="M20 112 A82 82 0 1 1 180 112" stroke="#e9eff7"/>
        <path d="M20 112 A82 82 0 1 1 180 112" stroke="currentColor" pathLength="100"
          :stroke-dasharray="(100*value/total)+' 100'" :visibility="value?'visible':'hidden'"/>
        <path d="M35 109 A67 67 0 1 1 165 109" stroke="#acbace" style="stroke-width:4;stroke-linecap:butt" stroke-dasharray="1 6"/>
      </svg>
      <strong>{{ share(value,total) }}</strong>
      <small>{{ name }}</small>
    </div>
    <div class="counts">
      <div v-for="[label,n] in lines" :key="label">
        <span>{{ label }}</span>
        <b>{{ fmt(n) }} <small>{{ unit }}</small></b>
      </div>
    </div>
  </div>
</template>
<style scoped>
.dial { display:flex; align-items:center; justify-content:center; gap:clamp(12px,4%,32px); min-height:146px; margin-block:auto; padding:8px 0; container:dial / inline-size }
.face { flex:none; display:grid; width:min(48%,210px); position:relative; justify-items:center; text-align:center }
.face svg { color:#0aa48e; fill:none; stroke-width:16; stroke-linecap:round; width:100% }
.face strong,.face small { position:absolute }
.face strong { top:47%; color:var(--ink); font-size:clamp(16px,5.6cqw,26px) }
.face small { top:77% }
small,.counts span { font-size:12px; color:#667793; font-weight:400 }
.counts { flex:1; max-width:190px; display:grid; gap:14px }
.counts span::before { content:''; display:inline-block; margin:0 7px 1px 0; width:8px; height:8px; border-radius:4px; background:#08ac91 }
.counts div+div span::before { background:#b2bfd3 }
.counts b { display:block; font-size:clamp(15px,4.4cqw,20px); color:var(--ink) }
@container dial (max-width:300px) {
  .face { width:45% }
  .face small { font-size:10px }
}
</style>
