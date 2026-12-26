<script setup>
import {nextTick, onMounted, ref} from 'vue'
import Composer from './Composer.vue'
import Icon from './Icon.vue'
import EnergyFlow from './EnergyFlow.vue'
import {answerQuestion,signalRows} from './energy'
import {prompts} from './catalog'

const props = defineProps({session:Object, energy:Object})
const emit = defineEmits(['device','ops'])
const s = props.session
const composer = ref(null)
const log = ref(null)
function bottom() { if (log.value) log.value.scrollTop = log.value.scrollHeight }
function send(text) {
  const question = text.trim()
  if (!question) return
  if (!s.messages.length) s.name = prompts.find(p=>p.text===question)?.name || question.slice(0,36)
  const answer = answerQuestion(props.energy,question,s.deviceId,s.agent?.id)
  s.messages.push({question, answer, agent:s.agent?.name, model:s.model.name,
    attachments:s.files.map(f=>f.name), references:s.references})
  if (answer.deviceId) s.deviceId = answer.deviceId
  s.example = false
  s.draft = ''
  s.files = []
  s.references = []
  nextTick(() => {
    bottom()
    if (answer.onboard) composer.value.onboard()
  })
}
onMounted(bottom)
</script>

<template>
  <div class="chat-screen" :class="{home:!s.messages.length}">
    <div v-if="s.messages.length" ref="log" class="log" role="log" aria-label="对话记录">
      <div class="thread">
        <article v-for="({question,agent,attachments,references,model,answer},i) in s.messages" :key="i">
          <div class="question">
            {{ question }}
            <small v-for="(file,j) in attachments" :key="j"><Icon name="clip" :size="15"/> {{ file }} · 仅本地</small>
            <details v-for="doc in references" :key="doc.id">
              <summary><Icon name="book" :size="15"/> {{ doc.name }} · 知识库</summary>
              {{ doc.text }}
            </details>
          </div>
          <h3><span><Icon name="bot" :size="18"/></span>{{ agent || '能源管家' }}<small>{{ model }} · 模拟回答</small></h3>
          <div class="reply">{{ answer.text }}</div>
          <div class="metrics" v-if="answer.board" aria-label="设备信号量">
            <span v-for="row in signalRows(energy,answer.deviceId)" :key="row.key" :class="{ fault:row.abnormal }">
              {{ row.name }}{{ row.abnormal ? (row.high ? '偏高' : '偏低') : '' }}<b>{{ row.display }}</b>
              <small v-if="row.range">正常范围 {{ row.range }}</small>
            </span>
          </div>
          <div class="links">
            <button v-if="answer.deviceId" @click="emit('device',answer.deviceId)"><Icon name="devices" :size="15"/>设备详情</button>
            <button v-if="answer.deviceId" @click="emit('ops',answer.deviceId)"><Icon name="ops" :size="15"/>查看运维</button>
            <button v-for="cmd in answer.commandNames" :key="cmd" @click="composer.fill('执行 '+answer.deviceId+' 命令 '+cmd)">{{ cmd }}</button>
            <button v-for="p in answer.followups" :key="p" @click="composer.fill(p)">{{ p }}</button>
          </div>
        </article>
      </div>
    </div>
    <div class="chat-center">
      <header v-if="!s.messages.length">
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
          <span>你好，我是<em>能源管家</em></span>
        </h1>
        <p>从设备监测到告警处置，随时解答你的能源业务问题</p>
      </header>
      <Composer ref="composer" :session="s" :energy="energy" @send="send"/>
      <template v-if="!s.messages.length">
        <div class="suggestions" aria-label="快捷问题">
          <button v-for="p in prompts" :key="p.name"
                  @mousemove="composer.showPreview(p.text)" @mouseleave="composer.showPreview('')"
                  @focus="composer.showPreview(p.text)" @blur="composer.showPreview('')" @click="composer.fill(p.text)">
            <Icon :name="p.icon" :style="{color:p.color}"/>{{ p.name }}
          </button>
        </div>
        <EnergyFlow/>
      </template>
      <small v-else class="notice">本地演示 · 回答基于模拟数据，附件仅在本机显示</small>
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
.chat-center,.thread {width:min(850px,calc(100% - 88px)); margin:0 auto}
.home .chat-center {padding:clamp(48px,calc(23vh - 91px),190px) 0 40px}
h1 {display:flex; gap:12px; align-items:center; justify-content:center; margin:0; font-size:clamp(30px,4cqw,39px); letter-spacing:.3px; font-weight:650; line-height:1.35}
h1 em {font-style:normal; background:linear-gradient(110deg,#416ff1,#7050ea); color:transparent; background-clip:text}
header p {text-align:center; color:#72819d; margin:13px 0 clamp(24px,4vh,43px); font-size:16px; letter-spacing:.35px}
.suggestions {display:flex; justify-content:center; gap:12px; margin:23px 0 0}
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
.reply {white-space:pre-line}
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
@media (max-height:750px) and (min-width:941px) {
  .home .chat-center {padding:clamp(28px,calc(23vh - 112px),60px) 0 22px}
  .suggestions {margin-top:19px}
}
@container(max-width:475px) {
  .home .chat-center {padding:47px 0 16px}
}
</style>
