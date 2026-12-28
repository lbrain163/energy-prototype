<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import AgentAvatar from './AgentAvatar.vue'
import AgentEditor from './AgentEditor.vue'
import { integrated, platform, connect } from './openPlatform.js'
import { preferences } from './preferences.js'
import { agents as mockAgents } from './catalog.js'
import { agentError, templates, personalAgents, personalProblem, docKey, toggleAgent, deleteAgent } from './personalAgents.js'

defineEmits(['ask'])
const editor = ref(null)
const confirmation = ref(null)
const removing = ref(null)
const query = ref('')
const mine = ref(true)
const warning = ref('')
const notice = ref('')
const sources = computed(() => integrated.value ? platform.agents : mockAgents)
const visible = computed(() => (mine.value ? personalAgents.value : sources.value).filter(a =>
  [a.name,a.description,a.category,a.baseName,a.info].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())
))
watch(mine, () => { query.value = ''; notice.value = '' })
function open(item) {
  notice.value = warning.value = ''
  editor.value.open(item)
}
function saved(agent) {
  mine.value = true
  query.value = ''
  nextTick(() => { notice.value = '已保存「' + agent.name + '」' })
}
function toggle(agent) {
  warning.value = notice.value = ''
  try { toggleAgent(agent.id) }
  catch (e) { warning.value = e.message }
}
function confirm(agent) {
  removing.value = agent
  warning.value = notice.value = ''
  confirmation.value.showModal()
}
function remove() {
  try {
    deleteAgent(removing.value.id)
    confirmation.value.close()
    notice.value = '已删除「' + removing.value.name + '」'
    query.value = ''
  } catch (e) { warning.value = e.message }
}
</script>

<template>
  <div class="agent-page">
    <header>
      <div>
        <h1>智能体</h1>
        <p>在当前浏览器保存个人智能体，设置专属角色、知识文件和推荐问题。</p>
      </div>
      <button class="primary" @click="open()"><Icon name="plus"/>新建智能体</button>
    </header>
    <p role="alert" v-if="agentError || warning">{{ agentError || warning }}</p>

    <h2>从模板开始</h2>
    <div class="templates">
      <button v-for="t in templates" :key="t.name" :aria-label="'使用模板'+t.name" @click="open(t)">
        <AgentAvatar :icon="t.icon"/>
        <div><strong>{{ t.name }}</strong><p>{{ t.description }}</p></div>
        <Icon class="arrow" name="chevronRight" :size="16"/>
      </button>
    </div>

    <div class="toolbar">
      <div class="tabs">
        <button :aria-pressed="mine" @click="mine=true">我的智能体 <span>{{ personalAgents.length }}</span></button>
        <button :aria-pressed="!mine" @click="mine=false">{{ integrated ? '平台智能体' : '模拟智能体' }} <span>{{ sources.length }}</span></button>
      </div>
      <label class="search"><Icon name="search" :size="16"/><input v-model="query" type="search" aria-label="搜索智能体" placeholder="搜索名称、类别或简介"></label>
    </div>
    <div v-if="integrated && (!mine || !platform.ready)" class="sync">
      <span v-if="platform.busy">正在同步平台智能体…</span>
      <span v-else-if="platform.error">
        {{ platform.error }} 可先保存配置，或前往<button @click="preferences.section='mode'">问答模式</button>切换到模拟问答试用。
      </span>
      <span v-else>可使用已发布的配置型智能体作为基础，个人设置不会修改平台原件。</span>
      <button :disabled="platform.busy" @click="connect"><Icon name="refresh" :size="14"/>刷新</button>
    </div>
    <div v-if="notice" role="status" class="success"><Icon name="check" :size="16"/>{{ notice }}<button aria-label="关闭提示" @click="notice=''"><Icon name="close" :size="15"/></button></div>
    <section v-if="visible.length" class="catalog">
      <article v-for="a in visible" :key="a.id" :data-personal="a.personal ? a.id : null">
        <div class="identity">
          <AgentAvatar :icon="a.icon"/>
          <div>
            <h3>{{ a.name }}</h3>
            <small>{{ a.category || '通用' }} · {{ a.personal ? (a.enabled ? '已启用' : '已停用') : a.model || '模拟问答' }}</small>
          </div>
          <button v-if="a.personal" role="switch" :aria-label="'启用'+a.name" :aria-checked="a.enabled" @click="toggle(a)"></button>
        </div>
        <p>{{ a.personal ? a.description || '未填写简介' : a.description || a.info }}</p>
        <small v-if="a.personal" class="binding">
          <Icon name="link" :size="15"/>{{ a.baseName || (a.sourceId ? '基础智能体不可用' : '自动匹配') }} · {{ a[docKey].length }} 份知识文件
        </small>
        <p class="issue" v-if="a.personal && a.enabled && personalProblem(a)">{{ personalProblem(a) }}</p>
        <footer>
          <button :disabled="a.personal && !!personalProblem(a)" @click="$emit('ask',a)"><Icon name="chat" :size="16"/>开始对话</button>
          <template v-if="a.personal">
            <button :aria-label="'编辑'+a.name" @click="open(a)"><Icon name="edit" :size="15"/>编辑</button>
            <button class="trash" :aria-label="'删除'+a.name" title="删除" @click="confirm(a)"><Icon name="trash" :size="16"/></button>
          </template>
          <button v-else-if="a.agentKind!=='workflow'" @click="open({base:a})"><Icon name="plus" :size="15"/>用作基础</button>
        </footer>
      </article>
    </section>
    <div v-else-if="mine && !query" class="empty">
      <AgentAvatar icon="bot"/>
      <h3>创建你的第一个智能体</h3>
      <p>选择上方模板快速配置，或从空白开始。保存后可在对话中通过 @ 选择。</p>
      <button @click="open()">从空白开始 <Icon name="arrowRight" :size="16"/></button>
    </div>
    <div v-else class="empty">{{ query ? '没有匹配的智能体' : '暂无可用智能体' }}</div>

    <AgentEditor ref="editor" @saved="saved"/>
    <dialog class="remove-dialog" ref="confirmation" aria-labelledby="remove-agent" @close="warning=''">
      <h2 id="remove-agent">删除智能体</h2>
      <p>确定删除「{{ removing?.name }}」？历史消息和知识文件会保留，已绑定的集成会话将无法继续提问。</p>
      <p role="alert" v-if="warning">{{ warning }}</p>
      <div class="confirm"><button @click="confirmation.close()">取消</button><button class="primary" @click="remove">确认删除</button></div>
    </dialog>
  </div>
</template>

<style scoped>
.agent-page { max-width:1100px; margin:auto; color:var(--ink); overflow-wrap:anywhere }
h1,h2,h3,p { margin:0 }
h1,h2,h3,strong { font-weight:650 }
h1 { font-size:22px }
h2 { font-size:16px; margin:25px 0 12px }
h3,strong { font-size:15px }
p,small,.sync { font-size:13px; color:#687895; line-height:1.65 }
p { margin-top:5px }
small { font-size:12px }
header,.identity,.toolbar,.tabs,.search,.sync,.success,footer,button,.binding,.confirm { display:flex; align-items:center; gap:8px }
header,.toolbar,.sync { justify-content:space-between; gap:14px; flex-wrap:wrap }
button { font-size:13px; font-weight:500; border-radius:8px; justify-content:center; gap:6px }
button:hover { color:var(--accent) }
button:disabled { opacity:.55 }
button.primary { background:var(--accent); color:white; height:36px; padding-inline:14px; flex:none }
button.primary:hover { background:#4344c9 }
.templates,.catalog { display:grid; gap:14px; grid-template-columns:repeat(3,minmax(0,1fr)) }
.templates button,article,.empty { background:white; border:1px solid var(--line); border-radius:14px; padding:18px }
.templates button { text-align:left; justify-content:flex-start; gap:12px; position:relative; transition:border-color .15s,box-shadow .15s }
.templates button:hover { border-color:#bfc5ff; box-shadow:0 4px 14px #3442af0b }
.templates strong { padding-right:15px }
.templates p { margin-top:4px; font-size:12px; font-weight:400 }
.arrow { position:absolute; right:12px; top:20px; color:#8490aa }
.toolbar { margin:26px 0 17px; border-bottom:1px solid #dfe4ef }
.tabs { gap:20px }
.tabs button { font-size:15px; color:#53627c; border-radius:0; padding:10px 0 14px; margin-bottom:-1px; border-bottom:2px solid transparent }
.tabs button[aria-pressed=true] { color:var(--accent); font-weight:600; border-color:currentColor }
.tabs span { border-radius:5px; font-size:12px; background:#eaeef6; padding:1px 6px }
.tabs [aria-pressed=true] span { background:#e6e8ff }
.search { background:white; padding:7px 10px; border:1px solid #dfe5ef; border-radius:8px; color:var(--muted); margin-bottom:10px }
.search:focus-within { border-color:var(--accent) }
.search input { color:var(--ink); outline:0; min-width:0; font-size:13px; width:185px }
.search input::placeholder { color:#8592aa }
.sync,.success { margin-bottom:14px }
.sync span button { display:inline-flex; margin-inline:4px }
.sync>span { flex:1; min-width:190px }
.sync button,.empty button,footer button:first-child { color:var(--accent) }
.success { font-size:13px; color:#087666 }
.success button { margin-left:auto }
article { display:flex; flex-direction:column; gap:10px }
article p { color:#475b77; margin:0 }
.identity { gap:11px }
.binding { margin-top:auto }
[role=switch] { flex:none; margin-left:auto; width:34px; height:20px; padding:3px; border-radius:12px; background:#b9c4d6; justify-content:flex-start }
[role=switch]::before { content:''; width:14px; height:14px; border-radius:50%; background:white; box-shadow:0 1px 3px #23304a26 }
[role=switch][aria-checked=true] { background:#0da689 }
[role=switch][aria-checked=true]::before { transform:translateX(14px) }
footer { margin-top:auto; border-top:1px solid var(--line); gap:12px; padding-top:12px; color:#5b6c89 }
footer button:first-child { margin-right:auto; padding:6px 10px; background:var(--wash) }
.trash { padding:5px }
.trash:hover,[role=alert] { color:var(--danger) }
.issue { font-size:12px; color:#9d6009 }
.empty { display:grid; justify-items:center; text-align:center; padding:42px 15px; color:var(--muted) }
.empty h3 { color:var(--ink); margin-top:13px }
.empty button { margin-top:16px }
.remove-dialog { margin:auto; border:none; border-radius:16px; padding:22px; width:min(400px,94vw); color:var(--ink) }
.remove-dialog::backdrop { background:#17243d66 }
.remove-dialog h2 { margin-top:0 }
.confirm { justify-content:flex-end; gap:22px; margin-top:22px }
.confirm .primary { background:var(--danger) }
@container settings (max-width:980px) {
  .catalog { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .templates button { flex-direction:column; align-items:flex-start; padding:14px; gap:8px }
}
@container settings (max-width:620px) {
  .catalog,.templates { grid-template-columns:minmax(0,1fr); gap:9px }
  .templates button { flex-direction:row; align-items:center; padding:10px 20px 10px 12px; gap:12px }
  .templates .arrow { top:calc(50% - 8px); right:6px }
  .toolbar { flex-direction:column-reverse; gap:0; align-items:stretch; margin-top:18px }
  .search input { flex:1 }
  .tabs { gap:15px }
  .tabs button { font-size:14px }
  h2 { margin-top:18px }
  header>div { display:contents }
  header { gap:7px }
  header p { order:3; width:100% }
  article { padding:14px }
  .empty { padding:25px 12px }
}
</style>
