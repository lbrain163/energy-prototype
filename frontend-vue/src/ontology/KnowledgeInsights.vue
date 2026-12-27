<script setup>
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import ChartTooltip from './ChartTooltip.vue'
import { categories, knowledge } from './librarySource.js'
import {integrated} from './openPlatform.js'

const props = defineProps({ docs:Array, category:String })
const emit = defineEmits(['preview'])
const days = ref(7)
const focus = ref(null)
const plot = ref(null)
const pointer = ref(null)
const format = n => n.toLocaleString('zh-CN')
const pad = n => String(n).padStart(2,'0')
const sum = list => list.reduce((a,b) => a + b, 0)
const popular = computed(() => [...props.docs].filter(doc => doc.refs > 0).sort((a,b)=>b.refs-a.refs).slice(0,5))
const activity = computed(() => knowledge.value.activity.filter(row => !props.category || row.category === props.category))

// 历史示例按资料的初始引用量分配。用户实际触发的增量按本机日期归入对应分类。
const history = computed(() => {
  const now = new Date()
  const today = new Date(now.getFullYear(),now.getMonth(),now.getDate())
  const daily = Array.from({length:30}, (_,i) => {
    const date = new Date(today)
    date.setDate(date.getDate() + i - 29)
    const key = [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-')
    const matches = activity.value.filter(row=>row.date===key)
    return {
      label:key.slice(5).replace('-','/'),
      refs:sum(matches.map(row=>row.refs)),
      chats:sum(matches.map(row=>row.chats))
    }
  })
  // 总览与分类统一按分类分摊历史量，四舍五入累计值以保证整段合计不变。
  categories.value.forEach((category,index) => {
    const refs = sum(props.docs.filter(doc=>doc.category===category.id).map(doc=>doc.baseRefs || 0))
    if (!refs) return
    const weights = daily.map((_,i)=>1.65 + .42*Math.cos(i*1.4+index*.25) + .52*Math.sin(i*.91+index*.16) + i/40)
    const all = sum(weights)
    let subtotal = 0
    daily.forEach((row,i)=>{
      const before = Math.round(refs * subtotal / all)
      subtotal += weights[i]
      const count = Math.round(refs * subtotal / all) - before
      row.refs += count
      row.chats += Math.round(count * (.55 + .13*Math.sin(i*.86 + index*.33)))
    })
  })
  return daily
})
const rows = computed(()=>history.value.slice(-days.value))
const cards = computed(()=>{
  const total = key => format(sum(rows.value.map(row=>row[key])))
  const last = rows.value.at(-1)
  return [
    {label:'近'+days.value+'天引用', value:total('refs'), unit:'次', note:'今日 ' + format(last.refs) + ' 次', icon:'link',color:'#595be9'},
    {label:'近'+days.value+'天问答', value:total('chats'), unit:'次', note:'今日 ' + format(last.chats) + ' 次', icon:'chat',color:'#008f85'},
    {label:'知识文件', value:props.docs.length, unit:'份', note:(integrated.value?'我的上传 ':'本地上传 ') + props.docs.filter(d=>d.uploaded).length + ' 份',icon:'file',color:'#357be1'},
    {label:'可检索文件', value:props.docs.filter(d=>d.searchable).length, unit:'份', note:props.category ? '已关联本体分类' : '覆盖 ' + new Set(props.docs.map(d=>d.category)).size + ' 类本体',icon:'network',color:'#bb711b'}
  ]
})
const ceiling = computed(()=>{
  const max = Math.max(4,...rows.value.flatMap(r=>[r.refs,r.chats]))
  const step = 10**Math.floor(Math.log10(max/4))
  return 4 * Math.ceil(max/(4*step)) * step
})
const x = i=>i*600/(rows.value.length-1)
const y = value=>160 - 160*value/ceiling.value
function line(key) {
  return rows.value.map((row,i)=>{
    if (!i) return 'M0 '+y(row[key])
    const mid=(x(i)+x(i-1))/2
    return 'C'+mid+' '+y(rows.value[i-1][key])+' '+mid+' '+y(row[key])+' '+x(i)+' '+y(row[key])
  }).join(' ')
}
function inspect(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  pointer.value = { x:e.clientX-rect.left, y:e.clientY-rect.top }
  focus.value=Math.min(days.value-1,Math.max(0,Math.round((e.clientX-rect.left)/rect.width*(days.value-1))))
}
const tickLabels = computed(()=> days.value === 7 ? [0,1,2,3,4,5,6] : [0,5,10,15,20,25,29])
</script>

<template>
  <section class="knowledge-insights">
    <div class="metrics">
      <div v-for="item in cards" :key="item.label" :style="{'--tone':item.color}">
        <span><Icon :name="item.icon" :size="18"/></span>
        {{ item.label }}
        <strong>{{ item.value }} <em>{{ item.unit }}</em></strong>
        <small>{{ item.note }}</small>
      </div>
    </div>
    <div class="charts">
      <section class="trend">
        <header><h3>引用与问答趋势</h3>
          <div class="legend"><span>引用</span><span>问答</span></div>
          <div class="period" role="group" aria-label="看板统计周期">
            <button v-for="d in [7,30]" :key="d" @click="days=d;focus=null" :aria-pressed="days===d">近{{ d }}天</button>
          </div>
        </header>
        <div ref="plot" class="plot" role="slider" @keydown="pointer=null" tabindex="0" aria-label="查看每日引用与问答次数" aria-valuemin="1"
          :aria-valuemax="days" :aria-valuenow="(focus ?? days-1)+1"
          :aria-valuetext="rows[focus ?? days-1].label+' 引用 '+rows[focus ?? days-1].refs+' 问答 '+rows[focus ?? days-1].chats"
          @pointermove="inspect" @pointerdown="inspect" @pointerleave="$event.pointerType!=='touch' && (focus=null)"
          @keydown.left.prevent="focus=Math.max(0,(focus ?? days-1)-1)" @keydown.right.prevent="focus=Math.min(days-1,(focus ?? -1)+1)"
          @keydown.esc="focus=null" @blur="focus=null">
          <div class="tick" v-for="n in 5" :key="n" :style="{bottom:(n-1)*25+'%'}"><span>{{ format(ceiling*(n-1)/4) }}</span></div>
          <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="knowledge-fill" x1="0" y1="0" x2="0" y2="1">
                <stop stop-color="#696aff" stop-opacity=".19"/><stop offset="1" stop-color="#696aff" stop-opacity=".015"/>
              </linearGradient>
            </defs>
            <path :d="line('refs') + 'V160H0Z'" fill="url(#knowledge-fill)"/>
            <path v-for="key in ['refs','chats']" :key="key" :d="line(key)" fill="none" :stroke="key==='refs'?'#595be9':'#0aa88e'" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
          </svg>
          <span v-for="i in tickLabels" :key="i" class="date" :style="{left:x(i)/6+'%'}">{{ rows[i].label }}</span>
          <div v-if="focus!==null" class="cross" :style="{left:x(focus)/6+'%'}">
            <i v-for="key in ['refs','chats']" :key="key" :style="{top:y(rows[focus][key])/1.6+'%'}"></i>
          </div>
          <ChartTooltip v-if="focus!==null" :x="pointer?.x ?? plot.clientWidth*focus/(days-1)" :y="pointer?.y">
            <b>{{ rows[focus].label }}</b><br>引用 {{ rows[focus].refs }} 次<br>问答 {{ rows[focus].chats }} 次
          </ChartTooltip>
        </div>
      </section>
      <section class="top">
        <header><h3>热门知识</h3><small>累计引用</small></header>
        <button v-for="(doc,i) in popular" :key="doc.id" :title="doc.name" @click="emit('preview',doc)">
          <i>{{ i+1 }}</i><span>{{ doc.name }}</span><b>{{ format(doc.refs) }}</b>
          <span class="track"><span :style="{width:(100*doc.refs/popular[0].refs)+'%'}"></span></span>
        </button>
        <p v-if="!popular.length">本分类还没有引用记录</p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.knowledge-insights { display:grid; gap:14px; min-width:0; grid-template-columns:minmax(0,1fr) }
.metrics,.charts { display:grid; gap:14px; grid-template-columns:repeat(4,minmax(0,1fr)) }
.metrics > div,.charts section { padding:16px 18px; background:white; border-radius:14px; border:1px solid var(--line); min-width:0 }
.metrics > div { color:#556581; font-size:13px }
.metrics span { color:var(--tone); background:color-mix(in srgb,var(--tone) 10%,white); display:grid; place-items:center; width:32px; height:32px; float:right; border-radius:9px }
strong { display:block; font-size:26px; color:var(--ink); line-height:1.3; margin:4px 0; font-weight:650 }
em { color:#62718a; font-size:13px; font-style:normal; font-weight:400 }
small,p { font-size:12px; color:var(--muted) }
.charts { grid-template-columns:1.63fr 1fr }
header,.period,.legend,.legend span { display:flex; align-items:center }
header { justify-content:space-between; gap:10px; margin-bottom:8px; min-height:30px }
h3 { font-size:16px; margin:0; font-weight:600 }
.period { padding:3px; gap:2px; background:#eff2f9; border-radius:8px }
.period button { border-radius:6px; font-size:12px; padding:4px 9px; color:#60718e }
.period button:hover { color:var(--accent) }
.period button[aria-pressed=true] { color:var(--accent); background:white; box-shadow:0 1px 4px #263c7014; font-weight:600 }
.legend { color:#647591; font-size:12px; margin-left:auto; gap:10px }
.legend span { gap:5px }
.legend span::before { content:''; width:14px; height:3px; background:#595be9; border-radius:3px }
.legend span+span::before,.cross i+i { background:#0aa88e }
.trend { container:usage / inline-size; display:flex; flex-direction:column }
.plot { position:relative; flex:1; min-height:140px; margin:18px 14px 26px 34px; font-size:11px; color:#71809a; cursor:crosshair; touch-action:pan-y }
.plot svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible }
.tick { position:absolute; width:100%; border-bottom:1px dashed var(--line) }
.tick span { position:absolute; right:calc(100% + 8px); top:0; transform:translateY(-50%) }
.date { position:absolute; bottom:-24px; transform:translateX(-50%) }
.cross { position:absolute; inset-block:0; border-left:1px dashed #7d8ba7; pointer-events:none }
.cross i { position:absolute; left:-5px; width:10px; height:10px; border:2px solid white; border-radius:50%; background:var(--accent); transform:translateY(-50%) }
.top button { display:grid; width:100%; grid-template-columns:auto 1fr auto; text-align:left; align-items:center; gap:4px 9px; padding:6px 0; font-size:13px; --tone:var(--accent) }
.top button:nth-of-type(2) { --tone:#3984ee }
.top button:nth-of-type(3) { --tone:#0ba78f }
.top button:nth-of-type(n+4) { --tone:#91a0b9 }
.top button:hover { color:var(--accent) }
.top i { background:color-mix(in srgb,var(--tone) 10%,white); color:color-mix(in srgb,var(--tone) 88%,#172442); display:grid; place-items:center; width:18px; height:18px; border-radius:5px; font:600 11px Arial }
.top b { font-weight:600 }
.top button > span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.track { grid-column:2/-1; background:#eff2f9; border-radius:4px; height:4px }
.track span { height:100%; display:block; background:var(--tone); border-radius:inherit }
@container usage (max-width:415px) {
  header { flex-wrap:wrap; gap:6px }
  .legend { order:1; width:100%; justify-content:center }
  .date:nth-of-type(even) { display:none }
}
@container library (max-width:760px) {
  .metrics,.charts,.knowledge-insights { gap:10px }
  .charts { grid-template-columns:minmax(0,1fr) }
  .metrics > div,.charts section { padding:13px }
  .metrics span { width:23px; height:23px; border-radius:6px }
}
@container library (max-width:600px) {
  .metrics { grid-template-columns:repeat(2,minmax(0,1fr)) }
  strong { font-size:22px }
  .metrics > div { padding:11px }
}
</style>
