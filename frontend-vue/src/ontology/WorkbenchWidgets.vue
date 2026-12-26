<script setup>
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import WorkbenchTrend from './WorkbenchTrend.vue'
import WorkbenchDonut from './WorkbenchDonut.vue'
import WorkbenchGauge from './WorkbenchGauge.vue'
import WorkbenchRows from './WorkbenchRows.vue'
import { boardStats, periods } from './workbenchStats.js'
import { templateFor } from './workbench.js'
import { breakdown, distribution, gauge, metricStyle, trend } from './workbenchVisuals.js'

const props = defineProps({energy:Object, item:Object})
const emit = defineEmits(['project','device','ops','ask'])
const period = defineModel('period')
const charts = ref({})
const utility = ref(1)
const template = computed(()=>templateFor(props.item.kind))
const stats = computed(()=>boardStats(props.item,period.value,props.energy))
const metrics = computed(()=>stats.value.metrics.map((m,i)=>({...m,...metricStyle(m.label,i)})))
const alarm = computed(()=>props.item.kind==='alarm')
const cutoff = computed(()=>period.value==='day' && props.item.scope.includes('wuhan'))
watch(()=>props.item,()=>{charts.value={};utility.value=1})

function widget(index) {
  const {id,name,icon,question} = template.value.modules[index]
  const data = stats.value
  const card = {id,name,icon,question}
  if (['usage','solar','balance','cumulative','utility','compare'].includes(id)) {
    card.trend = trend(id,data,period.value,utility.value,template.value.color)
    const preferred = icon==='bars' ? 'bar' : 'line'
    card.type = charts.value[id] || (props.item.chart==='auto' ? preferred : props.item.chart)
    if (id==='utility') card.question = data.snapshot.series[utility.value].label+'比上期变化多少？'
  } else if (id==='status') {
    card.donut = {items:distribution(['待处理','已确认','已恢复'],data.alarms,a=>props.energy.alarmStatus[a.id]),unit:'条',label:'告警总数'}
  } else if (id==='availability' || id==='coverage') {
    card.gauge = gauge(id,data)
  } else {
    card.donut = breakdown(id,data,period.value)
    if (id==='areas' && data.project.id==='grid') {
      card.name = '供电来源'
      card.question = '供电来源占比如何？'
    }
  }
  return card
}
// 按个人顺序配对，指标和落单的卡片通栏显示。
const rows = computed(()=>{
  const result = []
  for (const card of props.item.modules.map(widget)) {
    const last = result.at(-1)
    if (card.id!=='metrics' && last?.length===1 && last[0].id!=='metrics') last.push(card)
    else result.push([card])
  }
  return result
})
</script>

<template>
  <div class="widgets">
    <div class="toolbar">
      <nav v-if="!alarm" aria-label="工作台统计周期">
        <button v-for="(title,id) in periods" :key="id" :aria-pressed="period===id" @click="period=id">{{ title }}</button>
      </nav>
      <span v-else class="live"><Icon name="activity" :size="16"/>当前状态 · 模拟监测</span>
      <span v-if="cutoff">武汉基地日数据截至 18:00</span>
      <button v-if="stats.project" @click="emit('project',stats.project)">查看项目<Icon name="chevronRight" :size="15"/></button>
      <button v-else class="brief" @click="emit('ask','总结工作台')"><Icon name="bot" :size="16"/>总结工作台</button>
    </div>
    <template v-for="row in rows" :key="row[0].id">
      <div v-if="row[0].id==='metrics'" class="metrics">
        <section v-for="metric in metrics" :key="metric.label" :style="{'--mark':metric.color}">
          <div>{{ metric.label }}<span><Icon :name="metric.icon" :size="17"/></span></div>
          <strong>{{ metric.value }} <small>{{ metric.unit }}</small></strong>
          <small>{{ metric.note }}</small>
        </section>
      </div>
      <div v-else class="pair" :class="{'has-chart':!!row[0].trend && !row[1]?.trend}">
        <section v-for="card in row" :key="card.id" :data-widget="card.id" :class="{graph:card.id==='usage'||card.id==='solar'}">
          <header>
            <h2><Icon :name="card.icon" :size="17"/>{{ card.name }}</h2>
            <select v-if="card.id==='utility'" v-model="utility" aria-label="分项指标">
              <option v-for="(m,i) in stats.snapshot.series.slice(1)" :key="m.label" :value="i+1">{{ m.label }}</option>
            </select>
            <div v-if="card.trend" class="toggle">
              <button v-for="(label,key) in {line:'折线图',bar:'柱状图'}" :key="key" :aria-pressed="card.type===key"
                :aria-label="card.name+'切换为'+label" :title="label" @click="charts[card.id]=key"><Icon :name="key==='line'?'chart':'bars'" :size="15"/></button>
            </div>
            <button class="ask" :aria-label="'询问'+card.name" :title="card.question" @click="emit('ask',card.question)"><Icon name="chat" :size="17"/></button>
          </header>
          <WorkbenchTrend v-if="card.trend" v-bind="card.trend" :type="card.type"/>
          <WorkbenchDonut v-else-if="card.donut" v-bind="card.donut"/>
          <WorkbenchGauge v-else-if="card.gauge" v-bind="card.gauge"/>
          <WorkbenchRows v-else :id="card.id" :stats="stats" :energy="energy"
            @project="emit('project',$event)" @device="emit('device',$event)" @ops="(...args)=>emit('ops',...args)"/>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.widgets { display:grid; grid-template-columns:minmax(0,1fr); gap:15px; font-variant-numeric:tabular-nums; color:#586a85; font-size:13px }
.toolbar,nav,button,header,h2,.toggle,.metrics section div,.live { display:flex; align-items:center; gap:6px }
.toolbar { flex-wrap:wrap; gap:10px }
.toolbar span { font-size:12px; color:#657592 }
.live svg {color:#08a889}
.toolbar>button { margin-left:auto; color:var(--accent); gap:3px }
button:hover { color:var(--accent) }
nav,.toggle { background:#edf1f8; gap:2px; padding:3px; border-radius:8px }
nav button { padding:5px 16px; border-radius:6px }
button[aria-pressed=true] { color:var(--tone); background:white; font-weight:550; box-shadow:0 2px 5px #18264812 }
.metrics,.pair { display:grid; gap:15px; grid-template-columns:repeat(2,minmax(0,1fr)) }
.metrics { grid-template-columns:repeat(4,minmax(0,1fr)) }
.pair.has-chart { grid-template-columns:minmax(0,1.32fr) minmax(0,1fr) }
.pair > :only-child { grid-column:1/-1 }
section { min-width:0; padding:16px 18px; border:1px solid var(--line); border-radius:14px; background:white; box-shadow:0 2px 5px #23366503 }
.metrics section { padding:13px 17px }
.metrics section div { justify-content:space-between; min-height:29px }
.metrics section span { display:grid; place-items:center; border-radius:9px; width:30px; height:30px; background:color-mix(in srgb,var(--mark) 10%,white); color:var(--mark) }
strong { display:block; margin:2px 0 3px; font-size:clamp(20px,2.55cqw,28px); font-weight:650; color:var(--ink); line-height:1.35 }
small { font-size:12px; color:#728099; font-weight:400 }
strong small { font-size:13px; font-weight:500; color:#4f6281 }
.pair section { display:flex; flex-direction:column; gap:7px; container:widget / inline-size }
header { min-height:30px; flex-wrap:wrap }
h2 { color:var(--ink); font-size:15px; font-weight:600; margin:0 auto 0 0; gap:8px }
h2 svg { color:var(--tone) }
.toggle { padding:2px; font-size:12px }
.toggle button,.ask { padding:5px 7px; border-radius:6px }
.ask { color:#67759a; padding:6px }
.ask:hover { color:var(--accent); background:var(--wash) }
select { max-width:125px; color:#4b607e; font-size:12px; background:#f2f5fa; padding:5px 3px; border-radius:6px; cursor:pointer }
@container bench (max-width:850px) {
  .widgets,.metrics,.pair { gap:10px }
  .pair,.pair.has-chart {grid-template-columns:minmax(0,1fr)}
  section,.metrics section { padding:12px 14px }
}
@container bench (max-width:735px) {
  .metrics { grid-template-columns:repeat(2,minmax(0,1fr)) }
}
@container bench (max-width:425px) {
  section,.metrics section { padding:10px }
  strong { font-size:clamp(15px,5.2cqw,18px) }
  strong small { font-size:11px }
  .metrics section div { font-size:12px }
  .metrics section span { width:23px; height:23px; border-radius:7px; flex:none }
  .metrics section span svg { width:14px }
  small { font-size:11px }
  nav button { padding:5px 9px }
  .toolbar span:not(.live) { order:1; width:100% }
}
</style>
