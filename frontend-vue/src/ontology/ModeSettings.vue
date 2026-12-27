<script setup>
import {computed,ref} from 'vue'
import {integrated,setIntegrated,platform,connect} from './openPlatform.js'
import Icon from './Icon.vue'

const emit=defineEmits(['ask'])
const choices=[
  {id:false,icon:'chat',title:'模拟问答',detail:'使用本地示例、模拟数据和个人记忆，便于离线演示。'},
  {id:true,icon:'network',title:'集成问答',detail:'连接本体平台的业务智能体、知识库和会话历史。'}
]
const query=ref('')
const category=ref('')
const groups=computed(()=>[...new Set(platform.agents.map(a=>a.category).filter(Boolean))])
const agents=computed(()=>platform.agents.filter(a=>(!category.value || a.category===category.value) &&
  (a.name+' '+a.info).toLowerCase().includes(query.value.trim().toLowerCase())))
</script>

<template>
  <section class="mode-page">
    <header><h1>问答模式</h1><span>当前浏览器</span></header>
    <div class="choices">
      <button v-for="c in choices" :key="c.title" :aria-label="c.title" :aria-pressed="integrated===c.id" @click="setIntegrated(c.id)">
        <Icon :name="c.icon" :size="23"/><div><b>{{ c.title }}</b><p>{{ c.detail }}</p></div>
        <Icon v-if="integrated===c.id" name="check" :size="20"/>
      </button>
    </div>
    <p>切换模式会停止正在接收的回答。集成问答将问题、关联的业务示例和所选资料摘要发送至平台，历史与上传文件通过此浏览器的 Cookie 关联。清除 Cookie 后将无法找回。</p>
    <p v-if="platform.preferenceError" role="alert">{{ platform.preferenceError }}</p>
    <template v-if="integrated">
      <header>
        <h2>业务智能体</h2>
        <span v-if="platform.ready" class="ok">已连接 · {{ platform.agents.length }} 个可用</span>
        <button class="reload" :disabled="platform.busy" @click="connect">{{ platform.busy?'连接中…':'刷新' }}</button>
      </header>
      <p v-for="err in [platform.error,platform.historyError,platform.libraryError].filter(Boolean)" role="alert">{{ err }}</p>
      <template v-if="platform.ready">
        <p>{{ platform.spaces.length }} 个知识空间　{{ platform.docs.length }} 份文件　{{ platform.history.length }} 个历史会话　{{ platform.updated }} 同步</p>
        <div class="filter">
          <select v-model="category" aria-label="业务类别"><option value="">全部类别</option><option v-for="c in groups" :key="c">{{ c }}</option></select>
          <input v-model="query" placeholder="搜索智能体或模型" aria-label="搜索智能体或模型">
        </div>
        <div class="agents">
          <button v-for="a in agents" :key="a.id" @click="emit('ask',a)">
            <b>{{ a.name }} <span>{{ a.category }}</span></b>
            <p>{{ a.description }}</p>
            <footer>{{ a.model || '平台配置' }} <em>开始对话 <Icon name="arrowRight" :size="15"/></em></footer>
          </button>
        </div>
        <p v-if="!agents.length">暂无匹配的已发布智能体。</p>
      </template>
    </template>
  </section>
</template>

<style scoped>
.mode-page {max-width:1060px;margin:auto;padding:clamp(22px,3.5vw,48px);line-height:1.6}
header,.choices button,footer,em,.filter {display:flex;align-items:center;gap:12px}
header {margin:0 0 18px;flex-wrap:wrap}
header:not(:first-child){margin:28px 0 6px}
h1,h2 {margin:0;color:var(--ink);font-size:22px;font-weight:650}
h2 {font-size:17px}
p,span,footer {font-size:13px;color:var(--muted);font-weight:400;margin:6px 0}
.choices,.agents {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr));gap:14px;margin-bottom:14px}
button,select,input {background:white;border:1px solid var(--line);border-radius:12px;text-align:left;padding:17px;color:var(--ink)}
button:hover,button[aria-pressed=true] {border-color:var(--accent);color:var(--accent)}
button[aria-pressed=true] {background:var(--wash)}
.choices button svg {flex:none}
.choices button div {flex:1}
.filter {margin:18px 0;flex-wrap:wrap}
input,select,.reload {padding:7px 12px;font-size:13px;border-radius:8px;max-width:100%}
.reload {margin-left:auto}
.ok {color:#008575}
.agents button {display:flex;flex-direction:column;gap:7px}
.agents span {background:var(--wash);color:var(--accent);border-radius:5px;padding:3px 6px;font-size:12px}
footer {margin:auto 0 0;width:100%;justify-content:space-between}
em {color:var(--accent);font-style:normal;gap:4px}
[role=alert] {color:#be2446}
</style>
