<script setup>
import { ref, computed } from 'vue'
import Icon from './Icon.vue'
import { categories, removeDocument, uploadDocument, downloadDocument } from './librarySource.js'
import {integrated} from './openPlatform.js'

const emit = defineEmits(['ask','uploaded','removed'])
const dialog = ref(null)
const doc = ref(null)
const category = ref('')
const selected = computed(()=>categories.value.find(item=>item.id===category.value))
const files = ref([])
const busy = ref(false)
const confirming = ref(false)
const errors = ref([])
const chooser = ref(null)
function bytes(size) {
  return size<1024 ? size+' B' : size<1048576 ? (size/1024).toFixed(1)+' KB' : (size/1048576).toFixed(1)+' MB'
}
function show(item,id) {
  doc.value = item
  confirming.value = false
  files.value = []
  errors.value = []
  category.value = item?.category || id || categories.value[0]?.id
  if (chooser.value) chooser.value.value = ''
  dialog.value.showModal()
}
function select(list) {
  if (busy.value) return
  files.value = Array.from(list)
  errors.value = []
}
async function submit() {
  if (busy.value) return
  busy.value = true
  errors.value = []
  const failed = []
  let count = 0
  for (const file of files.value) {
    try { await uploadDocument(file,category.value); count++ }
    catch(e) { errors.value.push(file.name + ' · ' + e.message); failed.push(file) }
  }
  files.value = failed
  busy.value = false
  if (count) emit('uploaded',count,category.value)
  if (!failed.length) dialog.value.close()
}
async function remove() {
  busy.value = true
  try {
    await removeDocument(doc.value.id)
    dialog.value.close()
    emit('removed',doc.value)
  } catch(e) { errors.value=[e.message] }
  finally { busy.value=false }
}
async function download() {
  try { await downloadDocument(doc.value) } catch(e) { errors.value=[e.message] }
}
defineExpose({show})
</script>

<template>
  <dialog ref="dialog" aria-labelledby="kb-title" @click.self="!busy && dialog.close()" @cancel="busy && $event.preventDefault()">
    <div class="body">
      <header>
        <h2 id="kb-title">{{ doc ? (confirming ? '移除文件' : '文件详情') : '上传知识文件' }}</h2>
        <button :disabled="busy" aria-label="关闭窗口" @click="dialog.close()"><Icon name="close"/></button>
      </header>
      <template v-if="doc">
        <h3>{{ doc.filename }}</h3>
        <p v-if="confirming && integrated">确认从平台移除自己上传的这份文件？</p>
        <p v-else-if="confirming">确认从当前浏览器的知识库中移除这份文件？已发送的会话仍保留历史回答。</p>
        <template v-else>
          <p>{{ selected?.name }} · {{ selected?.entity }} · {{ doc.size ? bytes(doc.size) : '无原件' }} · {{ doc.updated }}</p>
          <pre v-if="doc.searchable || (integrated && doc.text)">{{ doc.text.slice(0,12000) }}{{ doc.text.length>12000 ? '\n… 更多内容请下载原件' : '' }}</pre>
          <p v-else-if="integrated">暂无可检索内容。</p>
          <p v-else>仅保存原件，暂不支持此格式的全文检索和问答。</p>
          <p v-if="doc.sample">{{ doc.uploaded ? '上传示例' : '示例资料' }}，可下载或用于问答，未上传到平台。</p>
          <p v-else-if="integrated && doc.uploaded">私人附件已保存，未进入公共检索。</p>
          <p v-if="doc.truncated">问答仅检索文件开头的 1 MiB 文本。</p>
        </template>
      </template>
      <template v-else>
        <label>本体分类
          <select v-model="category" aria-label="上传至本体分类" :disabled="busy">
            <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }} · {{ c.entity }}</option>
          </select>
        </label>
        <input hidden ref="chooser" type="file" multiple @change="select($event.target.files);$event.target.value=''">
        <button class="dropzone" :disabled="busy" @click="chooser.click()" @dragover.prevent @drop.prevent="select($event.dataTransfer.files)">
          <Icon name="upload" :size="27"/>{{ files.length ? '重新选择文件' : '点击选择或拖入文件' }}
          <small>{{ integrated ? '上传到本体平台，仅当前浏览器可以管理' : '可一次添加多份附件，仅保存在此浏览器' }}</small>
        </button>
        <ul v-if="files.length">
          <li v-for="(file,i) in files" :key="i">
            <span>{{ file.name }}</span>{{ bytes(file.size) }}
            <button :disabled="busy" :aria-label="'取消上传 '+file.name" @click="files.splice(i,1)"><Icon name="close" :size="15"/></button>
          </li>
        </ul>
        <p v-if="integrated">支持 TXT、MD、CSV、PDF、DOCX、XLSX、PPTX，每份不超过 5 MB。私人上传仅供保存和下载，未经审核不会用于问答。</p>
        <p v-else>TXT、Markdown、CSV、JSON 等文本支持本地问答，最多检索前 1 MiB。其他格式保留原件，支持下载。</p>
      </template>
      <p v-for="(error,i) in errors" :key="i" role="alert">{{ error }}</p>
      <footer>
        <template v-if="doc && !confirming">
          <button v-if="doc.uploaded && !doc.sample && doc.canDelete!==false" class="remove" @click="confirming=true">移除文件</button>
          <button v-if="!integrated || doc.hasOriginal" @click="download"><Icon name="download" :size="16"/>下载原件</button>
          <button v-if="doc.searchable" class="primary" @click="dialog.close();emit('ask',doc)">文件问答</button>
        </template>
        <template v-else>
          <button :disabled="busy" @click="confirming ? confirming=false : dialog.close()">取消</button>
          <button v-if="confirming" class="danger" :disabled="busy" @click="remove">确认移除</button>
          <button v-else class="primary" :disabled="busy || !files.length" @click="submit">{{ busy ? '保存中…' : '确认上传' }}</button>
        </template>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
dialog { width:min(530px,94vw); max-height:90dvh; border-radius:16px; padding:0; border:0; background:white; margin:auto; color:var(--ink); box-shadow:0 24px 80px #18243e20 }
dialog::backdrop { background:#18243e55 }
.body { padding:22px; font-size:14px; overflow-wrap:anywhere }
header,footer,button,li { display:flex; gap:8px; align-items:center }
header { justify-content:space-between; margin-bottom:18px }
h2,h3 { font-size:18px; margin:0; font-weight:600 }
h3 { font-size:16px }
p,small { font-size:12px; color:#677891; line-height:1.7; margin:10px 0 0 }
pre { white-space:pre-wrap; font-size:14px; font-family:inherit; line-height:1.85; max-height:46vh; overflow:auto; background:#f6f8fc; border-radius:10px; padding:15px; color:#445575 }
select { margin:7px 0 15px; width:100%; border:1px solid #dce2ed; border-radius:8px; padding:9px }
button { justify-content:center; border-radius:8px; color:#465775; padding:5px }
button:hover { color:var(--accent); background:var(--wash) }
button:disabled { opacity:.52 }
.dropzone { border:1px dashed #b7bee9; background:#f7f8ff; padding:25px 12px; width:100%; flex-direction:column; color:var(--accent) }
.dropzone small { margin:0 }
ul { margin:10px 0; padding:0; max-height:18vh; overflow:auto }
li { font-size:12px; color:var(--muted); padding:4px 0 }
li span { color:var(--ink); flex:1; min-width:0 }
footer { margin-top:24px; justify-content:flex-end; flex-wrap:wrap }
footer button { padding:7px 12px; border:1px solid var(--line); font-size:13px }
footer .remove { margin-right:auto; padding-inline:0; border:0 }
.remove,[role=alert] { color:var(--danger) }
.primary,.danger { color:white; border:0; background:var(--accent) }
.danger { background:var(--danger) }
.primary:hover,.danger:hover { color:white; background:#4546c6 }
.danger:hover { background:#af1c2c }
</style>
