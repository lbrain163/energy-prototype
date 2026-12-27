<script setup>
import MetricSelect from './MetricSelect.vue'
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Chat from './Chat.vue'
import ProjectScene from './ProjectScene.vue'
import ProjectAnalysis from './ProjectAnalysis.vue'
import ChargingOverview from './ChargingOverview.vue'
import ChargingMonitor from './ChargingMonitor.vue'
import ChargingBusiness from './ChargingBusiness.vue'
import { chargingContext } from './charging.js'
import ProjectOperations from './ProjectOperations.vue'
import { projectSnapshot, projectAnswer } from './projects.js'

const props = defineProps({ project:Object, session:Object, energy:Object })
const periods = {day:'今日', month:'本月', year:'本年'}
const isCharging = computed(() => props.project.id === 'charging')
const monitor = ref(null)
const period = computed(() => props.session.period)
const snapshot = computed(() => projectSnapshot(props.project, period.value))
const context = computed(() => ({
  name:props.project.name, scope:periods[period.value],metrics:snapshot.value.metrics, prompts:snapshot.value.prompts,
  station:isCharging.value ? chargingContext(snapshot.value) : null,
  operations:props.project.id==='wuhan' ? {
    total:props.project.total, states:props.project.states, orders:props.project.orders,
    orderTotal:props.project.orderTotal, orderDone:props.project.orderDone, completion:props.project.completion
  } : null,
  answer:question => projectAnswer(props.project,period.value,question,props.session.messages.at(-1)?.answer.contextQuestion)
}))
const icons = { '充电量':'bolt', '充电订单':'orders', '充电收入':'cost', '插座在线率':'plug', '用电量':'bolt', '用水量':'water', '天然气用量':'gas', '用电负荷':'activity', '用电费用':'cost', '光伏发电量':'solar', '空调用电量':'ac',
  '设备在线率':'activity', '储能放电量':'storage', '荷电状态':'storage' }
const main = ref(null)
const inspector = ref(null)
const selected = ref(null)
const layer = ref('load')
const layerOptions = computed(() => ({load:'用电负荷', usage:periods[period.value] + '用电', pending:'未完成工单'}))
const readings = computed(() => {
  if (isCharging.value) return Object.fromEntries(props.project.nodes.map(n => [n.name, '空闲 ' + n.idle + ' 个']))
  if (props.project.id !== 'wuhan') return {}
  if (layer.value === 'usage') {
    return Object.fromEntries(snapshot.value.ranking.map(row => [row.name, row.value.toLocaleString('zh-CN') + ' kWh']))
  }
  return Object.fromEntries(props.project.nodes.map(n => [n.name, layer.value === 'pending' ? n.pending + ' 单' : n.value]))
})
const chat = ref(null)
const open = ref(false)
const dialog = ref(null)
const issue = computed(() => props.project.alerts.find(a => a.area === selected.value?.name))
const workshop = computed(() => props.project.id === 'wuhan' &&
  snapshot.value.ranking.find(row => row.name === selected.value?.name))

watch(() => props.project.id, () => {
  clear()
  layer.value = 'load'
  main.value.scrollTop = 0
})
function clear() {
  selected.value = null
}
function select(node) {
  dialog.value?.close()
  if (isCharging.value) return monitor.value.chooseZone(node)
  if (node === selected.value) return clear()
  selected.value = node
  nextTick(() => inspector.value?.scrollIntoView({block:'nearest'}))
}
function ask(question) {
  if (question) props.session.draft = question
  open.value = true
  nextTick(() => chat.value?.focus())
}
</script>

<template>
  <section class="project-detail">
    <div class="project-main" ref="main">
      <div class="dashboard" :class="{factory:project.id === 'wuhan' || isCharging}">
        <header class="project-head">
          <div class="heading"><h1>{{ project.name }}</h1><small>{{ project.id === 'wuhan' ? '模拟数据 · 18:00' : '模拟数据' }}</small></div>
          <div class="period" role="group" aria-label="统计周期">
            <button v-for="(name,id) in periods" :key="id" :aria-pressed="period === id"
              @click="session.period=id">{{ name }}</button>
          </div>
          <button class="primary" :aria-expanded="open" @click="ask()"><Icon name="chat" :size="17"/>项目问答</button>
        </header>

        <div class="project-kpis">
          <button v-for="(metric,index) in snapshot.metrics" :key="metric.label"
            @click="ask(index === 3 ? '当前' + metric.label + '是多少？' : periods[period] + metric.label + '比上期如何？')"
            :title="'询问' + metric.label">
            <span><i><Icon :name="icons[metric.label] || 'chart'" :size="17"/></i>{{ metric.label }}</span>
            <strong>{{ metric.value }} <em>{{ metric.unit }}</em></strong>
            <small>{{ metric.note }}</small>
          </button>
        </div>

        <div class="overview">
          <div class="visual">
            <ProjectScene :project="project" :selected="selected?.id" :readings="readings" @select="select"/>
            <MetricSelect v-if="project.id === 'wuhan'" class="layer" v-model="layer" label="厂房显示指标"
              :options="Object.entries(layerOptions).map(([value,label])=>({value,label}))"/>
            <button class="enlarge" aria-label="放大项目场景" @click="dialog.showModal()"><Icon name="expand" :size="17"/></button>
          </div>
          <ChargingOverview v-if="isCharging" :project="project" @locate="monitor.locate($event)" @ask="ask"/>
          <section v-else class="inspector" ref="inspector">
            <div v-if="selected" class="focus">
              <div class="caption">
                <h2>{{ selected.name }}</h2>
                <button @click="clear"><Icon name="close" :size="15"/>返回概览</button>
              </div>
              <dl v-if="workshop" class="shop-data">
                <div><dt>当前负荷</dt><dd>{{ selected.value }}</dd></div>
                <div><dt>{{ periods[period] }}用电量</dt><dd>{{ workshop.value.toLocaleString('zh-CN') }} kWh</dd></div>
                <div><dt>未完成工单</dt><dd>{{ selected.pending }} 单</dd></div>
              </dl>
              <strong v-else>{{ selected.value }}</strong>
              <p v-if="selected.detail">{{ selected.detail }}</p>
              <button v-if="issue" class="warning" :data-level="issue.level" @click="ask(selected.name + '有哪些告警？')">
                <b><Icon name="warning" :size="15"/>{{ issue.title }}</b>
                <small v-if="issue.time">{{ issue.level }} · {{ issue.status }} · {{ issue.time }}</small>
                {{ issue.detail }}
                <span>询问告警 <Icon name="arrowRight" :size="14"/></span>
              </button>
              <button class="question" @click="ask(selected.question)">
                <Icon name="chat" :size="16"/>询问{{ selected.name }}<Icon name="arrowRight" :size="15"/>
              </button>
            </div>
            <template v-else>
              <div class="alerts">
                <div class="caption">
                  <h2>项目告警 <small>{{ project.alerts.length }}</small></h2>
                  <button @click="ask('当前项目有哪些告警？')">询问告警<Icon name="chevronRight" :size="14"/></button>
                </div>
                <button v-for="item in project.alerts" :key="item.title" class="alert" :data-level="item.level"
                  @click="select(project.nodes.find(n => n.name === item.area))">
                  <span>
                    <b><Icon name="warning" :size="16"/>{{ item.area }} · {{ item.title }}</b>
                    <small>{{ item.detail }}</small>
                    <small v-if="item.time" class="handling">{{ item.level }} · {{ item.status }}<time>{{ item.time }}</time></small>
                  </span>
                  <Icon name="chevronRight" :size="14"/>
                </button>
                <span v-if="!project.alerts.length">暂无告警</span>
              </div>
              <div class="prompts">
                <h2><Icon name="bot" :size="19"/>问问能源管家</h2>
                <button v-for="prompt in snapshot.prompts" :key="prompt" class="question"
                  @click="ask(prompt)">{{ prompt }}<Icon name="arrowRight" :size="15"/></button>
              </div>
            </template>
          </section>
        </div>

        <ChargingMonitor v-if="isCharging" ref="monitor" :project="project" :zone="selected" @zone="selected=$event" @ask="ask"/>
        <ProjectAnalysis :key="project.id" :project="project" :snapshot="snapshot" :period="period" @ask="ask"/>
        <ChargingBusiness v-if="isCharging" :data="snapshot.business" :scope="periods[period]" @ask="ask"/>
        <ProjectOperations v-if="project.orders" :project="project" @ask="ask"/>
      </div>
    </div>
    <template v-if="open">
      <div class="shade" @click="open=false"></div>
      <aside class="project-chat" aria-label="项目问答" @keydown.esc="open=false">
        <header><Icon name="chat" :size="19"/>项目问答
          <button aria-label="关闭项目问答" @click="open=false"><Icon name="close" :size="20"/></button>
        </header>
        <Chat ref="chat" :key="project.id" :project="context" :energy="energy" :session="session"/>
      </aside>
    </template>
    <dialog ref="dialog" :aria-label="project.name + '场景大图'" @click.self="dialog.close()">
      <header>{{ project.name }}{{ project.id === 'wuhan' ? ' · ' + layerOptions[layer] : '' }}
        <button aria-label="关闭场景大图" @click="dialog.close()"><Icon name="close" :size="20"/></button>
      </header>
      <ProjectScene :project="project" :selected="selected?.id" :readings="readings" @select="select"/>
    </dialog>
  </section>
</template>

<style scoped>
.project-detail { height:100%; position:relative; display:grid; grid-template-columns:minmax(0,1fr) auto; grid-template-rows:minmax(0,1fr); container:project-screen / inline-size; font-variant-numeric:tabular-nums }
.project-main { min-width:0; overflow:auto; container:board / inline-size; padding:20px clamp(14px,1.8vw,30px) 26px }
.dashboard { max-width:1380px; margin:auto; display:grid; gap:15px; grid-template-columns:minmax(0,1fr) }
header,.heading,.period,.primary,.project-kpis span,.caption,.caption button,h2,.question,.alert,.warning b { display:flex; align-items:center }
.warning span { display:block; font-size:12px; color:var(--danger); margin-top:4px }
.warning:hover { background:#ffeaed }
.project-head { gap:13px; flex-wrap:wrap }
.heading { gap:11px; margin-right:auto }
h1,h2 { margin:0; color:var(--ink); font-weight:650 }
h1 { font-size:22px }
.heading small { font-size:12px; color:#6e7c94; background:#ebeff7; padding:2px 7px; border-radius:5px; white-space:nowrap }
.period { padding:3px; border-radius:9px; border:1px solid var(--line); background:#eef1f8; gap:2px }
.period button { min-width:54px; padding:5px 9px; color:#596884; font-size:13px; border-radius:6px }
.period button:hover { color:var(--accent) }
.period [aria-pressed=true] { color:var(--accent); background:white; box-shadow:0 1px 5px #2e467518; font-weight:600 }
.primary { padding:0 14px; height:36px; border-radius:8px; gap:7px; background:var(--accent); color:white; font-size:13px; font-weight:550 }
.primary:hover { background:#4345d3 }
.project-kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px }
.project-kpis button,.inspector { background:white; border:1px solid var(--line); border-radius:14px }
.project-kpis button { --tone:#5958e4; padding:13px 17px; text-align:left; position:relative }
.project-kpis button:nth-child(2) { --tone:#078975 }
.project-kpis button:nth-child(3) { --tone:#d07a1b }
.project-kpis button:nth-child(4) { --tone:#3779d8 }
.project-kpis button:hover { border-color:color-mix(in srgb,var(--tone) 55%,white); box-shadow:0 3px 12px #25345d09 }
.project-kpis span { font-size:13px; color:#556581; gap:7px }
.project-kpis i { position:absolute; top:15px; right:16px; display:grid; place-items:center; width:32px; height:32px; color:var(--tone); background:color-mix(in srgb,var(--tone) 10%,white); border-radius:9px }
.project-kpis strong { display:block; margin:4px 0; font-size:clamp(21px,2.4cqw,28px); line-height:1.25; font-weight:650; letter-spacing:-.4px }
.project-kpis em { color:#52617c; font:500 13px Arial; letter-spacing:0 }
.project-kpis small { color:#71809a; font-size:12px }
.overview { display:grid; grid-template-columns:minmax(0,2.08fr) minmax(300px,1fr); gap:14px }
.visual { position:relative; align-self:start; min-width:0; container:visual / inline-size }
.visual .layer { position:absolute; right:51px; bottom:13px; box-shadow:0 3px 12px #28447626; border-radius:7px }
@container visual (max-width:540px) {
  .visual .layer { right:36px; bottom:6px; width:90px }
  .visual .layer :deep([role=combobox]) { height:25px; padding-inline:6px; font-size:11px }
}
.enlarge,.project-chat header button,dialog header button { width:30px; height:30px; display:grid; place-items:center; border-radius:8px; color:#546480 }
.enlarge { position:absolute; bottom:13px; right:13px; background:#fff; box-shadow:0 3px 12px #28447626 }
.enlarge:hover,.project-chat header button:hover,dialog header button:hover { background:#eef0ff; color:var(--accent) }
.inspector { padding:16px 18px; display:flex; flex-direction:column; justify-content:space-evenly; gap:15px; min-width:0; scroll-margin:14px }
h2 { gap:7px; font-size:16px; line-height:1.5 }
h2 svg { color:var(--accent) }
h2 small { padding:1px 6px; border-radius:6px; font-size:12px; background:#ffecee; color:var(--danger) }
.caption { justify-content:space-between }
.caption button { font-size:12px; gap:3px; color:var(--accent) }
.caption button:hover { text-decoration:underline }
.alerts,.prompts { display:grid; gap:8px }
.alert,.question { padding:9px 11px; gap:7px; border-radius:8px; font-size:13px; text-align:left; line-height:1.45 }
.alert { background:#fff5f6; color:#a42e3f }
.alert:hover { background:#ffeaed }
.alert b { display:flex; align-items:center; gap:6px; font-weight:550 }
.alert small { display:block; margin-top:4px; font-size:12px; line-height:1.5; color:#975262 }
.alert svg:first-child { color:var(--danger) }
.question { color:#405071; background:#f5f7fc }
.question:hover { color:var(--accent); background:#ededff }
.question > svg:last-child,.alert > svg:last-child,header > button:not(.primary) { margin-left:auto }
.question svg:last-child { color:#736fe9 }
.focus { display:flex; flex:1; flex-direction:column; gap:12px }
.focus strong { font-size:25px; color:var(--accent) }
.focus p { font-size:14px; color:#495b76; margin:0; line-height:1.8 }
.warning { text-align:left; font-size:13px; color:#973b49; background:#fff4f5; padding:11px 12px; border-radius:9px }
.warning b { gap:6px; margin-bottom:4px; color:var(--danger) }
.focus .question { margin-top:auto; color:var(--accent); background:#eef0ff }
.factory .inspector { padding:13px 15px; gap:12px }
.factory :is(.alerts,.prompts) { gap:6px }
.factory :is(.alert,.question) { padding:6px 9px }
.factory .alert span { flex:1 }
.factory .alert small { margin-top:2px }
.alert .handling { display:flex; justify-content:space-between; color:var(--danger); font-weight:500 }
.handling time { color:#6e788f; font-weight:400 }
.warning small { display:block; margin-bottom:5px; font-size:12px }
[data-level="一般"]:is(.alert,.warning) { --danger:#aa5c05; color:#8c4f14; background:#fff7ea }
[data-level="一般"]:is(.alert,.warning):hover { background:#fff0d5 }
.alert[data-level="一般"] small { color:inherit }
.shop-data { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:0; line-height:1.5 }
.shop-data dt { color:#60728d; font-size:12px }
.shop-data dd { margin:0; font-size:15px; font-weight:600 }
.shop-data div:first-child { grid-column:1/-1 }
.shop-data div:first-child dd { color:var(--accent); font-size:22px }
.project-chat { min-height:0; width:clamp(350px,26vw,410px); max-width:100%; display:flex; flex-direction:column; border-left:1px solid var(--line); background:#f7f8ff }
.project-chat header,dialog header { background:white; padding:12px 16px; gap:8px; font-size:16px; font-weight:600; border-bottom:1px solid var(--line) }
.project-chat header > svg { color:var(--accent) }
.project-chat :deep(.chat-screen) { min-height:0; flex:1 }
dialog { margin:auto; background:white; color:var(--ink); border:none; border-radius:17px; padding:0; width:min(94vw,152vh,1580px); max-height:95dvh }
dialog::backdrop { background:#17243d80 }
dialog :deep(.project-scene) { border-radius:0 }
.shade { display:none }
@container project-screen (max-width:976px) {
  .project-chat,.shade { position:absolute; inset:0 0 0 auto; z-index:4 }
  .shade { display:block; left:0; background:#18244233 }
  .project-chat { width:min(400px,100%); box-shadow:-8px 0 30px #17254812 }
}
@media (max-height:930px) and (min-width:1150px) {
  .project-main { padding-block:15px }
  .dashboard { gap:12px }
  .project-kpis button { padding-block:10px }
  .project-kpis strong { margin-block:3px }
}
@container board (max-width:980px) {
  .inspector { padding:12px 14px; gap:12px }
  .alerts,.prompts { gap:6px }
  .question,.alert { padding:6px 9px }
  .project-kpis button { padding:11px 13px }
  .project-kpis i { width:25px; height:25px; right:11px; top:9px }
}
@container board (max-width:855px) {
  .overview { grid-template-columns:minmax(0,1fr) }
  .inspector { flex-direction:row; align-items:flex-start; gap:18px; padding:14px }
  .alerts,.prompts { flex:1; min-width:0 }
  .project-kpis { gap:8px }
  .project-kpis i { width:auto; height:auto; background:none; top:12px }
}
@container board (min-width:671px) and (max-width:780px) {
  .factory .project-kpis strong { font-size:clamp(18px,2.65cqw,20px) }
  .factory .project-kpis em { font-size:12px }
}
@container board (min-width:590px) and (max-width:855px) {
  .factory .focus { display:grid; grid-template-columns:minmax(0,1.05fr) minmax(0,1fr); gap:9px 22px }
  .factory .focus .caption { grid-column:1/-1 }
  .factory .focus .warning { grid-area:2/2/4/3 }
  .factory .focus p { grid-column:1; font-size:13px }
  .factory .focus .question { grid-column:1/-1 }
}
@container board (max-width:670px) {
  .project-kpis { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .heading { width:100% }
  .primary { margin-left:auto }
  .dashboard { gap:12px }
}
@container board (max-width:540px) {
  .factory .project-kpis strong { font-size:clamp(15px,4.65cqw,19px); overflow-wrap:anywhere }
  .factory .project-kpis button { padding-inline:9px }
  .factory h1 { font-size:17px }
  .inspector { flex-direction:column; gap:16px }
  .alerts,.prompts,.focus { width:100% }
  .heading { gap:7px }
  h1 { font-size:18px }
  .enlarge { width:25px; height:25px; right:6px; bottom:6px }
  dialog header { font-size:14px; padding-inline:10px }
  .period button { min-width:40px; padding-inline:6px }
  .primary { padding-inline:10px }
  .project-kpis strong { font-size:19px }
  .project-kpis em { font-size:11px }
}
</style>
