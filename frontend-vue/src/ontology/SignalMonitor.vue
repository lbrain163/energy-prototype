<script setup>
import { computed, nextTick, ref } from 'vue'
import Chat from './Chat.vue'
import Icon from './Icon.vue'
import SignalTrend from './SignalTrend.vue'

const props = defineProps({
  energy:Object, device:Object, signals:Array, session:Object, active:String, connected:Boolean
})
const emit = defineEmits(['close','select'])
const tabs = [
  { id:'monitor', title:'信号监测', icon:'activity' },
  { id:'chat', title:'会话', icon:'chat' }
]
const closeLabel = computed(() => props.active === 'chat' ? '关闭会话面板' : '关闭监测面板')
const body = ref(null)
const chat = ref(null)
const collapsed = ref(new Set())
const allClosed = computed(() => collapsed.value.size === props.signals.length)
const ordered = computed(() => [...props.signals].sort((a,b) => Number(b.abnormal) - Number(a.abnormal)))

function toggle(key) {
  if (!collapsed.value.delete(key)) collapsed.value.add(key)
}
function toggleAll() {
  collapsed.value = new Set(allClosed.value ? [] : props.signals.map(row => row.key))
}
function moveTab() {
  emit('select', props.active === 'chat' ? 'monitor' : 'chat')
  nextTick(() => body.value.querySelector('[aria-selected="true"]').focus())
}
function focusChat() {
  body.value.scrollIntoView({ block:'nearest' })
  chat.value?.focus()
}
defineExpose({focusChat})
</script>

<template>
  <aside class="signal-monitor" aria-label="设备监测与会话">
    <div ref="body" class="monitor-body">
      <div class="monitor-title">
        <div role="tablist" aria-label="设备侧栏" @keydown.left.prevent="moveTab" @keydown.right.prevent="moveTab">
          <button v-for="tab in tabs" :key="tab.id" role="tab" :id="'tab-'+tab.id"
                  :aria-label="tab.title" :aria-selected="active===tab.id" :aria-controls="'pane-'+tab.id"
                  :tabindex="active===tab.id ? 0 : -1" @click="emit('select',tab.id)">
            <Icon :name="tab.icon" :size="17"/>{{ tab.title }}
            <span v-if="tab.id==='monitor' && connected">{{ signals.length }}</span>
          </button>
        </div>
        <button v-if="active==='monitor' && connected" @click="toggleAll">{{ allClosed ? '全部展开' : '全部收起' }}</button>
        <button class="hide-panel" :title="closeLabel" :aria-label="closeLabel" @click="emit('close')">
          <Icon name="panel" :size="17"/>
        </button>
      </div>
      <div v-show="active==='monitor'" class="cards" id="pane-monitor" role="tabpanel" aria-labelledby="tab-monitor">
        <template v-if="connected">
          <SignalTrend v-for="signal in ordered" :key="signal.key" :signal="signal" :device="device" :energy="energy"
                       :collapsed="collapsed.has(signal.key)" @toggle="toggle(signal.key)"/>
        </template>
        <p v-else>{{ device.online ? '设备待接入' : '设备离线' }}，暂无实时信号量。</p>
      </div>
      <div v-show="active==='chat'" id="pane-chat" role="tabpanel" aria-labelledby="tab-chat">
        <Chat v-if="active==='chat'" ref="chat" :device="device" :session="session" :energy="energy"/>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.signal-monitor { container:monitor / inline-size; --space:14px; color:#18243e; margin-bottom:18px }
.monitor-title,[role=tablist],.monitor-title button { display:flex; align-items:center; gap:6px }
.monitor-title { margin-bottom:12px; gap:8px; border-bottom:1px solid var(--line); flex:none }
[role=tablist] { margin-right:auto; gap:16px }
.monitor-title button { color:#66738c; font-size:12px; white-space:nowrap }
.monitor-title button:hover { color:var(--accent) }
.monitor-title [role=tab] { position:relative; height:46px; font-size:14px; font-weight:550; gap:5px }
.monitor-title [aria-selected=true] { color:var(--accent) }
[aria-selected=true]::after { content:''; position:absolute; height:2px; bottom:-1px; left:0; right:0; background:currentColor }
[role=tab] span { padding:1px 5px; font-size:11px; font-weight:600; background:#e9ecf6; border-radius:5px }
[aria-selected=true] span { background:#e8eaff }
.hide-panel { padding:4px; transform:scaleX(-1) }
.cards { display:grid; align-items:start; grid-template-columns:repeat(auto-fit,minmax(min(268px,100%),1fr)); gap:12px }
.cards p { color:var(--muted); text-align:center; padding:36px 0 }
#pane-chat { min-height:0; height:min(580px,calc(100cqh - 68px)); background:white; border:1px solid var(--line); border-radius:14px; overflow:hidden }
@container monitor (max-width:300px) {
  [role=tablist] { gap:10px }
  .monitor-title [role=tab] { font-size:13px; gap:4px }
}
@container monitor (min-width:548px) and (max-width:827px) {
  .cards > :last-child:nth-child(odd) { grid-column:1 / -1 }
}
@container device-view (min-width:930px) {
  .signal-monitor { position:absolute; inset:0 0 0 auto; width:var(--monitor-width); border-left:1px solid var(--line); background:#f4f6fc; margin:0 }
  .monitor-body { position:sticky; top:0; display:flex; flex-direction:column; max-height:100cqh }
  .monitor-title { padding:0 var(--space); background:white }
  .cards { overflow:auto; scrollbar-width:thin; padding:0 var(--space) var(--space) }
  #pane-chat { height:calc(100cqh - 47px); margin-top:-12px; border:0; border-radius:0 }
}
</style>
