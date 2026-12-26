<script setup>
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import SignalTrend from './SignalTrend.vue'

const props = defineProps({ energy:Object, device:Object, signals:Array })
defineEmits(['close'])
const collapsed = ref(new Set())
const allClosed = computed(() => collapsed.value.size === props.signals.length)
const ordered = computed(() => [...props.signals].sort((a,b) => Number(b.abnormal) - Number(a.abnormal)))

function toggle(key) {
  if (!collapsed.value.delete(key)) collapsed.value.add(key)
}
function toggleAll() {
  collapsed.value = new Set(allClosed.value ? [] : props.signals.map(row => row.key))
}
</script>

<template>
  <aside class="signal-monitor" aria-label="信号监测">
    <div class="monitor-body">
      <div class="monitor-title">
        <h2><Icon name="activity" :size="18"/>信号监测<span>{{ signals.length }}</span></h2>
        <button @click="toggleAll">{{ allClosed ? '全部展开' : '全部收起' }}</button>
        <button class="hide-panel" title="关闭监测面板" aria-label="关闭监测面板" @click="$emit('close')">
          <Icon name="panel" :size="17"/>
        </button>
      </div>
      <div class="cards">
        <SignalTrend v-for="signal in ordered" :key="signal.key" :signal="signal" :device="device" :energy="energy"
                     :collapsed="collapsed.has(signal.key)" @toggle="toggle(signal.key)"/>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.signal-monitor { container:monitor / inline-size; --space:14px; color:var(--ink); margin-bottom:18px }
.monitor-title,.monitor-title h2,.monitor-title button { display:flex; align-items:center; gap:7px }
.monitor-title { padding:0 0 12px; gap:10px }
.monitor-title h2 { margin:0 auto 0 0; color:#18243e; font-weight:650; font-size:16px }
.monitor-title h2 svg { color:var(--accent) }
.monitor-title h2 span { padding:1px 7px; font-size:12px; font-weight:600; color:var(--accent); background:#e8eaff; border-radius:7px }
.monitor-title button { color:#66738c; font-size:12px }
.monitor-title button:hover { color:var(--accent) }
.hide-panel { padding:4px; transform:scaleX(-1) }
.cards { display:grid; align-items:start; grid-template-columns:repeat(auto-fit,minmax(min(268px,100%),1fr)); gap:12px }
@container monitor (min-width:548px) and (max-width:827px) {
  .cards > :last-child:nth-child(odd) { grid-column:1 / -1 }
}
@container device-view (min-width:930px) {
  .signal-monitor { position:absolute; inset:0 0 0 auto; width:var(--monitor-width); border-left:1px solid var(--line); background:#f4f6fc; margin:0 }
  .monitor-body { position:sticky; top:0; display:flex; flex-direction:column; max-height:100cqh }
  .monitor-title { padding:18px calc(var(--space) + 3px) 13px; flex:none }
  .cards { overflow:auto; scrollbar-width:thin; padding:0 var(--space) var(--space) }
}
</style>
