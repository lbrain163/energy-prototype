<script setup>
import Icon from './Icon.vue'
import { computed } from 'vue'

const props = defineProps({ project:Object })
defineEmits(['locate','ask'])
const active = computed(() => props.project.ports.filter(p => p.status === '充电中').length)
</script>

<template>
  <section class="station-overview">
    <div class="profile">
      <header><h2>电站概况</h2><span class="open">运营中</span></header>
      <div class="address">{{ project.address }}</div>
      <small>{{ project.stationId }} · 集中式 · 对外开放</small>
      <div class="readings">
        <button @click="$emit('ask','当前全站充电功率是多少？')">
          当前功率<strong>{{ project.loadKw }} <em>kW</em></strong>
        </button>
        <button @click="$emit('ask','哪些插座正在充电？')">
          正在充电<strong>{{ active }} <em>/ {{ project.total }} 个</em></strong>
        </button>
      </div>
    </div>
    <div class="notices">
      <header>
        <h2>插座告警 <span>{{ project.alerts.length }}</span></h2>
        <button @click="$emit('ask','哪些插座需要处理？')">询问告警<Icon name="chevronRight" :size="14"/></button>
      </header>
      <button class="notice" v-for="alert in project.alerts" :key="alert.portId" :data-level="alert.level"
        :title="'查看 ' + alert.portId + ' 插座详情'" @click="$emit('locate',alert.portId)">
        <Icon name="warning" :size="15"/>{{ alert.portId }} · {{ alert.title }}
        <time>{{ alert.time }}</time><Icon name="chevronRight" :size="14"/>
      </button>
    </div>
  </section>
</template>

<style scoped>
.station-overview { border:1px solid var(--line); border-radius:14px; background:white; padding:clamp(14px,1.5cqw,22px); display:grid; align-content:space-between; gap:14px; color:#61718d; font-size:13px }
header,h2,.notice,header button,.open { display:flex; align-items:center; gap:6px }
header { justify-content:space-between; margin-bottom:9px }
h2 { color:var(--ink); margin:0; font-size:16px; font-weight:650 }
h2 span { font-size:12px; padding:1px 6px; border-radius:6px; color:var(--danger); background:#ffebee }
.open { color:#058269; font-size:12px }
.open::before { content:''; width:7px; height:7px; border-radius:50%; background:#0eb48b }
.address { font-size:14px; color:#364762; margin-bottom:4px }
small { font-size:12px }
.readings { display:grid; grid-template-columns:1fr 1fr; margin-top:14px }
.readings button { text-align:left; font-size:12px }
.readings button + button { border-left:1px solid var(--line); padding-left:20px }
strong { display:block; color:var(--ink); margin-top:3px; font-size:21px; font-weight:650 }
em { font-size:13px; font-weight:500; color:#60708c; font-style:normal }
header button,.readings button:hover strong { color:var(--accent) }
header button { font-size:12px; gap:2px }
.notice { color:#ba2538; background:#fff3f4; border-radius:8px; width:100%; padding:9px 10px; font-weight:550; font-size:13px }
.notice[data-level="一般"] { color:#a76005; background:#fff7e9; margin-top:7px }
.notice:hover { box-shadow:inset 0 0 0 1px currentColor }
time { margin-left:auto; font-size:12px; font-weight:400 }
@container board (min-width:590px) and (max-width:855px) {
  .station-overview { grid-template-columns:1fr 1fr; gap:20px; align-items:center }
}
@container board (max-width:320px) {
  .notice { font-size:12px; padding:8px 5px; gap:3px }
  .address { font-size:13px }
}
</style>
