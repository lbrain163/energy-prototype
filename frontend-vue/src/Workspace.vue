<script setup>
import {computed, nextTick, onMounted, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {request, useWorkbench} from './store'
import {recordEvent} from '../../shared/events.js'
import MenuTree from './MenuTree.vue'
import Special from './Special.vue'
import Business from './Business.vue'
import Glyph from './Glyph.vue'

const art = '../shared/art/'
const store = useWorkbench(), route=useRoute(), router=useRouter()
const popup = ref(''), keyword = ref(''), initError = ref(''), revision = ref(0)
const pinned = ref(true), body=ref(null), searchInput=ref(null), menu=ref(null), tabBar=ref(null)
const results = computed(() => store.catalog.pages.filter(p => [...(p.path||[]),p.title].join(' / ').includes(keyword.value.trim())))
const header = [
  ['数字人','robot','p319'],['任务管理','task','p316'],['大屏展示','screen','panorama'],
  ['搜索','search'],['消息列表','bell','p264'],['更多','more'],['演示用户','user']
]
function navigate(id) {
  popup.value = ''
  if (id==='workbench') id='p1'
  if (store.active === id) revision.value++
  else router.push('/'+encodeURIComponent(id))
}
function closeTab(tab) {
  const i = store.tabs.indexOf(tab)
  if (i <= 0) return
  store.tabs.splice(i,1)
  if (tab===store.active) navigate(store.tabs[i-1])
}
function togglePopup(name) {
  popup.value = popup.value === name ? '' : name
  if (popup.value==='search') {
    keyword.value = ''
    nextTick(() => searchInput.value?.focus())
  }
}
async function reset() {
  try {
    await request('reset','POST')
    revision.value++
    popup.value=''
    store.flash('已恢复初始样本，操作日志已保留')
  } catch (e) { store.flash(e.message) }
}
async function load() {
  initError.value=''
  try {
    store.catalog = await request('catalog')
  } catch (e) { initError.value = e.message }
}
function openChat() {
  const sharedChat = new URL('../shared/chat.js', document.baseURI).href
  import(/* @vite-ignore */ sharedChat)
    .then(m => m.openChat({navigate}))
    .catch(e => store.flash('对话模式加载失败：' + e.message))
}
function openOntology() {
  router.push('/ontology')
}
onMounted(load)
watch([()=>route.params.id,()=>store.catalog], async ([id,catalog]) => {
  if (!catalog) return
  if (id==='workbench' || (/^[gp]\d+$/.test(id) && !store.pages[id] && id!=='p1')) return router.replace('/p1')
  popup.value = ''
  if(store.active!==id && store.pages[id]) recordEvent('visit',store.pages[id].id)
  store.activate(id)
  await nextTick()
  if (body.value) body.value.scrollTop=0
  menu.value?.querySelector('.wb-entry.active')?.scrollIntoView({block:'nearest'})
  tabBar.value?.querySelector('.active')?.scrollIntoView({block:'nearest', inline:'nearest'})
})
</script>

<template>
  <div v-if="initError" class="wb-error" role="alert">无法读取本地数据，{{ initError }} <button @click="load">重试</button></div>
  <div v-else-if="!store.catalog || !store.active">加载中…</div>
  <Special v-else-if="!store.page && store.active!=='p1'" :id="store.active" :key="store.active" :navigate="navigate"/>
  <div v-else class="wb" :class="{mini:store.mini}" @keydown.esc="popup=''" @click="popup=''">
    <aside class="wb-side">
      <button class="wb-brand" @click="navigate('p1')" title="首页"><img :src="art + 'white.svg'" alt="中国铁塔"><span>铁塔能源管家平台</span></button>
      <nav class="wb-menu" ref="menu">
        <MenuTree :items="store.catalog.menus" @go="navigate"/>
      </nav>
    </aside>
    <section class="wb-body">
      <header class="wb-header">
        <button class="wb-fold" aria-label="折叠菜单" @click="store.mini=!store.mini"><Glyph name="fold"/></button>
        <div class="wb-tools">
          <button class="wb-desk-entry" title="打开 AI 工作台" @click.stop="router.push('/ai-desk')">
            <svg viewBox="0 0 22 22" width="17" height="17" aria-hidden="true" fill="currentColor"><path d="M10 2C11.3 9 12 9.7 19 11c-7 1.3-7.7 2-9 9-1.3-7-2-7.7-9-9 7-1.3 7.7-2 9-9ZM18 0l1.2 3.8L23 5l-3.8 1.2L18 10l-1.2-3.8L13 5l3.8-1.2Z"/></svg>
            <span>AI 工作台</span>
          </button>
          <button class="wb-ontology-entry" title="打开 Ontology 智能平台" @click.stop="openOntology">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="4.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="4.4" cy="15.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="15.6" cy="15.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10 6.1L5.3 13.4M10 6.1l4.7 7.3M6.2 15.2h7.6" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><span>Ontology 智能平台</span>
          </button>
          <button class="wb-chat-mode" title="切换到对话模式" @click.stop="openChat">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.5h12v7.2H9.2L5.6 15v-2.3H4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 8.6h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg><span>对话模式</span>
          </button>
          <button v-for="[title,key,target] in header" :key="key" :title="title" :aria-label="title" :class="'wb-'+key" @click.stop="target ? navigate(target) : togglePopup(key)">
            <img v-if="key==='robot'" :src="art + 'humanImgWork.png'" alt="">
            <Glyph v-else :name="key"/>
            <em v-if="key==='bell'">99+</em><span>{{title}}</span><i v-if="key==='user'"></i>
          </button>
          <div v-if="popup==='more' || popup==='user'" class="wb-popup" @click.stop>
            <button @click="navigate('nav')">平台导航</button>
            <button @click="navigate('p318')">数据查询</button>
            <button @click="togglePopup('reset')">重置演示数据</button>
            <button @click="navigate('login')">退出登录</button>
          </div>
        </div>
      </header>
      <div class="wb-tabs" ref="tabBar">
        <button v-for="tab in store.tabs" :key="tab" class="wb-tab" :class="{active:store.active===tab}" @click="navigate(tab)">
          {{ store.pages[tab]?.title || '首 页' }}<span v-if="tab!=='p1'" title="关闭" @click.stop="closeTab(tab)">×</span>
        </button>
      </div>
      <main class="wb-main" ref="body">
        <Special v-if="store.active==='p1'" id="p1" :key="revision" :navigate="navigate"/>
        <Business v-else :page="store.page" :key="store.active+'-'+revision"/>
      </main>
    </section>
    <button class="wb-assistant" @click="navigate('p319')" title="数字人"><video :src="art + 'mascot.webm'" autoplay loop muted playsinline></video></button>
    <button v-if="pinned" class="wb-role" title="收起账号" @click="pinned=false"><Glyph name="user"/> 》<span>铁塔账号<br>演示用户</span></button>
    <button v-else class="wb-unpin" title="展开账号" @click="pinned=true">《</button>
    <div v-if="popup==='search' || popup==='reset'" class="wb-overlay" @click.self="popup=''">
      <section class="wb-dialog small" role="dialog" @click.stop>
        <header>{{popup==='reset'?'重置演示数据':'搜索'}}</header>
        <template v-if="popup==='reset'">
          <p>两个版本将恢复初始样本，增删改次数归零，操作日志保留。确定继续吗？</p>
          <footer><button class="wb-btn" @click="popup=''">取消</button><button class="wb-btn primary" @click="reset">确定</button></footer>
        </template>
        <div v-else class="wb-results">
          <input v-model="keyword" ref="searchInput" placeholder="请输入菜单名称" @keydown.enter="results.length && navigate(results[0].id)">
          <button v-for="p in results" :key="p.id" @click="navigate(p.id)">{{[...(p.path || []),p.title].join(' / ')}}</button>
          <p v-if="!results.length">暂无数据</p>
        </div>
      </section>
    </div>
    <div class="wb-toast" role="status" v-if="store.message">{{store.message}}</div>
  </div>
</template>

<style scoped>
.wb-tools>button.wb-desk-entry {
  height:32px; padding:0 14px; border-radius:16px; background:linear-gradient(108deg,#1974f9,#485bf3);
  color:white; font-size:13px; font-weight:550
}
.wb-tools>.wb-desk-entry:hover { color:white; background:#2457e6 }
.wb-desk-entry svg { color:white }
@media(max-width:1430px) {
  .wb-tools { gap:clamp(7px,calc(10vw - 122px),18px) }
  .wb-header { padding-inline:12px }
}
@media(max-width:1220px) {
  .wb-tools>button:is(.wb-task,.wb-screen,.wb-robot,.wb-more,.wb-user) span { display:none }
}
@media(max-width:1060px) {
  .wb-tools>button:is(.wb-search,.wb-bell) span { display:none }
  .wb-tools { gap:12px }
}
</style>
