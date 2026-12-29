<script setup>
import {computed, ref, watch, nextTick} from 'vue'
import Icon from '../ontology/Icon.vue'
import ReplyBody from '../ontology/ReplyBody.vue'
import GoalBox from './GoalBox.vue'
import Report from './Report.vue'
const {desk:d}=defineProps({desk:Object})
const emit=defineEmits(['drawer'])
const task=computed(()=>d.current)
const wide=()=>window.matchMedia('(min-width:1051px)').matches
const log=ref(null), showing=ref(wide()), archive=ref(null)
const tail=computed(()=>task.value.messages.at(-1))
const report=computed(()=>archive.value || task.value.report)
function open(m){
  archive.value=m.archived || null
  showing.value=true
}
let follow=true
function run(text,preferred,attachment) {
  if(tail.value.running)return
  follow=true
  archive.value=null
  d.run(text,preferred,d.current,attachment)
}
function retry(m) {
  if(m.file){d.drafts[task.value.id]=m.question;return}
  run(m.question,m.preferred)
}
function scroll(){
  nextTick(()=>{if(log.value && follow)log.value.scrollTop=log.value.scrollHeight})
}
watch(()=>[tail.value.done,tail.value.answer,tail.value.running,tail.value.error],scroll,{immediate:true})
watch(()=>task.value.report,()=>{showing.value=wide();archive.value=null;scroll()})
</script>
<template>
  <div class="room" :class="{split:showing && report}">
    <section class="discussion">
      <div class="thread" ref="log" @scroll="e=>{const el=e.target;follow=el.scrollHeight-el.clientHeight-el.scrollTop<90}">
        <div v-for="(m,i) in task.messages" :key="i" class="exchange">
          <div class="question">{{m.question}}<small v-if="m.file">{{m.file}}</small></div>
          <div class="bot"><i>✦</i>能源管家 <small>{{m.agent}}</small></div>
          <details :open="m.running">
            <summary>{{ m.running?'正在执行':m.blocked?'权限检查':m.done===m.steps.length?'已完成分析':'已停止' }} · {{m.done}} / {{m.steps.length}} 步</summary>
            <p v-for="(step,j) in m.steps" :key="j">
              <Icon :name="j<m.done?'check':'clock'" :size="14" :class="{ok:j<m.done}"/>{{step}}
            </p>
          </details>
          <ReplyBody v-if="m.answer" :text="m.answer" :playback="{active:m.running,live:true}"/>
          <small v-else-if="m.running">正在整理回答…</small>
          <button v-if="m.blocked" class="jump" @click="emit('drawer','roles')">查看角色权限 <Icon name="arrowRight" :size="15"/></button>
          <div class="failure" v-if="m.error" role="alert">
            {{m.error}}
            <button v-if="!tail.running" class="jump" @click="retry(m)">{{m.file?'重新填入并选择文件':'重新执行'}}</button>
          </div>
          <button v-if="m.created" class="artifact" @click="open(m)">
            <Icon name="file" :size="21"/><div><b>{{m.archived?.title || task.report.title}}</b><small>查看成果 · 编辑 / 下载</small></div><Icon name="chevronRight"/>
          </button>
          <button v-if="m.created && (m.archived || task.report)?.workOrder" class="jump" @click="emit('drawer','handoff')">
            打开工单协作<Icon name="arrowRight" :size="15"/>
          </button>
        </div>
        <div class="followups">
          <button v-for="q in tail.followups" :disabled="d.busy" :key="q" @click="run(q)">{{ q }}</button>
        </div>
      </div>
      <button v-if="report" @click="showing=!showing" class="toggle">
        <Icon name="file" :size="14"/>{{showing?'收起成果':'查看成果'}} · {{report.title}}
      </button>
      <GoalBox small :desk="d" @run="run"/>
    </section>
    <Report v-if="showing && report" :report="report" :key="report.at" @save="d.save" @hide="showing=false" @handoff="emit('drawer','handoff')"/>
  </div>
</template>
<style scoped>
.room {height:100%;max-width:1520px;margin:auto;display:flex;gap:24px;position:relative;padding:14px 24px 24px}
.discussion {width:100%;margin:auto;max-width:820px;display:flex;flex-direction:column;height:100%;min-width:0;container-type:inline-size}
.split .discussion {width:49%}
.split .report {flex:1}
.thread {overflow:auto;padding:7px 10px 18px;flex:1;overscroll-behavior:contain}
.exchange {display:flex;flex-direction:column;align-items:flex-start;gap:12px;overflow-wrap:anywhere;margin:0 0 22px}
.question {align-self:flex-end;max-width:87%;background:#e8efff;color:#243961;border-radius:16px 16px 4px 16px;white-space:pre-wrap;padding:11px 16px;line-height:1.7;margin-bottom:8px}
.bot,.jump,.artifact,.toggle,.followups,details p {display:flex;align-items:center;gap:8px}
.bot {font-weight:600}
.bot i {font:22px/28px Arial;background:linear-gradient(130deg,#3276ff,#5547ea);color:white;text-align:center;border-radius:9px;width:28px}
small {font-size:12px;color:var(--muted);font-weight:400;display:block}
details {color:#61708a;font-size:13px;border-left:2px solid #dce5f6;padding:2px 13px}
summary {cursor:pointer}
details p {line-height:1.5;margin-top:6px}
.ok {color:#00976e}
.jump {color:var(--accent);font-size:13px}
.reply {line-height:1.85;color:#2f405c;max-width:100%}
.failure {color:#ad5623;font-size:13px}
.artifact {background:white;border:1px solid #d9e3f3;padding:11px 15px;border-radius:12px;width:min(100%,365px);text-align:left;gap:12px}
.artifact svg {color:var(--accent)}
.artifact svg:last-child {margin-left:auto}
.artifact b {font-weight:550}
.artifact small {margin-top:3px}
.followups {flex-wrap:wrap}
.followups button,.toggle {padding:7px 12px;background:white;border-radius:12px;color:#516384;border:1px solid #dfe6f4;font-size:13px;text-align:left}
.toggle {margin-bottom:10px;align-self:flex-start}
.split .toggle {display:none}
.followups button:hover,.artifact:hover {color:var(--accent);border-color:#93affa}
@media(max-width:1050px) {
  .room {padding:9px 13px 14px}
  .split .discussion {width:100%}
  .split .report {position:absolute;inset:4px 10px 10px;z-index:6}
  .split .discussion {visibility:hidden}
}
</style>
