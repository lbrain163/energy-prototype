<script setup>
import {integrated} from './openPlatform.js'
import { personalAgents } from './personalAgents.js'
import Icon from './Icon.vue'
import { preferences } from './preferences.js'

const emit = defineEmits(['select'])
const items = [
  { id:'mode', name:'问答模式', icon:'chat' },
  { id:'agents', name:'智能体', icon:'bot' },
  { id:'memory', name:'会话记忆', icon:'network', list:'memories' },
  { id:'prompts', name:'提示词库', icon:'book', list:'prompts' }
]
function choose(id) {
  preferences.section = id
  emit('select',id)
}
</script>

<template>
  <nav class="preferences-nav" aria-label="个人设置导航">
    <button v-for="item in items" :key="item.id" :aria-label="item.name"
      :aria-current="preferences.section === item.id ? 'page' : undefined" @click="choose(item.id)">
      <Icon :name="item.icon" :size="18"/>{{ item.name }}
      <span>{{ item.id === 'agents' ? personalAgents.length : item.list ? preferences[item.list].length : integrated ? '集成' : '模拟' }}</span>
    </button>
    <p><Icon name="user" :size="15"/>演示用户 · 仅本机保存</p>
  </nav>
</template>

<style scoped>
.preferences-nav { padding-top:4px }
button,p { display:flex; align-items:center; gap:10px; padding:11px 12px; color:#49566e }
button { width:100%; margin-bottom:5px; border-radius:9px; text-align:left }
button:hover { background:#f0f2f9 }
button[aria-current] { color:var(--accent); background:var(--wash); font-weight:600 }
span { margin-left:auto; font-size:12px }
p { border-top:1px solid var(--line); margin-top:18px; font-size:12px; padding-top:17px; color:var(--muted) }
</style>
