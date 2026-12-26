<script setup>
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import OpsTrends from './OpsTrends.vue'
import { alarmReading } from './energy.js'
import { log } from './opsLog.js'
import { equipmentImage } from './equipment.js'

const props = defineProps({ energy:Object, row:Object, section:String, expanded:String, selected:Boolean })
const emit = defineEmits(['select', 'update:expanded', 'ask', 'device'])
const { device, site, alarm, order } = props.row
const signal = computed(() => alarm && alarmReading(props.energy,alarm))
const event = props.section === 'events'
const rule = props.section === 'rules'
const details = ref(null)
const isOpen = type => props.expanded === type + props.row.key
async function toggle(type) {
  emit('update:expanded',isOpen(type) ? '' : type + props.row.key)
  await nextTick()
  if (!details.value) return
  const { top, height } = details.value.getBoundingClientRect()
  if (top + height > window.innerHeight) details.value.scrollIntoView({block:height > window.innerHeight * .6 ? 'start' : 'nearest'})
}
function confirmAlarm() {
  props.energy.alarmStatus[alarm.id] = '已确认'
  log(props.energy,'已确认告警 ' + alarm.id + ' · ' + alarm.name,'告警工单')
}
function updateOrder() {
  const state = props.row.state === '待处理' ? '处理中' : '已完成'
  props.energy.orderStatus[order.id] = state
  log(props.energy,'工单 ' + order.id + ' · ' + order.name + ' · ' + state,'告警工单')
}
</script>

<template>
  <article class="ops-record" :class="{ selected }">
    <div class="summary">
      <img :src="equipmentImage(device)" alt="">
      <div class="facts">
        <div class="heading">
          <h3>{{ row.title }}</h3>
          <span v-if="event" :data-label="alarm.severity">{{ alarm.severity }}</span>
          <span v-if="rule" data-label="已启用">已启用</span>
          <span v-else-if="row.state" :data-label="row.state">{{ row.state }}</span>
        </div>
        <div class="location">
          <button @click="emit('device')">{{ device.name }}</button><i></i>{{ site.name }}
        </div>
        <div class="info" v-if="event">
          <time>{{ alarm.occurTime }}</time><i></i>触发时{{ alarm.variable }} {{ alarm.value }}
        </div>
        <div class="info" v-else-if="order && !rule">负责人 {{ order.assignee }}<i></i>优先级 {{ order.priority }}</div>
      </div>
      <div v-if="signal?.abnormal" class="live">
        <strong><Icon name="warning" :size="16"/>当前{{ signal.name }} <b>{{ signal.display }}</b></strong>
        <span>正常范围 {{ signal.range }} · {{ signal.deviation }}</span>
      </div>
      <div v-else-if="event && row.state === '已恢复'" class="live restored">
        <strong><Icon name="check" :size="16"/>告警已恢复</strong>
        <span>{{ signal?.value != null ? '当前' + signal.name + ' ' + signal.display : '暂无实时读数，可查看历史采样' }}</span>
      </div>
    </div>
    <div class="bottom">
      <div class="relations" v-if="alarm">
        <span v-if="event">{{ alarm.id }}</span>
        <button v-else @click="emit('select','events',alarm.id)">{{ alarm.id }} · {{ alarm.name }}</button>
        <template v-if="order">
          <Icon name="arrowRight" :size="14" />
          <span v-if="section === 'orders'">{{ order.id }}</span>
          <button v-else :title="order.name" @click="emit('select','orders', order.id)">{{ order.id }}</button>
        </template>
        <template v-else><i></i>暂无关联工单</template>
      </div>
      <div class="actions">
        <button v-if="event && row.state === '待处理'" class="confirm" @click="confirmAlarm"><Icon name="check" :size="15"/>确认告警</button>
        <button v-if="event" :aria-expanded="isOpen('rule')" @click="toggle('rule')">
          <Icon name="rules" :size="15"/>{{ isOpen('rule') ? '收起规则' : '查看规则' }}
        </button>
        <template v-if="section === 'orders'">
          <button v-if="row.state !== '已完成'" class="confirm" @click="updateOrder">{{ row.state === '待处理' ? '开始处理' : '标记完成' }}</button>
          <button v-if="!energy.links[device.id]" @click="emit('ask','联动 ' + device.id + ' 工单 ' + order.id)">配置联动</button>
        </template>
        <button v-if="alarm" :aria-expanded="isOpen('trend')" @click="toggle('trend')">
          <Icon name="chart" :size="16"/>{{ isOpen('trend') ? '收起趋势' : '查看趋势' }}
        </button>
        <button @click="emit('device')"><Icon name="devices" :size="15"/>设备监控</button>
        <button class="ask" @click="emit('ask')"><Icon name="chat" :size="15"/>会话处置</button>
      </div>
    </div>
    <div v-if="isOpen('rule')" ref="details" class="expand rule">
      <Icon name="rules" :size="17"/>{{ row.rule || '该设备尚未配置告警规则' }}
      <button v-if="row.rule" @click="emit('select','rules',device.id)">查看规则详情</button>
      <button v-else @click="emit('ask','启用 ' + device.id + ' 告警规则')">会话配置</button>
    </div>
    <div v-if="isOpen('trend')" ref="details" class="expand">
      <OpsTrends :energy="energy" :device="device" :alarm="alarm"/>
    </div>
  </article>
</template>

<style scoped>
.ops-record { padding:18px var(--edge); border-top:1px solid var(--line); font-size:13px }
.ops-record.selected { background:#fafaff; box-shadow:inset 3px 0 var(--accent) }
.summary,.heading,.location,.info,.live strong,.bottom,.relations,.actions,.actions button,.rule { display:flex; align-items:center }
.summary { gap:14px }
.summary img { width:62px; height:68px; object-fit:contain; padding:4px; border-radius:10px; background:linear-gradient(#f8faff,#eef2fa) }
.facts { flex:1 }
.heading,.location,.info,.bottom,.relations,.actions,.rule { flex-wrap:wrap; gap:8px }
.heading h3 { margin:0; font-size:16px; line-height:1.55; font-weight:650 }
.heading span { font-size:12px; font-weight:500; padding:2px 7px; border-radius:5px; background:#eef2ff; color:#4662cc }
.heading [data-label="已恢复"],.heading [data-label="已完成"],.heading [data-label="已启用"] { background:#e8f8f1; color:#008263 }
.heading [data-label="待处理"] { background:#fff3df; color:#b86605 }
.heading [data-label="严重"],.heading [data-label="重要"] { background:#ffebee; color:var(--danger) }
.heading [data-label="重要"] { color:#c74b23; background:#fff0e8 }
.location,.info { margin-top:6px; color:#62728b }
.info { font-size:12px; color:#71809a }
.location button,.relations button,.rule button { color:var(--accent) }
.location button:hover,.relations button:hover,.rule button:hover { text-decoration:underline }
i { width:1px; height:11px; background:#d7deea }
.live { background:#fff5f6; color:var(--danger); border:1px solid #ffdde1; width:310px; padding:10px 14px; border-radius:9px; font-variant-numeric:tabular-nums }
.live strong { gap:6px; font-weight:550 }
.live b { font-size:18px; margin-left:auto }
.live span { display:block; font-size:12px; margin-top:6px; color:#99545e }
.restored { color:#078365; border-color:#d9f0e9; background:#f5fcf9 }
.restored span { color:#577971 }
.bottom { margin-top:13px; gap:12px }
.relations { font-size:12px; color:#657693 }
.actions { margin-left:auto }
.actions button { gap:5px; padding:6px 10px; height:32px; border-radius:7px; color:#455674; border:1px solid var(--line); background:white; justify-content:center }
.actions .confirm,.actions button:hover,.actions [aria-expanded=true] { color:var(--accent); border-color:#c8ceff; background:#f5f6ff }
.actions .confirm:hover { background:#e9ebff }
.actions .ask { background:var(--accent); color:white; border-color:var(--accent) }
.actions .ask:hover { background:#4546d5; color:white; border-color:#4546d5 }
.expand { margin-top:13px; background:#f6f8fd; border-radius:10px; padding:13px; scroll-margin-top:60px }
.rule { padding:16px; color:#435272 }
.rule button { margin-left:auto }
@container ops-main (max-width:810px) {
  .summary { gap:10px }
  .summary img { width:46px; height:56px }
  .live { width:265px; padding:9px }
  .actions { gap:6px }
  .actions button { padding:5px 8px; font-size:12px }
}
@container ops-main (max-width:640px) {
  .summary { flex-wrap:wrap }
  .ops-record { padding-block:14px }
  .live { width:100%; min-width:0 }
  .heading h3 { font-size:15px }
  .heading,.location,.info { gap:5px; font-size:12px }
  .location,.info { margin-top:4px }
  .actions { width:100% }
  .actions button { padding:4px; flex:1 0 84px }
  .expand { padding:7px; margin-inline:-5px }
}
</style>
