<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import AgentSettings from './AgentSettings.vue'
import ModeSettings from './ModeSettings.vue'
import Icon from './Icon.vue'
import { preferences as prefs, preferenceId, updatePreferences } from './preferences.js'

const emit = defineEmits(['use','ask'])
const memory = computed(() => prefs.section === 'memory')
const kind = computed(() => memory.value ? '记忆' : '提示词')
const list = computed(() => memory.value ? 'memories' : 'prompts')
const records = computed(() => prefs[list.value])
const categories = computed(() => [...new Set(prefs.prompts.map(p => p.category))])
const enabled = computed(() => prefs.memories.filter(item => item.enabled).length)
const category = ref('')
const query = ref('')
const filtered = computed(() => records.value.filter(item =>
  (!category.value || item.category === category.value) &&
  [item.title,item.text,item.category].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())
))
const editor = ref(null)
const upload = ref(null)
const draft = ref({})
const deleting = ref(false)
const warning = ref('')
const heading = computed(() => (deleting.value ? '删除' : draft.value.id ? '编辑' : '新增') + kind.value)

function resetFilter() {
  category.value = ''
  query.value = ''
}
watch(memory, () => {
  resetFilter()
  warning.value = ''
  editor.value?.close()
})
function toggle(item) {
  if (item) updatePreferences({ memories:prefs.memories.map(m => m.id === item.id ? { ...m, enabled:!m.enabled } : m) })
  else updatePreferences({ memoryEnabled:!prefs.memoryEnabled })
}
async function open(item, remove = false) {
  deleting.value = remove
  warning.value = ''
  draft.value = item ? { ...item } : { title:'', text:'', ...(memory.value ? {enabled:true} : {category:category.value}) }
  await nextTick()
  editor.value.showModal()
}
async function importMemory(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  if (!/\.(txt|md)$/i.test(file.name) || file.size > 128 * 1024) {
    warning.value = '请选择 128 KB 以内的 TXT 或 Markdown 文本文件。'
    return
  }
  try {
    const text = (await file.text()).trim()
    if (!memory.value || !editor.value) return
    if (!text) warning.value = '文件内容为空，请选择其他文件。'
    else open({ title:file.name.replace(/\.[^.]+$/, '').slice(0,60), text, enabled:true })
  } catch { warning.value = '无法读取该文件，请重新选择。' }
}
function submit() {
  const item = { ...draft.value }
  const current = records.value
  let updated
  if (deleting.value) updated = current.filter(r => r.id !== item.id)
  else {
    item.title = item.title.trim()
    item.text = item.text.trim()
    if (!memory.value) item.category = item.category.trim() || '常用'
    if (!item.title || !item.text) {
      warning.value = '请填写完整内容。'
      return
    }
    if (current.some(r => r.id !== item.id && r.text === item.text)) {
      warning.value = '相同内容已存在，请修改后保存。'
      return
    }
    updated = item.id ? current.map(r => r.id === item.id ? item : r) : [{ ...item, id:preferenceId() }, ...current]
  }
  if (updatePreferences({ [list.value]:updated })) {
    if (!deleting.value || !filtered.value.length) resetFilter()
    editor.value.close()
  }
}
</script>

<template>
  <section class="settings-detail" v-if="prefs.section==='mode'"><ModeSettings @ask="emit('ask',$event)"/></section>
  <section v-else-if="prefs.section==='agents'" class="settings-detail"><AgentSettings @ask="emit('ask',$event)"/></section>
  <section v-else class="settings-detail">
    <div class="settings-page">
      <header>
        <div>
          <h1>{{ memory ? '会话记忆' : '提示词库' }}</h1>
          <p>{{ memory ? '管理能源管家在对话中可以参考的偏好和业务背景。' : '把常用的能源业务问题保存为模板，随时带入新对话。' }}</p>
        </div>
        <div class="actions">
          <template v-if="memory">
            <input ref="upload" type="file" accept=".txt,.md" hidden @change="importMemory">
            <button class="outline" title="导入 TXT 或 Markdown 文本" @click="upload.click()"><Icon name="upload" :size="16"/>导入记忆</button>
          </template>
          <button class="primary" @click="open()"><Icon name="plus" :size="18"/>新增{{ kind }}</button>
        </div>
      </header>
      <div v-if="memory" class="control">
        <span class="symbol"><Icon name="network" :size="24"/></span>
        <div>
          <h2>在对话中使用记忆</h2>
          <p>{{ prefs.memoryEnabled ? '能源管家会参考与当前问题相关的已启用记忆。' : '已暂停使用记忆。保存的内容将继续保留。' }}</p>
        </div>
        <button class="switch" role="switch" aria-label="在对话中使用记忆" :aria-checked="prefs.memoryEnabled" @click="toggle()"></button>
      </div>
      <p v-if="warning || prefs.error" role="alert">{{ warning || prefs.error }}</p>

      <div class="toolbar">
        <h2>我的{{ kind }} <small>{{ filtered.length }}</small></h2>
        <span v-if="memory" class="count">{{ prefs.memoryEnabled ? enabled + ' 条已启用' : '已暂停' }}</span>
        <label class="search">
          <Icon name="search" :size="16"/>
          <input v-model="query" :placeholder="'搜索' + kind + '标题或内容'" :aria-label="'搜索' + kind" @keydown.esc="query=''">
          <button v-if="query" aria-label="清空搜索" @click="query=''"><Icon name="close" :size="14"/></button>
        </label>
      </div>
      <div v-if="!memory && categories.length" class="filters" role="group" aria-label="提示词分类">
        <button v-for="c in ['', ...categories]" :key="c" :aria-pressed="c===category" @click="category=c">{{ c || '全部' }}</button>
      </div>

      <div v-if="filtered.length" :class="memory ? 'memories' : 'prompts'">
        <article v-for="item in filtered" :key="item.id" :class="{disabled:memory && (!item.enabled || !prefs.memoryEnabled)}">
          <div class="title">
            <span v-if="!memory" class="category" :data-category="item.category">{{ item.category }}</span>
            <button v-if="memory" class="switch" role="switch"
              :aria-label="'启用'+item.title" :aria-checked="item.enabled" :disabled="!prefs.memoryEnabled" @click="toggle(item)"></button>
            <button class="icon" :aria-label="'编辑'+item.title" :title="'编辑'+kind" @click="open(item)"><Icon name="edit" :size="17"/></button>
            <button class="icon trash" :aria-label="'删除'+item.title" :title="'删除'+kind" @click="open(item,true)"><Icon name="trash" :size="16"/></button>
          </div>
          <h3>{{ item.title }}</h3>
          <p class="content">{{ item.text }}</p>
          <button v-if="!memory" class="use" :aria-label="'使用'+item.title" @click="emit('use',item.text)">使用提示词<Icon name="arrowRight" :size="15"/></button>
        </article>
      </div>
      <div v-else class="empty">
        <Icon :name="memory ? 'network' : 'book'" :size="32"/>
        <p>{{ records.length ? '没有匹配的' : '还没有保存' }}{{ kind }}</p>
        <button v-if="records.length" class="outline" @click="resetFilter">清空筛选</button>
        <button v-else class="outline" @click="open()">创建第一条{{ kind }}</button>
      </div>
      <footer><Icon name="user" :size="14"/>个人设置仅保存在当前浏览器中</footer>
    </div>

    <dialog ref="editor" aria-labelledby="setting-heading" @close="warning=''">
      <form @submit.prevent="submit">
        <div class="dialog-head">
          <h2 id="setting-heading">{{ heading }}</h2>
          <button type="button" class="icon" aria-label="关闭" @click="editor.close()"><Icon name="close"/></button>
        </div>
        <p v-if="deleting">确定删除「{{ draft.title }}」吗？删除后无法恢复。</p>
        <template v-else>
          <label>标题<input v-model="draft.title" required autofocus maxlength="60" :placeholder="'填写' + kind + '标题'"></label>
          <label v-if="!memory">分类
            <input v-model="draft.category" list="prompt-categories" maxlength="18" placeholder="选择或填写分类，留空归入常用">
            <datalist id="prompt-categories"><option v-for="c in categories" :key="c" :value="c"/></datalist>
          </label>
          <label>内容<textarea v-model="draft.text" rows="5" required :placeholder="memory ? '例如，分析告警时列出设备编码及信号量阈值' : '输入要在对话中使用的完整问题'"></textarea></label>
        </template>
        <p v-if="warning || prefs.error" role="alert">{{ warning || prefs.error }}</p>
        <div class="actions">
          <button class="outline" type="button" @click="editor.close()">取消</button>
          <button class="primary" :class="{danger:deleting}" type="submit">{{ deleting ? '确认删除' : '保存' }}</button>
        </div>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.settings-detail { padding:24px clamp(14px,2.2vw,36px); container:settings / inline-size }
.settings-page { max-width:1100px; margin:auto; color:var(--ink) }
h1,h2,h3,p { margin:0; overflow-wrap:anywhere }
h1,h2,h3 { font-weight:650 }
h1 { font-size:22px }
h2 { font-size:16px }
h3 { font-size:15px }
p { color:#67758f; font-size:13px; line-height:1.75; margin-top:4px }
header,.actions,button,.control,.toolbar,.search,.filters,.title,footer,.dialog-head { display:flex; align-items:center; gap:9px }
header,.dialog-head { justify-content:space-between }
header,.toolbar,.filters { flex-wrap:wrap }
header { gap:14px }
button { justify-content:center; gap:6px; font-size:13px; font-weight:500; border-radius:8px }
.primary,.outline { height:36px; padding:0 14px }
.primary { color:white; background:var(--accent) }
.primary:hover { background:#4344c9 }
.outline { color:#465571; border:1px solid #dfe4f0; background:white }
.outline:hover,.icon:hover,.filters button:hover { color:var(--accent); background:var(--wash) }
.icon { color:#65738d; width:30px; height:30px; flex:none }
.icon.trash:hover { color:var(--danger); background:#ffedf1 }
.control,.memories,.prompts article,.empty { background:white; border:1px solid var(--line); border-radius:14px }
.control { margin-top:22px; padding:22px; gap:15px; background:linear-gradient(110deg,#eff1ff,#fff 80%); border-color:#dadeff }
.symbol { flex:none; display:grid; place-items:center; width:46px; height:46px; color:var(--accent); background:white; box-shadow:0 4px 10px #4858c815; border-radius:13px }
.switch { width:44px; height:24px; border-radius:20px; padding:3px; background:#b9c2d2; justify-content:flex-start; flex:none; transition:background .15s }
.switch::before { content:''; width:18px; height:18px; border-radius:50%; background:white; box-shadow:0 1px 4px #17244329; transition:transform .15s }
.switch[aria-checked=true] { background:#0fa688 }
.switch[aria-checked=true]::before { transform:translateX(20px) }
.switch:disabled { opacity:.45 }
.control .switch { margin-left:auto }
.toolbar { margin:25px 0 13px; gap:12px }
small { display:inline-block; background:#e8ecf6; padding:1px 6px; font-size:12px; vertical-align:2px; color:#61708b; border-radius:5px }
.count { color:#65738d; font-size:13px; font-weight:400 }
.search { margin-left:auto; width:min(270px,100%); padding:0 11px; height:35px; font-size:13px; color:var(--muted); background:white; border:1px solid #dfe4f0; border-radius:9px }
.search input { flex:1; min-width:0; color:var(--ink); outline:none }
.search:focus-within { border-color:#8c97ff }
input::placeholder,textarea::placeholder { color:#8b96ad }
article { padding:19px 21px; min-width:0 }
.memories article { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:4px 10px }
.memories article+article { border-top:1px solid var(--line) }
.title { gap:5px }
.memories .title { grid-column:2; grid-row:1/3 }
.memories .switch { width:36px; height:20px; margin-right:13px }
.memories .switch::before { width:14px; height:14px }
.memories .switch[aria-checked=true]::before { transform:translateX(16px) }
.content { white-space:pre-wrap; font-size:14px; color:#51607b; margin:0; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; overflow:hidden }
.disabled h3,.disabled .content { color:#8e98aa }
.filters { margin-bottom:16px; gap:6px }
.filters button { padding:6px 13px; color:#5e6a84; max-width:100%; overflow-wrap:anywhere }
.filters button[aria-pressed=true] { color:var(--accent); font-weight:600; background:#e8eaff }
.prompts { display:grid; gap:13px; grid-template-columns:repeat(3,minmax(0,1fr)) }
.prompts article { padding:15px 18px; display:flex; flex-direction:column; gap:7px }
.prompts article:hover { border-color:#cdd3fb; box-shadow:0 5px 18px #41549f0a }
.category { color:var(--accent); background:var(--wash); padding:3px 8px; font-size:12px; border-radius:6px; margin-right:auto; overflow-wrap:anywhere }
.category[data-category="储能管理"] { color:#067965; background:#e6f8f3 }
.category[data-category="光伏发电"] { color:#2968bd; background:#edf5ff }
.category[data-category="告警处置"] { color:#a26018; background:#fff4e4 }
.use { gap:7px; align-self:start; margin-top:auto; padding-top:11px; color:var(--accent) }
.use:hover { text-decoration:underline }
.empty { display:grid; justify-items:center; color:var(--muted); gap:11px; padding:45px 12px }
footer { color:var(--muted); font-size:12px; justify-content:center; gap:5px; padding-block:21px }
dialog { background:white; width:min(490px,calc(100vw - 30px)); color:var(--ink); border:none; border-radius:16px; padding:20px 22px; margin:auto }
dialog::backdrop { background:#17274359 }
form { display:grid; gap:16px; grid-template-columns:minmax(0,1fr) }
form label { display:grid; gap:6px; font-size:13px; font-weight:550; grid-template-columns:minmax(0,1fr) }
form :is(input,textarea) { border:1px solid #dce1ee; border-radius:8px; width:100%; padding:9px 11px; font-size:14px; font-weight:400; resize:vertical }
form .actions { justify-content:flex-end }
.primary.danger { background:var(--danger) }
p[role=alert] { color:var(--danger); padding:7px 0 }
@container settings (max-width:900px) {
  .prompts { grid-template-columns:repeat(2,minmax(0,1fr)) }
}
@container settings (max-width:600px) {
  .prompts { grid-template-columns:minmax(0,1fr) }
  .control { padding:15px; gap:10px; margin-top:16px }
  .symbol { display:none }
  .search { width:100% }
  .toolbar { margin-top:19px; gap:9px }
  article { padding:14px }
  .memories article { display:flex; flex-direction:column; align-items:stretch }
  .memories .title { order:3; margin-top:5px }
  .memories .switch { margin-right:auto }
  .primary,.outline { padding-inline:10px }
  h1 { font-size:20px }
  .filters button { padding:5px 9px }
}
@media(max-width:620px) { .settings-detail { padding-top:8px } }
</style>
