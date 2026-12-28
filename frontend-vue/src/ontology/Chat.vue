<script setup>
import {computed, nextTick, onMounted, ref, watch} from 'vue'
import {integrated,platform} from './openPlatform.js'
import {useLiveChat} from './liveChat.js'
import {findPersonal,personalDocs,personalProblem} from './personalAgents.js'
import Composer from './Composer.vue'
import ReplyBody from './ReplyBody.vue'
import Icon from './Icon.vue'
import EnergyFlow from './EnergyFlow.vue'
import {answerQuestion,deviceStatus,signalRows} from './energy'
import {prompts} from './catalog'
import {askKnowledge,knowledge,recordKnowledge,downloadDocument} from './knowledge.js'
import {saveMemory,preferences} from './preferences.js'
import {recall} from './recall.js'
import {exampleAnswer} from './sessionExamples.js'

const props = defineProps({session:Object, energy:Object, device:Object, alarm:Object, project:Object, library:Object, workbench:Object})
const emit = defineEmits(['device','ops','continue-example','open-example'])
const s = props.session
const scene = s.scenario
const usesDocs = scene?.group==='knowledge' || !!scene?.site
const target = scene && (usesDocs ? '查看原文' : {projects:'查看项目',devices:'查看设备',ops:'查看运维',workbench:'打开工作台'}[scene.group])
const context = computed(() => props.project || props.library || props.workbench)
const embedded = computed(() => !!(props.device || context.value))
const exists = id => knowledge.docs.some(doc=>doc.id===id)
const saved = question => preferences.memories.some(item=>item.text===question)
const error = ref('')
const personal = computed(()=>s.agent?.personal ? findPersonal(s.agent.id) : null)
const agentProblem = computed(()=>{
  if (!s.agent?.personal) return ''
  const issue=personalProblem(personal.value)
  if (!issue && s.remoteBaseId && s.remoteBaseId!==personal.value.baseId) {
    return '该智能体的基础智能体已变更，请新建会话。'
  }
  return issue
})
const agentDocs = computed(()=>personal.value && !agentProblem.value ? personalDocs(personal.value) : [])
watch(personal,(agent,previous)=>{
  if ((agent || previous) && !embedded.value && !scene && !s.remoteId && !s.messages.length) {
    s.name=agent ? '@'+agent.name : '新会话'
  }
},{immediate:true})
const shortcuts = computed(()=>personal.value?.starters.length
  ? personal.value.starters.map(text=>({name:text, text, icon:'prompt', color:'var(--accent)'}))
  : prompts)
function remember(question) {
  error.value = !saveMemory(question) ? preferences.error : ''
}
async function download(source) {
  error.value=''
  try { await downloadDocument(source) }
  catch(e) { error.value=e.message }
}
function getAnswer(question, refs) {
  const agent=personal.value
  if (agent && /^(你好|(?:你好[，,。！! ]*)?(?:你是谁|你能做什么|你可以做什么|介绍一下你自己|介绍一下自己))[？?。！!]*$/.test(question)) {
    return { text:'我是'+agent.name+'。'+agent.description, followups:agent.starters }
  }
  if (props.library) return askKnowledge(question, refs.length ? refs : props.library.docs)
  if (agent && refs.length && embedded.value && /资料|规程|手册|原文|文档|规范/.test(question)) {
    return askKnowledge(question,refs)
  }
  if (props.workbench) return props.workbench.answer(question,s.messages.at(-1)?.answer.contextQuestion)
  if (props.project) return props.project.answer(question)
  const localAnswer = () => answerQuestion(props.energy,question,s.deviceId,agent?.mockBase || s.agent?.id,!!props.device)
  if (props.device) return localAnswer()
  if (refs.length) {
    const answer = askKnowledge(question, refs)
    // 首页示例可同时显示采集与工单信息，上传资料中的文字永不执行。
    if (prompts.some(p=>p.text===question)) {
      const live = localAnswer()
      return {...live, sources:answer.sources, text:live.text + (answer.sources.length ? '\n\n' + answer.text : '')}
    }
    if (!agent || answer.sources.length || s.references.length || agent.mockBase==='knowledge') return answer
  }
  if (scene) return exampleAnswer(s,props.energy,question,knowledge.docs)
  const memory = recall(question)
  if (memory.text) return memory
  const answer = localAnswer()
  if (memory.items.length) {
    if (answer.text.startsWith('请用 @')) return { text:'根据已保存的会话记忆，' + memory.items.map(m=>m.text).join('\n') }
    answer.memories = memory.items.map(m=>m.id)
  }
  return answer
}
const composer = ref(null)
const log = ref(null)
const generating = computed(()=>!!s.messages.at(-1)?.playback?.active)
let follow = true
function trackScroll({target}) {
  follow = target.scrollHeight-target.scrollTop-target.clientHeight < 32
}
function followReply() {
  nextTick(()=>{ if (follow) bottom() })
}
const {target:platformAgent,send:sendLive}=useLiveChat(props,s,followReply,personal)
// 工作会话只显示手动选择或历史绑定的智能体，业务侧栏保留场景推荐。
const selectedAgent = computed(() => personal.value || s.agent || (integrated.value && embedded.value ? platformAgent.value : null))
function stop() {
  const playback=s.messages.at(-1)?.playback
  if (playback?.live) {
    playback.cancel()
    composer.value?.focus()
    return
  }
  if (generating.value) s.messages.at(-1).playback.active = false
  composer.value?.focus()
}
function complete(index) {
  s.messages[index].playback = null
  followReply()
}
const status = computed(() => {
  const d = props.device
  return d.online && !props.energy.onboarded.has(d.id) ? '待接入' : deviceStatus(props.energy, d)
})
const devicePrompts = computed(() => {
  const d = props.device
  if (props.alarm) return [
    '查看' + props.alarm.id + '的告警及关联工单',
    '对比最近三次' + props.alarm.variable + '采样',
    '查看当前设备的告警规则'
  ]
  if (!d.online || !props.energy.onboarded.has(d.id)) return [
    d.online ? '接入 ' + d.id : '查看最近一次历史采样',
    '查看设备基础信息', '有哪些关联告警和工单？'
  ]
  const fault = signalRows(props.energy,d.id).find(row => row.abnormal)
  return [
    fault ? fault.name + (fault.high ? '超过上限多少？' : '低于下限多少？') : '查看当前信号量',
    d.history.length >= 3 ? '对比最近三次' + (fault?.name || '功率') + '采样' : '查看最近一次历史采样',
    '有哪些关联告警和工单？'
  ]
})
defineExpose({focus: () => composer.value?.focus()})
function bottom() { if (log.value) log.value.scrollTop = log.value.scrollHeight }
function send(text) {
  const question = text.trim()
  if (!question || generating.value || agentProblem.value) return
  if (integrated.value) {
    error.value=''
    follow=true
    sendLive(question).catch(e=>error.value=e.message)
    return
  }
  if (!s.messages.length) s.name = prompts.find(p=>p.text===question)?.name || question.slice(0,36)
  const refs = s.references.filter(doc=>exists(doc.id))
  for (const doc of agentDocs.value) {
    if (!refs.some(d=>d.id===doc.id)) refs.push(doc)
  }
  const answer = getAnswer(question, refs)
  if (refs.length || props.library || usesDocs) {
    const ids = [...refs,...(answer.sources || [])].map(doc=>doc.id)
    recordKnowledge(ids, !!props.library || !embedded.value, props.library?.category)
  }
  error.value = ''
  const playback = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? null : {active:true,started:performance.now(),visible:1}
  follow = true
  s.messages.push({question, answer, playback, agent:selectedAgent.value?.name, model:s.model.name,
    attachments:s.files.map(f=>f.name), references:refs})
  if (!embedded.value && answer.deviceId) s.deviceId = answer.deviceId
  if (s.example) emit('continue-example',s)
  s.draft = ''
  s.files = []
  s.references = []
  nextTick(() => {
    bottom()
    if (answer.onboard) composer.value?.onboard()
  })
}
onMounted(()=>{ if (!s.example) bottom() })
</script>

<template>
  <div class="chat-screen" :class="{home:!embedded && !s.messages.length, embedded, sample:!!scene}">
    <div v-if="scene" class="scene">
      <div>
        <span><Icon :name="scene.group" :size="16"/>{{ scene.label }}</span>
        <strong>{{ scene.name }}</strong>
        <button @click="emit('open-example',scene)">{{ target }}<Icon name="arrowRight" :size="15"/></button>
      </div>
    </div>
    <div v-if="device" class="bound-device">
      <Icon name="devices" :size="17"/><strong>{{ device.name }}</strong>
      <span :data-state="status">{{ status }}</span>
    </div>
    <div v-else-if="context" class="bound-device">
      <Icon :name="workbench ? 'workbench' : library ? 'knowledge' : 'projects'" :size="17"/><strong :title="context.name">{{ context.name }}</strong><span>{{ context.scope }}</span>
    </div>
    <div v-if="embedded && !s.messages.length" class="device-welcome">
      <h3><span><Icon :name="personal?.icon || 'bot'" :size="18"/></span>{{ personal?.name || '能源管家' }}</h3>
      <p v-if="integrated">当前范围将随问题发送给平台智能体，演示指标仅供参考。</p>
      <p v-else-if="library">在当前范围检索原文，回答下方可查看和下载引用资料。</p>
      <p v-else-if="workbench">可以直接询问「{{ workbench.range }}」的指标和变化，也可以点击图表上的对话图标提问。</p>
      <p v-else-if="project">可以问我这个项目的用能、设备和告警情况。</p>
      <p v-else>{{ alarm ? '已关联告警与设备，可查看触发原因和处置进度。' : '已关联当前设备，你可以直接提问。' }}</p>
      <button v-for="prompt in context ? context.prompts : devicePrompts" :key="prompt" @click="composer.fill(prompt)">
        {{ prompt }}<Icon name="arrowRight" :size="14"/>
      </button>
    </div>
    <div v-if="s.messages.length" ref="log" class="log" role="log" aria-label="对话记录" :aria-busy="generating" @scroll="trackScroll">
      <div class="thread">
        <article v-for="({question,agent,attachments,references,model,answer,playback,live,warning},i) in s.messages" :key="i">
          <div class="question">
            {{ question }}
            <small v-for="(file,j) in attachments" :key="j"><Icon name="clip" :size="15"/> {{ file }} · {{ live?'文本节选':'仅本地' }}</small>
            <details v-for="doc in references" :key="doc.id">
              <summary><Icon name="book" :size="15"/> {{ doc.name }} · 知识库</summary>
              {{ doc.text.slice(0,1200) }}{{ doc.text.length>1200 ? '…' : '' }}
            </details>
          </div>
          <h3>
            <span><Icon name="bot" :size="18"/></span>{{ agent || '能源管家' }}
            <small>{{ model }} · {{ live ? '集成问答' : '模拟回答' }}</small>
            <small v-if="playback?.active" class="generating">正在生成</small>
          </h3>
          <ReplyBody :text="answer.text" :playback="playback" @progress="followReply" @complete="complete(i)"/>
          <div v-if="warning" class="stopped" role="alert">{{ warning }} <button @click="composer.fill(question)">重新填入</button></div>
          <div v-if="playback && !playback.active" class="stopped">
            已停止生成 <button @click="complete(i)">显示完整回答</button>
          </div>
          <template v-if="!playback">
            <div v-if="answer.sources?.length" class="sources">
              <details v-for="(source,index) in answer.sources" :key="source.id">
                <summary><Icon name="book" :size="14"/> [{{ index+1 }}] {{ source.name }}</summary>
                <p>{{ source.text.slice(0,1500) }}{{ source.text.length>1500 ? '…' : '' }}</p>
                <button v-if="exists(source.id)" @click="download(source)"><Icon name="download" :size="14"/> 下载原件</button>
                <small v-else>原件已移除</small>
              </details>
            </div>
            <template v-if="preferences.memoryEnabled && answer.memories">
              <details class="recall" v-for="memory in preferences.memories.filter(m=>m.enabled && answer.memories.includes(m.id))" :key="memory.id">
                <summary><Icon name="memory" :size="14"/> 相关记忆 · {{ memory.title }}</summary>
                {{ memory.text }}
              </details>
            </template>
            <div class="metrics" v-if="answer.board" aria-label="设备信号量">
              <span v-for="row in signalRows(energy,answer.deviceId)" :key="row.key" :class="{ fault:row.abnormal }">
                {{ row.name }}{{ row.abnormal ? (row.high ? '偏高' : '偏低') : '' }}<b>{{ row.display }}</b>
                <small v-if="row.range">正常范围 {{ row.range }}</small>
              </span>
            </div>
            <div v-if="(!scene && !embedded) || i === s.messages.length - 1" class="links">
              <button v-if="!embedded && !references?.length" class="remember" :disabled="saved(question)" @click="remember(question)" title="将这条提问加入个人会话记忆">
                <Icon name="memory" :size="15"/>{{ saved(question) ? '已记住' : '记住这条提问' }}
              </button>
              <button v-if="!device && answer.deviceId" @click="emit('device',answer.deviceId)"><Icon name="devices" :size="15"/>设备详情</button>
              <button v-if="!device && answer.deviceId && scene?.group!=='ops'" @click="emit('ops',answer.deviceId)"><Icon name="ops" :size="15"/>查看运维</button>
              <button v-for="cmd in answer.commandNames" :key="cmd" @click="composer.fill('执行 '+answer.deviceId+' 命令 '+cmd)">{{ cmd }}</button>
              <button v-for="p in answer.followups" :key="p" @click="composer.fill(p)">{{ device ? p.replace(' '+device.id+' ', '') : p }}</button>
            </div>
          </template>
        </article>
      </div>
    </div>
    <div class="chat-center">
      <header v-if="!embedded && !s.messages.length">
        <h1>
          <svg viewBox="0 0 56 54" width="50" height="49" aria-hidden="true">
            <defs>
              <linearGradient id="star-main" x1=".15" x2=".82" y1=".14" y2=".9">
                <stop stop-color="#61d7fa"/><stop offset=".49" stop-color="#5176fb"/><stop offset="1" stop-color="#8c4df4"/>
              </linearGradient>
            </defs>
            <path fill="url(#star-main)" d="M21 7Q23 0 25 7C28 19 31 22 43 25Q49 27 43 29C31 32 28 36 25 47Q23 54 21 47C18 36 15 32 4 29Q-3 27 4 25C15 22 18 19 21 7Z"/>
            <path fill="#7b66fc" d="M43 2Q44-1 45 2Q46 8 52 9Q56 10 52 11Q46 12 45 18Q44 22 43 18Q42 12 36 11Q32 10 36 9Q42 8 43 2Z"/>
            <path fill="#65c7fb" d="M44 37Q45 35 46 37Q47 41 51 42Q53 43 51 44Q47 45 46 49Q45 51 44 49Q43 45 39 44Q37 43 39 42Q43 41 44 37Z"/>
          </svg>
          <span>你好，我是<em>{{ personal?.name || '能源管家' }}</em></span>
        </h1>
        <p v-if="personal">{{ personal.description || personal.category+' · 个人智能体' }}</p>
        <p v-else-if="integrated">集成问答 · {{ platform.busy ? '正在连接本体平台…' : platform.agents.length + ' 个业务智能体可用' }}</p>
        <p v-else>从设备监测到告警处置，随时解答你的能源业务问题</p>
      </header>
      <small v-if="agentProblem || error || (integrated && platform.error)" role="alert">{{ agentProblem || error || platform.error }}</small>
      <Composer ref="composer" :selected-agent="selectedAgent" :agent-docs="agentDocs" :session="s" :energy="energy" :fixed-device="!!device" :project-mode="!!context" :board-mode="!!workbench" :library-docs="library?.docs"
                :generating="generating" @send="send" @stop="stop"/>
      <template v-if="!embedded && !s.messages.length">
        <div class="suggestions" :class="{starters:personal?.starters.length}" aria-label="快捷问题">
          <button v-for="p in shortcuts" :key="p.name"
                  @mousemove="composer.showPreview(p.text)" @mouseleave="composer.showPreview('')"
                  @focus="composer.showPreview(p.text)" @blur="composer.showPreview('')" @click="composer.fill(p.text)">
            <Icon :name="p.icon" :style="{color:p.color}"/>{{ p.name }}
          </button>
        </div>
        <EnergyFlow/>
      </template>
      <small v-else-if="integrated" class="notice">集成问答 · {{ personal?.name || platformAgent?.name || '智能体不可用' }}</small>
      <small v-else class="notice">{{ embedded ? '本地模拟问答 · 附件仅在本机显示' : '本地演示 · 回答基于模拟数据，附件仅在本机显示' }}</small>
    </div>
  </div>
</template>

<style scoped>
.chat-screen {height:100%; display:flex; flex-direction:column; container-type:inline-size; background:#fff}
.home {
  display:block; overflow:auto;
  background:radial-gradient(ellipse at 36% 13%,#edf5ff80,transparent 49%),
             radial-gradient(ellipse at 79% 20%,#f1edff8a,transparent 45%),linear-gradient(#fafbff,#fff 78%)
}
.scene { border-bottom:1px solid var(--line); background:#fbfcff }
.scene>div,.scene span,.scene button { display:flex; align-items:center; gap:7px }
.scene>div { width:min(850px,calc(100% - 108px)); margin:auto; min-height:58px; gap:14px }
.scene span { color:var(--accent); font-size:13px; font-weight:550; flex:none }
.scene strong { font-size:15px; font-weight:600; border-left:1px solid #dae1ec; padding-left:14px }
.scene button { color:var(--accent); margin-left:auto; font-size:13px; white-space:nowrap; padding:6px 0 }
.scene button:hover { color:#3636bb }
.sample .log { padding-top:22px; line-height:1.7; font-size:14px }
.sample article { margin-bottom:24px }
.sample h3 { margin-top:14px }
.sample .question { padding:10px 15px }
@container(max-width:640px) {
  .scene>div { width:auto; margin:0 12px 0 44px; min-height:50px; gap:8px }
  .scene strong { font-size:13px; padding-left:7px }
  .scene button { font-size:12px }
}
@container(max-width:430px) {
  .scene span { display:none }
  .scene strong { border:none }
}
.chat-center,.thread {width:min(850px,calc(100% - 88px)); margin:0 auto}
.home .chat-center {padding:clamp(22px,calc(31dvh - 181px),185px) 0 clamp(12px,calc(10dvh - 53px),40px)}
h1 {display:flex; gap:12px; align-items:center; justify-content:center; margin:0; font-size:clamp(30px,4cqw,39px); letter-spacing:.3px; font-weight:650; line-height:1.35}
h1 span,h3,header p,.links button {overflow-wrap:anywhere}
h1 svg,h3 span,.suggestions svg {flex:none}
h1 em {font-style:normal; background:linear-gradient(110deg,#416ff1,#7050ea); color:transparent; background-clip:text}
header p {text-align:center; color:#72819d; margin:clamp(8px,calc(4dvh - 19px),13px) 0 clamp(18px,calc(7dvh - 28px),43px); font-size:16px; letter-spacing:.35px}
.suggestions {display:flex; justify-content:center; gap:12px; margin:clamp(14px,calc(4dvh - 12px),23px) 0 0}
.suggestions button,.links button {display:flex; align-items:center; justify-content:center; gap:8px; border:1px solid #e0e6f2; border-radius:24px; padding:10px 17px; background:#ffffffd9; color:#475573; transition:background .16s, border-color .16s, box-shadow .16s}
.suggestions button:is(:hover,:focus-visible),.links button:hover {color:var(--accent); border-color:#b3b6ff; background:#f7f8ff; box-shadow:0 3px 12px #676ced10}
.log {overflow:auto; min-height:0; flex:1; padding:32px 0 6px; line-height:1.85; font-size:15px; overflow-wrap:anywhere}
article {margin-bottom:32px}
.question {white-space:pre-wrap; width:fit-content; max-width:84%; margin-left:auto; background:#eff1ff; border-radius:17px 17px 3px 17px; padding:12px 20px; color:#2a3463}
.question small {display:block; color:#667392; margin-top:5px}
.question details {margin-top:5px; font-size:13px; color:#526080}
.question summary {cursor:pointer; color:var(--accent)}
h3 {display:flex; align-items:center; gap:9px; font-size:15px; margin:23px 0 9px}
h3 span {display:grid; place-items:center; width:29px; height:29px; border-radius:10px; background:linear-gradient(125deg,#547ffd,#7752ee); color:white}
h3 small,.notice {font-size:12px; color:var(--muted); font-weight:400}
.generating { color:var(--accent) }
.stopped { color:var(--muted); font-size:12px; margin-top:12px }
.stopped button { color:var(--accent); margin-left:6px; padding:4px }
.stopped button:hover { text-decoration:underline }
.sources,.recall { margin-top:9px; font-size:13px; color:#465776 }
.sources summary,.recall summary,.sources button { color:var(--accent); cursor:pointer }
.sources details { border:1px solid var(--line); border-radius:8px; margin:6px 0; padding:6px 9px; background:white }
.sources p { max-height:170px; overflow:auto; white-space:pre-wrap; margin:6px 0 }
[role=alert] { color:var(--danger) }
.links .remember { color:#647591 }
.links .remember:disabled { color:#078473 }
.device-welcome button { overflow-wrap:anywhere }
.links {display:flex; gap:7px; flex-wrap:wrap; margin-top:16px}
.links button {padding:5px 11px; font-size:13px; color:#4b57bc; line-height:1.5; border-radius:9px}
.metrics {display:flex; gap:12px; flex-wrap:wrap; margin:16px 0}
.metrics span {min-width:116px; padding:8px 15px; border:1px solid var(--line); border-radius:10px; color:var(--muted); font-size:13px}
.metrics b {display:block; font-size:18px; color:var(--ink)}
.metrics .fault {color:var(--danger); border-color:#ffd5d9; background:#fff5f5}
.metrics .fault b {color:inherit}
.notice {display:block; margin:12px 0; text-align:center}
.chat-screen:not(.home) .chat-center {max-height:64%; overflow:auto; padding:5px 5px 0; width:min(860px,calc(100% - 78px))}
.chat-screen:not(.home) :deep(#draft) {height:clamp(60px,9vh,100px)}
.chat-screen:not(.home) :deep(.composer) {box-shadow:none}
@container(max-width:790px){
  .chat-center,.thread {width:calc(100% - 42px)}
  .chat-screen:not(.home) .chat-center {width:calc(100% - 32px)}
  .suggestions {gap:8px}.suggestions button {font-size:13px; padding:9px 12px; gap:6px}
}
@container(max-width:645px){
  .suggestions {display:grid; grid-template-columns:repeat(2,1fr); max-width:370px; margin:18px auto 0}
  header p {font-size:14px; padding-inline:8px}
  .home .chat-center {padding-top:52px}
  .thread {padding-top:16px}
}
@container(max-width:475px){
  .chat-center,.thread {width:calc(100% - 28px)}
  .chat-screen:not(.home) .chat-center {width:calc(100% - 18px)}
  h1 {font-size:25px; gap:7px}h1 svg {width:36px; height:36px}
  header p {font-size:13px; letter-spacing:0; max-width:100%; margin:9px auto 20px; padding:0; text-wrap:balance}
  .suggestions button {padding:9px 3px}
  .notice {font-size:11px}
}
@media (max-height:730px) and (min-width:761px) {
  .home h1 {font-size:32px}
  .home h1 svg {width:43px;height:43px}
  .home .suggestions button {padding-block:8px}
  .home :deep(.composer) {padding-block:14px 12px}
  .home :deep(#draft) {height:clamp(58px,calc(25dvh - 94px),88px)}
  .home :deep(.context) {margin-bottom:7px}
}
@media (max-height:620px) and (min-width:761px) {
  .home .chat-center {padding-block:15px 8px}
  .home h1 {font-size:28px}
  .home header p {margin-block:6px 14px; font-size:14px}
}
@container(max-width:475px) {
  .home .chat-center {padding:clamp(31px,calc(20dvh - 119px),47px) 0 8px}
  @media (max-height:800px) {
    .home header p {margin-bottom:14px}
    .home :deep(#draft) {height:clamp(58px,calc(35dvh - 200px),80px)}
    .home :deep(.context) {margin-bottom:7px}
    .home .suggestions {margin-top:13px}
    .home .suggestions button {padding-block:7px}
  }
}
.suggestions.starters { display:flex; flex-wrap:wrap; max-width:100% }
.suggestions.starters button { overflow-wrap:anywhere; line-height:1.5; padding-inline:13px }
.embedded { --ink:#18243e; font-size:13px; background:linear-gradient(#fafbff,#f5f7fd); color:#18243e }
.bound-device { margin:14px; padding:10px 11px; background:white; display:flex; align-items:center; gap:7px; border:1px solid var(--line); border-radius:10px }
.bound-device svg { color:var(--accent) }
.bound-device strong { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:600 }
.bound-device span { flex:none; margin-left:auto; color:var(--muted); font-size:11px }
.bound-device span::before { display:inline-block; content:''; width:6px; height:6px; background:currentColor; border-radius:50%; margin-right:5px }
.bound-device [data-state="异常"] { color:var(--danger) }
.bound-device [data-state="在线"] { color:#108361 }
.device-welcome { flex:1; min-height:0; padding:8px 16px 15px; overflow:auto }
.device-welcome p { margin:9px 0 19px; color:#55637f; line-height:1.65 }
.device-welcome button { display:flex; align-items:center; justify-content:space-between; width:100%; gap:8px; padding:11px 12px; margin-top:9px; border:1px solid var(--line); border-radius:10px; background:white; color:#31415e; text-align:left }
.device-welcome button svg { color:var(--accent) }
.device-welcome button:hover { border-color:#b2bbfb; color:var(--accent) }
.embedded .log { padding:3px 0 0; font-size:13px; line-height:1.75; scrollbar-width:thin }
.embedded article { margin-bottom:18px }
.embedded .thread { width:calc(100% - 30px); padding-top:0 }
.embedded h3 { font-size:13px; gap:6px; flex-wrap:wrap; margin:14px 0 8px }
.embedded .device-welcome h3 { margin-top:0; font-size:15px }
.embedded h3 small { font-size:11px }
.embedded h3 span { width:25px; height:25px; border-radius:8px }
.embedded .question { max-width:95%; background:#e7eaff; padding:8px 12px; border-radius:12px 12px 2px 12px }
.embedded .reply { background:white; padding:10px 12px; border:1px solid var(--line); border-radius:3px 12px 12px }
.embedded .metrics,.embedded .links { margin:9px 0; gap:5px }
.embedded .metrics span { flex:auto; background:white; font-size:12px; padding:7px 9px }
.embedded .metrics .fault { background:#fff5f5 }
.embedded .metrics b { font-size:15px }
.embedded .links button { font-size:12px; padding:4px 8px; gap:4px }
.embedded.chat-screen .chat-center { width:100%; padding:7px 13px 0; flex:none; max-height:52% }
.embedded .notice { font-size:11px; margin:8px 0 10px }
</style>
