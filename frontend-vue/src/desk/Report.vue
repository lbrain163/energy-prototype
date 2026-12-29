<script setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import Icon from '../ontology/Icon.vue'
const props=defineProps({report:Object})
const emit=defineEmits(['save','handoff','hide'])
const draft=ref(null),notice=ref('')
const chart=computed(()=>props.report.chart)
const max=computed(()=>Math.max(...chart.value.values,1))
const editable=computed(()=>draft.value || props.report)
const markdown=computed(()=>{
  const r=props.report
  const values=r.chart?.labels.map((label,i)=>'- '+label+'　'+r.chart.values[i]+' '+r.chart.unit)
  return ['# '+r.title,r.summary,...(values?['## '+r.chart.title,values.join('\n')]:[]),
          ...r.sections.flatMap(s=>['## '+s.heading,s.body]),'资料来源　'+r.sources.join('、'),'能源管家 · 演示数据'].join('\n\n')
})
let timer
onBeforeUnmount(()=>clearTimeout(timer))
function status(text) {
  notice.value=text
  clearTimeout(timer)
  timer=setTimeout(()=>notice.value='',2500)
}
function save() {
  if (!draft.value.title.trim() || !draft.value.summary.trim()) return status('标题和摘要不能为空')
  Object.assign(props.report,draft.value,{edited:true})
  draft.value=null
  emit('save')
  status('已更新成果')
}
async function copy(){
  try {await navigator.clipboard.writeText(markdown.value);status('已复制')}
  catch {status('请允许访问剪贴板，或下载文件')}
}
function download() {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([markdown.value],{type:'text/markdown;charset=utf-8'}))
  link.download=props.report.title.replace(/[\\/:*?"<>|]/g,'_')+'.md'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1500)
}
</script>
<template>
  <section class="report">
    <header>
      <Icon name="file" :size="17"/><b>任务成果</b>
      <template v-if="draft">
        <button @click="draft=null">取消</button><button class="save" @click="save">保存修改</button>
      </template>
      <template v-else>
        <button @click="draft=JSON.parse(JSON.stringify(report))" aria-label="编辑成果"><Icon name="edit" :size="16"/>编辑</button>
        <button @click="copy" aria-label="复制成果" title="复制为 Markdown"><Icon name="file" :size="17"/></button>
        <button @click="download" aria-label="下载成果" title="下载 Markdown"><Icon name="download" :size="17"/></button>
        <button @click="emit('hide')" aria-label="收起成果"><Icon name="close" :size="18"/></button>
      </template>
    </header>
    <div class="paper">
      <div class="meta">演示数据 · {{new Date(report.at).toLocaleString('zh-CN',{hour12:false})}}{{report.edited?' · 已编辑':''}}</div>
      <input v-if="draft" aria-label="成果标题" v-model="draft.title" maxlength="60">
      <h2 v-else>{{report.title}}</h2>
      <textarea v-if="draft" aria-label="成果摘要" maxlength="1000" v-model="draft.summary" rows="4"/>
      <p v-else class="abstract">{{report.summary}}</p>
      <button class="handoff-link" v-if="report.workOrder && !draft" @click="emit('handoff')">
        <Icon name="orders"/>查看工单进度与操作 <Icon name="arrowRight"/>
      </button>
      <div v-if="chart?.values.length" class="chart">
        <h3>{{chart.title}}<small>{{chart.unit}}</small></h3>
        <div v-for="(v,i) in chart.values" class="series" :key="i">
          <label>{{chart.labels[i]}}</label>
          <div><i :style="{width:Math.max(0,v/max*100)+'%'}"/></div>
          <span>{{v.toLocaleString('zh-CN')}}</span>
        </div>
      </div>
      <div v-for="(part,i) in editable.sections" :key="i">
        <h3>{{ part.heading }}</h3>
        <textarea v-if="draft" :aria-label="part.heading" v-model="part.body" maxlength="1800" rows="5"/>
        <p v-else>{{ part.body }}</p>
      </div>
      <footer><Icon name="link" :size="14"/> 依据 · {{report.sources.join('、')}}</footer>
    </div>
    <div role="status" v-if="notice">{{notice}}</div>
  </section>
</template>
<style scoped>
.report {background:white; display:flex;flex-direction:column;min-width:0;min-height:0;position:relative;border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:0 4px 16px #30477307}
header,header button,.handoff-link {display:flex;align-items:center;gap:6px}
header {padding:10px 14px 10px 20px;min-height:54px;border-bottom:1px solid var(--line);color:#4c5d78;flex-wrap:wrap}
header>svg {color:var(--accent)}
header b {margin-right:auto;font-size:14px;color:var(--ink)}
header button {font-size:13px;border-radius:6px;padding:6px}
header button:hover,.save {color:var(--accent);background:#eef4ff}
.paper {padding:clamp(17px,2vw,32px);overflow:auto;overflow-wrap:anywhere}
.meta,footer {font-size:12px;color:var(--muted)}
h2 {font-size:21px;margin:8px 0 14px;line-height:1.45}
p {color:#42516b;white-space:pre-wrap;line-height:1.85;font-size:14px}
h3 {font-size:15px;margin:22px 0 8px}
.abstract {background:#f1f6ff;padding:13px 16px;border-radius:8px;color:#345182}
.chart {margin-top:22px}
.chart small {margin-left:9px;font-weight:400;color:var(--muted)}
.series {display:grid;grid-template-columns:24% 1fr 21%;align-items:center;gap:6px;font-size:12px;color:#556884;margin:11px 0}
.series>div,.series i {height:9px;border-radius:2px;background:#f2f5fb}
.series i {display:block;background:linear-gradient(90deg,#4770f7,#75aeff)}
.series span {font-weight:550;font-variant-numeric:tabular-nums;text-align:right}
footer {margin-top:25px;padding-top:16px;border-top:1px solid var(--line);line-height:1.8}
.handoff-link {padding:10px 0;color:var(--accent);margin-top:7px;font-size:13px}
.handoff-link svg:last-child {margin-left:auto}
input,textarea {display:block;width:100%;border:1px solid #cfdaed;border-radius:8px;padding:10px;resize:vertical;margin-top:10px}
input {font-weight:600}
[role=status] {position:absolute;top:55px;background:#162850;color:white;border-radius:8px;align-self:center;padding:7px 14px;font-size:13px}
</style>
