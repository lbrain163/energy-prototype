<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

// 坐标相对绘图区。贴边时优先换侧，空间不足再限制在图内。
const props = defineProps({ x:Number, y:Number })
const tip = ref(null)
let observer
function place() {
  const el = tip.value
  const plot = el.offsetParent
  if (!plot) return
  const w = plot.clientWidth, h = plot.clientHeight
  const x = props.x ?? w/2, y = props.y ?? h/2
  const dx = w - el.offsetWidth, dy = h - el.offsetHeight
  const side = x + 12 <= dx || (x < w/2 && x < el.offsetWidth+12)
  el.style.left = Math.max(0, Math.min(dx, side ? x + 12 : x - 12 - el.offsetWidth)) + 'px'
  el.style.top = Math.max(0, Math.min(dy, y - el.offsetHeight/2)) + 'px'
}
onMounted(()=>{
  place()
  observer = new ResizeObserver(place)
  observer.observe(tip.value)
  observer.observe(tip.value.parentElement)
})
watch(()=>[props.x,props.y],place,{flush:"post"})
onBeforeUnmount(()=>observer?.disconnect())
</script>
<template>
  <div ref="tip" class="chart-tooltip" aria-hidden="true"><slot/></div>
</template>
<style scoped>
.chart-tooltip {
  position:absolute; z-index:2; width:max-content; max-width:100%; padding:9px 12px; pointer-events:none;
  background:#192540f5; color:white; border-radius:8px; box-shadow:0 5px 18px #1724421c; font-size:12px
}
</style>
