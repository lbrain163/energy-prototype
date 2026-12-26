<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import { ALARMS, alarmReading } from './energy.js'

const props = defineProps({ energy: Object, section: String, query: String })
const emit = defineEmits(['select'])
const sections = [
  ['events', 'bell', '告警与任务'],
  ['reports', 'chart', '数据报表'],
  ['logs', 'book', '日志中心']
]
const current = computed(() => ['reports','logs'].includes(props.section) ? props.section : 'events')
const pending = computed(() => ALARMS.filter(a => props.energy.alarmStatus[a.id] === '待处理'))
const faults = computed(() => ALARMS.map(alarm => ({alarm, signal:alarmReading(props.energy,alarm)}))
  .filter(item => item.signal?.abnormal))
</script>

<template>
  <nav class="ops-panel" aria-label="运维导航">
    <button v-for="[key, icon, name] in sections" :key="key"
      :aria-current="current === key ? 'page' : undefined" @click="emit('select', key)">
      <Icon :name="icon" :size="17" />{{ name }}
    </button>
    <h3>待处理告警</h3>
    <button v-for="alarm in pending" :key="alarm.id" class="pending"
      :class="{ focused: section === 'events' && query === alarm.id }" @click="emit('select','events',alarm.id)">
      <i></i>
      <div>{{ alarm.name }}<small>{{ alarm.deviceCode }} · {{ alarm.occurTime.slice(11, 16) }}</small></div>
      <Icon name="chevronRight" :size="14" />
    </button>
    <p v-if="!pending.length"><Icon name="check" :size="15" />暂无待处理告警</p>
    <h3>当前越限</h3>
    <button v-for="{ alarm, signal } in faults" :key="alarm.id" class="pending"
      :class="{ focused: section === 'events' && query === alarm.deviceCode }"
      @click="emit('select','events',alarm.deviceCode)">
      <i></i>
      <div>{{ alarm.deviceCode }}<small>{{ signal.name }} · {{ signal.high ? '偏高' : '偏低' }}</small></div>
      <b>{{ signal.display }}</b>
    </button>
    <p v-if="!faults.length"><Icon name="check" :size="15" />暂无越限信号</p>
  </nav>
</template>

<style scoped>
.ops-panel { padding:2px 12px 16px; font-size:14px }
.ops-panel button, .ops-panel p { display:flex; align-items:center; gap:10px; width:100%; padding:0 11px; min-height:38px; border-radius:8px; text-align:left }
.ops-panel button { cursor:pointer; margin-bottom:3px; color:#45516a }
.ops-panel button:hover { background:#f4f6fa }
.ops-panel button[aria-current], .ops-panel button.focused { background:#eeefff; color:var(--accent,#5455e7); font-weight:600 }
.pending b { color:var(--danger); font-size:13px; font-variant-numeric:tabular-nums; font-weight:600 }
.ops-panel h3 { border-top:1px solid var(--line,#e6eaf2); margin:17px 0 5px; padding:18px 10px 4px; font-size:12px; font-weight:500; color:var(--muted,#758198) }
.ops-panel .pending { padding:9px 10px; font-size:13px; gap:8px }
.pending i { flex:none; width:6px; height:6px; border-radius:50%; background:var(--danger); align-self:flex-start; margin-top:6px }
.pending div { flex:1 }
.pending small, .ops-panel p { display:block; font-weight:400; color:var(--muted,#758198); font-size:12px; margin:4px 0 0 }
.ops-panel p { display:flex; gap:6px }
</style>
