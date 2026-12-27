<script setup>
import { ref, computed, watch } from 'vue'
import Icon from './Icon.vue'
import { categories } from './librarySource.js'
import {integrated,searchKnowledge} from './openPlatform.js'

const props = defineProps({ docs:Array, overview:Boolean,spaceId:String })
const emit = defineEmits(['preview','download','ask','all'])
const query = ref('')
const page = ref(1)
const size = computed(()=>props.overview ? 5 : 10)
const hits=ref(null)
const problem=ref('')
const pending=ref(false)
watch(query,(value,_,onCleanup)=>{
  if (!integrated.value) return
  const q=value.trim()
  hits.value=null
  problem.value=''
  pending.value=!!q
  if (!q) return
  let stale=false
  const timer=setTimeout(async()=>{
    try {
      const result=await searchKnowledge(q,props.spaceId)
      if (!stale) hits.value=new Map(result.map(doc=>[doc.id,doc]))
    } catch(e) {
      if (!stale) problem.value=e.message
    } finally {
      if (!stale) pending.value=false
    }
  },300)
  onCleanup(()=>{ stale=true; clearTimeout(timer) })
})
const filtered = computed(()=>{
  const key = query.value.toLowerCase().trim()
  return props.docs.filter(d=>!key || hits.value?.has(d.id) ||
    [d.name,d.text,category(d)?.name,category(d)?.entity].join(' ').toLowerCase().includes(key))
    .map(d=>hits.value?.has(d.id) ? {...d,text:hits.value.get(d.id).text} : d)
})
const count = computed(()=>Math.max(1,Math.ceil(filtered.value.length/size.value)))
const rows = computed(()=>filtered.value.slice((page.value-1)*size.value,page.value*size.value))
const category = doc=>categories.value.find(c=>c.id===doc.category)
watch(query,()=>page.value=1)
watch(count,()=>page.value=Math.min(page.value,count.value))
</script>

<template>
  <section class="files">
    <header>
      <h2>{{ overview ? '最近更新' : '知识文件' }} <small>{{ filtered.length }}</small></h2>
      <label><Icon name="search" :size="16"/>
        <input type="search" v-model="query" :maxlength="integrated?128:undefined" aria-label="检索知识文件" placeholder="搜索文件、内容或本体">
      </label>
      <button class="link" v-if="overview" @click="emit('all')">全部文件<Icon name="chevronRight" :size="14"/></button>
    </header>
    <div class="row columns"><span>文件名称</span><span>{{ integrated?'知识空间':'本体分类' }}</span><span>引用次数</span><span>更新日期</span><span>操作</span></div>
    <div v-for="doc in rows" :key="doc.id" class="row file" :data-doc="doc.id" :data-sample="doc.sample">
      <button class="name" :title="doc.filename" @click="emit('preview',doc)">
        <span class="symbol" :class="{local:doc.uploaded}"><Icon :name="doc.uploaded ? 'file':'book'" :size="17"/></span>
        <span>{{ doc.name }}
          <small v-if="doc.sample">{{ doc.uploaded ? '上传示例' : '示例资料' }} · {{ category(doc)?.entity }}</small>
          <small v-else>{{ doc.status || (doc.searchable ? category(doc)?.entity : '仅附件 · 暂不可检索') }}</small>
        </span>
      </button>
      <span class="category">{{ category(doc)?.name }}</span>
      <span class="ref-count">{{ doc.refs }}</span>
      <time>{{ doc.updated }}</time>
      <div class="actions">
        <button v-if="doc.searchable" @click="emit('ask',doc)" :aria-label="'询问 '+doc.name" title="基于此文件提问"><Icon name="chat" :size="17"/>提问</button>
        <button v-if="!integrated || doc.hasOriginal" @click="emit('download',doc)" :aria-label="'下载 '+doc.name" title="下载文件"><Icon name="download" :size="17"/></button>
      </div>
    </div>
    <p v-if="pending">正在检索平台资料…</p>
    <p v-else-if="problem" role="alert">{{ problem }}</p>
    <p v-else-if="!rows.length">{{ query ? '没有匹配的知识文件' : '暂无文件，可以从右上角上传。' }}</p>
    <footer v-if="count>1 && (!overview || query)">
      <button aria-label="上一页" :disabled="page===1" @click="page--"><Icon name="chevronRight" :size="16"/></button>
      {{page}} / {{count}}
      <button aria-label="下一页" :disabled="page===count" @click="page++"><Icon name="chevronRight" :size="16"/></button>
    </footer>
  </section>
</template>

<style scoped>
.files { background:white; border:1px solid var(--line); border-radius:14px; padding:0 18px 5px; min-width:0 }
h2 { font-size:16px; font-weight:600; margin:0 auto 0 0 }
h2 small { font-size:12px; color:#65718a; background:#f0f2f8; border-radius:5px; font-weight:500; padding:2px 6px }
header,button,label,.actions,footer { display:flex; align-items:center; gap:7px }
header { gap:14px; padding:14px 0 }
label { color:var(--muted); border:1px solid var(--line); width:min(255px,45%); padding:6px 9px; border-radius:8px; font-size:13px }
label:focus-within { border-color:#9a9dff }
label input { min-width:0; flex:1; outline:none; color:var(--ink) }
input::placeholder { color:#8792a7 }
button { text-align:left }
.link,.actions button { gap:4px; color:var(--accent); font-size:13px }
.link:hover,.actions button:hover,.name:hover { color:#3835bd }
.row { display:grid; grid-template-columns:minmax(0,1fr) 17% 13% minmax(95px,17%) 97px; align-items:center; padding:9px 10px; gap:7px; font-size:13px; color:#455470 }
.row+.row { border-top:1px solid #eef1f7 }
.columns { background:#f7f9fc; color:#6a7791; font-size:12px; border-radius:8px 8px 0 0 }
.columns span:last-child { text-align:right; padding-right:4px }
.name { color:var(--ink); font-weight:550; min-width:0; gap:10px }
.name span:last-child { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.name small { display:block; color:#78869c; font-size:11px; font-weight:400; margin-top:2px }
.symbol { width:30px; height:33px; border-radius:7px; background:#edf3ff; color:#4c76da; flex:none; display:grid; place-items:center }
.symbol.local { background:#e0f7f2; color:#078873 }
.category { color:#525fa4; background:#f1f3ff; border-radius:5px; padding:3px 7px; width:fit-content; font-size:12px }
time { font-size:12px; color:#6d7c95 }
.actions { justify-content:flex-end; gap:6px }
.actions button { border-radius:6px; padding:6px 5px }
.actions button:hover,footer button:not(:disabled):hover { background:var(--wash) }
footer { justify-content:flex-end; padding:12px 0; color:#647393; font-size:12px }
footer button { border:1px solid var(--line); border-radius:6px; padding:4px }
footer button:first-child { transform:rotate(180deg) }
footer button:disabled { opacity:.4 }
p { text-align:center; padding:32px 0; color:var(--muted) }
@container library (max-width:720px) {
  .files { padding-inline:12px }
  .columns,.file time { display:none }
  .file { grid-template-columns:minmax(0,1fr) auto auto; gap:5px; padding-inline:0 }
  .name { grid-column:1/-1; padding:3px 0 }
  .ref-count { font-size:12px; color:var(--muted) }
  .ref-count::before { content:'引用 ' }
}
@container library (max-width:540px) {
  header { flex-wrap:wrap; gap:9px }
  label { order:1; width:100% }
}
</style>
