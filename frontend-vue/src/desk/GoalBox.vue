<script setup>
import { computed, onMounted, onBeforeUnmount, ref, nextTick } from 'vue'
import Icon from '../ontology/Icon.vue'

const props=defineProps({ desk:Object, small:Boolean })
const emit=defineEmits(['run'])
const d=props.desk
const box=ref(null), input=ref(null), menu=ref(''), upload=ref(null), warning=ref('')
const attachment=ref(null), preferred=ref(null)
const draft=computed({
  get:()=>d.drafts[d.currentId || d.snapshot.role] || '',
  set:v=>{d.drafts[d.currentId || d.snapshot.role]=v}
})
const running=computed(()=>d.current?.messages.at(-1)?.running)
const agent=computed(()=>d.agents.find(a=>a.id===d.selected))
function send() {
  if (d.busy || running.value || !draft.value.trim()) return
  const goal=draft.value
  draft.value=''
  menu.value=''
  emit('run',goal,preferred.value?.id || '',attachment.value)
  attachment.value=null
  preferred.value=null
}
function select(skill) {
  if (!draft.value.trim() || draft.value===preferred.value?.prompt) draft.value=skill.prompt
  preferred.value=skill
  menu.value=''
  nextTick(()=>input.value.focus())
}
function setAgent(value) {
  d.selected=value
  d.changeMode('live')
  menu.value=''
}
async function filePicked(event) {
  const file=event.target.files[0]
  if(!file) return
  event.target.value=''
  warning.value=''
  if (!/\.(md|txt|csv)$/i.test(file.name) || file.size>128*1024) {
    warning.value='请选择 128 KB 以内的 TXT、Markdown 或 CSV 文件。'
    return
  }
  try {
    const text=(await file.text()).trim()
    if (!text || text.includes('\u0000')) throw new Error()
    attachment.value={name:file.name,text:text.slice(0,1200)}
  } catch { warning.value='无法读取，请使用非空的 UTF-8 文本。' }
}
function outside(e){if(!box.value?.contains(e.target))menu.value=''}
function toggle(type){menu.value=menu.value===type?'':type}
function focus(){input.value?.focus()}
defineExpose({focus})
onMounted(()=>document.addEventListener('pointerdown',outside))
onBeforeUnmount(()=>document.removeEventListener('pointerdown',outside))
</script>

<template>
  <div ref="box" class="goal-box" :class="{small}" @keydown.esc="menu=''">
    <div class="selections" v-if="preferred || attachment">
      <button v-if="preferred" @click="preferred=null">{{ preferred.title }} <Icon name="close" :size="14"/></button>
      <button v-if="attachment" @click="attachment=null" title="移除附件"><span>{{ attachment.name }}</span> · 发送前 1200 字<Icon name="close" :size="14"/></button>
    </div>
    <textarea ref="input" v-model="draft" aria-label="工作目标" maxlength="1500"
      :placeholder="small?'继续追问，或告诉我下一步要做什么…':'描述你的工作目标，例如「'+d.skills[0].prompt.replace(/。$/,'')+'」'"
      @focus="menu=''" @keydown.enter="e=>{if(!e.shiftKey && !e.isComposing){e.preventDefault();send()}}"/>
    <small role="alert" v-if="warning">{{warning}} <button @click="warning=''">关闭</button></small>
    <div class="tools">
      <input hidden type="file" ref="upload" accept=".txt,.md,.csv" @change="filePicked">
      <button v-if="d.mode==='live'" class="attach" title="添加文本资料（前 1200 字随本轮问题发送到平台）" aria-label="添加文本资料" @click="menu='';upload.click()"><Icon name="clip" :size="19"/></button>
      <button @click="toggle('skills')" aria-label="选择技能" :aria-expanded="menu==='skills'"><Icon name="work" :size="16"/><span>选择技能</span><Icon name="chevronDown" :size="13"/></button>
      <span v-if="d.mode==='scoped'" class="scope" title="仅使用当前岗位可查看的演示资料，不调用通用知识库"><Icon name="book" :size="16"/>岗位资料</span>
      <button v-else class="select" aria-label="问答模式与智能体" :aria-expanded="menu==='mode'" @click="toggle('mode')">
        <Icon name="model" :size="16"/><span>{{ d.mode==='mock'?'模拟问答':agent?.name || '智能匹配' }}</span><Icon name="chevronDown" :size="14"/>
      </button>
      <button v-if="running" class="go" aria-label="停止生成" @click="d.stop"><i/></button>
      <button v-else class="go" aria-label="发送任务" :disabled="d.busy || !draft.trim()" @click="send"><Icon name="up" :size="22"/></button>
    </div>
    <div class="choices" v-if="menu==='skills'">
      <strong>岗位技能</strong>
      <button v-for="sk in d.skills" :key="sk.id" @click="select(sk)"><Icon :name="sk.icon"/>{{ sk.title }}</button>
    </div>
    <div class="choices mode" v-if="menu==='mode'">
      <strong>集成问答 · 本体平台</strong>
      <button @click="setAgent(0)" :aria-pressed="d.mode==='live' && !d.selected"><Icon name="model"/>智能匹配<Icon name="check" v-if="d.mode==='live' && !d.selected"/></button>
      <div class="options">
        <button v-for="a in d.agents" :key="a.id" @click="setAgent(a.id)" :aria-pressed="d.mode==='live' && d.selected===a.id">
          <Icon name="bot"/>{{ a.name }}<Icon v-if="d.mode==='live' && d.selected===a.id" name="check"/>
        </button>
        <button v-if="d.agentError" @click="d.loadAgents"><Icon name="refresh"/>重新连接平台</button>
      </div>
      <strong>本地演示</strong>
      <button @click="d.changeMode('mock');attachment=null;menu=''" :aria-pressed="d.mode==='mock'"><Icon name="workbench"/>模拟问答<Icon name="check" v-if="d.mode==='mock'"/></button>
    </div>
  </div>
</template>

<style scoped>
.goal-box {position:relative; border-radius:21px; background:white; padding:20px 19px 16px; border:1px solid #becfff; box-shadow:0 10px 38px -16px #356aca42,0 2px 6px #3462b709; transition:.2s}
.goal-box:focus-within {border-color:#7495fd; box-shadow:0 7px 30px #3964e61c,0 0 0 3px #426bf40c}
textarea {display:block; width:100%; padding:0 4px; resize:none; height:clamp(68px,10vh,102px); line-height:1.7; font-size:16px; outline:none!important}
textarea::placeholder {color:#8d99ae}
.tools,button,.selections {display:flex; align-items:center; gap:7px}
button {font-size:13px; color:#455676; padding:7px 9px; border-radius:8px; white-space:nowrap; min-width:0}
button:hover,button[aria-expanded=true],button[aria-pressed=true] {background:#eef3ff;color:var(--accent)}
.attach {padding:7px; border:1px solid var(--line); border-radius:50%; flex:none}
.select,.scope {margin-left:auto}
.scope {color:#54678b;font-size:13px;display:flex;align-items:center;gap:7px;padding-right:7px}
.scope svg {color:var(--accent)}
.select svg:first-child {color:var(--accent)}
span {overflow:hidden; text-overflow:ellipsis}
.go {border-radius:50%; background:var(--accent); color:white; padding:9px; flex:none; margin-left:6px}
.go:disabled {background:#b3c4f5}
.go:hover:not(:disabled) {background:#234fe3;color:white}
.go i {width:14px;height:14px;border-radius:2px;background:white;margin:4px}
.choices {position:absolute; top:calc(100% + 8px); left:12px; width:min(240px,90%); background:white; z-index:8; border-radius:14px; box-shadow:0 8px 38px #203b6a25; padding:8px; border:1px solid var(--line); overflow:auto; max-height:min(315px,46dvh)}
.choices strong {padding:7px 8px; color:var(--muted); font-size:12px; font-weight:500; display:block}
.choices button {width:100%;white-space:normal;text-align:left;gap:9px;overflow-wrap:anywhere}
.choices button svg:nth-child(2){margin-left:auto}
.mode {left:auto; right:12px}
.options {max-height:138px;overflow:auto}
.selections {margin-bottom:9px; flex-wrap:wrap}
.selections button {background:#f0f5ff;color:var(--accent);padding:4px 8px}
small {color:#ba4b27}
small button {display:inline}
.small {border-radius:16px;padding:13px}
.small textarea {height:58px;font-size:14px}
.small .choices {top:auto;bottom:calc(100% + 8px)}
.small .go {padding:6px}
@container (max-width:450px) {
  .tools {gap:1px}
  .tools button:not(.select,.go) span {display:none}
  .go {padding:7px;margin-left:3px}
  .goal-box {padding:14px}
  textarea {font-size:14px; height:78px}
}
</style>
