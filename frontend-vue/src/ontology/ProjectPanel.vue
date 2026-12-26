<script setup>
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { projectList } from './projects.js'

const props = defineProps({ current:String })
const emit = defineEmits(['select'])
const query = ref('')
const found = computed(() => projectList.filter(p =>
  [p.name,p.type,p.description].join(' ').includes(query.value.trim().replace('五莲县人民医院','五莲县医院'))))
watch(() => props.current, id => {
  if (!found.value.some(item => item.id === id)) query.value = ''
})
</script>

<template>
  <nav class="project-panel" aria-label="选择项目">
    <label><Icon name="search" :size="16"/>
      <input v-model="query" aria-label="搜索项目" placeholder="搜索项目名称或类型"
        @keydown.esc="query=''" @keydown.enter="!$event.isComposing && found.length && emit('select', found[0])">
      <button v-if="query" aria-label="清空项目搜索" @click="query=''"><Icon name="close" :size="15"/></button>
    </label>
    <h3>{{ query ? '搜索结果' : '全部项目' }} <span>{{ found.length }}</span></h3>
    <button v-for="p in found" :key="p.id" :data-project="p.id" :aria-current="current === p.id ? 'true' : undefined"
      class="project" @click="emit('select',p)">
      <span class="symbol"><Icon :name="p.icon || p.id" :size="19"/></span>
      <span class="item"><strong>{{ p.name }}</strong><small>{{ p.type }}<i></i>{{ p.total }} 台设备</small></span>
    </button>
    <p v-if="!found.length">没有匹配的项目</p>
  </nav>
</template>

<style scoped>
.project-panel { padding:4px 0 }
label { display:flex; align-items:center; gap:7px; padding:0 10px; height:35px; background:white; border:1px solid #e1e6f1; border-radius:8px; color:var(--muted); font-size:13px }
label:focus-within { border-color:#9eacff }
label input { width:100%; min-width:0; color:var(--ink); outline:none }
label input::placeholder {color:var(--muted)}
h3 { display:flex; gap:6px; align-items:center; margin:19px 7px 9px; font-weight:500; font-size:12px; color:#667593 }
h3 span { font-size:11px; padding-inline:5px; border-radius:5px; background:#e9edf6 }
.project { width:100%; margin-bottom:5px; display:flex; align-items:flex-start; gap:9px; padding:13px 8px; text-align:left; border-radius:10px }
.project:hover { background:#f0f2f9 }
.symbol { flex:none; display:grid; width:32px; height:32px; margin-top:2px; place-items:center; border:1px solid var(--line); border-radius:9px; background:white; color:#2189ab }
[data-project=office] .symbol { color:#4a71dc }
[data-project=grid] .symbol { color:#019778 }
[data-project=wuhan] .symbol { color:#bb691e }
[aria-current] { color:var(--accent); background:#eaedff }
[aria-current] .symbol { color:var(--accent); border-color:#dce1ff }
.item strong { display:block; line-height:1.45; font-size:13px; font-weight:550; text-wrap:balance }
small { display:flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:12px; color:#707e99; margin-top:5px }
i { width:3px; height:3px; background:#98a5bd; border-radius:50% }
p { font-size:13px; text-align:center; color:var(--muted) }
</style>
