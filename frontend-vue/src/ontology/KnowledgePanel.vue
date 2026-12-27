<script setup>
import Icon from './Icon.vue'
import { knowledge, categories } from './librarySource.js'
import {integrated} from './openPlatform.js'

const props = defineProps({view:Object})
const emit = defineEmits(['select'])
function choose(tab, category = '') {
  Object.assign(props.view, { tab, category, documentId:'' })
  emit('select')
}
</script>

<template>
  <nav aria-label="知识库目录">
    <button :aria-current="view.tab==='overview' && !view.category" @click="choose('overview')">
      <Icon name="chart"/>数据看板
    </button>
    <button :aria-current="view.tab==='files' && !view.category" @click="choose('files')">
      <Icon name="folder"/>全部文件<small>{{ knowledge.docs.length }}</small>
    </button>
    <button :aria-current="view.tab==='uploads'" @click="choose('uploads')">
      <Icon name="upload"/>我的上传<small>{{ knowledge.docs.filter(d=>d.uploaded).length }}</small>
    </button>
    <h3>{{ integrated?'知识空间':'本体分类' }}</h3>
    <button v-for="item in categories" :key="item.id" :aria-current="view.category===item.id"
      :title="item.description" @click="choose('overview', item.id)">
      <Icon :name="item.icon" :size="17"/>{{ item.name }}
      <small>{{ knowledge.docs.filter(d=>d.category===item.id).length }}</small>
    </button>
    <p><Icon name="network" :size="16"/>本体平台 · {{ integrated?'集成问答':'模拟关联' }}</p>
  </nav>
</template>

<style scoped>
nav { padding-top:4px }
button,p { display:flex; align-items:center; gap:10px; padding:11px 12px; color:#49566e }
button { width:100%; border-radius:9px; text-align:left; margin-bottom:4px }
button:hover { background:#eef0f7 }
button[aria-current=true] { color:var(--accent); background:var(--wash); font-weight:600 }
small { font-size:12px; margin-left:auto }
h3,p { color:var(--muted); font-weight:500; font-size:12px; margin:16px 0 6px; padding:17px 12px 4px; border-top:1px solid var(--line) }
</style>
