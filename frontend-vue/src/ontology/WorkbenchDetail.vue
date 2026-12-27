<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Chat from './Chat.vue'
import WorkbenchCover from './WorkbenchCover.vue'
import WorkbenchWidgets from './WorkbenchWidgets.vue'
import WorkbenchEditor from './WorkbenchEditor.vue'
import { activeBoard, desk, openDesk, templateFor, templates } from './workbench.js'
import { boardAnswer, boardPrompts } from './workbenchAnswers.js'
import { chargingContext } from './charging.js'
import { periods,boardStats } from './workbenchStats.js'

const props = defineProps({energy:Object,getSession:Function})
const emit = defineEmits(['project','device','ops','remove'])
const main = ref(null)
const editor = ref(null)
const drawer = ref(false)
const chat = ref(null)
const gallery = computed(() => desk.view === 'gallery')
const selection = computed(() => activeBoard.value && templateFor(activeBoard.value.kind))
const visibleTemplates = computed(() => templates.filter(t => desk.category === 'all' || t.id===desk.category))
const range = computed(() => selection.value.scopes.filter(s=>activeBoard.value.scope.includes(s.id)).map(s=>s.name).join('、'))
const title = computed(() => activeBoard.value?.name || (gallery.value ? '模板中心' : '我的工作台'))
const subtitle = computed(() => {
  if (!activeBoard.value) return gallery.value
    ? '预览工作台数据，或使用模板选择项目、配置图表。'
    : '已创建 ' + desk.boards.length + ' 个工作台，保存在当前浏览器。'
  const scope = activeBoard.value.kind==='panorama' ? '已选 '+activeBoard.value.scope.length+' 个项目' : range.value
  return (activeBoard.value.preview ? '模板预览' : selection.value.title) + ' · ' + scope + ' · 模拟数据'
})
const session = computed(()=>activeBoard.value && props.getSession(activeBoard.value))
const stats = computed(()=>boardStats(activeBoard.value,session.value.period,props.energy))
const context = computed(()=>({
  name:title.value, range:range.value, prompts:boardPrompts(activeBoard.value),
  scope:activeBoard.value.kind==='alarm' ? '当前状态' : periods[session.value.period],
  metrics:stats.value.metrics,
  station:stats.value.snapshot?.business ? chargingContext(stats.value.snapshot) : null,
  answer:(text,previous)=>boardAnswer(activeBoard.value,session.value.period,props.energy,text,previous)
}))
watch(() => desk.view, () => {
  drawer.value = false
  if (main.value) main.value.scrollTop = 0
})
function saved(item,action) {
  if (action==='delete') emit('remove',item.id)
  else session.value.period = item.period
  if (main.value) main.value.scrollTop = 0
}
function ask(question) {
  drawer.value = true
  if (question) session.value.draft = question
  nextTick(()=>chat.value?.focus())
}
</script>

<template>
  <div class="workbench">
    <div ref="main" class="canvas">
      <div class="content">
        <header class="top">
          <div><h1>{{ title }}</h1><p :title="activeBoard ? range : ''">{{ subtitle }}</p></div>
          <div class="actions">
            <template v-if="activeBoard">
              <template v-if="activeBoard.preview">
                <button @click="openDesk('gallery')"><Icon name="work" :size="16"/>模板中心</button>
                <button @click="editor.open('create',selection)"><Icon name="plus" :size="16"/>使用模板</button>
              </template>
              <template v-else>
                <button @click="openDesk('mine')"><Icon name="folder" :size="16"/>我的工作台</button>
                <button @click="editor.open('edit',selection,activeBoard)"><Icon name="edit" :size="16"/>编辑</button>
                <button aria-label="删除工作台" title="删除工作台" class="remove" @click="editor.open('delete',selection,activeBoard)"><Icon name="trash" :size="16"/></button>
              </template>
              <button class="primary" :aria-expanded="drawer" @click="ask()"><Icon name="chat" :size="17"/>工作台问答</button>
            </template>
            <template v-else>
              <button @click="openDesk(gallery?'mine':'gallery')">
                <Icon :name="gallery?'folder':'work'" :size="16"/>{{ gallery ? '我的工作台' : '模板中心' }}
              </button>
              <button class="primary" @click="editor.open('create',visibleTemplates[0])"><Icon name="plus" :size="18"/>创建工作台</button>
            </template>
          </div>
        </header>

        <p v-if="desk.warning" class="error" role="status">{{ desk.warning }}</p>
        <template v-if="gallery">
          <nav class="categories" aria-label="模板分类">
            <button :aria-pressed="desk.category==='all'" @click="desk.category='all'">全部模板</button>
            <button v-for="t in templates" :key="t.id" :aria-pressed="desk.category===t.id" @click="desk.category=t.id">{{ t.tag }}</button>
          </nav>
          <div class="cards">
            <article v-for="t in visibleTemplates" :key="t.id" class="card">
              <button class="cover-button" :aria-label="'预览'+t.title" @click="openDesk('preview-'+t.id)">
                <WorkbenchCover :template="t"/>
              </button>
              <div class="foot">
                <span class="included" :title="t.preset.map(i=>t.modules[i].name).join('、')">
                  <Icon v-for="i in t.preset.slice(0,3)" :key="i" :name="t.modules[i].icon" :size="16"/>
                  {{ t.preset.length }} 个预设组件
                </span>
                <button @click="openDesk('preview-'+t.id)">预览</button>
                <button :data-template="t.id" :aria-label="'使用'+t.title+'模板'" @click="editor.open('create',t)">使用模板<Icon name="arrowRight" :size="15"/></button>
              </div>
            </article>
          </div>
        </template>
        <template v-else-if="desk.view==='mine'">
          <div class="cards" v-if="desk.boards.length">
            <button v-for="item in desk.boards" :key="item.id" class="card" @click="openDesk(item.id)">
              <WorkbenchCover :template="templateFor(item.kind)" :item="item"/>
              <span class="foot">
                <span>{{ item.modules.length }} 个组件 · {{ item.kind==='alarm' ? '当前状态' : periods[item.period] }}</span>
                <b>打开工作台<Icon name="arrowRight" :size="15"/></b>
              </span>
            </button>
          </div>
          <div v-else class="empty">
            <Icon name="work" :size="35"/>
            <h2>还没有工作台</h2>
            <p>选择一个模板，添加你日常关注的数据。</p>
            <button class="primary" @click="openDesk('gallery')">选择模板<Icon name="arrowRight" :size="16"/></button>
          </div>
        </template>
        <WorkbenchWidgets v-else-if="activeBoard" :item="activeBoard" :key="activeBoard.id" :energy="energy"
          v-model:period="session.period" @ask="ask"
          @project="emit('project',$event)" @device="emit('device',$event)" @ops="(...args)=>emit('ops',...args)"
          :style="{'--tone':selection.color}"/>
      </div>
    </div>
    <template v-if="drawer && activeBoard">
      <div class="shade" @click="drawer=false"></div>
      <aside class="board-chat" aria-label="工作台问答" @keydown.esc="drawer=false">
        <header><Icon name="workbench" :size="19"/>工作台问答
          <button aria-label="关闭工作台问答" @click="drawer=false"><Icon name="close" :size="20"/></button>
        </header>
        <Chat ref="chat" :key="session.id" :workbench="context" :energy="energy" :session="session"/>
      </aside>
    </template>
    <WorkbenchEditor ref="editor" @saved="saved"/>
  </div>
</template>

<style scoped>
.workbench { display:grid; grid-template-columns:minmax(0,1fr) auto; grid-template-rows:minmax(0,1fr); height:100%; position:relative; container:desk / inline-size }
.canvas { min-width:0; overflow:auto; scrollbar-width:thin }
.content { max-width:1440px; padding:clamp(14px,1.8vw,28px); margin:auto; container:bench / inline-size }
header,.actions,.actions button,.categories,.foot,.foot b,.foot button,.included,.primary { display:flex; align-items:center }
header { gap:15px; justify-content:space-between }
.top { flex-wrap:wrap; margin-bottom:20px }
h1,h2,p { margin:0; overflow-wrap:anywhere }
h1 { font-size:22px; font-weight:650 }
h2 { font-size:18px; font-weight:600 }
p { color:#6b7993; font-size:13px; margin-top:5px; line-height:1.7 }
.actions { gap:8px; flex-wrap:wrap }
.actions button,.empty button { height:36px; font-size:13px; font-weight:550; padding:0 13px; gap:6px; border-radius:8px; border:1px solid var(--line); background:white; color:#41516d }
.actions button:hover,.categories button:hover { color:var(--accent); border-color:#bcc3ff }
.actions .remove:hover,.error { color:var(--danger) }
.actions .primary,.empty .primary { color:white; border:none; background:var(--accent) }
.primary:hover,.actions .primary:hover { background:#4244cf; color:white }
.categories { gap:6px; flex-wrap:wrap; margin-bottom:18px }
.categories button { color:#566681; border-radius:8px; font-size:13px; padding:7px 14px }
.categories button[aria-pressed=true] { color:var(--accent); background:#e9ebff; font-weight:600 }
.cards { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px }
.card { overflow:hidden; text-align:left; background:white; border-radius:15px; border:1px solid #e1e6f1; container:cover / inline-size; box-shadow:0 3px 7px #183b7604 }
.card:hover { border-color:#a7b4f8; box-shadow:0 6px 19px #23367611 }
.cover-button { width:100%; text-align:left; display:block }
.cover-button:focus-visible { outline-offset:-4px }
.foot { justify-content:space-between; gap:14px; min-height:58px; padding:10px 20px; font-size:12px; color:#697993 }
.foot b,.foot button { color:var(--accent); gap:5px; font-size:13px; font-weight:550; white-space:nowrap; padding:5px 0 }
.foot button:first-of-type { color:#455677 }
.foot button:hover { color:#2828b7 }
.included { margin-right:auto; gap:7px }
.empty { padding:75px 22px; text-align:center; border-radius:14px; border:1px solid var(--line); background:white }
.empty svg { color:var(--accent); margin-bottom:16px }
.empty button { margin:19px auto 0 }
.empty button svg { margin:0; color:inherit }
.board-chat { width:clamp(360px,27vw,420px); min-height:0; display:flex; flex-direction:column; background:#f7f9ff; border-left:1px solid var(--line) }
.board-chat header { padding:13px 16px; gap:9px; font-size:16px; font-weight:600; border-bottom:1px solid var(--line); background:white }
.board-chat header > svg { color:var(--accent) }
.board-chat header button { margin-left:auto; color:#526587 }
.board-chat :deep(.chat-screen) { min-height:0; flex:1 }
.shade { display:none }
@container desk (max-width:940px) {
  .board-chat,.shade { position:absolute; inset:0 0 0 auto; z-index:4 }
  .board-chat { width:min(405px,100%); box-shadow:-10px 0 25px #1c2c5514 }
  .shade { display:block; left:0; background:#19244345 }
}
@container cover (max-width:370px) {
  .included svg { display:none }
  .foot { padding-inline:12px; gap:8px }
}
@container bench (max-width:740px) {
  .cards { grid-template-columns:minmax(0,1fr); gap:12px }
  .categories { gap:2px }
  .categories button { padding:6px 8px; font-size:12px }
  h1 { font-size:20px }
  .actions button { padding:0 9px }
}
@container bench (max-width:338px) {
  .categories { justify-content:space-between; gap:0 }
  .categories button { padding-inline:4px }
  .actions button { padding:0 6px; gap:3px; font-size:12px }
  .actions { gap:4px }
}
</style>
