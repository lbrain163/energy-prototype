<script setup>
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { equipmentImage } from './equipment'

const props = defineProps({ device:Object, status:String, connected:Boolean })
const image = computed(() => equipmentImage(props.device))
const imageMask = computed(() => `url("${image.value}")`)
const preview = ref(null)
</script>

<template>
  <button class="device-visual" :class="{ active:connected, fault:status === '异常' }"
          :aria-label="'放大查看' + device.name + '示意图'" @click="preview.showModal()">
    <svg class="base" viewBox="0 0 230 50" aria-hidden="true">
      <ellipse cx="115" cy="25" rx="93" ry="17" fill="currentColor" opacity=".08"/>
      <g fill="none" stroke="currentColor">
        <ellipse cx="115" cy="25" rx="93" ry="17" opacity=".3"/>
        <ellipse cx="115" cy="25" rx="108" ry="22" opacity=".2"/>
        <ellipse class="trace" cx="115" cy="25" rx="108" ry="22" pathLength="100"
                 stroke-width="2" stroke-linecap="round" stroke-dasharray="9 41" />
      </g>
    </svg>
    <span class="product" :style="{ '--image': imageMask }">
      <img :src="image" :alt="device.name + '示意图'">
    </span>
    <Icon class="zoom" name="expand" :size="16"/>
  </button>
  <dialog ref="preview" :aria-label="device.name + '示意图'" @click.self="preview.close()">
    <div>
      <strong>{{ device.name }} · 设备示意图</strong>
      <button aria-label="关闭图片" @click="preview.close()"><Icon name="close" :size="22"/></button>
    </div>
    <img :src="image" :alt="device.name">
  </dialog>
</template>

<style scoped>
.device-visual {
  position:relative; isolation:isolate; overflow:hidden; min-height:192px; cursor:zoom-in;
  border-radius:11px; color:#8293b4; background:radial-gradient(ellipse at 50% 15%,#fff,#eff4ff 76%,#eaf1ff)
}
.device-visual.active { color:#5472ff }
.device-visual.fault { color:#ec4653 }
.device-visual::before {
  content:''; position:absolute; inset:25% -50% -30%; transform:perspective(135px) rotateX(53deg);
  background:linear-gradient(#c5d4f6 1px, transparent 1px),linear-gradient(90deg,#c5d4f6 1px, transparent 1px);
  background-size:22px 22px; mask-image:linear-gradient(transparent 10%,#000 90%); opacity:.7
}
.base { position:absolute; bottom:5%; width:92%; height:23%; left:4% }
.product { position:absolute; inset:7% 9% 13% }
.product img { width:100%; height:100%; object-fit:contain; filter:drop-shadow(0 7px 6px #29467528) }
.zoom { position:absolute; right:10px; top:10px; color:#7386a9 }
.device-visual:hover .zoom { color:var(--accent) }
@container (max-width:555px) {
  .zoom { top:3px; right:3px; width:14px; height:14px; background:#ffffffdb; border-radius:3px }
}
.device-visual:not(.active) .trace { display:none }
@media (prefers-reduced-motion:no-preference) {
  dialog[open] img { animation:reveal .28s ease-out }
  .active .trace { animation:orbit 8s linear infinite }
  .active .product::after {
    content:''; position:absolute; inset:0; mask:var(--image) center/contain no-repeat;
    background:linear-gradient(transparent 43%,#99dcff55 49%,#eeffffa8 50%,transparent 51%) center top/100% 250%;
    animation:scan 5s ease-in-out infinite
  }
}
@keyframes reveal { from { opacity:0; transform:translateY(10px) } }
@keyframes orbit { to { stroke-dashoffset:-100 } }
@keyframes scan { 0% { background-position:center bottom } 70%,100% { background-position:center top } }
dialog { width:min(90vw,610px); padding:20px; border:none; border-radius:18px; color:var(--ink); background:linear-gradient(white,#edf3ff) }
dialog::backdrop { background:#10224166 }
dialog div { display:flex; align-items:center; justify-content:space-between; font-size:16px }
dialog button { padding:4px }
dialog img { display:block; width:100%; height:min(70dvh,530px); padding:20px; object-fit:contain }
</style>
