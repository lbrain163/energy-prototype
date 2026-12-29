<script setup>
import {computed,ref} from 'vue'
import Icon from '../ontology/Icon.vue'
import StationArt from './StationArt.vue'
import GoalBox from './GoalBox.vue'
import { phases } from './desk.js'
import {plan} from './skills.js'

const {desk:d}=defineProps({desk:Object})
const emit=defineEmits(['run','drawer'])
const goal=ref(null)
defineExpose({focus:()=>goal.value?.focus()})
const greeting=computed(()=>{
  const hour=new Date().getHours()
  return hour<6 ? '夜深了' : hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好'
})
const openWork=computed(()=>{
  const {stage,role,events}=d.snapshot
  if(!d.workVisible) return {label:'等待派工',title:'暂时没有分配给你的工单',note:'可先准备巡检清单，工单分配后即可查看现场任务。',cta:'准备巡检'}
  const title={
    new:'苏州光储站 · 储能柜过温',
    requested:'苏州光储站 · 过温告警已督办',
    assigned:events.at(-1)?.action==='reject'?'现场回执需补充':'储能柜过温核查已派工',
    submitted:'储能柜过温核查 · 现场已回填',closed:'苏州光储站 · 核查工单已办结'
  }[stage]
  const note={
    new:'ESS-02 柜温 41.5 ℃，高出上限 1.5 ℃。已关联高优先级工单 WO2290。',
    requested:'运营负责人已发起督办，等待运维调度员派工。',
    assigned:'工单 WO2290 已交给工程师乙，等待核对现场情况。',
    submitted:'工程师乙已提交回执，等待运维调度员复核。',
    closed:'WO2290 的交接已完成。设备状态请以最新采样为准。'
  }[stage]
  const cta=d.pending ? {lead:'查看督办',field:'去回填',dispatch:stage==='requested'?'去派工':'去复核'}[role] : '查看进度'
  return {label:phases[stage],title,note,cta}
})
const focus=computed(()=>{
  const ids={lead:'compare',dispatch:'monitor',field:d.workVisible?'monitor':'sop'}
  const sk=d.skills.find(a=>a.id===ids[d.snapshot.role])
  return {sk,...plan(d.snapshot,sk.prompt,sk.id)}
})
const useSkill=sk=>emit('run',sk.prompt,sk.id)
</script>

<template>
  <div class="home">
    <div class="greeting">
      <StationArt class="art"/>
      <h1>{{greeting}}，{{d.role.who}}</h1>
      <p>{{ d.role.intro }}</p>
    </div>
    <GoalBox ref="goal" :desk="d" @run="(...args)=>emit('run',...args)"/>
    <div class="under">
      <button @click="emit('drawer','roles')"><Icon name="network" :size="15"/>{{ d.role.scope }}<Icon name="chevronRight" :size="13"/></button>
      <span v-if="d.mode==='scoped'">仅使用岗位可见的演示资料</span>
      <span v-else-if="d.mode==='live' && d.agentError">平台暂不可用 <button @click="d.changeMode('mock')">使用模拟问答</button></span>
      <span v-else>{{d.mode==='live'?'集成问答 · 任务上下文将发送至本体平台':'模拟问答 · 使用本地业务样本'}}</span>
    </div>
    <section>
      <h2>岗位技能 <span>{{ d.role.name }}</span></h2>
      <div class="skills">
        <button v-for="sk in d.skills" :key="sk.id" :data-skill="sk.id" @click="useSkill(sk)" :title="sk.prompt">
          <i><Icon :name="sk.icon" :size="22"/></i><b>{{sk.title}}</b>
          <small>{{sk.description}}</small><Icon class="arrow" name="arrowRight" :size="16"/>
        </button>
      </div>
    </section>
    <section>
      <h2>今日关注 <button @click="emit('drawer','handoff')">工单协作 <Icon name="chevronRight" :size="14"/></button></h2>
      <div class="inbox">
        <button :class="{attention:d.pending}" data-focus="order" @click="d.workVisible?emit('drawer','handoff'):useSkill(d.skills[0])">
          <i><Icon :name="d.pending?'bell':'orders'" :size="20"/></i>
          <div><b>{{ openWork.title }}</b><em>{{openWork.label}}</em><small>{{openWork.note}}</small></div>
          <span>{{openWork.cta}}<Icon name="arrowRight" :size="15"/></span>
        </button>
        <button data-focus="digest" @click="useSkill(focus.sk)">
          <i><Icon :name="focus.sk.icon" :size="20"/></i>
          <div><b>{{focus.title}}</b><small>{{focus.summary}}</small></div>
          <span>展开分析<Icon name="arrowRight" :size="15"/></span>
        </button>
      </div>
    </section>
  </div>
</template>
<style scoped>
.home {max-width:920px;width:90%;margin:auto;padding:clamp(12px,4.6vh,65px) 0 32px;container-type:inline-size}
.greeting {position:relative;padding:clamp(18px,3vh,40px) 0 26px 3px}
h1 {position:relative;letter-spacing:-.7px;font-size:clamp(28px,3.9cqw,36px);font-weight:650;line-height:1.4}
.greeting p {position:relative;color:#62718c;margin-top:9px;font-size:15px}
.art {position:absolute;right:0;bottom:-6px;width:min(365px,43%);pointer-events:none}
.under,h2,.under button,h2 button,.inbox span {display:flex;align-items:center;gap:6px}
.under {justify-content:space-between;font-size:12px;color:var(--muted);padding:12px 4px 0;flex-wrap:wrap}
.under span button {display:inline;color:var(--accent)}
.under button:hover,h2 button:hover {color:var(--accent)}
section {margin-top:clamp(21px,3.8vh,42px)}
h2 {gap:11px;font-size:17px;font-weight:650;margin-bottom:14px}
h2 span,h2 button {color:var(--muted);font-size:12px;font-weight:400}
h2 span {border-left:1px solid #d5dcea;padding-left:11px;line-height:1.12}
h2 button {margin-left:auto;font-size:13px}
.skills {display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.skills button,.inbox {border:1px solid #e1e7f1;background:white;border-radius:15px}
.skills button {position:relative;padding:17px 16px;text-align:left;display:grid;grid-template-columns:auto 1fr;align-items:center;gap:11px;transition:.18s}
.skills button:hover {border-color:#aac3ff;box-shadow:0 7px 20px #2c508910;transform:translateY(-2px)}
.skills button .arrow {position:absolute;right:14px;top:28px;color:#9aa9c4;opacity:0;transition:.18s}
.skills button:hover .arrow {opacity:1;color:var(--accent)}
i {width:36px;height:36px;border-radius:11px;display:grid;place-items:center;flex:none;background:#ebf2ff;color:#3974f1}
.skills button:nth-child(2) i {background:#e3f8f4;color:#069682}
.skills button:nth-child(3) i,.inbox .attention i {background:#fff2e8;color:#ed791d}
.skills button:nth-child(4) i {background:#f1edff;color:#8254da}
b {font-size:15px;font-weight:600}
small {display:block;grid-column:1/-1;font-size:13px;color:#64738b;line-height:1.65}
.inbox {overflow:hidden}
.inbox button {display:flex;align-items:center;gap:15px;padding:16px 21px;width:100%;text-align:left}
.inbox button:hover {background:#f8faff}
.inbox button+button {border-top:1px solid #edf0f6}
.inbox span {flex:none;color:var(--accent);margin-left:auto;font-size:13px}
.inbox small {margin-top:4px}
em {display:inline-block;background:#eff3fa;color:#5c7093;font-size:11px;border-radius:5px;font-style:normal;margin-left:9px;padding:2px 7px;vertical-align:2px}
.attention em {color:#ba5819;background:#fff1e6}
@media(max-height:890px) {
  .home {padding:10px 0 18px}
  .greeting {padding:19px 0 21px}
  .art {width:min(305px,41%)}
  section {margin-top:23px}
  h2 {margin-bottom:10px}
  .skills button {padding:13px 14px;gap:8px}
  .inbox button {padding:13px 18px}
}
@media(max-height:785px) and (min-width:900px) {
  .home {padding:5px 0 12px}
  .greeting {padding:10px 0 15px}
  .art {width:min(266px,40%)}
  .skills button {padding:10px 13px;gap:6px}
  .inbox button {padding:10px 16px}
  section {margin-top:17px}
  h2 {margin-bottom:8px}
}
@container (max-width:770px) {
  .skills {gap:9px}
  .skills button {padding:12px;gap:8px}
  .skills .arrow {display:none}
  .skills small {font-size:12px}
  .greeting p {width:63%;font-size:14px}
}
@container (max-width:645px) {
  .skills {grid-template-columns:repeat(2,1fr)}
  .greeting p {max-width:58%;font-size:13px}
  .art {width:45%;bottom:11%}
  .inbox button {gap:10px;padding:14px;align-items:flex-start;flex-wrap:wrap}
  .inbox button div {flex:1}
  .inbox button span {width:100%;padding-left:46px}
}
@container (max-width:440px) {
  .skills small {display:none}
  .greeting {padding-top:13px}
  .greeting p {max-width:62%}
  h1 {font-size:24px}
  .art {width:38%;bottom:25%}
  .skills button {font-size:13px;padding:10px 9px}
  b {font-size:14px}
  .under span {font-size:11px}
  i {width:31px;height:31px}
  .inbox span {padding-left:41px!important}
}
</style>
