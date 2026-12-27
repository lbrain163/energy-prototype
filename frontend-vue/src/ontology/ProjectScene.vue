<script setup>
import Icon from './Icon.vue'
import hospital from './scenes/hospital.webp'
import office from './scenes/office.webp'
import charging from './scenes/charging.webp'
import wuhan from './scenes/wuhan.webp'
import solar from './equipment/solar.webp'
import storage from './equipment/storage.webp'
import diesel from './equipment/generator.webp'

const props = defineProps({ project:Object, selected:String, readings:Object })
defineEmits(['select'])
const art = { hospital, office, wuhan, charging }
const equipment = { solar, storage, diesel }
// 相对原图的百分比坐标。在任意尺寸下保持原图宽高比，标记始终指向同一栋楼。
const pins = {
  solar:[14,51], ward:[51,30], backup:[88,60], clinic:[51,66],
  ac:[40,12], upper:[66,43], lower:[44,68],
  zoneA:[26,29], zoneB:[74,29], zoneC:[25,62], zoneD:[75,62],
  shop1:[26,68], shop2:[30,25], shop3:[73,25], shop4:[76,68]
}
const lines = {
  line:'M 18 29 H 31 Q 35 29 35 37 V 42 Q 35 50 39 50 H 50',
  solar:'M 82 29 H 69 Q 65 29 65 37 V 42 Q 65 50 61 50 H 50',
  diesel:'M 18 76 H 31 Q 35 76 35 68 V 58 Q 35 50 39 50 H 50',
  storage:'M 82 76 H 69 Q 65 76 65 68 V 58 Q 65 50 61 50 H 50'
}
const alarm = node => props.project.alerts.find(item => item.area === node.name)
</script>

<template>
  <section class="project-scene" :aria-label="project.name + '场景'">
    <div v-if="project.id === 'grid'" class="network">
      <strong class="caption"><Icon name="network" :size="17"/>微电网组网</strong>
      <svg class="wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <g v-for="node in project.nodes.filter(n => lines[n.id])" :key="node.id">
          <path :d="lines[node.id]"/>
          <path v-if="parseFloat(node.value) > 0" :d="lines[node.id]" class="flow"/>
        </g>
      </svg>
      <button v-for="n in project.nodes" :key="n.id" class="point" :data-node="n.id"
        :aria-pressed="selected === n.id" @click="$emit('select',n)">
        <img v-if="equipment[n.id]" :src="equipment[n.id]" alt="">
        <Icon v-else :name="n.id" :size="34"/>
        <span><span class="label">{{ n.name }}<i v-if="alarm(n)" aria-label="有告警"></i></span><b>{{ n.value }}</b></span>
      </button>
    </div>
    <div v-else class="campus" :class="{factory:project.id === 'wuhan' || project.portUnit, station:project.portUnit}">
      <img :src="art[project.id]" :alt="project.portUnit ? '两轮电动车充电站示意图，四座车棚各有十个插座' : project.name + '建筑场景示意'">
      <button v-for="n in project.nodes" :key="n.id" class="pin" :class="{ alarm:alarm(n) }" :data-level="alarm(n)?.level" :data-node="n.id"
        :style="{left:pins[n.id][0]+'%',top:pins[n.id][1]+'%'}"
        :aria-pressed="selected === n.id" @click="$emit('select',n)">
        <span>
          <b>{{ n.name }}<small v-if="readings[n.name]">{{ readings[n.name] }}</small></b>
          <Icon name="chevronRight" :size="13"/>
        </span><i></i>
      </button>
    </div>
    <div class="online"><i></i>{{ project.portUnit ? '插座在线' : '设备在线' }} <b>{{ project.online }} / {{ project.total }}</b> {{ project.portUnit ? '个' : '台' }}</div>
  </section>
</template>

<style scoped>
.project-scene { container:scene / inline-size; position:relative; overflow:hidden; border-radius:14px; min-width:0; background:#f0f5fa; isolation:isolate; box-shadow:0 0 0 1px #dfE6f1 }
.campus,.network { position:relative; aspect-ratio:2/1 }
.campus > img { display:block; width:100%; height:100% }
.campus::after { content:''; pointer-events:none; position:absolute; inset:0; background:linear-gradient(transparent 76%,#192e4b54) }
.pin { --tone:#5455e7; --stem:clamp(9px,3.2cqw,35px); position:absolute; translate:-50% -100%; z-index:1; display:flex; align-items:center; flex-direction:column; overflow:visible; white-space:nowrap }
.pin span,.online,.caption { display:flex; align-items:center; gap:5px; font-size:13px; line-height:1.4; font-weight:550 }
.pin span { background:#fffffff5; padding:6px 7px 6px 10px; border-radius:7px; box-shadow:0 3px 12px #1d345337; color:var(--ink); transition:background .15s,color .15s }
.pin span::before,.online i,.point i { content:''; width:7px; height:7px; border-radius:50%; background:var(--tone) }
.pin svg { color:#63708b }
.pin b { font-weight:inherit }
.factory .pin { --stem:clamp(6px,2.35cqw,27px); --tone:#058a7b }
.factory .pin span { gap:8px; padding:5px 8px 5px 11px; text-align:left }
.factory .pin small { font-size:12px; font-weight:500; display:block }
.factory .pin.alarm[data-level="一般"] { --tone:#bf7106 }
.pin i { display:block; position:relative; width:2px; height:var(--stem); background:white; box-shadow:0 2px 4px #1529444d }
.pin i::after { content:''; position:absolute; left:-4px; top:calc(100% - 5px); width:10px; height:10px; border-radius:50%; background:var(--tone); border:2px solid white; box-shadow:0 0 0 5px color-mix(in srgb,var(--tone) 30%,transparent),0 2px 6px #18305266 }
.pin[data-node=ac] { flex-direction:column-reverse; translate:-50% 0 }
.pin[data-node=ac] i::after { top:-5px }
.pin[data-node=solar],.pin[data-node=backup] { --tone:#079677 }
.campus .pin.alarm { --tone:var(--danger) }
.pin:is(:hover,[aria-pressed=true]) span { color:#fff; background:var(--tone) }
.pin:is(:hover,[aria-pressed=true]) span::before { background:white }
.pin:is(:hover,[aria-pressed=true]) svg { color:inherit }
.online { position:absolute; bottom:13px; left:15px; padding:6px 10px; font-size:12px; color:white; background:#152f50c9; backdrop-filter:blur(8px); border-radius:7px; font-weight:400; pointer-events:none }
.online i { background:#50ebbd; margin-right:2px }
.network { background:radial-gradient(circle,#c5d4f58a .8px,transparent 1px) 0 0/15px 15px,radial-gradient(ellipse,#edf0ff,#f8fbff 82%) }
.caption { position:absolute; left:16px; top:14px; gap:7px; font-size:15px }
.caption svg { color:var(--accent) }
.network + .online { color:#4c637c; background:none; bottom:auto; top:10px; left:auto; right:9px }
.network + .online i { background:#0aae89 }
.wires { position:absolute; inset:0; width:100%; height:100%; stroke:#bbc8e4; fill:none }
.wires path { stroke-width:2; vector-effect:non-scaling-stroke }
.flow { stroke:#6571e8; stroke-dasharray:5 10; stroke-linecap:round }
@media(prefers-reduced-motion:no-preference) {
  .flow { animation:flow 1.1s linear infinite }
  @keyframes flow { to {stroke-dashoffset:-30} }
}
.point { position:absolute; top:29%; left:18%; translate:-50% -50%; width:24%; max-width:205px; display:flex; padding:clamp(10px,2cqw,25px) 5px; align-items:center; justify-content:center; gap:1.4cqw; border-radius:13px; border:1px solid #d8e1f2; background:white; box-shadow:0 5px 18px #30507e0d; font-size:clamp(12px,2cqw,16px); text-align:left; white-space:nowrap; color:#536680 }
.point img { width:31%; height:auto; aspect-ratio:1; object-fit:contain }
.point i { display:inline-block; background:var(--danger); margin-left:5px; vertical-align:middle }
.point svg { color:#5467d9; width:31% }
.point b { display:block; color:var(--ink); font-size:clamp(13px,2.35cqw,20px) }
.point[data-node=solar],.point[data-node=storage] { left:82% }
.point[data-node=diesel],.point[data-node=storage] { top:76% }
.point[data-node=load] { left:50%; top:50%; color:white; background:linear-gradient(130deg,#5276f2,#5a50d7); border:2px solid white; box-shadow:0 0 0 6px #565fe817,0 10px 22px #413dda23 }
.point[data-node=load] :is(b,svg) { color:white }
.point:is(:hover,[aria-pressed=true]) { border-color:#7476f8; box-shadow:0 0 0 4px #4e58d02b }
@container scene (max-width:540px) {
  .pin span { padding:4px 6px; font-size:11px; gap:3px }
  .pin span::before,.pin span svg { display:none }
  .factory .pin span { padding:3px 6px; gap:5px }
  .factory .pin span::before { display:block }
  .factory .pin small { font-size:11px }
  .online { bottom:6px; left:8px; font-size:11px; padding:3px 6px }
  .network { aspect-ratio:1.45 }
  .network + .online { top:6px; right:5px }
  .caption { left:10px; top:8px; font-size:13px }
  .point { width:26%; gap:1px; padding:5px 1px; flex-direction:column; text-align:center; font-size:11px; border-radius:9px }
  .point b { font-size:12px }
  .point img,.point svg { height:26px; width:26px }
}
@container scene (max-width:410px) {
  .factory .pin { --stem:5px; transform:translateY(3px) }
  .factory .pin span { line-height:1.15; padding:2px 5px }
  .factory .pin small { font-size:10px }
  .station .pin small { display:none }
  .factory + .online { font-size:10px; gap:3px }
}
@container scene (max-width:330px) {
  .network { aspect-ratio:1.24 }
  .point { font-size:10px }
}
</style>
