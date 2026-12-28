<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { sessionKeywords } from './sessionExamples.js'
import { knowledge } from './librarySource.js'
import {availableAgents} from './personalAgents.js'
import { projectList } from './projects.js'
import { ALARMS, DEVICES, SITES, WORK_ORDERS } from './energy'

const props = defineProps({ energy: Object, sessions: Array })
const emit = defineEmits(['session', 'project', 'device', 'ops', 'library', 'agent'])
const router = useRouter()
const logo = '../shared/logo.svg'
const menu = ref('')
const field = ref(null)
const bar = ref(null)
const query = ref('')
const current = ref(0)
const pending = computed(() => ALARMS.filter(a => props.energy.alarmStatus[a.id] === '待处理'))
const results = computed(() => {
  const term = query.value.trim().toLowerCase()
  const groups = [
    props.sessions.map(s => ({ icon:'chat', type:s.example?'示例会话':'会话', title:s.name, session:s, more:sessionKeywords(s) })),
    projectList.map(project => ({icon:'projects', type:'项目', title:project.name, project, id:project.id,
      more:[project.type,project.description,project.address,project.stationId,project.id === 'hospital' ? '五莲县人民医院' : ''].join(' ')})),
    DEVICES.map(d => ({ icon:'devices', type:'设备', title:d.name, id:d.id, more:SITES.find(s => s.id === d.siteId)?.name })),
    ALARMS.map(a => ({ icon:'bell', type:'告警', title:a.name, id:a.id, section:'events', more:[a.deviceCode, a.variable, props.energy.alarmStatus[a.id]].join(' ') })),
    WORK_ORDERS.map(o => ({ icon:'orders', type:'工单', title:o.name, id:o.id, section:'orders', more:[o.assignee, o.alarmId, props.energy.orderStatus[o.id]].join(' ') })),
    availableAgents.value.map(agent=>({icon:agent.icon,type:agent.personal ? '个人智能体' : '智能体',
      id:String(agent.id),title:agent.name,more:agent.info,agent})),
    knowledge.value.docs.map(doc => ({icon:'knowledge',type:'知识文件',id:doc.id,title:doc.name,doc}))
  ]
  if (!term) return groups.flatMap(group => group.slice(0, 2))
  const rank = item => {
    const title = item.title.toLowerCase()
    if ((!item.doc && item.id?.toLowerCase()===term) || title===term) return 0
    if (title.includes(term)) return item.session?.example ? 2 : 1
    return item.session?.example ? 4 : 3
  }
  return groups.flat().filter(item => [item.title, item.doc ? '' : item.id, item.more].join(' ').toLowerCase().includes(term))
    .sort((a, b) => rank(a) - rank(b))
})
watch(query, () => { current.value = 0 })

function close() {
  if (menu.value === 'search') field.value?.blur()
  menu.value = ''
  query.value = ''
  current.value = 0
}
function openSearch() {
  menu.value = 'search'
  nextTick(() => field.value?.focus())
}
function toggle(name) {
  const same = menu.value === name
  close()
  if (!same) menu.value = name
}
function choose(item) {
  if (!item) return
  close()
  if (item.agent) emit('agent',item.agent)
  else if (item.session) emit('session', item.session)
  else if (item.project) emit('project',item.project)
  else if (item.doc) emit('library',item.doc)
  else if (item.section) emit('ops', item.section, item.id)
  else emit('device', item.id)
}
function searchKey(event) {
  if (event.isComposing || !results.value.length) return
  if (event.key === 'Enter') {
    event.preventDefault()
    return choose(results.value[current.value])
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  const n = results.value.length
  current.value = (current.value + n + (event.key === 'ArrowDown' ? 1 : -1)) % n
  nextTick(() => bar.value?.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'}))
}
function shortcut(event) {
  if (event.isComposing || event.defaultPrevented) return
  if (event.key === 'Escape' && menu.value) {
    event.preventDefault()
    close()
  } else if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    openSearch()
  }
}
function outside(event) {
  if (menu.value && !bar.value?.querySelector('[data-menu="' + menu.value + '"]')?.contains(event.target)) close()
}
onMounted(() => {
  document.addEventListener('keydown', shortcut)
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('focusin', outside)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', shortcut)
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('focusin', outside)
})
</script>

<template>
  <header ref="bar" class="topbar" :class="{ finding: menu === 'search' }">
    <div class="brand"><img :src="logo" alt="中国铁塔"><strong>铁塔能源管家平台</strong></div>
    <div class="finder" data-menu="search">
      <button class="mobile-search" aria-label="打开全局搜索" @click="openSearch"><Icon name="search" :size="20" /></button>
      <div class="field" @click="openSearch">
        <Icon name="search" :size="19" />
        <input ref="field" v-model="query" aria-label="全局搜索" role="combobox" aria-autocomplete="list"
          :aria-expanded="menu === 'search'" aria-controls="ai-results" :aria-activedescendant="menu === 'search' && results.length ? 'ai-hit-' + current : undefined"
          placeholder="搜索会话、智能体、项目、设备、告警、知识文件…" autocomplete="off" @focus="menu = 'search'" @keydown="searchKey">
        <kbd>⌘ K</kbd>
        <button aria-label="关闭搜索" class="close-search" @click.stop="close"><Icon name="close" /></button>
      </div>
      <div v-if="menu === 'search'" id="ai-results" role="listbox" aria-label="搜索结果" class="popup hits">
        <button v-for="(item, i) in results" :id="'ai-hit-' + i" :key="item.type + (item.id || item.session.id)"
          role="option" :aria-selected="i === current" tabindex="-1" @pointerdown.prevent @click="choose(item)">
          <Icon :name="item.icon" :size="16" />
          <span>{{ item.title }}</span><small v-if="item.id && !item.project && !item.doc && !item.agent && !item.title.includes(item.id)">{{ item.id }}</small>
          <small>{{ item.type }}</small>
        </button>
        <p v-if="!results.length">没有找到匹配的内容</p>
      </div>
    </div>
    <div class="tools">
      <button class="back" data-back aria-label="返回工作台" title="返回工作台" @click="router.push('/p1')">
        <Icon name="work" :size="17" /><span>返回工作台</span>
      </button>
      <div data-menu="alerts">
        <button class="bell" aria-label="告警通知" title="告警通知" :aria-expanded="menu === 'alerts'" @click="toggle('alerts')">
          <Icon name="bell" :size="21" /><i v-if="pending.length"></i>
        </button>
        <div v-if="menu === 'alerts'" class="popup alerts">
          <strong>待处理告警 · {{ pending.length }}</strong>
          <button v-for="a in pending" :key="a.id" @click="choose({ section:'events', id:a.id })">
            <div>{{ a.name }}<small>{{ a.deviceCode }} · {{ a.occurTime.slice(5,16) }}</small></div>
            <Icon name="chevronRight" :size="16" />
          </button>
          <p v-if="!pending.length">暂无待处理告警</p>
          <button class="all" @click="choose({ section:'events', id:'' })">查看全部告警</button>
        </div>
      </div>
      <div class="user" data-menu="user">
        <button aria-label="演示用户" :aria-expanded="menu === 'user'" @click="toggle('user')">
          <span class="avatar"><Icon name="user" :size="20" /></span>
          <span class="username">演示用户<Icon name="chevronDown" :size="15" /></span>
        </button>
        <div v-if="menu === 'user'" class="popup account">
          <button @click="router.push('/nav')"><Icon name="work" :size="16" />平台导航</button>
          <button @click="router.push('/p264')"><Icon name="bell" :size="16" />消息列表</button>
          <button @click="router.push('/login')"><Icon name="arrowRight" :size="16" />退出登录</button>
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  grid-area:1/1/2/4; position:relative; z-index:20; display:grid; align-items:center;
  grid-template-columns:1fr min(34vw,420px) 1fr; gap:18px; height:var(--bar);
  padding:0 24px; background:white; border-bottom:1px solid var(--line); white-space:nowrap
}
.brand, .field, .tools, .topbar button, .username { display:flex; align-items:center }
.brand img { width:96px; height:31px; object-fit:contain }
.brand strong { font-size:18px; line-height:22px; font-weight:600; margin-left:18px; padding-left:18px; border-left:1px solid #d7ddeb }
.finder, .tools [data-menu] { position:relative }
.field { height:38px; gap:9px; background:#f4f6fa; border:1px solid #edf0f6; border-radius:10px; padding:0 11px; color:var(--muted); cursor:text }
.field input { min-width:0; flex:1; color:var(--ink); font-size:13px }
.field input::placeholder { color:#8793a9 }
.field input:focus-visible { outline:none }
.field:focus-within { background:white; border-color:var(--accent); box-shadow:0 0 0 3px #5455e711 }
kbd { padding:1px 6px; line-height:18px; font-family:inherit; font-size:12px; border:1px solid #dfe4ed; border-radius:5px; background:white }
.topbar button { gap:8px; border-radius:8px; color:#435069; justify-content:center }
.tools { justify-self:end; gap:12px }
.back, .bell { height:36px; padding:0 8px; font-weight:500 }
.bell { position:relative }
.bell i { width:9px; height:9px; background:#ff505a; border-radius:50%; position:absolute; right:7px; top:5px; border:1.5px solid white }
.user { padding-left:18px; border-left:1px solid var(--line) }
.avatar { display:grid; place-items:center; width:33px; height:33px; background:#e9ecff; color:var(--accent); border-radius:50% }
.username { gap:7px; font-weight:500 }
.username svg { color:var(--muted) }
.tools button:hover, .tools button[aria-expanded=true] { color:var(--accent) }
.bell:hover, .back:hover { background:#f5f6fc }
.popup {
  position:absolute; right:0; top:calc(100% + 10px); width:100%; background:white; border-radius:12px;
  padding:6px; border:1px solid var(--line); box-shadow:0 12px 36px #253b681f, 0 2px 6px #253b6809;
  max-height:min(400px,calc(100dvh - var(--bar) - 14px)); overflow:auto; scrollbar-width:thin
}
.popup button { width:100%; justify-content:flex-start; padding:10px 11px; font-size:13px; text-align:left }
.popup button:hover, .popup [aria-selected=true] { background:#f1f3ff; color:var(--accent) }
.popup p { text-align:center; font-size:13px; margin:20px 0; color:var(--muted) }
.popup small { color:var(--muted); font-size:12px }
.hits span { overflow:hidden; text-overflow:ellipsis }
.hits small:last-child { margin-left:auto }
.account { width:158px }
.alerts { width:254px }
.alerts strong { display:block; padding:8px 11px; font-weight:600 }
.alerts small { display:block; margin-top:3px }
.alerts svg { margin-left:auto }
.alerts .all { justify-content:center; border-top:1px solid var(--line); border-radius:0; color:var(--accent); margin-top:5px }
.topbar .mobile-search, .topbar .close-search { display:none }
@media (max-width:1000px) {
  .topbar { padding:0 16px; gap:12px }
  .brand strong { font-size:16px; padding-left:12px; margin-left:12px }
  .brand img { width:82px }
  .username, kbd { display:none }
  .tools { gap:6px }
  .user { padding-left:12px }
}
@media (max-width:800px) {
  .topbar { grid-template-columns:auto minmax(0,1fr) auto }
  .back span { display:none }
}
@media (max-width:650px) {
  .topbar { grid-template-columns:1fr auto auto; padding:0 10px; gap:1px }
  .tools { gap:1px }
  .field { display:none }
  .brand img { width:70px }
  .brand strong { font-size:14px; margin-left:9px; padding-left:9px }
  .user { padding-left:7px }
  .finder { position:static }
  .topbar .mobile-search, .topbar .close-search { display:flex; width:35px; height:36px }
  .finding .field { display:flex; position:absolute; inset:50% 10px auto; transform:translateY(-50%); padding-right:0; z-index:1 }
  .finding .tools, .finding .mobile-search, .finding .brand { visibility:hidden }
  .field input { font-size:16px }
  .hits { top:100%; inset-inline:10px; width:auto }
  .alerts { width:min(254px,calc(100vw - 69px)) }
}
@media (max-width:365px) {
  .brand strong { font-size:12px; margin-left:6px; padding-left:6px }
  .brand img { width:54px }
  .topbar { padding-inline:6px }
  .tools .back,.tools .bell { padding-inline:5px }
}
</style>
