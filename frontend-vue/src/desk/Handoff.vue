<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import Icon from '../ontology/Icon.vue'
import { roles, phases, nextRole } from './desk.js'
import { DEVICES } from '../ontology/signals.js'
import { ALARMS, SITES, WORK_ORDERS } from '../../../shared/ontology-demo/data.js'

const props = defineProps({snapshot:{type:Object,required:true},busy:Boolean,error:String})
const emit = defineEmits(['act','switch'])

const order = WORK_ORDERS.find(row=>row.id==='WO2290')
const alarm = ALARMS.find(row=>row.id===order.alarmId)
const cabinet = DEVICES.find(row=>row.id===alarm.deviceCode)
const site = SITES.find(row=>row.id===cabinet.siteId)
const limit = cabinet.limits.tempC.max
const samples = cabinet.history
const last = samples.at(-1)
const minutes = row=>Number(row.time.slice(0,2))*60+Number(row.time.slice(3))
const x = row=>5+140*(minutes(row)-minutes(samples[0]))/(minutes(last)-minutes(samples[0]))
const y = value=>43-36*(value-samples[0].tempC)/(last.tempC-samples[0].tempC)
const line = samples.map(row=>x(row)+','+y(row.tempC)).join(' ')

const stages = {
  new:{step:0,hint:'请运营负责人确认督办要求，再由调度员派工。'},
  requested:{step:1,hint:'督办已送达，等待调度员指派工程师。'},
  assigned:{step:2,hint:'工程师乙负责现场核查，回填后由调度员复核。'},
  submitted:{step:3,hint:'回执已送达，调度员可以通过或退回补充。'},
  closed:{step:4,hint:'工单已办结。设备是否恢复，仍需查看最新测点。'}
}
const recipient = role=>roles[role].name+' · '+roles[role].who
const actions = {
  request:{label:'发起督办',confirm:'确认督办',field:'督办要求',target:recipient('dispatch'),done:'发起督办',
    draft:'请优先跟进 ESS-02 过温告警，安排现场核查，回传最新读数和处置进度。'},
  assign:{label:'派给工程师乙',confirm:'确认派工',field:'派工要求',target:recipient('field'),done:'已派工',
    draft:'请按站点规程核查储能柜过温情况，在回执中注明采样时间、温度和待跟进事项。'},
  submit:{label:'填写回执',confirm:'提交回执',field:'现场回执',target:recipient('dispatch'),done:'提交回执',required:true,
    draft:'已核对告警记录，'+last.time+' 柜温为 '+last.tempC+' ℃，超过上限 '+(last.tempC-limit).toFixed(1)+' ℃。暂未收到恢复读数，建议继续跟踪。'},
  approve:{label:'复核通过',confirm:'确认通过',field:'复核意见',target:'办结工单，保留原始告警记录',done:'复核通过',
    draft:'已核对回执，本次核查工单办结，柜温变化继续跟踪。'},
  reject:{label:'退回补充',confirm:'确认退回',field:'退回原因',target:recipient('field'),done:'退回补充',required:true,
    draft:'请补充最新采样时间、柜温读数和后续跟进安排。'},
  reset:{label:'重新演示',confirm:'确认重置',target:'清除此工单的演示记录，回到待督办阶段。',draft:''}
}
const stage = computed(()=>stages[props.snapshot.stage])
const owner = computed(()=>nextRole[props.snapshot.stage])
const visible = computed(()=>props.snapshot.visible!==false && (props.snapshot.role!=='field'||stage.value?.step>=2))
const available = computed(()=>props.snapshot.actions.filter(key=>actions[key]))
const records = computed(()=>[...props.snapshot.events].reverse())
const receipt = computed(()=>props.snapshot.stage==='submitted' && records.value[0]?.action==='submit' ? records.value[0].note : '')
const selected = ref('')
const note = ref('')
const draft = ref(null)
const current = computed(()=>actions[selected.value])
function edit(action) {
  selected.value=action
  note.value=actions[action].draft
  nextTick(()=>draft.value?.focus())
}
function submit() {
  if (props.busy || !available.value.includes(selected.value) || (current.value.required && !note.value.trim())) return
  emit('act',{action:selected.value,note:note.value.trim()})
}
watch([()=>props.snapshot.version,()=>props.snapshot.role],()=>{
  selected.value=''
  note.value=''
})
const stamp = new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
</script>

<template>
  <section class="handoff" aria-label="工单协作">
    <div v-if="!visible" class="empty">
      <Icon name="orders" :size="32"/>
      <h3>暂无分派给你的工单</h3>
      <p>现场工程师只可查看分给自己的任务。调度员派工后，你可以在这里查阅要求、填写回执。</p>
    </div>
    <template v-else>
      <header>
        <div class="meta"><Icon name="orders" :size="15"/>{{ order.id }} <span>{{ phases[snapshot.stage] }}</span></div>
        <h3>{{ order.name }}</h3>
        <p>{{ site.name }} · {{ cabinet.id }} · {{ alarm.id }}</p>
      </header>

      <figure>
        <figcaption>
          <small>告警时柜温</small>
          <strong>{{ last.tempC }} <small>℃</small></strong>
          <small>超上限 {{ (last.tempC-limit).toFixed(1) }} ℃</small>
        </figcaption>
        <div class="trend">
          <svg viewBox="0 0 150 50" role="img" :aria-label="samples.map(row=>row.time+' 柜温 '+row.tempC+' ℃').join('，')">
            <polygon :points="'5,50 '+line+' 145,50'" fill="#fff1e7"/>
            <path :d="'M0 '+y(limit)+'H150'" stroke="#dc8b57" stroke-dasharray="3 3"/>
            <text x="0" :y="y(limit)-4" fill="#ae5316" font-size="10">{{ limit }} ℃ 上限</text>
            <polyline :points="line" fill="none" stroke="#e97835" stroke-width="2.2" stroke-linejoin="round"/>
            <circle v-for="row in samples" :key="row.time" :cx="x(row)" :cy="y(row.tempC)" r="3.3" fill="#fff" stroke="#e97835" stroke-width="2"/>
          </svg>
          <div><span>{{ samples[0].time }}</span><span>{{ last.time }}</span></div>
        </div>
      </figure>
      <ol class="steps" aria-label="处置进度">
        <li v-for="(label,i) in ['督办','派工','回填','复核']" :key="label"
            :class="{done:stage.step>i}" :aria-current="stage.step===i?'step':undefined">
          <span><Icon v-if="stage.step>i" name="check" :size="13"/><template v-else>{{ i+1 }}</template></span>{{ label }}
        </li>
      </ol>
      <p class="hint" v-if="!current">{{ stage.hint }}</p>

      <div v-if="current" class="editor">
        <strong>{{ current.label }}</strong>
        <p>{{ current.target }}</p>
        <blockquote v-if="receipt">现场回执 · {{ receipt }}</blockquote>
        <label v-if="current.field">
          {{ current.field }}{{ current.required?'（必填）':'' }}
          <small>{{ note.length }} / 500</small>
          <textarea ref="draft" :aria-label="current.field" v-model="note" maxlength="500" rows="3"
                    :required="current.required" :disabled="busy" @keydown.esc.stop="!busy && (selected='')"></textarea>
        </label>
        <div class="choices">
          <button :disabled="busy" @click="selected=''">取消</button>
          <button class="primary" :data-confirm="selected" :disabled="busy || (current.required && !note.trim())" @click="submit">
            {{ busy?'提交中…':current.confirm }}
          </button>
        </div>
      </div>
      <div class="choices" v-else-if="available.length">
        <button v-for="key in available" :key="key" :data-action="key" :disabled="busy"
                :class="{primary:key!=='reject' && key!=='reset'}" @click="edit(key)">{{ actions[key].label }}</button>
      </div>
    </template>
    <button v-if="stage && snapshot.role!==owner && !available.length" :data-switch="owner"
            class="switch" :disabled="busy" @click="emit('switch',owner)">
      切换至{{ roles[owner].name }}<Icon name="arrowRight" :size="15"/>
    </button>
    <p role="alert" v-if="error">{{ error }}</p>

    <section v-if="visible" class="history">
      <h4>协作记录</h4>
      <ol>
        <li v-for="(event,index) in records" :key="index">
          <div><strong>{{ roles[event.role].who }} · {{ actions[event.action]?.done }}</strong>
            <time>{{ stamp.format(event.at) }}</time>
          </div>
          <p v-if="event.note">{{ event.note }}</p>
        </li>
        <li><div><strong>告警关联已有工单</strong><time>样例记录</time></div>
          <p>{{ alarm.name }} · {{ order.id }}</p>
        </li>
      </ol>
    </section>
  </section>
</template>

<style scoped>
.handoff {color:var(--ink);font-size:13px;line-height:1.65;overflow-wrap:anywhere}
h3,h4,ol,figure,p {padding:0;margin:0}
h3 {font-size:17px;margin:6px 0 2px}
h4 {font-size:14px;margin-bottom:14px}
ol {list-style:none}
p,small,time {color:var(--muted)}
small,time {font-size:12px;font-weight:400}
.meta,.choices,.switch,.history li div,figure,.trend div {display:flex;align-items:center;gap:6px}
.meta {font-size:12px;color:var(--muted)}
.meta span {margin-left:auto;color:var(--accent);font-weight:600}
figure {margin:16px 0 20px;padding:12px 15px;border-radius:10px;background:#fff9f3;justify-content:space-between}
figcaption {flex:none}
figcaption strong {display:block;font-size:27px;line-height:1.2;color:#c14c0f;font-variant-numeric:tabular-nums}
figcaption small {color:#9a521b}
.trend {width:57%;max-width:185px}
.trend svg {width:100%;display:block}
.trend div {justify-content:space-between;color:var(--muted);font-size:11px;margin-top:3px}
.steps {display:flex;margin:12px 0}
.steps li {flex:1;display:grid;justify-items:center;gap:4px;font-size:12px;color:var(--muted);position:relative}
.steps li:not(:last-child)::after {content:'';position:absolute;top:10px;left:calc(50% + 16px);width:calc(100% - 32px);height:1px;background:var(--line)}
.steps li span {display:grid;place-items:center;width:21px;height:21px;border-radius:50%;background:#f0f2f7}
.steps .done,.steps [aria-current] {color:var(--accent)}
.steps [aria-current] {font-weight:600}
.steps [aria-current] span {background:var(--accent);color:white}
.steps .done span {background:#eaf0ff}
.steps li.done::after {background:#a8baff}
.hint {padding:5px 0}
.choices {margin-top:10px;gap:10px;justify-content:flex-end}
button {padding:8px 14px;font-size:13px;line-height:1.5;font-weight:550;color:var(--ink);background:#fff;cursor:pointer;border:1px solid var(--line);border-radius:9px}
button:disabled {cursor:default;opacity:.55}
button:not(:disabled):hover {background:#f4f7fe}
button.primary {background:var(--accent);border-color:transparent;color:white;flex:1}
button.primary:not(:disabled):hover {background:#2549cf}
.switch {color:var(--accent);justify-content:center;width:100%;margin:14px 0 0}
.editor,.history {border-top:1px solid var(--line);margin-top:20px;padding-top:16px}
.editor p {margin:3px 0 12px}
.editor small {float:right}
blockquote {border-left:2px solid var(--accent);background:#f5f7fc;margin:0 0 14px;padding:8px 10px;max-height:120px;overflow:auto;white-space:pre-wrap}
label,textarea {display:block;width:100%}
textarea {box-sizing:border-box;min-height:90px;resize:vertical;font:inherit;line-height:1.6;padding:9px 11px;margin-top:6px;border:1px solid var(--line);border-radius:9px;background:white;color:var(--ink)}
textarea:focus {outline:2px solid #e4ebff;border-color:var(--accent)}
.history li {position:relative;padding:0 0 16px 20px}
.history li:last-child {padding-bottom:0}
.history li div {justify-content:space-between;flex-wrap:wrap;gap:2px}
.history li::before {content:'';position:absolute;left:1px;top:7px;width:8px;height:8px;border-radius:50%;background:#d3dae5}
.history li:first-child::before {background:var(--accent)}
.history li:not(:last-child)::after {content:'';position:absolute;left:4px;top:18px;bottom:-4px;width:1px;background:var(--line)}
.history p {white-space:pre-wrap;margin-top:3px}
.empty {text-align:center;color:var(--muted);padding:24px 0 12px}
.empty h3 {color:var(--ink);font-size:16px}
[role=alert] {color:#b74034;margin-top:8px}
</style>
