<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from './Icon.vue'
import TopBar from './TopBar.vue'
import Chat from './Chat.vue'
import ProjectPanel from './ProjectPanel.vue'
import ProjectDetail from './ProjectDetail.vue'
import { projectList } from './projects.js'
import WorkbenchPanel from './WorkbenchPanel.vue'
import WorkbenchDetail from './WorkbenchDetail.vue'
import { desk, openDesk, templateFor } from './workbench.js'
import {initKnowledge} from './knowledge.js'
import KnowledgePanel from './KnowledgePanel.vue'
import KnowledgeDetail from './KnowledgeDetail.vue'
import SettingsPanel from './SettingsPanel.vue'
import SettingsDetail from './SettingsDetail.vue'
import DevicePanel from './DevicePanel.vue'
import DeviceDetail from './DeviceDetail.vue'
import OpsPanel from './OpsPanel.vue'
import OpsDetail from './OpsDetail.vue'
import {answerQuestion, createEnergy, DEVICES, tick} from './energy'
import {models} from './catalog'

const route = useRoute()
const router = useRouter()
const energy = createEnergy()
const pages = [
  {id:'chat', label:'对话', pane:'工作会话'},
  {id:'projects', label:'项目', pane:'项目目录'},
  {id:'devices', label:'设备', pane:'设备目录'},
  {id:'ops', label:'运维', pane:'运维中心'},
  {id:'workbench', label:'工作台', pane:'我的工作台'},
  {id:'knowledge', label:'知识库', pane:'知识库'},
  {id:'settings', label:'设置', pane:'个人设置'}
]
const page = ref(pages[0])
const compact = window.matchMedia('(max-width: 940px)')
const collapsed = ref(compact.matches)
const device = ref('ESS-02')
const opsSelection = ref({ section:'events', query:'' })
const library = reactive({ category:'', tab:'overview', documentId:'' })
const boardSessions = reactive({})
function boardSession(item) {
  // 每个工作台独立保存当前页的草稿和会话，切换关联范围时重新开始。
  const scope = item.scope.join('|')
  if (boardSessions[item.id]?.scope !== scope) {
    boardSessions[item.id] = {...newSession(),scope,period:item.period}
  }
  return boardSessions[item.id]
}
const librarySessions = reactive({})
function librarySession(key) {
  librarySessions[key] ??= newSession()
  return librarySessions[key]
}
function closeCompactPanel() { if (compact.matches) collapsed.value = true }
function openLibrary(doc) {
  library.category = doc?.category || ''
  library.tab = 'files'
  library.documentId = doc?.id || ''
  navigate('knowledge')
}
const sessionQuery = ref('')
const searching = ref(false)
const sessionSearch = ref(null)
let sequence = 0

function newSession(example, deviceId = '') {
  const session = {
    id: deviceId || ++sequence, name:'新会话', draft:'', model:models[0], agent:null, deviceId,
    files:[], references:[], messages:[], example:!!example
  }
  if (example) {
    session.name = example.name
    const answer = answerQuestion(energy, example.text)
    session.messages.push({question:example.text, model:session.model.name, answer})
    session.deviceId = answer.deviceId || ''
  }
  return session
}

const sessions = ref([
  newSession(),
  newSession({name:'储能柜运行看板', text:'生成 ESS-02 储能柜的运行看板'}),
  newSession({name:'苏州光储站分时电价', text:'查看 P0088 关联的分时电价方案'}),
  newSession({name:'光伏逆变器采样质量', text:'检查 PV-0088 的采样质量'})
])
// 设备页签的草稿、消息和附件按设备隔离，切换设备或页面后仍可继续。
const deviceSessions = ref(Object.fromEntries(DEVICES.map(({id}) => [id, newSession(null, id)])))
const project = ref(projectList[0])
const projectSessions = reactive(Object.fromEntries(projectList.map(({id}) =>
  [id, { ...newSession(), period:'day' }]
)))
// 直达链接仅记录页面、模板和项目标识，不包含用户问答或个人资料。
const linkedViews = ['workbench','knowledge','settings']
watch(() => [route.query.project, route.query.view, route.query.preview], ([id, view, preview]) => {
  const target = projectList.find(item => item.id === id)
  if (target) project.value = target
  const next = target ? 'projects' : linkedViews.includes(view) ? view : null
  if (next==='workbench') {
    if (templateFor(preview)) openDesk('preview-'+preview)
    else if (desk.view.startsWith('preview-')) openDesk('gallery')
  }
  if (next) page.value = pages.find(p => p.id === next)
  else if (linkedViews.includes(page.value.id) || page.value.id === 'projects') page.value = pages[0]
}, {immediate:true})
watch(()=>desk.view, id=>{
  if (route.query.view!=='workbench' || page.value.id!=='workbench') return
  const preview = id.startsWith('preview-') ? id.slice(8) : undefined
  if (route.query.preview!==preview) router.replace({query:{...route.query,preview}})
})
function selectProject(item) {
  project.value = item
  navigate('projects')
}
const active = ref(sessions.value[0])
const groups = computed(() => {
  const term = sessionQuery.value.trim().toLowerCase()
  const found = sessions.value.filter(s => s.name.toLowerCase().includes(term))
  return [
    {label:'本次会话', list:found.filter(s => !s.example)},
    {label:'示例会话', list:found.filter(s => s.example)}
  ].filter(g => g.list.length)
})

function navigate(id, fromRail = false) {
  const same = page.value.id === id
  page.value = pages.find(p => p.id === id)
  const projectId = id === 'projects' ? project.value.id : undefined
  const view = linkedViews.includes(id) ? id : undefined
  if (route.query.project !== projectId || route.query.view !== view) {
    router.replace({query:{...route.query, project:projectId, view, preview:undefined}})
  }
  if (fromRail) collapsed.value = same ? !collapsed.value : false
  else if (compact.matches) collapsed.value = true
}
function toggleSessionSearch() {
  searching.value = !searching.value
  sessionQuery.value = ''
  if (searching.value) nextTick(() => sessionSearch.value?.focus())
}
function selectSession(session) {
  searching.value = false
  sessionQuery.value = ''
  active.value = session
  navigate('chat')
}
function addSession() {
  sessions.value.unshift(newSession())
  selectSession(sessions.value[0])
}
function usePrompt(text) {
  addSession()
  active.value.draft = text
  nextTick(() => document.querySelector('.ai-main #draft')?.focus())
}
function selectDevice(id) {
  device.value = id
  navigate('devices')
}
function selectOps(key, query = '') {
  opsSelection.value = { section:key, query }
  navigate('ops')
}
// 同一告警从工单或规则打开时可以继续问答，不改动设备会话或首页草稿。
const opsSessions = reactive({})
function getOpsSession(key, deviceId, draft) {
  if (!opsSessions[key]) opsSessions[key] = { ...newSession(null, deviceId), draft }
  return opsSessions[key]
}
function resize() { collapsed.value = compact.matches }
let timer
onMounted(() => {
  initKnowledge()
  timer = window.setInterval(() => tick(energy), 2000)
  compact.addEventListener('change', resize)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  compact.removeEventListener('change', resize)
})
</script>

<template>
  <div class="energy-ai" :class="{collapsed}">
    <TopBar :energy="energy" :sessions="sessions" @session="selectSession" @project="selectProject" @device="selectDevice" @ops="selectOps" @library="openLibrary"/>
    <nav class="ai-rail" aria-label="智能平台">
      <button v-for="item in pages" :key="item.id" :data-go="item.id"
              :aria-current="page.id === item.id ? 'page' : undefined" @click="navigate(item.id,true)">
        <Icon :name="item.id" :size="25"/>{{ item.label }}
      </button>
    </nav>
    <button v-if="!collapsed" class="ai-scrim" aria-label="关闭侧栏" @click="collapsed=true"></button>
    <aside v-show="!collapsed" class="ai-pane" :aria-label="page.pane">
      <div class="ai-pane-head">
        <h2>{{ page.pane }}</h2>
        <template v-if="page.id==='chat'">
          <button title="搜索会话" aria-label="搜索会话" @click="toggleSessionSearch">
            <Icon name="search"/>
          </button>
          <button class="ai-new" title="新建会话" aria-label="新建会话" data-new-session @click="addSession">
            <Icon name="plus" :size="21"/>
          </button>
        </template>
        <button :aria-label="'收起'+page.pane" title="收起侧栏" @click="collapsed=true"><Icon name="panel" :size="19"/></button>
      </div>
      <div class="ai-pane-body">
        <template v-if="page.id==='chat'">
          <input v-if="searching" ref="sessionSearch" v-model="sessionQuery" class="ai-find-session"
                 placeholder="搜索会话" aria-label="搜索会话" @keydown.esc="sessionQuery='';searching=false">
          <section v-for="g in groups" :key="g.label" class="ai-sessions">
            <h3>{{ g.label }}</h3>
            <button v-for="s in g.list" :key="s.id" :data-session="s.id" :title="s.name"
                    :aria-current="active.id===s.id" @click="selectSession(s)">
              <Icon :name="s.messages.length ? 'chat' : 'edit'" :size="17"/><span>{{ s.name }}</span>
            </button>
          </section>
          <p v-if="!groups.length" class="ai-no-match">未找到匹配的会话</p>
        </template>
        <ProjectPanel v-else-if="page.id==='projects'" :current="project.id" @select="selectProject"/>
        <DevicePanel v-else-if="page.id==='devices'" :energy="energy" :device-id="device" @select="selectDevice"/>
        <OpsPanel v-else-if="page.id==='ops'" :energy="energy" v-bind="opsSelection" @select="selectOps"/>
        <WorkbenchPanel v-else-if="page.id==='workbench'" :energy="energy" @select="closeCompactPanel"/>
        <KnowledgePanel v-else-if="page.id==='knowledge'" :view="library" @select="closeCompactPanel"/>
        <SettingsPanel v-else @select="closeCompactPanel"/>
      </div>
    </aside>
    <main class="ai-main">
      <button v-if="collapsed" class="ai-expand" :aria-label="'展开'+page.pane" title="展开侧栏" @click="collapsed=false">
        <Icon name="panel" :size="19"/>
      </button>
      <Chat v-if="page.id==='chat'" :key="active.id" :energy="energy" :session="active"
            @device="selectDevice" @ops="selectOps('events',$event)"/>
      <div v-else :key="page.id" class="ai-details" :class="{ 'device-view':page.id === 'devices', 'project-view':page.id === 'projects' }">
        <ProjectDetail v-if="page.id==='projects'" :project="project" :energy="energy" :session="projectSessions[project.id]"/>
        <DeviceDetail v-else-if="page.id==='devices'" :key="device" :energy="energy" :device-id="device"
                      :session="deviceSessions[device]" @ops="selectOps('events',$event)"/>
        <WorkbenchDetail v-else-if="page.id==='workbench'" :energy="energy"
                         :get-session="boardSession" @remove="delete boardSessions[$event]" @project="selectProject" @device="selectDevice" @ops="selectOps"/>
        <KnowledgeDetail v-else-if="page.id==='knowledge'" :view="library" :energy="energy" :get-session="librarySession"/>
        <SettingsDetail v-else-if="page.id==='settings'" @use="usePrompt"/>
        <OpsDetail v-else :energy="energy" :selection="opsSelection" @update:query="opsSelection.query=$event" @select="selectOps"
                   @device="selectDevice" :get-session="getOpsSession"/>
      </div>
    </main>
  </div>
</template>

<style>
.energy-ai {
  --accent:#5455e7; --line:#e6eaf2; --muted:#758198; --ink:#18243e; --wash:#eff0ff; --danger:#d51f35;
  --bar:66px; --rail:76px; --pane:248px;
  display:grid; grid-template-rows:var(--bar) minmax(0,1fr);
  grid-template-columns:var(--rail) var(--pane) minmax(0,1fr); height:100vh; height:100dvh;
  overflow:hidden; isolation:isolate; position:relative; background:white; color:var(--ink);
  font:14px/1.5 "PingFang SC","Microsoft Yahei",Arial,sans-serif; -webkit-font-smoothing:antialiased
}
.energy-ai.collapsed {grid-template-columns:var(--rail) 0 minmax(0,1fr)}
.energy-ai *, .energy-ai ::before, .energy-ai ::after {box-sizing:border-box}
:where(.energy-ai) :where(button,input,textarea,select) {padding:0; margin:0; border:0; color:inherit; background:none; font:inherit}
:where(.energy-ai) :where(button) {cursor:pointer}
:where(.energy-ai) :where(button:disabled) {cursor:not-allowed}
.energy-ai :focus-visible {outline:2px solid #898af4; outline-offset:2px}
.energy-ai svg {flex:none; vertical-align:middle}
.energy-ai button {touch-action:manipulation}
.energy-ai .ai-rail {grid-area:2/1; display:flex; flex-direction:column; align-items:center; gap:clamp(3px,1.2vh,13px); overflow-y:auto; scrollbar-width:thin; padding:14px 0; border-right:1px solid var(--line); background:white}
.ai-rail [data-go=settings] {margin-top:auto}
.ai-rail button {flex:none; width:calc(100% - 14px); height:clamp(56px,8.75vh,69px); display:grid; place-content:center; justify-items:center; gap:5px; border-radius:13px; font-size:13px; font-weight:550; color:#55637e}
.ai-rail button:hover,.ai-pane-head button:hover,.ai-sessions button:hover,.ai-expand:hover {background:#f0f2fc; color:var(--accent)}
.ai-rail [aria-current],.ai-sessions [aria-current=true] {color:var(--accent); background:#eaebff; font-weight:600}
.ai-pane {grid-area:2/2; background:#f8f9fc; display:flex; flex-direction:column; border-right:1px solid var(--line); min-height:0}
.ai-pane-head {display:flex; align-items:center; gap:5px; padding:19px 13px 12px 18px}
.ai-pane-head h2 {font-size:16px; font-weight:650; margin:0 auto 0 0}
.ai-pane-head button,.ai-expand {display:grid; place-items:center; width:29px; height:29px; border-radius:8px; color:#67748c}
.ai-pane-head .ai-new {background:#e8e9ff; color:var(--accent)}
.ai-pane-head .ai-new:hover {background:#dcdeff}
.ai-pane-body {min-height:0; overflow:auto; padding:2px 12px 24px; scrollbar-width:thin}
.ai-pane-body:has(> .ops-panel, > .device-browser) {padding-inline:0}
.ai-sessions h3 {font-weight:500; color:var(--muted); font-size:12px; margin:10px 9px 8px}
.ai-sessions+.ai-sessions {margin-top:26px}
.ai-sessions button {display:flex; align-items:center; gap:10px; width:100%; padding:11px 10px; border-radius:9px; text-align:left; color:#49556d; margin-bottom:4px}
.ai-sessions span {white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.ai-sessions button:not([aria-current=true]) svg {color:#7f8ca5}
.ai-find-session {background:white; border:1px solid var(--line); border-radius:8px; padding:7px 10px; width:100%; font-size:13px}
.ai-no-match {color:var(--muted); text-align:center}
.ai-main {position:relative; grid-area:2/3; min-width:0; min-height:0}
.ai-expand {position:absolute; left:14px; top:14px; transform:scaleX(-1); z-index:3; background:white; border:1px solid var(--line)}
.ai-details {height:100%; overflow:auto; background:#f7f9fd}
.ai-details.device-view {container:device-view / size}
.collapsed .ai-details {padding-left:36px}
.ai-scrim {display:none}
@media(max-width:1150px){.energy-ai{--pane:226px;--rail:66px}.ai-pane-head{gap:3px}}
@media(max-width:940px){
  .energy-ai {--bar:60px;--pane:0px;--rail:62px}
  .ai-pane {grid-area:auto; position:absolute; inset:var(--bar) auto 0 var(--rail); width:min(264px,calc(100vw - var(--rail))); z-index:8; box-shadow:10px 0 42px #233a6214}
  .ai-scrim {display:block; position:absolute; inset:var(--bar) 0 0 var(--rail); background:#25315440; z-index:7}
}
@media(min-width:621px) and (max-height:540px){
  .energy-ai .ai-rail {gap:3px; padding:5px 0}
  .ai-rail button {height:clamp(40px,calc((100dvh - var(--bar) - 28px) / 7),55px); font-size:11px; gap:1px}
  .ai-rail button svg {width:19px; height:19px}
}
@media(max-width:620px){
  .energy-ai,.energy-ai.collapsed {--bar:54px; --rail:0px; grid-template-rows:var(--bar) minmax(0,1fr) 60px}
  .energy-ai .ai-rail {grid-area:3/1/4/4; flex-direction:row; justify-content:space-around; gap:0; border-top:1px solid var(--line); padding:0; border-right:none}
  .ai-rail button {height:100%; width:calc(100% / 7); font-size:clamp(11px,2.9vw,12px); gap:2px; border-radius:0}
  .ai-rail button svg {width:22px; height:22px}
  .ai-pane,.ai-scrim {bottom:60px}
  .ai-expand {left:8px; top:9px}
  .collapsed .ai-details {padding:38px 0 0}
  .collapsed .ai-details.project-view {padding-top:0}
  .collapsed .project-view .project-main {padding-top:10px}
  .collapsed .project-view .heading {padding-left:31px}
}
</style>
