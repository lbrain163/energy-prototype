<script setup>
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import { desk, preset, saveBoard, templateFor, templates } from './workbench.js'
import { periods } from './workbenchStats.js'

const emit = defineEmits(['saved'])
const modal = ref(null)
const form = ref(null)
const mode = ref('')
const custom = ref(false)
const error = ref('')
const current = computed(() => templateFor(form.value.kind,form.value.scope))
const actions = {
  create:['创建工作台','创建并打开'], edit:['编辑工作台','保存修改'], delete:['删除工作台','确认删除']
}

function suggestedName(t) {
  let name = t.title
  for (let i=2; desk.boards.some(b=>b.name===name); i++) name = t.title + ' ' + i
  return name
}
function open(action, template, item) {
  mode.value = action
  custom.value = action==='edit'
  error.value = ''
  form.value = item
    ? {...item, scope:[...item.scope], modules:[...item.modules]}
    : {...preset(template), name:suggestedName(template)}
  nextTick(()=>modal.value.showModal())
}
function changeTemplate(t) {
  if (t.id===form.value.kind) return
  const name = form.value.name===suggestedName(current.value) ? suggestedName(t) : form.value.name
  form.value = {...preset(t),name}
  error.value = ''
}
function switchMode(enabled) {
  custom.value = enabled
  if (!enabled) {
    const {modules,period,chart} = preset(current.value)
    Object.assign(form.value, {modules,period,chart})
  }
}
function move(index, by) {
  const list = form.value.modules
  const i = list.indexOf(index)
  list.splice(i,1)
  list.splice(i+by,0,index)
}
const ordered = computed(() => {
  const {modules} = form.value
  return [...modules,...current.value.modules.map((_,i)=>i).filter(i=>!modules.includes(i))]
})
function submit() {
  const item = {...form.value, name:form.value.name.trim(), id:form.value.id || 'board-' + crypto.getRandomValues(new Uint32Array(2)).join('-')}
  error.value = saveBoard(item,mode.value==='delete')
  if (!error.value) {
    emit('saved', item, mode.value)
    modal.value.close()
  }
}
defineExpose({open})
</script>

<template>
  <dialog ref="modal" :class="{small:mode==='delete'}" aria-labelledby="workbench-editor" @close="form=null" @click.self="modal.close()">
    <form v-if="form" @submit.prevent="submit">
      <header>
        <h2 id="workbench-editor">{{ actions[mode][0] }}</h2>
        <button type="button" aria-label="关闭工作台窗口" @click="modal.close()"><Icon name="close"/></button>
      </header>
      <div class="body">
        <p v-if="mode==='delete'">确定删除「{{ form.name }}」？删除后无法恢复，关联的项目和设备数据会保留。</p>
        <template v-else>
          <fieldset v-if="mode==='create'">
            <legend>选择模板</legend>
            <div class="choices">
              <button v-for="t in templates" :key="t.id" type="button" :aria-pressed="form.kind===t.id" @click="changeTemplate(t)">
                <Icon :name="t.icon" :size="16"/>{{ t.title }}
              </button>
            </div>
          </fieldset>
          <div class="fields" :class="{multi:form.kind==='panorama'}">
            <label>工作台名称
              <input autofocus v-model="form.name" required maxlength="30" :placeholder="'例如，我的'+current.title"/>
            </label>
            <fieldset v-if="form.kind==='panorama'">
              <legend>项目范围 <small>可多选</small></legend>
              <div class="scopes">
                <label v-for="s in current.scopes" :key="s.id">
                  <input type="checkbox" v-model="form.scope" :value="s.id">{{ s.name }}
                </label>
              </div>
            </fieldset>
            <label v-else>{{ form.kind==='alarm' ? '告警站点' : '关联项目' }}
              <select v-model="form.scope[0]">
                <option v-for="s in current.scopes" :key="s.id" :value="s.id">{{ s.name }}</option>
              </select>
            </label>
          </div>
          <div class="configuration">
            <b>展示组件 <small>已选 {{ form.modules.length }} / {{ current.modules.length }}</small></b>
            <div class="segment">
              <button type="button" :aria-pressed="!custom" @click="switchMode(false)">默认预设</button>
              <button type="button" :aria-pressed="custom" @click="switchMode(true)">自定义</button>
            </div>
          </div>
          <div v-if="!custom" class="preview">
            <div v-for="i in form.modules" :key="i">
              <Icon :name="current.modules[i].icon" :size="24" :style="{color:current.color}"/>
              {{ current.modules[i].name }}
            </div>
          </div>
          <template v-else>
            <div v-if="form.kind!=='alarm'" class="options">
              <label>默认周期<select v-model="form.period"><option v-for="(t,id) in periods" :key="id" :value="id">{{ t }}</option></select></label>
              <label>趋势图样式<select v-model="form.chart"><option value="auto">跟随模板</option><option value="line">折线图</option><option value="bar">柱状图</option></select></label>
            </div>
            <div class="modules">
              <div v-for="(i,pos) in ordered" :key="i" :class="{selected:form.modules.includes(i)}">
                <label>
                  <input type="checkbox" v-model="form.modules" :value="i"/>
                  <Icon :name="current.modules[i].icon" :size="17"/>{{ current.modules[i].name }}
                </label>
                <template v-if="form.modules.includes(i)">
                  <button v-for="dir in [-1,1]" :key="dir" type="button" :disabled="pos+dir<0 || pos+dir>=form.modules.length"
                    :aria-label="(dir===-1?'前移':'后移')+current.modules[i].name" :title="dir===-1?'前移':'后移'" @click="move(i,dir)">
                    <Icon name="up" :size="15" :style="{transform:dir===1?'rotate(180deg)':''}"/>
                  </button>
                </template>
              </div>
            </div>
            <small>至少选择一个组件。用箭头调整顺序，指标卡独占一行。</small>
          </template>
        </template>
      </div>
      <footer>
        <span v-if="error" role="alert">{{ error }}</span>
        <button type="button" @click="modal.close()">取消</button>
        <button type="submit" class="primary" :class="{danger:mode==='delete'}">{{ actions[mode][1] }}</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
dialog { width:min(656px,94vw); max-width:94vw; max-height:94dvh; border:none; padding:0; border-radius:17px; color:var(--ink); margin:auto; background:white; box-shadow:0 22px 74px #18243924 }
dialog.small { width:min(430px,94vw) }
dialog::backdrop { background:#1a294248 }
form { display:flex; flex-direction:column; max-height:94dvh; font-size:13px }
header,button,.scopes label,.configuration,footer,.preview div,.modules label,.modules>div,.options,.options label,.segment { display:flex; align-items:center; gap:7px }
header,.configuration, .options { justify-content:space-between }
header { padding:18px 22px 0 }
h2,p { margin:0; overflow-wrap:anywhere }
h2 { font-size:18px; font-weight:600 }
header button { color:var(--muted); padding:5px }
.body { padding:19px 22px; display:grid; gap:17px; grid-template-columns:minmax(0,1fr); overflow:auto; scrollbar-width:thin }
fieldset { min-width:0; padding:0; margin:0; border:none }
legend,.fields>label,b { font-weight:550; padding:0; min-width:0 }
small { font-size:12px; font-weight:400; color:#6e7d95 }
legend small,b small { margin-left:5px }
input:not([type=checkbox]),select,.choices button,footer button { height:38px; padding:0 11px; border:1px solid #dee3ed; font-weight:400; color:#324561; border-radius:8px }
input:not([type=checkbox]),.fields select { width:100%; display:block; margin-top:7px; font-size:14px }
.choices,.scopes,.modules,.fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px }
.choices { grid-template-columns:repeat(4,minmax(0,1fr)); gap:7px; margin-top:7px }
.choices button { justify-content:center; padding-inline:3px; gap:6px }
.choices button[aria-pressed=true] { background:#f1f2ff; border-color:#8588ec; color:var(--accent); font-weight:550 }
.fields { gap:16px }
.fields.multi { grid-template-columns:minmax(0,1fr) }
.scopes { margin-top:8px }
input[type=checkbox] { flex:none; width:15px; height:15px; accent-color:var(--accent) }
.configuration { padding-top:16px; border-top:1px solid var(--line); flex-wrap:wrap }
.segment,.options { padding:3px; background:#f1f3f9; border-radius:9px }
.segment button { padding:5px 13px; color:#526581; border-radius:6px }
.segment button[aria-pressed=true] { background:white; color:var(--accent); box-shadow:0 2px 6px #31476712; font-weight:550 }
.preview { display:flex; gap:7px; flex-wrap:wrap }
.preview div { flex:1; min-width:100px; flex-direction:column; font-size:12px; background:#f7f9fd; padding:14px 3px; color:#435373; border-radius:9px }
.options { flex-wrap:wrap; padding:8px 12px; background:#f7f9fd }
.options select { height:32px; background:white; font-size:13px }
.modules>div { padding:0 9px 0 11px; border-radius:8px; gap:1px; border:1px solid var(--line); color:#5c6e88 }
.modules .selected { border-color:#d9dffa; color:#344766; background:#f7f8ff }
.modules label { cursor:pointer; flex:1; min-height:40px }
.selected label svg { color:var(--accent) }
.modules button { padding:4px; color:#6a77a0; border-radius:5px }
.modules button:disabled { opacity:.26 }
button:not(:disabled):hover { color:var(--accent); background:#edf0ff }
footer { padding:14px 22px; justify-content:flex-end; border-top:1px solid var(--line); flex-wrap:wrap }
footer button { padding:0 16px; font-weight:550 }
.primary { background:var(--accent); color:white; border:0 }
.primary:not(:disabled):hover { background:#4244cf; color:white }
.primary.danger,.primary.danger:hover { background:var(--danger); color:white }
[role=alert] { color:var(--danger); margin-right:auto }
@media(max-width:590px){
  header { padding:12px 14px 0 }
  .body { padding:14px }
  .choices { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .fields,.scopes,.modules { grid-template-columns:minmax(0,1fr) }
  .segment { gap:0 }
  .segment button { padding:5px 9px }
  footer { padding:10px 14px }
}
</style>
