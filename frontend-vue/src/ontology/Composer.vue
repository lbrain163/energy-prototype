<script setup>
import {computed,nextTick,onBeforeUnmount,onMounted,ref,watch} from 'vue'
import Icon from './Icon.vue'
import {models} from './catalog'
import {knowledge} from './librarySource.js'
import {integrated} from './openPlatform.js'
import {availableAgents as agentDirectory} from './personalAgents.js'
import {preferences} from './preferences.js'
import {DEVICES,SITES,NAMEPLATES,TECH_DOCS,deviceStatus,signalRows} from './energy'

const props = defineProps({session:Object,energy:Object,selectedAgent:Object,agentDocs:Array,fixedDevice:Boolean,generating:Boolean,projectMode:Boolean,boardMode:Boolean,libraryDocs:Array})
const emit = defineEmits(['send','stop'])
const s = props.session
const compact = computed(() => props.fixedDevice || props.projectMode)
const draft = ref(null), pick = ref(null), box = ref(null), popup = ref(null)
const attachWarning=ref('')
const menu = ref(''), filter = ref(''), preview = ref(''), anchor = ref(null), position = ref({})
const search = ref(null)
const device = computed(() => DEVICES.find(d => d.id === s.deviceId))
const match = text => !filter.value || text.toLowerCase().includes(filter.value.toLowerCase().trim())
const groups = computed(() => SITES.map(site => ({
  ...site, devices: DEVICES.filter(d => d.siteId===site.id && match([site.name,site.id,d.id,d.name].join(' ')))
    .map(d => ({ ...d, status:deviceStatus(props.energy,d) }))
})).filter(site => site.devices.length))
const availableAgents = computed(() => agentDirectory.value.filter(a => match(a.name + a.info)))
const availableDocs = computed(() => (props.libraryDocs || knowledge.value.docs).filter(doc => doc.searchable && match(doc.name + doc.text)))
const availablePrompts = computed(() => preferences.prompts.filter(p=>match(p.title+' '+p.category+' '+p.text)))
// 用户可能在另一页清理了草稿里引用的知识库附件。
watch(() => [knowledge.value.ready, knowledge.value.docs.length], () => {
  if (knowledge.value.ready && s.references.length) {
    s.references = s.references.filter(ref => knowledge.value.docs.some(doc => doc.id === ref.id))
  }
}, {immediate:true})
const adding = computed(() => menu.value==='sources' || menu.value==='knowledge')
const deviceTemplate = ref('ESS-02')
let atIndex = -1, selection = [0,0]

function focus() {
  nextTick(() => draft.value?.focus())
}
function close() {
  menu.value = ''
  filter.value = ''
  atIndex = -1
}
function reposition() {
  if (!popup.value || !anchor.value) return
  const rect = anchor.value.getBoundingClientRect()
  const model = menu.value==='models'
  const width = model ? rect.width : popup.value.offsetWidth
  const above = rect.top - 16
  const below = window.innerHeight - rect.bottom - 16
  const up = model || menu.value==='sources'
    ? above >= popup.value.offsetHeight || above > below
    : below < 335 && above > below
  const left = Math.min(window.innerWidth - width - 10, Math.max(10, model ? rect.left : rect.left - 8))
  position.value = {
    width:model ? width+'px' : undefined,
    left:left+'px', top:up ? 'auto' : rect.bottom+8+'px',
    bottom:up ? window.innerHeight-rect.top+8+'px' : 'auto',
    maxHeight:(up ? above : below)+'px'
  }
}
function open(kind, target, index = -1) {
  if (menu.value===kind && index<0) return close()
  preview.value = ''
  atIndex = index
  filter.value = ''
  anchor.value = target
  menu.value = kind
  nextTick(() => {
    reposition()
    if (kind==='sources' || kind==='models') popup.value?.querySelector('button')?.focus({preventScroll:true})
    else search.value?.focus()
  })
}
function dismiss(e) {
  if (!popup.value?.contains(e.target) && !anchor.value?.contains(e.target)) close()
}
function input(e) {
  preview.value = ''
  s.draft = e.target.value
  const i = e.target.selectionStart - 1
  if (!e.isComposing && i>=0 && /[@＠]/.test(s.draft[i]) && !/[\w.]/.test(s.draft[i-1] || '')) {
    open('agents',box.value.querySelector('[data-mention]'),i)
  }
}
function choose(kind,item) {
  if (kind==='agent' && integrated.value && (s.remoteId || props.generating)) return
  if (atIndex>=0 && /[@＠]/.test(s.draft[atIndex])) {
    s.draft = s.draft.slice(0,atIndex)+s.draft.slice(atIndex+1)
  }
  s[kind] = item
  close()
  focus()
}
function fill(text) {
  preview.value = ''
  s.draft = text
  close()
  focus()
}
function showPreview(text) {
  if (menu.value) return
  if (text && !preview.value) selection = [draft.value.selectionStart, draft.value.selectionEnd]
  if (!text && preview.value) {
    draft.value.value = s.draft
    draft.value.setSelectionRange(...selection)
  }
  preview.value = text
}
function selectFiles() {
  close()
  pick.value.click()
}
function cite(doc) {
  if (!s.references.some(item => item.id===doc.id)) s.references.push(doc)
  close()
  focus()
}
function attach(e) {
  attachWarning.value=''
  if (integrated.value && [...e.target.files].some(f=>!f.size || f.size>5*1024*1024 || !/\.(md|txt|csv)$/i.test(f.name))) {
    attachWarning.value='集成问答支持 5 MB 以内的 TXT、MD、CSV。其他文件请在知识库上传。'
    e.target.value=''
    return
  }
  for (const file of e.target.files) {
    if (!s.files.some(f => f.name===file.name && f.lastModified===file.lastModified && f.size===file.size)) s.files.push(file)
  }
  e.target.value = ''
  focus()
}
function send() {
  if (props.generating || !s.draft.trim() || preview.value) return
  close()
  emit('send',s.draft)
  focus()
}
function keydown(e) {
  if (e.target===draft.value && preview.value) showPreview('')
  if (e.key==='Escape' && menu.value) {
    e.stopPropagation()
    close()
    focus()
  }
  if (e.key==='Enter' && !e.isComposing && !e.shiftKey && e.target===draft.value) {
    e.preventDefault()
    send()
  }
}
function onboard() {open('onboard',box.value.querySelector('[data-devices]'))}
function scroll(e) {
  if (menu.value && !popup.value?.contains(e.target)) reposition()
}
onMounted(() => {
  document.addEventListener('pointerdown',dismiss)
  document.addEventListener('focusin',dismiss)
  window.addEventListener('resize',reposition)
  document.addEventListener('scroll',scroll,true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown',dismiss)
  document.removeEventListener('focusin',dismiss)
  window.removeEventListener('resize',reposition)
  document.removeEventListener('scroll',scroll,true)
})
defineExpose({fill, showPreview, onboard, focus})
</script>

<template>
  <div ref="box" class="composer" :class="{compact}" @keydown="keydown">
    <small v-if="attachWarning" role="alert">{{ attachWarning }}</small>
    <div v-if="selectedAgent || (!fixedDevice && s.deviceId) || s.files.length || s.references.length" class="context">
      <span v-if="selectedAgent" class="agent" :title="selectedAgent.name"><Icon :name="selectedAgent.icon || 'bot'" :size="16"/><b>@{{ selectedAgent.name }}</b>
        <button v-if="s.agent && (!integrated || (!s.remoteId && !generating))" title="移除智能体" aria-label="移除智能体" @click="s.agent=null"><Icon name="close" :size="14"/></button>
      </span>
      <span v-if="agentDocs.length" class="agent-docs" :title="agentDocs.map(doc=>doc.name).join('、')">
        <Icon name="book" :size="15"/>{{ integrated ? '每轮附带' : '关联' }} {{ agentDocs.length }} 份资料{{ integrated ? '摘录' : '' }}
      </span>
      <span v-if="!fixedDevice && device">
        <button title="查看信号量" @click="open('signals',$event.currentTarget)"><Icon name="devices" :size="16"/>{{ device.name }}<Icon name="chevronDown" :size="13"/></button>
        <button title="取消关联设备" aria-label="取消关联设备" @click="s.deviceId=''"><Icon name="close" :size="14"/></button>
      </span>
      <span v-for="(f,i) in s.files" :key="i" class="filename" :title="integrated?'发送时附带文件前 1200 字':f.name+' · 仅本地演示，文件不会上传'">
        <Icon name="clip" :size="15"/><b>{{ f.name }}</b><small v-if="integrated">发送前 1200 字</small>
        <button :aria-label="'移除附件 '+f.name" title="移除附件" @click="s.files.splice(i,1)"><Icon name="close" :size="14"/></button>
      </span>
      <span v-for="(doc,i) in s.references" :key="doc.id" class="reference" :title="doc.text.slice(0,350)">
        <Icon name="book" :size="16"/><b>{{ doc.name }}</b>
        <button :aria-label="'移除引用 '+doc.name" title="移除引用" @click="s.references.splice(i,1)"><Icon name="close" :size="14"/></button>
      </span>
    </div>
    <textarea id="draft" ref="draft" rows="3" aria-label="输入问题" :value="preview || s.draft" :class="{preview}"
              :placeholder="s.scenario ? '继续追问「'+s.scenario.name+'」…' : boardMode ? '询问当前工作台的数据…' : libraryDocs ? '针对所选知识提问…' : projectMode ? '询问当前项目，@ 关联智能体…' : fixedDevice ? '询问当前设备，@ 关联智能体…' : '输入你的问题，或使用 @ 关联智能体、设备…'" @input="input" @pointerdown="showPreview('')" @beforeinput="showPreview('')"/>
    <div class="tools">
      <input type="file" :accept="integrated?'.md,.txt,.csv':undefined" ref="pick" hidden multiple @change="attach">
      <button class="add" title="添加附件" aria-label="添加附件" :aria-expanded="adding"
              @click="adding ? close() : open('sources',$event.currentTarget)"><Icon name="plus" :size="21"/></button>
      <button data-mention class="tool" title="@ 关联智能体" aria-label="关联智能体" @click="open('agents',$event.currentTarget)">
        <Icon name="at" :size="19"/><span>智能体</span>
      </button>
      <button v-if="fixedDevice" class="tool" title="查看信号量" aria-label="查看信号量" @click="open('signals',$event.currentTarget)">
        <Icon name="activity" :size="18"/>
      </button>
      <button v-else-if="!projectMode && (!s.scenario || s.scenario.deviceId)" class="tool" data-devices title="关联设备或接入新设备" aria-label="关联设备" @click="open('devices',$event.currentTarget)">
        <Icon name="devices" :size="18"/><span>设备</span>
      </button>
      <button v-if="!compact" class="tool" aria-label="选择提示词" title="提示词库" @click="open('prompts',$event.currentTarget)">
        <Icon name="prompt" :size="18"/><span>提示词</span>
      </button>
      <button class="tool model" title="选择大模型" aria-label="选择模型" :aria-expanded="menu==='models'" @click="open('models',$event.currentTarget)">
        <Icon name="model" :size="18"/><b>{{ s.model.name }}</b><Icon name="chevronDown" :size="13"/>
      </button>
      <span class="voice" title="语音转文字暂未接入">
        <button disabled aria-label="语音转文字暂未接入"><Icon name="mic" :size="21"/></button>
      </span>
      <button v-if="generating" class="send stop" aria-label="停止生成" title="停止生成" @click="emit('stop')">
        <span aria-hidden="true"></span>
      </button>
      <button v-else data-send-draft class="send" :disabled="!s.draft.trim() || !!preview" aria-label="发送" title="发送（Enter），换行（Shift + Enter）" @click="send">
        <Icon name="up" :size="23"/>
      </button>
    </div>

    <Teleport to=".energy-ai" :disabled="!compact">
    <div v-if="menu" ref="popup" class="picker" :class="{sources:menu==='sources','model-picker':menu==='models'}" :style="position" @keydown.esc.stop="close();focus()">
      <template v-if="menu==='sources'">
        <button @click="selectFiles" @keydown.down.prevent="$event.currentTarget.nextElementSibling.focus()">
          <Icon name="upload" :size="19"/>本地文件
        </button>
        <button @click="open('knowledge',anchor)" @keydown.up.prevent="$event.currentTarget.previousElementSibling.focus()">
          <Icon name="book" :size="19"/>知识库
        </button>
      </template>
      <template v-else-if="menu==='prompts'">
        <header>提示词库<small>我的提示词</small></header>
        <input v-model="filter" ref="search" aria-label="搜索个人提示词" placeholder="搜索名称、分类或内容"
          @keydown.enter.prevent="!$event.isComposing && availablePrompts.length===1 && fill(availablePrompts[0].text)">
        <button v-for="p in availablePrompts" :key="p.id" class="choice" :title="p.text" @click="fill(p.text)">
          <Icon name="prompt"/><span>{{ p.title }}<small>{{ p.category }}</small></span>
        </button>
        <small v-if="!availablePrompts.length">暂无匹配的提示词，可在设置中管理。</small>
      </template>
      <template v-else-if="menu==='knowledge'">
        <header>知识库<small>可检索资料 · {{ availableDocs.length }}</small></header>
        <input v-model="filter" ref="search" aria-label="搜索知识库资料" placeholder="搜索知识库资料"
               @keydown.enter.prevent="!$event.isComposing && availableDocs.length===1 && cite(availableDocs[0])">
        <button v-for="doc in availableDocs" :key="doc.id" class="choice" :title="doc.text.slice(0,350)" @click="cite(doc)">
          <Icon name="book"/><span>{{ doc.name }}</span>
          <Icon v-if="s.references.some(item => item.id===doc.id)" name="check"/>
        </button>
        <small v-if="!availableDocs.length">没有匹配的资料</small>
      </template>
      <template v-else-if="menu==='models'">
        <header>可用模型</header>
        <button v-for="m in models" :key="m.id" class="choice" :aria-pressed="s.model.id===m.id" @click="choose('model',m)">
          <span>{{ m.name }}</span><Icon v-if="s.model.id===m.id" name="check" :size="15"/>
        </button>
      </template>
      <template v-else-if="menu==='agents' || menu==='devices'">
        <header>
          <button :class="{selected:menu==='agents'}" @click="menu='agents';filter=''">智能体</button>
          <button v-if="!compact" :class="{selected:menu==='devices'}" @click="menu='devices';filter=''">业务设备</button>
          <small v-if="menu==='agents'">{{ integrated ? '集成' : '模拟' }} · {{ availableAgents.length }}</small>
          <button v-else class="selected" @click="menu='onboard'">接入引导</button>
        </header>
        <input v-model="filter" ref="search" :placeholder="menu==='agents'?'搜索智能体':'搜索站点、设备名称或编号'"
               @keydown.enter.prevent="!$event.isComposing && menu==='agents' && availableAgents.length===1 && choose('agent',availableAgents[0])">
        <template v-if="menu==='agents'">
          <small v-if="integrated && s.remoteId">当前会话已绑定智能体，请在新会话中切换。</small>
          <button v-for="a in availableAgents" :key="a.id" :aria-pressed="selectedAgent?.id===a.id"
                  :disabled="integrated && (!!s.remoteId || generating)" class="choice" @click="choose('agent',a)">
            <Icon :name="a.icon"/><span>{{ a.name }}<small>{{ a.info }}</small></span><Icon v-if="selectedAgent?.id===a.id" name="check"/>
          </button>
          <small v-if="!availableAgents.length">没有匹配的智能体</small>
        </template>
        <template v-else>
          <section v-for="group in groups" :key="group.id">
            <small>{{ group.name }}</small>
            <button v-for="d in group.devices" :key="d.id" class="choice" @click="choose('deviceId',d.id)">
              <span>{{ d.name }}{{ d.name.includes(d.id) ? '' : ' · '+d.id }}</span><small :class="{ fault:d.status==='异常' }">{{ d.status }}</small>
            </button>
          </section>
          <small v-if="!groups.length">没有匹配的设备</small>
        </template>
      </template>
      <template v-else-if="menu==='signals' && device">
        <header>{{ device.name }} <small>选择信号量提问</small></header>
        <button v-for="row in signalRows(energy,device.id)" :key="row.key" class="choice" :class="{ fault:row.abnormal }" @click="fill('读取 '+device.id+' 的'+row.name)">
          <span>{{ row.name }}<small>{{ row.abnormal ? '正常范围 ' + row.range : '遥测 · ' + row.type }}</small></span>{{ row.display }}
        </button>
        <div class="device-links">
          <button v-for="item in ['基础信息','命令','事件']" :key="item" @click="fill('查看 '+device.id+' '+item)">{{ item }}<Icon name="chevronRight" :size="14"/></button>
        </div>
      </template>
      <template v-else-if="menu==='onboard'">
        <header>设备接入引导 <small>本地演示</small></header>
        <small>选择样例填入对话框，可编辑后再发送。</small>
        <select v-model="deviceTemplate" aria-label="设备样例"><option v-for="(_,id) in NAMEPLATES" :key="id">{{ id }}</option></select>
        <button class="choice" @click="fill('接入设备\n'+NAMEPLATES[deviceTemplate])">填入设备铭牌<Icon name="arrowRight"/></button>
        <button class="choice" @click="fill('接入设备\n'+TECH_DOCS[deviceTemplate])">填入技术文档<Icon name="arrowRight"/></button>
      </template>
    </div>
    </Teleport>
  </div>
</template>

<style scoped>
.model b {font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.picker .choice:disabled {opacity:.65;cursor:default}
[role=alert] {color:#b21c40;font-size:12px}
.composer {
  padding:19px 17px 15px; border:1.5px solid transparent; border-radius:23px;
  background:linear-gradient(white,white) padding-box,linear-gradient(118deg,#bdc9ff,#cbc1ff 60%,#b3c9ff) border-box;
  box-shadow:0 12px 36px #4f60d312,0 3px 9px #4359ce09; transition:box-shadow .2s
}
.composer:focus-within {
  box-shadow:0 12px 36px #505acf1c,0 0 0 3px #817bff10;
  background:linear-gradient(white,white) padding-box,linear-gradient(110deg,#7a9cff,#9b85ff) border-box
}
#draft {display:block; margin:0; padding:0 5px; width:100%; height:clamp(88px,12vh,145px); resize:none; font-size:16px; line-height:1.7; outline:none}
#draft::placeholder {color:#909cb2}
#draft.preview {color:#6464c8}
.tools,.context,.context span,button,.choice,header {display:flex; align-items:center}
.tools {gap:7px; color:#53617a; margin-top:8px}
.tools button {gap:6px; justify-content:center; border-radius:9px; height:34px; font-weight:500}
.add {border:1px solid #dfe3ef; width:34px; border-radius:50%!important}
.tool {padding:0 9px}
button:hover:not(:disabled),button.selected,.choice[aria-pressed=true] {color:var(--accent); background:var(--wash)}
.tool.model {margin-left:auto; margin-right:clamp(6px,1.5cqw,16px); min-width:0; color:#303e57}
.tools .model[aria-expanded=true] {color:var(--accent); background:var(--wash)}
.model svg:first-child {color:#5967e9}
.voice button {color:#98a2b5; width:32px; pointer-events:none}
.voice {cursor:not-allowed}
.tools button.send {color:white; width:39px; height:39px; border-radius:50%; background:linear-gradient(125deg,#5176fb,#6950ef)}
.send:not(:disabled):hover {filter:brightness(1.1)}
.tools .send:disabled {background:#b3bff7}
.send svg {stroke-width:2.3}
.tools .send.stop span {display:block; width:13px; height:13px; border-radius:3px; background:white}
.context {gap:7px; flex-wrap:wrap; margin-bottom:11px; max-height:112px; overflow:auto}
.context span {gap:6px; color:var(--accent); font-size:13px; padding:5px 8px; border-radius:8px; background:var(--wash); max-width:100%}
.context button {gap:5px}
.context .agent-docs {font-size:12px;cursor:help}
.context .filename {background:#f2f5fa; color:#52617e}
.context .agent b {overflow:hidden; white-space:nowrap; text-overflow:ellipsis; font-weight:500}
.filename b,.reference b {overflow:hidden; white-space:nowrap; text-overflow:ellipsis; max-width:210px; font-weight:500}
.add[aria-expanded=true] {background:var(--wash); color:var(--accent); border-color:#c6cbff}
.picker.sources {width:184px; padding:6px; border-radius:13px; color:#202531}
.sources button {width:100%; gap:11px; padding:10px 12px; border-radius:8px; font-size:15px}
.picker {position:fixed; z-index:20; overflow:auto; width:min(300px,calc(100vw - 20px)); border:1px solid var(--line); border-radius:16px; background:white; padding:10px; box-shadow:0 10px 40px #14275520; text-align:left}
.picker header {font-weight:600; padding:6px 2px 10px; gap:6px}
.picker header>:last-child {margin-left:auto}
.picker header button {padding:3px 6px; border-radius:6px}
.picker small {display:block; color:var(--muted); font-weight:400; font-size:12px; margin-top:2px}
.picker>small,.picker section>small {padding:5px 8px}
.picker input,.picker select {width:calc(100% - 8px); background:#f5f7fb; padding:7px 9px; border-radius:8px; margin:2px 4px 8px; font-size:13px}
.picker .choice {gap:10px; justify-content:space-between; width:100%; text-align:left; padding:9px 10px; border-radius:9px}
.choice span {flex:1; overflow-wrap:anywhere}
.picker.model-picker {padding:6px; border-radius:12px; font-size:13px; container-type:inline-size}
.model-picker header {padding:4px 7px 7px; font-size:12px; color:var(--muted); font-weight:500}
.model-picker .choice {padding:8px 7px; gap:4px; font-weight:500}
@container (max-width:145px) {
  .model-picker .choice {font-size:12px; padding-inline:4px}
}
@container (max-width:118px) {
  .model-picker .choice {font-size:11px; padding-inline:1px; gap:1px}
  .model-picker .choice svg {width:12px}
}
.picker .fault {color:var(--danger)}
.choice svg {color:var(--accent)}
.device-links {display:flex; justify-content:space-between; border-top:1px solid var(--line); margin-top:5px; padding-top:6px}
.device-links button {padding:7px 6px; gap:3px; border-radius:7px; font-size:13px; color:var(--accent)}
@media(max-width:760px){
  .tool span {display:none}.tool {padding:0 5px}.tools {gap:4px}.tool.model {font-size:13px}
}
@media(max-width:540px){
  .composer {padding:14px 10px 11px; border-radius:18px}
  #draft {font-size:15px; height:100px}
  .tools {gap:2px}.tools .model {padding:0 2px; gap:3px; font-size:12px}.model svg:first-child {display:none}
  .tools button.send {width:33px; height:33px}.add,.voice button {width:27px}.tools .add {height:27px}
}
.composer.compact { padding:12px 9px 9px; border-radius:15px; color:#18243e }
.compact #draft { font-size:14px; padding-inline:3px; line-height:1.6 }
.compact .tools { gap:3px }
.compact .tools button { padding:0; height:29px; width:28px }
.compact .tool span,.compact .model svg:first-child,.compact .voice { display:none }
.compact .tools .model { flex:1; min-width:0; width:auto; gap:4px; font-size:12px; justify-content:flex-end; padding-inline:6px; margin-right:8px; white-space:nowrap }
.compact .tools .send { width:32px; height:32px }
.compact .tools .add { height:28px }
.compact .context span { font-size:12px }
@container (max-width:675px) {
  .tool span {display:none}
  .tools {gap:3px}
  .tools .tool {padding:0 4px}
  .voice {display:none}
}
@container (max-width:350px) {
  .tools .tool {padding:0 2px}
  .tools {gap:2px}
  .tools .tool.model {font-size:11px;gap:1px;margin-right:4px}
  .tools .model svg:first-child {display:none}
}
@container (max-width:280px) {
  .compact .tools { gap:1px }
  .compact .tools .model { font-size:11px }
}
</style>
