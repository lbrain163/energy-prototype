<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import { alarmReading } from './energy.js'
import { fmt, share } from './workbenchStats.js'
import { distribution, palette } from './workbenchVisuals.js'

const props = defineProps({id:String,stats:Object,energy:Object})
const emit = defineEmits(['project','device','ops'])

const bars = computed(()=>{
  const {ranked,project,alarms} = props.stats
  if (props.id==='power') {
    const nodes = project.nodes.map(n=>({name:n.name,value:n.power ?? Number(n.value.split(' ')[0])}))
    const peak = Math.max(1,...nodes.map(n=>n.value))
    return nodes.map((n,i)=>({...n, label:fmt(n.value)+' kW', color:palette[i], width:share(n.value,peak)}))
  }
  if (props.id==='severity') return distribution(['严重','重要','一般'],alarms,a=>a.severity).map(a=>({
    ...a,label:a.value+' 条 · '+share(a.value,alarms.length),width:share(a.value,alarms.length)
  }))
  return ranked.map((p,i)=>{
    const base = {project:p,name:p.name,color:palette[i]}
    if (props.id==='online') return {...base,label:p.online+' / '+p.total+' '+(p.portUnit || '台')+' · '+share(p.online,p.total),width:share(p.online,p.total)}
    if (props.id==='change') {
      const delta = p.usage-p.previous
      const max = Math.max(1,...ranked.map(row=>Math.abs(row.usage-row.previous)))
      return {...base,label:(delta>0?'+':'')+fmt(delta)+' kWh · '+share(delta,p.previous),
        negative:delta<0, color:delta<0?'#09ad94':'#f39844',width:share(Math.abs(delta),max*2)}
    }
    return {...base,label:fmt(p.usage)+' kWh',width:share(p.usage,ranked[0].usage)}
  })
})
const timeline = computed(()=>[...props.stats.alarms].sort((a,b)=>a.occurTime.localeCompare(b.occurTime)))
const signals = computed(()=>props.stats.alarms.map(a=>({...a,reading:alarmReading(props.energy,a)})).filter(a=>a.reading?.abnormal))
</script>
<template>
  <div v-if="id==='alerts'" class="alerts">
    <button v-for="a in stats.project.alerts" :key="a.title" @click="emit('project',stats.project)">
      <b><Icon name="warning" :size="15"/>{{ a.area }} · {{ a.title }}<Icon name="chevronRight" :size="15"/></b>
      <span>{{ a.detail }}</span>
    </button>
    <p v-if="!stats.project.alerts.length">当前暂无项目告警。</p>
  </div>
  <div v-else-if="id==='overview'">
    <button class="row" v-for="p in stats.projects" :key="p.id" @click="emit('project',p)">
      <Icon :name="p.icon || p.id"/>
      <span><b>{{ p.name }}</b><small>在线 {{ p.online }} / {{ p.total }} {{ p.portUnit || '台' }}</small></span>
      <em class="pending">告警 {{ p.alerts.length }} 条</em>
      <Icon name="chevronRight" :size="16"/>
    </button>
  </div>
  <div v-else-if="id==='events'">
    <div class="event" v-for="a in stats.alarms" :key="a.id">
      <button class="row" @click="emit('ops','events',a.id)">
        <span><b>{{ a.name }}</b><small>{{ a.occurTime }} · {{ a.severity }}</small></span>
        <em :class="{pending:energy.alarmStatus[a.id]==='待处理'}">{{ energy.alarmStatus[a.id] }}</em>
        <Icon name="chevronRight" :size="16"/>
      </button>
      <button class="device" @click="emit('device',a.deviceCode)">
        <Icon name="devices" :size="15"/>{{ a.deviceCode }} · {{ a.variable }} {{ alarmReading(energy,a)?.display }}
      </button>
    </div>
  </div>
  <div v-else-if="id==='orders'">
    <button v-for="o in stats.orders" :key="o.id" class="row" @click="emit('ops','orders',o.id)">
      <span><b>{{ o.name }}</b><small>{{ o.id }} · {{ o.assignee }}</small></span>
      <em :class="{pending:energy.orderStatus[o.id]==='待处理'}">{{ energy.orderStatus[o.id] }}</em>
      <Icon name="chevronRight" :size="16"/>
    </button>
    <p v-if="!stats.orders.length">该站点暂无关联工单。</p>
  </div>
  <div v-else-if="id==='timeline'">
    <button v-for="a in timeline" :key="a.id" class="row time" @click="emit('ops','events',a.id)">
      <span><b>{{ a.occurTime }}</b>{{ a.name }} · {{ a.deviceCode }}</span><Icon name="chevronRight" :size="16"/>
    </button>
  </div>
  <div v-else-if="id==='signals'">
    <button v-for="a in signals" :key="a.id" class="row" @click="emit('device',a.deviceCode)">
      <span><b>{{ a.deviceCode }} · {{ a.variable }}</b><small>正常范围 {{ a.reading.range }} · {{ a.reading.deviation }}</small></span>
      <em class="pending">{{ a.reading.display }}</em>
    </button>
    <p v-if="!signals.length">当前没有越限的信号量。</p>
  </div>
  <div v-else class="bars">
    <small v-if="id==='change'">与上期相比 · 左侧减少，右侧增加</small>
    <component v-for="bar in bars" :is="bar.project?'button':'div'" :key="bar.name"
      class="bar" :class="id" @click="bar.project && emit('project',bar.project)">
      <span>{{ bar.name }}</span><b>{{ bar.label }}</b>
      <div class="track">
        <i :style="{width:bar.width,background:bar.color}" :class="{negative:bar.negative}"></i>
      </div>
    </component>
  </div>
</template>
<style scoped>
.alerts { display:grid; gap:9px; padding-top:6px }
.alerts button { padding:13px 14px; border-radius:10px; text-align:left; color:#704657; background:#fff6f6; border:1px solid #ffdee2 }
.alerts b { display:flex; gap:6px; align-items:center; color:#ce3046; font-weight:600; margin-bottom:6px }
.alerts svg:last-child { margin-left:auto }
.alerts button:hover { border-color:#f88e99 }
p { text-align:center; color:var(--muted); margin:32px 0 }
.row,.device { display:flex; align-items:center; gap:10px; width:100%; text-align:left }
.row { min-height:64px; padding-block:9px }
.device { margin-bottom:10px; font-size:12px; color:var(--accent); gap:5px }
.row+.row,.event+.event { border-top:1px solid var(--line) }
.row span {flex:1}
b {color:var(--ink);font-weight:550}
.row b {display:block;margin-bottom:3px}
.row svg {color:#7484a4}
button:hover b,button:hover {color:var(--accent)}
small {font-size:12px;color:#738099}
em {font:inherit; color:#09766a; background:#e4f8ef; border-radius:5px; padding:3px 7px; white-space:nowrap}
em.pending {color:var(--danger); background:#fff2f4}
.time {position:relative;margin-left:6px; padding-left:16px;width:calc(100% - 6px); border-left:1px solid #dddff9}
.time::before { content:''; position:absolute; width:9px; height:9px; border-radius:50%; background:var(--tone); left:-5px; box-shadow:0 0 0 3px #ffe1e2 }
.bars {display:grid; gap:13px; margin-block:auto; padding:7px 0}
.bar { display:flex; flex-wrap:wrap; gap:6px; font-size:13px; justify-content:space-between; text-align:left; width:100% }
.bar b {white-space:nowrap}
.track { width:100%; height:8px; background:#eef2f9; border-radius:6px; position:relative }
.track i {display:block;height:100%;border-radius:6px}
.change .track::after { content:''; position:absolute; inset:-3px auto -3px 50%; width:1px; background:#98a7c2 }
.change i { position:absolute; left:50%; border-radius:0 5px 5px 0 }
.change i.negative { left:auto; right:50%; border-radius:5px 0 0 5px }
.severity { gap:10px; padding:7px 0 }
.severity .track { height:13px }
@container widget (max-width:340px) {
  .row {gap:5px; flex-wrap:wrap}
  .row em {padding:3px 5px; font-size:12px}
}
</style>
