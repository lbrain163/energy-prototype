<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import { ALARMS, WORK_ORDERS } from './energy.js'

const props = defineProps({ energy: Object, section: String, query: String })
const emit = defineEmits(['select', 'update:query', 'chat', 'device'])
const sections = computed(() => [
  ['events', 'bell', '告警事件', ALARMS.length],
  ['orders', 'orders', '运维工单', WORK_ORDERS.length],
  ['rules', 'settings', '告警规则', Object.keys(props.energy.rules).length],
  ['links', 'link', '联动动作', Object.keys(props.energy.links).length]
])
const pending = computed(() => ALARMS.filter(a => (props.energy.alarmStatus[a.id] ?? a.status) === '待处理'))

function focusAlarm(id) {
  emit('select', 'events')
  emit('update:query', id)
}
</script>

<template>
  <nav class="ops-panel" aria-label="运维导航">
    <button v-for="[key, icon, name, count] in sections" :key="key"
      :aria-current="section === key ? 'page' : undefined" @click="emit('select', key)">
      <Icon :name="icon" :size="17" />{{ name }}<span>{{ count }}</span>
    </button>
    <h3>待处理告警</h3>
    <button v-for="alarm in pending" :key="alarm.id" class="pending"
      :class="{ focused: section === 'events' && query === alarm.id }" @click="focusAlarm(alarm.id)">
      <i></i>
      <div>{{ alarm.name }}<small>{{ alarm.deviceCode }} · {{ alarm.occurTime.slice(11, 16) }}</small></div>
      <Icon name="chevronRight" :size="14" />
    </button>
    <p v-if="!pending.length"><Icon name="check" :size="15" />暂无待处理告警</p>
  </nav>
</template>

<style scoped>
.ops-panel { padding:2px 12px 16px; font-size:14px }
.ops-panel button, .ops-panel p { display:flex; align-items:center; gap:10px; width:100%; padding:0 11px; min-height:38px; border-radius:8px; text-align:left }
.ops-panel button { cursor:pointer; margin-bottom:3px; color:#45516a }
.ops-panel button:hover { background:#f4f6fa }
.ops-panel button[aria-current], .ops-panel button.focused { background:#eeefff; color:var(--accent,#5455e7); font-weight:600 }
.ops-panel span { margin-left:auto; font-size:12px; font-variant-numeric:tabular-nums; color:var(--muted,#758198) }
.ops-panel [aria-current] span { color:inherit }
.ops-panel h3 { border-top:1px solid var(--line,#e6eaf2); margin:17px 0 5px; padding:18px 10px 4px; font-size:12px; font-weight:500; color:var(--muted,#758198) }
.ops-panel .pending { padding:9px 10px; font-size:13px; gap:8px }
.pending i { flex:none; width:6px; height:6px; border-radius:50%; background:var(--danger); align-self:flex-start; margin-top:6px }
.pending div { flex:1 }
.pending small, .ops-panel p { display:block; font-weight:400; color:var(--muted,#758198); font-size:12px; margin:4px 0 0 }
.ops-panel p { display:flex; gap:6px }
</style>
