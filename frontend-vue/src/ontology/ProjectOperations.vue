<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({ project:Object })
defineEmits(['ask'])
const states = [
  {key:'running', name:'运行中', color:'#13ab91'},
  {key:'standby', name:'待机', color:'#538ff1'},
  {key:'fault', name:'故障', color:'#e6354c'},
  {key:'offline', name:'离线', color:'#a4afc2'}
]
const ring = computed(() => {
  let end = 0
  const stops = states.map(({key,color}) => {
    const start = end
    end += 100 * props.project.states[key] / props.project.total
    return color + ' ' + start + '% ' + end + '%'
  })
  return 'conic-gradient(' + stops.join(',') + ')'
})
</script>

<template>
  <div class="operations">
    <section>
      <header>
        <h3>设备运行</h3>
        <small>在线率 {{ (project.online / project.total * 100).toFixed(1) }}%</small>
        <button @click="$emit('ask','当前设备运行情况如何？')">询问设备<Icon name="chevronRight" :size="14"/></button>
      </header>
      <div class="devices">
        <div class="ring" :style="{background:ring}">
          <strong>{{ project.total }}</strong>设备总数
        </div>
        <dl>
          <div v-for="state in states" :key="state.key" :style="{'--dot':state.color}">
            <dt>{{ state.name }}</dt>
            <dd :class="{fault:state.key==='fault' && project.states.fault}">{{ project.states[state.key] }} <span>台</span></dd>
          </div>
        </dl>
      </div>
    </section>
    <section>
      <header>
        <h3>运维工单</h3>
        <small>完成率 {{ project.completion }}</small>
        <button @click="$emit('ask','当前运维工单完成情况如何？')">询问工单<Icon name="chevronRight" :size="14"/></button>
      </header>
      <div class="orders">
        <div class="summary">
          <span>工单总数 <b>{{ project.orderTotal }}</b></span>
          <span>已完成 <b>{{ project.orderDone }}</b></span>
          <span>未完成 <b>{{ project.orderTotal - project.orderDone }}</b></span>
        </div>
        <button v-for="order in project.orders" :key="order.name"
          :title="'询问' + order.name + '工单'" @click="$emit('ask','当前' + order.name + '工单完成情况如何？')">
          {{ order.name }}工单
          <span class="track"><i :style="{width:100 * order.done / order.total + '%'}"/></span>
          <span><b>{{ order.done }}</b> / {{ order.total }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.operations { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; container:operations / inline-size }
section { display:flex; flex-direction:column; padding:16px 18px; border-radius:14px; border:1px solid var(--line); background:white; color:#52617c; font-size:13px }
header,header button,.devices,.ring,dt,.summary,.orders button { display:flex; align-items:center }
header { gap:9px }
h3 { color:var(--ink); font-size:16px; font-weight:600; margin:0 }
small { color:#06836e; background:#e9f9f5; font-size:12px; padding:2px 7px; border-radius:6px }
header button { margin-left:auto; color:var(--accent); font-size:12px; gap:2px }
header button:hover { text-decoration:underline }
.devices,.orders { flex:1; margin-top:13px }
.devices { gap:9%; padding-inline:4% }
.ring { width:clamp(92px,12cqw,122px); aspect-ratio:1; border-radius:50%; position:relative; isolation:isolate; flex-direction:column; justify-content:center; font-size:12px }
.ring::before { content:''; position:absolute; inset:9%; border-radius:50%; background:white; z-index:-1 }
strong { font-size:24px; color:var(--ink); font-weight:650 }
dl { flex:1; margin:0; display:grid; gap:8px }
dl div { display:flex; justify-content:space-between }
dt { gap:8px }
dt::before { content:''; width:8px; height:8px; background:var(--dot); border-radius:50% }
dd,b { margin:0; color:var(--ink); font-size:15px; font-weight:600 }
dd.fault { color:var(--danger) }
dd span { font-size:12px; font-weight:400 }
.summary { justify-content:space-between; margin-bottom:6px; font-size:12px }
.summary b { margin-left:4px; font-size:18px }
.summary span:nth-child(2) b { color:#008872 }
.summary span:last-child b { color:#b46714 }
.orders button { width:100%; gap:15px; font-size:13px; min-height:30px }
.orders button:hover { color:var(--accent) }
.track { flex:1; background:#eef2f8; border-radius:4px; height:7px }
.track i { display:block; height:100%; background:var(--accent); border-radius:inherit }
.orders button:nth-of-type(2) i { background:#438cef }
.orders button:nth-of-type(3) i { background:#15aa97 }
.orders button > span:last-child { width:52px; text-align:right }
.orders button b { font-size:14px }
@container operations (max-width:680px) {
  section { grid-column:1/-1; padding:14px }
  .devices { justify-content:space-evenly }
  dl { max-width:190px }
}
@container operations (max-width:310px) {
  header { gap:5px }
  small { font-size:11px; padding:2px 4px }
  .devices { padding:0 }
  .summary b { display:block; margin-left:0 }
}
</style>
