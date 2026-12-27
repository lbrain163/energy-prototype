<script setup>
import Icon from './Icon.vue'
import { computed } from 'vue'

const props = defineProps({ data:Object, scope:String })
defineEmits(['ask'])
const format = new Intl.NumberFormat('zh-CN').format
const costs = computed(() => [
  { name:'电费', value:props.data.electricity, color:'#5a62ee' },
  { name:'场租', value:props.data.rent, color:'#3a91f6' },
  { name:'维护费', value:props.data.maintenance, color:'#16b599' }
])
const total = computed(() => costs.value.reduce((sum, item) => sum + item.value, 0))
</script>

<template>
  <div class="business">
    <button @click="$emit('ask',scope + '插座利用率、充电用户和平均充电时长如何？')">
      <h3>运营指标 <small>{{ scope }}</small><Icon name="chat" :size="16"/></h3>
      <dl>
        <div><dt>插座利用率</dt><dd>{{ data.utilization }}%</dd></div>
        <div><dt>充电用户</dt><dd>{{ format(data.users) }} <small>人</small></dd></div>
        <div><dt>平均充电时长</dt><dd>{{ data.avgMinutes }} <small>分钟</small></dd></div>
      </dl>
    </button>
    <button @click="$emit('ask',scope + '充电站的成本、收益和毛利率是多少？')">
      <h3>成本与收益 <small>{{ scope }} · 元</small><Icon name="chat" :size="16"/></h3>
      <div class="summary"><b>收益 {{ format(data.profit) }}</b>毛利率 {{ data.margin }}%</div>
      <div class="bar">
        <i v-for="c in costs" :key="c.name" :style="{background:c.color, width:c.value / total * 100 + '%'}"></i>
      </div>
      <div class="legend"><span v-for="c in costs" :key="c.name"><i :style="{background:c.color}"></i>{{ c.name }} {{ format(c.value) }}</span></div>
    </button>
  </div>
</template>

<style scoped>
.business { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; font-size:13px }
button { border:1px solid var(--line); border-radius:14px; padding:clamp(13px,1.65cqw,21px); background:white; color:#586a88; text-align:left; display:flex; flex-direction:column }
button:hover { border-color:#a3a9ff }
h3,.summary,.bar,.legend,span { display:flex; align-items:center; gap:8px }
h3 { margin:0 0 14px; color:var(--ink); font-size:16px; font-weight:650 }
h3 svg { margin-left:auto; color:var(--accent) }
small { font-size:12px; font-weight:400; color:#6d7c97 }
dl { display:flex; justify-content:space-between; margin:auto 0; gap:10px; flex-wrap:wrap }
dd { margin:6px 0; color:var(--ink); font-size:20px; font-weight:650 }
.summary { justify-content:space-between }
b { color:#078975; font-weight:600; font-size:15px }
.bar { height:7px; gap:2px; margin:10px 0; border-radius:6px; overflow:hidden }
.bar i { height:100% }
.legend { flex-wrap:wrap; font-size:12px; gap:7px 16px }
span { gap:5px }
span i { border-radius:50%; width:7px; height:7px }
@container board (max-width:800px) {
  .business { grid-template-columns:minmax(0,1fr) }
  dd { font-size:17px }
}
</style>
