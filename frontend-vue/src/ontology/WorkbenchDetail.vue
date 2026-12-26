<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import WorkbenchCover from './WorkbenchCover.vue'
import WorkbenchWidgets from './WorkbenchWidgets.vue'
import { activeBoard, desk, openDesk, saveBoard, templateFor, templates } from './workbench'

defineProps({energy:Object})
const emit = defineEmits(['project','device','ops'])
const top = ref(null)
const modal = ref(null)
const form = ref(null)
const mode = ref('')
const error = ref('')
const gallery = computed(() => desk.view === 'gallery')
const selection = computed(() => activeBoard.value && templateFor(activeBoard.value.kind))
const visibleTemplates = computed(() => templates.filter(t => desk.category === 'all' || t.id===desk.category))
const draftTemplate = computed(() => form.value && templateFor(form.value.kind))
const title = computed(() => activeBoard.value?.name || (gallery.value ? '模板中心' : '我的工作台'))
const subtitle = computed(() => {
  if (!activeBoard.value) return gallery.value
    ? '从行业模板开始，选择关注的项目和数据，创建自己的工作台。'
    : '已创建 ' + desk.boards.length + ' 个工作台，保存在当前浏览器。'
  const names = selection.value.scopes.filter(s=>activeBoard.value.scope.includes(s.id)).map(s=>s.name)
  return selection.value.title + ' · ' + names.join('、') + ' · 模拟数据'
})
watch(() => desk.view, () => {
  if (top.value) top.value.parentElement.scrollTop = 0
})

function preset(t) {
  return {id:'', name:'', kind:t.id, scope:t.id==='panorama' ? t.scopes.map(s=>s.id) : [t.scopes[0].id], modules:[0,1,2]}
}
function edit(action, template, item) {
  mode.value = action
  error.value = ''
  form.value = item ? { ...item, scope:[...item.scope], modules:[...item.modules] } : preset(template)
  nextTick(() => modal.value.showModal())
}
function changeTemplate(t) {
  if (t.id !== form.value.kind) form.value = { ...preset(t), name:form.value.name }
}
function submit() {
  const item = {...form.value, name:form.value.name.trim(), id:form.value.id || 'board-' + crypto.getRandomValues(new Uint32Array(2)).join('-')}
  error.value = saveBoard(item,mode.value==='delete')
  if (!error.value) modal.value.close()
}
</script>

<template>
  <div class="workbench" ref="top">
    <header class="top">
      <div><h1>{{ title }}</h1><p>{{ subtitle }}</p></div>
      <div class="actions">
        <template v-if="activeBoard">
          <button @click="openDesk('mine')"><Icon name="folder" :size="16"/>我的工作台</button>
          <button @click="edit('edit',selection,activeBoard)"><Icon name="edit" :size="16"/>编辑</button>
          <button aria-label="删除工作台" title="删除工作台" class="remove" @click="edit('delete',selection,activeBoard)"><Icon name="trash" :size="16"/></button>
        </template>
        <template v-else>
          <button @click="openDesk(gallery?'mine':'gallery')">
            <Icon :name="gallery?'folder':'work'" :size="16"/>{{ gallery ? '我的工作台' : '模板中心' }}
          </button>
          <button class="primary" @click="edit('create',visibleTemplates[0])"><Icon name="plus" :size="18"/>创建工作台</button>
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
        <button v-for="t in visibleTemplates" :key="t.id" class="card" :data-template="t.id"
          :aria-label="'使用'+t.title+'模板'" @click="edit('create',t)">
          <WorkbenchCover :template="t"/>
          <span class="foot">
            <span><span class="module" v-for="part in t.modules" :key="part">{{ part }}</span></span>
            <b>使用模板<Icon name="arrowRight" :size="15"/></b>
          </span>
        </button>
      </div>
    </template>
    <template v-else-if="desk.view==='mine'">
      <div class="cards" v-if="desk.boards.length">
        <button v-for="item in desk.boards" :key="item.id" class="card" @click="openDesk(item.id)">
          <WorkbenchCover :template="templateFor(item.kind)" :item="item"/>
          <span class="foot">
            <span>{{ item.modules.length }} 个组件</span>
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
      @project="emit('project',$event)" @device="emit('device',$event)" @ops="(...args)=>emit('ops',...args)"
      :style="{'--tone':selection.color}"/>

    <dialog ref="modal" aria-labelledby="workbench-editor" @close="form=null" @click.self="modal.close()">
      <form v-if="form" @submit.prevent="submit">
        <header>
          <h2 id="workbench-editor">{{ {create:'创建工作台',edit:'编辑工作台',delete:'删除工作台'}[mode] }}</h2>
          <button type="button" aria-label="关闭工作台窗口" @click="modal.close()"><Icon name="close"/></button>
        </header>
        <p v-if="mode==='delete'">确定删除「{{ form.name }}」？删除后无法恢复，关联的项目和设备数据会保留。</p>
        <template v-else>
          <fieldset v-if="mode==='create'">
            <legend>选择模板</legend>
            <div class="choices">
              <button v-for="t in templates" :key="t.id" type="button" :aria-pressed="form.kind===t.id" @click="changeTemplate(t)">
                <Icon :name="t.icon"/>{{ t.title }}
              </button>
            </div>
          </fieldset>
          <label class="field">工作台名称
            <input autofocus v-model="form.name" required maxlength="30" :placeholder="'例如，我的'+draftTemplate.title"/>
          </label>
          <fieldset v-if="form.kind==='panorama'">
            <legend>项目范围 <small>可多选</small></legend>
            <div class="selections">
              <label v-for="s in draftTemplate.scopes" :key="s.id">
                <input type="checkbox" v-model="form.scope" :value="s.id">{{ s.name }}
              </label>
            </div>
          </fieldset>
          <label v-else class="field">{{ form.kind==='alarm' ? '告警站点' : '关联项目' }}
            <select v-model="form.scope[0]">
              <option v-for="s in draftTemplate.scopes" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
          </label>
          <fieldset>
            <legend>展示组件 <small>至少选择一项</small></legend>
            <div class="selections">
              <label v-for="(label,i) in draftTemplate.modules" :key="label">
                <input type="checkbox" v-model="form.modules" :value="i">{{ label }}
              </label>
            </div>
          </fieldset>
        </template>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <footer class="actions">
          <button type="button" @click="modal.close()">取消</button>
          <button type="submit" class="primary" :class="{danger:mode==='delete'}">{{ {create:'创建并打开',edit:'保存修改',delete:'确认删除'}[mode] }}</button>
        </footer>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.workbench { max-width:1380px; padding:clamp(14px,2vw,30px); margin:auto; container:bench / inline-size }
header,.actions,.actions button,.categories,.foot,.foot b,.primary,.choices button,.selections,.selections label { display:flex; align-items:center }
header { gap:15px; justify-content:space-between }
.top { flex-wrap:wrap; margin-bottom:22px }
h1,h2,p { margin:0; overflow-wrap:anywhere }
h1 { font-size:22px; font-weight:650 }
h2 { font-size:18px; font-weight:600 }
p { color:#6b7993; font-size:13px; margin-top:5px; line-height:1.7 }
.actions { gap:8px; flex-wrap:wrap }
.actions button,.empty button { height:36px; font-size:13px; font-weight:550; padding:0 13px; gap:6px; border-radius:8px; border:1px solid var(--line); background:white; color:#41516d }
.actions button:hover,.categories button:hover,.choices button:hover { color:var(--accent); border-color:#bcc3ff }
.actions .remove:hover,.error { color:var(--danger) }
.actions .primary,.empty .primary { color:white; border:none; background:var(--accent) }
.primary:hover,.actions .primary:hover { background:#4244cf; color:white }
.actions .primary.danger { background:var(--danger) }
.categories { gap:6px; flex-wrap:wrap; margin-bottom:18px }
.categories button { color:#566681; border-radius:8px; font-size:13px; padding:7px 14px }
.categories button[aria-pressed=true] { color:var(--accent); background:#e9ebff; font-weight:600 }
.cards { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px }
.card { overflow:hidden; text-align:left; background:white; border-radius:15px; border:1px solid #e1e6f1; container:cover / inline-size; box-shadow:0 3px 7px #183b7604 }
.card:hover { border-color:#a7b4f8; box-shadow:0 6px 19px #23367611 }
.foot { justify-content:space-between; gap:10px; min-height:58px; padding:10px 20px; font-size:12px; color:#697993 }
.foot b { color:var(--accent); gap:6px; font-size:13px; font-weight:550; white-space:nowrap }
.module { display:inline-block; white-space:nowrap }
.module+.module::before { content:'·'; padding-inline:5px }
.empty { padding:75px 22px; text-align:center; border-radius:14px; border:1px solid var(--line); background:white }
.empty svg { color:var(--accent); margin-bottom:16px }
.empty button { margin:19px auto 0 }
.empty button svg { margin:0; color:inherit }
dialog { width:min(514px,94vw); max-width:94vw; max-height:91dvh; border:none; padding:0; border-radius:17px; color:var(--ink); margin:auto; background:white; box-shadow:0 22px 74px #18243924 }
dialog::backdrop { background:#1a294248 }
form { padding:22px; display:grid; gap:18px; grid-template-columns:minmax(0,1fr) }
form header button { color:var(--muted); padding:5px }
fieldset { min-width:0; padding:0; margin:0; border:none }
.field,legend { font-size:13px; font-weight:550; padding:0 }
legend small { margin-left:5px; font-size:12px; font-weight:400; color:var(--muted) }
.field input,.field select,.choices button { width:100%; background:white; border:1px solid #dee3ed; padding:10px 12px; font-weight:400; color:#324561; border-radius:8px; font-size:14px }
.field input,.field select,.choices,.selections { margin-top:8px }
.choices { display:grid; grid-template-columns:1fr 1fr; gap:8px }
.choices button { justify-content:center; font-size:13px; gap:8px }
.choices button[aria-pressed=true] { background:#f1f2ff; border-color:#8588ec; color:var(--accent); font-weight:550 }
.selections { gap:12px 20px; flex-wrap:wrap }
.selections label { gap:6px; font-size:13px; cursor:pointer }
input[type=checkbox] { width:15px; height:15px; accent-color:var(--accent) }
footer { justify-content:flex-end; border-top:1px solid var(--line); padding-top:15px }
@container bench (max-width:805px) {
  .cards { gap:12px }
  .foot { padding:9px 13px }
}
@container bench (max-width:680px) {
  .cards { grid-template-columns:minmax(0,1fr) }
  .categories { gap:2px }
  .categories button { padding:6px 8px; font-size:12px }
  h1 { font-size:20px }
  .actions button { padding:0 9px }
}
@container bench (max-width:338px) {
  .categories { justify-content:space-between; gap:0 }
  .categories button { padding-inline:4px }
  .foot { padding-inline:10px; font-size:11px }
  .module+.module::before { padding-inline:3px }
  .foot b { font-size:12px }
}
@media (max-width:460px) {
  form { padding:16px }
  .choices button { padding-inline:4px; gap:4px; font-size:12px }
}
</style>
