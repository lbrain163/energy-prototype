<script setup>
import {computed, nextTick, ref, watch} from 'vue'
import {integrated} from './openPlatform.js'
import Icon from './Icon.vue'
import {exampleGroups,sessionKeywords} from './sessionExamples.js'

const props = defineProps({sessions:Array,active:Object,query:String})
const emit = defineEmits(['select'])
const panel = ref(null)
const opened = ref(new Set(['projects']))
const term = computed(()=>props.query.trim().toLowerCase())
const matches = computed(()=>props.sessions.filter(s=>!term.value || sessionKeywords(s).toLowerCase().includes(term.value)))
const personal = computed(()=>matches.value.filter(s=>!s.example))
const count = computed(()=>matches.value.length-personal.value.length)
const groups = computed(()=>exampleGroups.map(({id,label,color})=>({
  id,label,color,list:matches.value.filter(s=>s.example && s.scenario.group===id)
})).filter(group=>group.list.length))
const allOpen = computed(()=>opened.value.size===exampleGroups.length)
async function toggle(id) {
  if (opened.value.has(id)) return opened.value.delete(id)
  opened.value.add(id)
  await nextTick()
  panel.value?.querySelector('[data-category="'+id+'"]')?.scrollIntoView({block:'nearest'})
}
function toggleAll() {
  opened.value = new Set(allOpen.value ? [] : exampleGroups.map(group=>group.id))
}
watch(()=>[props.active.id,props.active.example,term.value],async ()=>{
  if (term.value) return
  if (props.active.example) opened.value.add(props.active.scenario.group)
  await nextTick()
  panel.value?.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})
},{immediate:true})
</script>

<template>
  <div ref="panel" class="session-list">
    <section v-if="personal.length">
      <h3>{{ integrated?'工作会话与历史':'本次会话' }}</h3>
      <button v-for="s in personal" :key="s.id" :data-session="s.id" :title="s.name"
        :aria-current="active.id===s.id" @click="emit('select',s)">
        <Icon :name="s.messages.length ? 'chat' : 'edit'" :size="17"/><span>{{ s.name }}</span>
      </button>
    </section>
    <section v-if="count" class="examples">
      <h3>示例会话 <small>{{ count }}</small>
        <button v-if="!term" @click="toggleAll">{{ allOpen?'全部收起':'全部展开' }}</button>
      </h3>
      <div v-for="group in groups" :key="group.id" :data-category="group.id" :style="{'--color':group.color}">
        <button class="category" :aria-label="group.label+'示例会话'" :aria-expanded="!!term || opened.has(group.id)"
          :disabled="!!term" @click="toggle(group.id)">
          <i><Icon :name="group.id" :size="16"/></i>{{ group.label }}
          <small>{{ group.list.length }}</small>
          <Icon v-if="!term" :name="opened.has(group.id)?'chevronDown':'chevronRight'" :size="15"/>
        </button>
        <div v-if="term || opened.has(group.id)" class="items">
          <button v-for="s in group.list" :key="s.id" :data-session="s.id" :title="s.scenario.questions[0]"
            :aria-current="active.id===s.id" @click="emit('select',s)"><span>{{ s.name }}</span></button>
        </div>
      </div>
    </section>
    <p v-if="!matches.length">未找到匹配的会话</p>
  </div>
</template>

<style scoped>
h3,button { display:flex; align-items:center; gap:8px }
h3,small,p { font-size:12px; color:var(--muted); font-weight:500 }
h3 { margin:10px 9px 8px }
p { text-align:center }
section+section { border-top:1px solid var(--line); margin-top:16px; padding-top:5px }
h3 button { margin-left:auto; font-size:12px; color:#687895; padding:3px }
h3 button:hover { color:var(--accent) }
[data-session],.category { width:100%; min-height:40px; border-radius:8px; text-align:left; color:#49556d; padding:8px 10px; gap:9px; margin-bottom:2px }
[data-session]:hover,.category:not(:disabled):hover { color:var(--accent); background:#eef1fb }
[data-session][aria-current=true] { color:var(--accent); background:#eaebff; font-weight:600 }
[data-session] span { overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
[data-session]:not([aria-current=true]) svg { color:#7f8ca5 }
.category { color:#31405a; font-weight:550; padding:7px 8px; gap:8px }
.category:disabled { cursor:default }
.category i { display:grid; place-items:center; width:26px; height:26px; border-radius:8px; background:color-mix(in srgb,var(--color) 9%,white); color:var(--color) }
.category small { margin-left:auto }
.category>svg { color:var(--muted) }
.items { margin:0 0 6px 20px; padding-left:9px; border-left:1px solid #dbe2ef }
.items button { font-size:13px; min-height:35px; padding:7px 5px 7px 12px; position:relative }
.items button::before { content:''; width:5px; height:5px; border-radius:50%; background:#c6cfde; position:absolute; left:-12px }
.items button:is(:hover,[aria-current=true])::before { background:var(--accent) }
</style>
