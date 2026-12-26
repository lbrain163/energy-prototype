<script setup>
import Icon from './Icon.vue'
import { desk, openDesk, templateFor } from './workbench'

defineProps({energy:Object})
const emit = defineEmits(['select'])
function open(view) {
  openDesk(view)
  emit('select')
}
</script>

<template>
  <nav class="desk-menu" aria-label="工作台导航">
    <button :aria-current="desk.view==='gallery' || desk.view.startsWith('preview-')" @click="open('gallery')"><Icon name="work"/>模板中心</button>
    <button :aria-current="desk.view==='mine'" @click="open('mine')"><Icon name="folder"/>我的工作台<small>{{ desk.boards.length }}</small></button>
    <h3>快捷访问</h3>
    <button v-for="item in desk.boards" :key="item.id" :title="item.name" :aria-current="desk.view===item.id" @click="open(item.id)">
      <Icon :name="templateFor(item.kind).icon" :size="17"/>
      <span>{{ item.name }}</span>
    </button>
    <p v-if="!desk.boards.length">创建工作台后，可在这里快速打开。</p>
  </nav>
</template>

<style scoped>
.desk-menu { padding-top:3px }
button { display:flex; align-items:center; gap:10px; min-height:42px; width:100%; border-radius:9px; text-align:left; color:#485774; padding:8px 11px; margin-bottom:4px }
button:hover { background:#eef0f7 }
button[aria-current=true] { background:#eaedff; color:var(--accent); font-weight:600 }
small { margin-left:auto; background:#e6eaf7; font-size:12px; padding-inline:6px; border-radius:5px }
span { overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
h3,p { color:var(--muted); font-size:12px; font-weight:400; margin:0; padding:4px 10px }
h3 { border-top:1px solid var(--line); margin:16px 0 6px; padding-top:18px }
</style>
