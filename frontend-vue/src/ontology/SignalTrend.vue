<script setup>
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import TrendPlot from './TrendPlot.vue'
import { readSeries, energyKwh, timeAverage } from './monitoring'
import { evaluateRange } from './signals'

const props = defineProps({ energy:Object, signal:Object, device:Object, collapsed:Boolean })
defineEmits(['toggle'])
const windows = { 30:'30秒', 300:'5分钟', 1800:'30分钟', 7200:'2小时', 86400:'1天' }
const seconds = ref(300)
const points = computed(() => readSeries(props.energy, props.device.id, props.signal.key, seconds.value))
const limits = computed(() => props.device.limits[props.signal.key])
const power = computed(() => props.signal.unit === 'kW')
const estimate = samples => energyKwh(samples).toFixed(2)
const difference = computed(() => +(props.signal.value - points.value[0].value).toFixed(2))
const colors = { soc:'#0a977f', irr:'#d67a18', outputKw:'#3575e3' }
const series = computed(() => props.signal.abnormal ? 'var(--danger)' : colors[props.signal.key] || 'var(--accent)')
const history = ref(null)
const snapshot = ref(null)
const stamp = time => new Date(time).toLocaleString('zh-CN', {
  month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false
})

async function showHistory() {
  // 固定打开时的时段与采样，在浏览历史时不移动表格行。
  const samples = points.value
  const values = samples.map(p => p.value)
  snapshot.value = {
    samples, min:Math.min(...values), max:Math.max(...values),
    mean:+timeAverage(samples).toFixed(2),
    rows:samples.slice().reverse().map(point => ({
      ...point, stamp:stamp(point.time), ...evaluateRange(point.value, props.signal.unit, limits.value)
    }))
  }
  await nextTick()
  history.value.showModal()
}
</script>

<template>
  <article class="trend-card" :data-key="signal.key" :style="{ '--series':series }" :class="{ fault:signal.abnormal }">
    <button class="card-title" :aria-expanded="!collapsed" :aria-label="(collapsed ? '展开' : '收起') + signal.name" @click="$emit('toggle')">
      <i></i><strong>{{ signal.name }}</strong>
      <span v-if="signal.abnormal" class="badge">{{ signal.high ? '偏高' : '偏低' }}</span>
      <span v-else-if="signal.name !== signal.type" class="kind">{{ signal.type }}</span>
      <span v-if="collapsed" class="mini">{{ signal.display }}</span>
      <Icon name="chevronDown" :size="16"/>
    </button>
    <template v-if="!collapsed && points.length">
      <div class="reading-row">
        <strong class="trend-value">{{ signal.value }} <small>{{ signal.unit }}</small></strong>
        <span v-if="power" class="stat">估算电量 <b>{{ estimate(points) }} kWh</b></span>
        <span v-else-if="signal.range" class="stat">正常范围 {{ signal.range }}</span>
        <span v-else-if="signal.key === 'soc'" class="gauge" aria-label="荷电状态">
          <span :style="{ width:signal.value+'%' }"></span>
        </span>
        <span v-else class="stat">较期初 {{ difference > 0 ? '+' : '' }}{{ difference }} {{ signal.unit }}</span>
      </div>
      <div class="periods" :aria-label="signal.name + '监测时段'" role="group">
        <button v-for="(name,period) in windows" :key="period" :aria-pressed="seconds === Number(period)"
                @click="seconds=Number(period)">{{ name }}</button>
      </div>
      <TrendPlot :points="points" :limits="limits" :signal="signal"/>
      <div class="card-foot">
        <span>{{ points.length }} 个模拟采样</span>
        <button @click="showHistory">历史数据 <Icon name="arrowRight" :size="14"/></button>
      </div>
    </template>
    <dialog v-if="snapshot" ref="history" :aria-label="signal.name + '历史数据'" @close="snapshot=null" @click.self="history.close()">
      <div class="history-body">
        <div class="history-title">
          <h3>{{ signal.name }} · 历史数据</h3>
          <button aria-label="关闭历史数据" @click="history.close()"><Icon name="close" :size="21"/></button>
        </div>
        <div class="caption">{{ device.name }} · 最近 {{ windows[seconds] }} · {{ snapshot.rows.length }} 个模拟采样</div>
        <div class="stats">
          <span>最低值 <b>{{ snapshot.min }} {{ signal.unit }}</b></span>
          <span>最高值 <b>{{ snapshot.max }} {{ signal.unit }}</b></span>
          <span>时段均值 <b>{{ snapshot.mean }} {{ signal.unit }}</b></span>
          <span v-if="power">估算电量 <b>{{ estimate(snapshot.samples) }} kWh</b></span>
          <span v-else-if="signal.range">正常范围 <b>{{ signal.range }}</b></span>
        </div>
        <TrendPlot :points="snapshot.samples" :limits="limits" :signal="signal" large/>
        <div class="samples">
          <table>
            <thead><tr><th>采样时间</th><th>采样值（{{ signal.unit }}）</th><th v-if="limits">状态</th></tr></thead>
            <tbody>
              <tr v-for="row in snapshot.rows" :key="row.time" :class="{ over:row.abnormal }">
                <td>{{ row.stamp }}</td><td>{{ row.value }}</td>
                <td v-if="limits">{{ row.abnormal ? (row.high ? '偏高' : '偏低') : '正常' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </dialog>
  </article>
</template>

<style scoped>
.trend-card { color:#18243e; border-radius:13px; padding:13px 15px; border:1px solid #dfe4f1; background:white; min-width:0; font-size:12px }
.trend-card.fault { border-color:#f6c7cd }
.card-title,.reading-row,.card-foot,.card-foot button,.history-title { display:flex; align-items:center; gap:7px }
.card-title { width:100% }
.card-title strong { font-size:14px; font-weight:600 }
.card-title i { border-radius:50%; width:7px; height:7px; background:var(--series) }
.card-title svg { margin-left:auto; color:var(--muted) }
.card-title[aria-expanded=true] svg { transform:rotate(180deg) }
.card-title:hover svg { color:var(--accent) }
.kind,.stat,.card-foot,.caption,.stats { color:#697791 }
.badge { color:var(--danger); background:#ffe9ec; font-size:11px; padding:1px 6px; border-radius:5px }
.mini { margin-left:auto; color:var(--series); font-weight:600 }
.mini + svg { margin-left:3px }
.reading-row,.card-foot,.history-title { justify-content:space-between }
.reading-row { margin:7px 0 10px; height:30px }
.trend-value { font-size:23px; font-weight:650; line-height:1.2; white-space:nowrap }
.trend-value small { font-size:13px; font-weight:500 }
.fault .trend-value { color:var(--danger) }
.stat { font-size:11.5px; text-align:right }
.stat b { color:#3a4b67; font-weight:600; white-space:nowrap }
.gauge { width:69px; height:14px; border:1px solid #98c9bf; border-radius:4px; padding:2px; position:relative; margin-right:4px }
.gauge::after { content:''; position:absolute; right:-4px; top:3px; width:2px; height:6px; background:#98c9bf; border-radius:0 2px 2px 0 }
.gauge span { display:block; height:100%; background:var(--series); border-radius:2px }
.periods { display:grid; grid-template-columns:.85fr 1fr 1.16fr 1fr .8fr; gap:1px; background:#f3f5fa; border-radius:7px; padding:2px; margin-bottom:10px }
.periods button { height:24px; border-radius:5px; font-size:11.5px; color:#55637c }
.periods button:hover,.periods [aria-pressed=true] { color:var(--accent) }
.periods [aria-pressed=true] { background:white; font-weight:600; box-shadow:0 1px 4px #303d6a1c }
.card-foot { margin-top:9px; font-size:11.5px }
.card-foot button { color:var(--accent); gap:4px; font-weight:500 }
.card-foot button:hover { text-decoration:underline }
dialog { width:min(740px,94vw); max-height:90dvh; border:none; color:#18243e; border-radius:16px; padding:0; box-shadow:0 14px 70px #15244033; font-size:13px }
dialog::backdrop {background:#14233d66}
.history-body { padding:clamp(16px,3vw,26px) }
.history-title h3 { font-size:18px; margin:0 }
.history-title button { padding:4px; color:#637492 }
.caption { margin:4px 0 16px }
.stats { display:flex; flex-wrap:wrap; gap:10px 22px; background:#f6f8fd; border-radius:10px; padding:13px 16px; margin-bottom:20px }
.stats b { display:block; margin-top:3px; color:#18243e; font-size:15px }
.samples { max-height:28dvh; overflow:auto; margin-top:20px; border:1px solid var(--line); border-radius:8px }
table { width:100%; border-collapse:collapse; text-align:left; font-size:12px; white-space:nowrap }
th,td { padding:8px 12px }
th { background:#f5f7fc; color:#5e6d89; position:sticky; top:0; font-weight:500 }
td { border-top:1px solid var(--line) }
.over { color:var(--danger); background:#fff7f8 }
@container device-view (min-width:930px) and (max-height:890px) {
  .trend-card { padding-block:10px }
  .reading-row { margin:4px 0 7px }
  .periods { margin-bottom:7px }
  .card-foot { margin-top:6px }
}
@media (max-width:520px) {
  th,td { padding:8px 5px; font-size:11px }
  .stats {display:grid;grid-template-columns:1fr 1fr; gap:10px}
}
</style>
