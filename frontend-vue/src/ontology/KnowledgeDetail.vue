<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Chat from './Chat.vue'
import KnowledgeInsights from './KnowledgeInsights.vue'
import KnowledgeFiles from './KnowledgeFiles.vue'
import KnowledgeDialog from './KnowledgeDialog.vue'
import { knowledge, categories, downloadDocument } from './librarySource.js'
import {integrated,platform,connect} from './openPlatform.js'

const props = defineProps({view:Object, energy:Object, getSession:Function})
const view = props.view
const category = computed(()=>categories.value.find(item=>item.id===view.category))
const title = computed(()=>category.value?.name || (view.tab==='uploads' ? '我的上传' : '本体知识库'))
const overview = computed(()=>view.tab==='overview')
const ownFile = doc=>doc.uploaded && !doc.sample ? 1 : 0
const docs = computed(()=>knowledge.value.docs.filter(doc=>
  (!view.category || doc.category===view.category) && (view.tab!=='uploads' || doc.uploaded))
  .sort((a,b)=>ownFile(b)-ownFile(a) || (b.created||0)-(a.created||0) || b.updated.localeCompare(a.updated)))
const sampleCount = computed(()=>docs.value.filter(doc=>doc.sample).length)
const drawer = ref(false)
const chat = ref(null)
const main = ref(null)
const modal = ref(null)
const notice = ref('')
const bound = ref(null)
const scopeId = computed(()=> bound.value ? 'doc-'+bound.value.id : (view.category || (view.tab==='uploads'?'uploads':'all')))
const scope = computed(()=>{
  const list = bound.value ? [bound.value] : docs.value
  const indexed = list.filter(d=>d.searchable)
  const prompts = bound.value ? ['概括这份资料的主要内容'] :
    [...indexed].sort((a,b)=>b.refs-a.refs).slice(0,3).map(doc=>'查看' + doc.name)
  return {
    name:bound.value?.name || title.value,
    category:bound.value?.category || view.category,
    scope:bound.value ? '单份文件' : indexed.length+' 份可检索',
    docs:list, prompts,bound:bound.value
  }
})
function ask(doc=null) {
  bound.value=doc
  drawer.value=true
  nextTick(()=>chat.value?.focus())
}
async function download(doc) {
  notice.value=''
  try { await downloadDocument(doc) }
  catch(e) { notice.value=e.message }
}
function uploaded(count, id) {
  view.tab='files'
  view.category=id
  main.value.scrollTop=0
  nextTick(()=>notice.value=(integrated.value?'已上传至平台 ':'已在本机保存 ')+count+' 份文件，可在「我的上传」中查看。')
}
function removed(doc) {
  if (doc.id===bound.value?.id) { drawer.value=false; bound.value=null }
  notice.value='已移除 '+doc.name
}
watch(()=>[view.category,view.tab],()=>{
  drawer.value=false
  bound.value=null
  notice.value=''
  main.value.scrollTop=0
})
watch(()=>view.documentId, async id=>{
  if (!id) return
  await nextTick()
  const doc = knowledge.value.docs.find(item=>item.id===id)
  if (doc) modal.value?.show(doc)
  view.documentId=''
}, {immediate:true})
</script>

<template>
  <div class="library-layout">
    <div class="library-main" ref="main">
      <div class="content">
        <header class="library-head">
          <div>
            <h1>{{ title }} <small>本体平台 · {{ integrated?'集成':'模拟' }}</small></h1>
            <p v-if="view.tab==='uploads' && sampleCount">含 {{ sampleCount }} 份上传示例，可预览、下载或提问。自己上传的文件优先显示。</p>
            <p v-else-if="integrated && sampleCount">含 {{ sampleCount }} 份示例资料，引用与问答次数包含示例历史和本次访问记录。</p>
            <p v-else-if="integrated">引用与问答次数仅统计本次访问。</p>
            <p v-else-if="category">关联本体 · {{ category.entity }}　{{ category.description }}</p>
            <p v-else-if="view.tab==='uploads'">文件仅保存在当前浏览器中，可在对话中引用文本资料。</p>
          </div>
          <div class="tools">
            <button v-if="integrated" :disabled="platform.busy" @click="connect">{{ platform.busy?'同步中…':'刷新' }}</button>
            <button :disabled="integrated && (!categories.length || platform.busy)" @click="modal.show(null,view.category)"><Icon name="upload" :size="16"/>上传文件</button>
            <button class="primary" :disabled="integrated && !docs.some(d=>d.searchable)" @click="ask()"><Icon name="chat" :size="17"/>知识问答</button>
          </div>
        </header>
        <div v-if="knowledge.error || knowledge.libraryError" role="alert">{{ knowledge.error || knowledge.libraryError }}</div>
        <div v-if="notice" role="status">{{ notice }}<button aria-label="关闭提示" @click="notice=''"><Icon name="close" :size="16"/></button></div>
        <KnowledgeInsights v-if="overview && (!integrated || categories.length)" :docs="docs" :category="view.category" @preview="modal.show($event)"/>
        <button v-if="view.tab==='files'" class="back" @click="view.tab='overview'"><Icon name="chart" :size="16"/>返回数据看板</button>
        <KnowledgeFiles :key="view.tab+view.category+docs.length" :docs="docs" :overview="overview" :space-id="view.category"
          @all="view.tab='files'" @ask="ask" @download="download" @preview="modal.show($event)"/>
      </div>
    </div>
    <template v-if="drawer">
      <div class="shade" @click="drawer=false"></div>
      <aside class="library-chat" aria-label="知识问答" @keydown.esc="drawer=false">
        <header><Icon name="knowledge" :size="19"/>知识问答
          <button v-if="bound" class="unbound" @click="ask()">取消文件限定</button>
          <button aria-label="关闭知识问答" @click="drawer=false"><Icon name="close" :size="20"/></button>
        </header>
        <Chat ref="chat" :key="scopeId" :library="scope" :energy="energy" :session="getSession(scopeId)"/>
      </aside>
    </template>
    <KnowledgeDialog ref="modal" @ask="ask" @uploaded="uploaded" @removed="removed"/>
  </div>
</template>

<style scoped>
.library-layout { display:grid; grid-template-columns:minmax(0,1fr) auto; grid-template-rows:minmax(0,1fr); height:100%; position:relative; container:kb / inline-size; font-variant-numeric:tabular-nums }
.library-main { min-width:0; overflow:auto; container:library / inline-size; padding:20px clamp(14px,1.8vw,30px) 26px }
.content { margin:auto; max-width:1380px; display:grid; gap:15px; grid-template-columns:minmax(0,1fr) }
header,h1,button,.tools,[role=status] { display:flex; align-items:center; gap:9px }
.library-head { justify-content:space-between; flex-wrap:wrap; gap:12px }
h1 { font-size:22px; margin:0; font-weight:650 }
h1 small { font-weight:400; font-size:12px; color:#697791; padding:3px 8px; background:#ebeff7; border-radius:6px }
p { font-size:13px; margin:5px 0 0; color:var(--muted) }
button { font-size:13px; color:#455879; gap:6px; border-radius:8px; font-weight:500; justify-content:center }
.tools button { border:1px solid #dce2ed; height:36px; padding:0 14px; background:white }
button:hover,.tools button:hover { color:var(--accent); background:var(--wash) }
.tools .primary { background:var(--accent); color:white; border-color:var(--accent) }
.tools .primary:hover { background:#4445cb; color:white }
.back { justify-self:start; color:var(--accent) }
[role=status],[role=alert] { background:#e5f7f3; color:#097461; border-radius:9px; padding:8px 11px; font-size:13px; overflow-wrap:anywhere; justify-content:space-between }
[role=alert] { color:#983243; background:#fff2f3 }
.library-chat { width:clamp(360px,27vw,420px); min-height:0; display:flex; flex-direction:column; background:#f7f9ff; border-left:1px solid var(--line) }
.library-chat header { padding:13px 14px; font-size:16px; font-weight:600; border-bottom:1px solid var(--line); background:white }
.library-chat header > svg { color:var(--accent) }
.library-chat button:first-of-type { margin-left:auto }
.library-chat .unbound { color:var(--accent); font-size:12px }
.library-chat :deep(.chat-screen) { min-height:0; flex:1 }
.shade { display:none }
@container kb (max-width:1000px) {
  .library-chat,.shade { position:absolute; inset:0 0 0 auto; z-index:4 }
  .library-chat { width:min(405px,100%); box-shadow:-10px 0 25px #1c2c5514 }
  .shade { display:block; left:0; background:#19244345 }
}
@container library (max-width:580px) {
  .content { gap:11px }
  h1 { font-size:19px }
  .tools { width:100% }
  .tools button { flex:1; padding:0 8px }
}
</style>
