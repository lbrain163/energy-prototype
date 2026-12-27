<script setup>
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({ project:Object, zone:Object })
const emit = defineEmits(['zone','ask'])
const panel = ref(null)
const detail = ref(null)
const chosen = ref(props.project.ports[0])
const filter = ref('全部')
const states = ['全部','充电中','空闲','故障','离线','停用']
const scoped = computed(() => props.project.ports.filter(p => !props.zone || p.zone === props.zone.name))
const count = state => scoped.value.filter(p => state === '全部' || p.status === state).length
const rows = computed(() => props.project.nodes.map(zone => ({
  zone, ports:scoped.value.filter(p => p.zone === zone.name && (filter.value === '全部' || p.status === filter.value))
})).filter(row => row.ports.length))

function chooseState(state) {
  filter.value = state
  if (state !== '全部' && chosen.value.status !== state) chosen.value = rows.value[0].ports[0]
}
function choosePort(port) {
  chosen.value = port
  nextTick(() => detail.value.scrollIntoView({block:'nearest'}))
}
function locate(id) {
  emit('zone',null)
  filter.value = '全部'
  choosePort(props.project.ports.find(p => p.id === id))
}
function chooseZone(node) {
  filter.value = '全部'
  const target = node?.id === props.zone?.id ? null : node
  if (target) chosen.value = props.project.ports.find(p => p.zone === target.name)
  emit('zone',target)
  nextTick(() => panel.value.scrollIntoView({block:'nearest'}))
}
defineExpose({ chooseZone, locate })
</script>

<template>
  <section class="monitor" ref="panel" aria-label="插座监控">
    <header>
      <h2>插座监控
        <button v-if="zone" class="scope" aria-label="返回全站插座" @click="chooseZone(null)">
          {{ zone.name }} · {{ zone.value }}<Icon name="close" :size="14"/>
        </button>
      </h2>
      <div class="filters" role="group" aria-label="按插座状态筛选">
        <button v-for="state in states" :key="state" :data-state="state" :disabled="!count(state)" :aria-pressed="filter === state"
          @click="chooseState(state)">{{ state }} <b>{{ count(state) }}</b></button>
      </div>
    </header>
    <div class="body" :class="{compact:rows.length < 3}">
      <div class="matrix">
        <div class="row" v-for="row in rows" :key="row.zone.id">
          <button class="zone" :title="'询问' + row.zone.name + '运行情况'"
            @click="emit('ask',row.zone.question)">{{ row.zone.name }}<Icon name="chat" :size="13"/></button>
          <div class="ports">
            <button v-for="port in row.ports" :key="port.id" :data-port="port.id" :data-state="port.status"
              :aria-pressed="chosen.id === port.id" :aria-label="port.id + ' 插座 ' + port.status"
              @click="choosePort(port)">
              <b>{{ port.id }}</b><span>{{ port.power ? port.power + ' W' : port.status }}</span>
            </button>
          </div>
        </div>
      </div>
      <section class="port-info" ref="detail" aria-live="polite">
        <div class="title">
          <h3>{{ chosen.id }} 插座</h3><span :data-state="chosen.status">{{ chosen.status }}</span>
          <time>{{ chosen.updated }} 更新</time>
        </div>
        <dl>
          <div><dt>当前功率</dt><dd>{{ chosen.status === '离线' ? '—' : chosen.power + ' W' }}</dd></div>
          <div><dt>插座温度</dt><dd>{{ chosen.temp == null ? '—' : chosen.temp + ' ℃' }}</dd></div>
          <div><dt>充电时长</dt><dd>{{ chosen.minutes ? chosen.minutes + ' 分钟' : '—' }}</dd></div>
          <div><dt>本次电量</dt><dd>{{ chosen.minutes ? chosen.energy.toFixed(2) + ' kWh' : '—' }}</dd></div>
        </dl>
        <p v-if="chosen.reason" :data-state="chosen.status">{{ chosen.reason }}</p>
        <button class="ask" @click="emit('ask',chosen.id + ' 插座当前状态如何？')">
          <Icon name="chat" :size="15"/>询问 {{ chosen.id }} 插座<Icon name="arrowRight" :size="15"/>
        </button>
      </section>
    </div>
  </section>
</template>

<style scoped>
.monitor { background:white; border:1px solid var(--line); border-radius:14px; padding:clamp(12px,1.65cqw,21px); color:var(--ink) }
header,.filters,.filters button,.title,.ask,.title span,.zone { display:flex; align-items:center }
header { flex-wrap:wrap; justify-content:space-between; gap:9px; margin-bottom:14px }
h2,h3 { font-size:16px; font-weight:650; margin:0 }
[data-state] { --tone:var(--accent); --tint:#eef0ff; --dot:var(--tone) }
[data-state="充电中"] { --tone:#047968; --tint:#e6f8f2; --dot:#10ae87 }
[data-state="空闲"] { --tone:#3368bd; --tint:#ecf3ff; --dot:#4788ed }
[data-state="故障"] { --tone:#c53049; --tint:#fff0f2; --dot:#ef465d }
[data-state="离线"] { --tone:#626d82; --tint:#edf0f5; --dot:#98a4ba }
[data-state="停用"] { --tone:#a06406; --tint:#fff6df; --dot:#eca92a }
h2,.scope { display:flex; align-items:center; gap:8px }
.scope { color:var(--accent); background:#eef0ff; border-radius:6px; font-size:12px; font-weight:500; padding:4px 6px }
.filters button:disabled { opacity:.5; cursor:default }
.filters { flex-wrap:wrap; gap:3px }
.filters button,.title span { gap:5px; border-radius:6px; padding:5px 8px; font-size:12px; color:#576681 }
.filters b { font-weight:600 }
.filters button:not(:first-child)::before,.title span::before { content:''; width:7px; height:7px; border-radius:50%; background:var(--dot) }
.filters button:enabled:is(:hover,[aria-pressed=true]),.ports button,.title span { color:var(--tone); background:var(--tint) }
.body { display:grid; grid-template-columns:minmax(0,2.3fr) minmax(244px,1fr); gap:clamp(12px,1.75cqw,24px) }
.compact { grid-template-columns:minmax(0,1fr) }
.matrix { display:grid; align-content:start; gap:8px }
.row { display:grid; grid-template-columns:36px minmax(0,1fr); gap:7px; align-items:center }
.zone { gap:3px; justify-content:center; flex-direction:column; font-size:13px; font-weight:600; color:#586985 }
.zone svg { color:#9ba9c2 }
.zone:hover,.zone:hover svg { color:var(--accent) }
.ports { display:grid; grid-template-columns:repeat(10,minmax(0,1fr)); gap:clamp(4px,.6cqw,9px) }
.ports button { display:grid; justify-items:center; gap:2px; padding:6px 0; border-radius:8px; font-size:11px; line-height:1.4; white-space:nowrap }
.ports b { font-size:13px; font-weight:650 }
.ports button:hover { box-shadow:inset 0 0 0 1px var(--tone) }
.ports button[aria-pressed=true] { background:var(--tone); color:white }
.port-info { background:#f7f9fd; padding:14px; border-radius:10px; display:flex; flex-direction:column; gap:10px; font-size:12px; color:#677895; scroll-margin:12px }
.title { gap:8px }
.title span { padding:3px 6px }
.title time { margin-left:auto; font-size:11px }
h3,dd { color:var(--ink) }
dl { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin:auto 0 }
dd { font-size:15px; margin:3px 0 0; font-weight:600 }
p { margin:0; color:var(--tone) }
.ask { gap:6px; padding:8px 10px; border-radius:7px; background:#eaedff; color:var(--accent); font-size:13px }
.ask:hover { background:#dfe3ff }
.ask svg:last-child { margin-left:auto }
@container board (min-width:851px) {
  .compact .port-info { display:grid; grid-template-columns:1fr 2fr auto; align-items:center; gap:6px 20px }
  .compact dl { grid-template-columns:repeat(4,1fr) }
  .compact p { grid-row:2; grid-column:1/-1 }
}
@container board (max-width:850px) {
  .body { grid-template-columns:minmax(0,1fr) }
  dl { grid-template-columns:repeat(4,1fr) }
}
@container board (max-width:560px) {
  .ports { grid-template-columns:repeat(5,minmax(0,1fr)) }
  .filters { display:grid; grid-template-columns:repeat(3,1fr); width:100% }
  .filters button { justify-content:center; padding-inline:2px }
  .row { grid-template-columns:25px minmax(0,1fr) }
  dl { grid-template-columns:repeat(2,1fr) }
  .port-info { padding:11px }
}
</style>
