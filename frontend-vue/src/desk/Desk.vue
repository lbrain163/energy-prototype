<script setup>
import { computed, ref, nextTick, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../ontology/Icon.vue'
import { roles, useDesk } from './desk.js'
import DeskHome from './DeskHome.vue'
import Handoff from './Handoff.vue'
import TaskRoom from './TaskRoom.vue'

const router=useRouter()
const d=useDesk()
const section=ref('home'), home=ref(null), query=ref(''), folded=ref(false), mobile=ref(false)
const drawer=ref(''), modal=ref(null), toDelete=ref(null), drawerBody=ref(null), toast=ref('')
const nav=[
  {id:'home',name:'工作台',icon:'workbench'},
  {id:'handoff',name:'工单协作',icon:'orders'},
  {id:'tasks',name:'任务记录',icon:'clock'},
  {id:'reports',name:'成果库',icon:'folder'}
]
const drawerTitle={roles:'切换岗位与查看权限',handoff:'工单协作',delete:'删除任务'}
const heading=computed(()=>d.current?.title || (section.value==='home'?'AI 工作台':nav.find(n=>n.id===section.value)?.name))
const matches=computed(()=>d.records.filter(t=>
  (section.value!=='reports' || t.report) && [t.title,t.report?.title,...t.messages.map(m=>m.question)].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
let timer
function notify(message) {
  toast.value=message
  clearTimeout(timer)
  timer=setTimeout(()=>toast.value='',3000)
}
function openDrawer(name) {
  mobile.value=false
  drawer.value=name
  nextTick(()=>{
    if(!modal.value.open)modal.value.showModal()
    drawerBody.value.scrollTop=0
  })
}
function open(id) {
  if(id==='handoff')return openDrawer(id)
  mobile.value=false
  d.currentId=null
  section.value=id
  query.value=''
}
function newTask(){
  open('home')
  nextTick(()=>home.value?.focus())
}
function view(t){
  mobile.value=false
  d.currentId=t.id
  section.value='active'
}
function run(text,preferred='',file=null) {
  if(d.busy)return
  mobile.value=false
  d.run(text,preferred,null,file)
  if(d.current)section.value='active'
}
async function switchRole(role) {
  const keep=drawer.value==='handoff'
  if(!await d.sync('/switch',{role}))return
  if(!keep)modal.value.close()
  else drawerBody.value.scrollTo(0,0)
  notify('已切换到'+d.role.name)
}
watch(()=>d.snapshot?.role,(role,prev)=>{
  if(!prev || prev===role)return
  open('home')
  toDelete.value=null
  if(drawer.value==='delete')modal.value.close()
})
async function act(data) {
  if(await d.act(data)){
    drawerBody.value.scrollTop=0
    notify(data.action==='reset'?'已重置工单演示':'已更新工单进度')
  }
}
function remove(){
  d.remove(toDelete.value)
  modal.value.close()
}
function keys(e){
  if(modal.value?.open || !d.snapshot)return
  if(e.key==='Escape')mobile.value=false
  if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k'){e.preventDefault();newTask()}
}
onMounted(()=>document.addEventListener('keydown',keys))
onBeforeUnmount(()=>{document.removeEventListener('keydown',keys);clearTimeout(timer)})
</script>

<template>
  <div class="energy-desk" :class="{folded,mobile}">
    <template v-if="d.snapshot">
      <button v-if="mobile" class="shade" aria-label="收起导航" @click="mobile=false"/>
      <aside class="sidebar">
        <div class="wordmark"><img :src="'../shared/logo.svg'" alt="中国铁塔"><strong>能源管家</strong></div>
        <button class="new-task" @click="newTask"><Icon name="plus" :size="20"/>新建任务<kbd>⌘ K</kbd></button>
        <nav>
          <button v-for="n in nav" :key="n.id" :data-desk="n.id" :aria-current="section===n.id?'page':undefined" @click="open(n.id)">
            <Icon :name="n.icon" :size="19"/>{{n.name}}<small v-if="n.id==='handoff' && d.pending">1</small>
          </button>
        </nav>
        <div class="recent">
          <h3>{{d.records.length?'最近任务':'试试这些任务'}}</h3>
          <template v-if="d.records.length">
            <button v-for="t in d.records.slice(0,10)" :key="t.id" :title="t.title" :aria-current="t.id===d.currentId" @click="view(t)">
              <Icon :name="t.messages.at(-1).running?'activity':'chat'" :size="16"/><span>{{t.title}}</span>
            </button>
          </template>
          <button v-else v-for="sk in d.skills.slice(0,3)" :key="sk.id" :title="sk.prompt" @click="run(sk.prompt,sk.id)">
            <Icon name="chat" :size="16"/><span>{{sk.prompt}}</span>
          </button>
        </div>
        <div class="end">
          <button @click="router.push('/ontology')"><Icon name="network"/>Ontology 智能平台</button>
          <button @click="router.push('/p1')"><Icon class="back" name="arrowRight"/>返回门户</button>
        </div>
      </aside>
      <div class="stage">
        <header class="top">
          <button class="collapse" aria-label="切换侧栏" @click="folded=!folded"><Icon name="panel" :size="20"/></button>
          <button class="hamburger" aria-label="展开导航" @click="mobile=true"><Icon name="panel" :size="20"/></button>
          <button v-if="d.current" class="return" aria-label="返回 AI 工作台" @click="open('home')"><Icon name="arrowRight"/></button>
          <strong :title="heading">{{heading}}</strong>
          <button class="access" @click="openDrawer('roles')">
            <svg width="17" height="19" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 20 22" aria-hidden="true"><path d="M10 2l8 3v5q0 7-8 10-8-3-8-10V5z"/><path d="m6 10 3 3 5-5"/></svg>
            岗位权限
          </button>
          <button class="identity" :data-role="d.snapshot.role" aria-label="切换演示角色" @click="openDrawer('roles')">
            <i :style="{background:d.role.color}">{{d.role.who[0]}}</i><div>{{d.role.name}}<small>演示角色 · {{d.role.who}}</small></div><Icon name="chevronDown" :size="15"/>
          </button>
        </header>
        <div v-if="d.error || d.storageError" class="error" role="alert">{{d.error || d.storageError}} <button v-if="d.error" @click="d.refresh">刷新</button></div>
        <main :key="d.snapshot.role+(d.currentId || section)" :class="{chatroom:d.current}">
          <TaskRoom v-if="d.current" :desk="d" @drawer="openDrawer"/>
          <DeskHome v-else-if="section==='home' || section==='active'" ref="home" :desk="d" @run="run" @drawer="openDrawer"/>
          <div v-else class="library">
            <div class="lib-head">
              <h1>{{heading}}</h1>
              <label><Icon name="search" :size="16"/><input v-model="query" type="search" placeholder="搜索任务或成果" aria-label="搜索任务或成果"></label>
            </div>
            <p>仅显示当前浏览器内{{d.role.name}}的{{heading}} · {{matches.length}} 项</p>
            <div class="entries" v-if="matches.length">
              <div class="entry" v-for="t in matches" :key="t.id">
                <button @click="view(t)">
                  <Icon :name="section==='reports'?'file':'chat'" :size="20"/>
                  <div><b>{{section==='reports'?t.report.title:t.title}}</b>
                    <small>{{new Date(t.updated).toLocaleString('zh-CN')}} · {{t.messages.at(-1).running?'执行中':t.report?.title || '工作问答'}}</small>
                  </div>
                </button>
                <button aria-label="删除任务" title="删除任务及其成果" @click="toDelete=t;openDrawer('delete')"><Icon name="trash"/></button>
              </div>
            </div>
            <div v-else class="empty">
              <Icon name="folder" :size="38"/><b>{{query?'没有匹配的记录':'暂无'+heading}}</b>
              <button v-if="query" @click="query=''">清空搜索</button>
              <button v-else @click="newTask">新建任务</button>
            </div>
          </div>
        </main>
      </div>
      <dialog ref="modal" :class="{confirm:drawer==='delete'}" :aria-label="drawerTitle[drawer]" @click.self="modal.close()" @close="drawer=''">
        <div class="sheet">
          <header><b>{{drawerTitle[drawer]}}</b><button aria-label="关闭" @click="modal.close()"><Icon name="close" :size="20"/></button></header>
          <div class="inside" ref="drawerBody">
            <template v-if="drawer==='roles'">
              <p>切换岗位后，可见数据、技能和操作权限会随之改变。各岗位的任务记录和成果独立保存。</p>
              <button v-for="(r,id) in roles" :key="id" class="role-card" :data-pick="id" :aria-pressed="d.snapshot.role===id"
                 :disabled="d.busy" @click="d.snapshot.role===id?modal.close():switchRole(id)">
                <div><i :style="{background:r.color}">{{r.who[0]}}</i><b>{{r.name}}</b>{{r.who}}
                  <span>{{d.snapshot.role===id?'当前岗位':'切换'}} <Icon :name="d.snapshot.role===id?'check':'arrowRight'" :size="15"/></span>
                </div>
                <p><Icon name="network" :size="15"/>{{r.scope}}</p>
                <p><Icon name="check" :size="15"/>{{r.yes}}</p>
                <p><Icon name="close" :size="15"/>不可{{r.no}}</p>
              </button>
              <p>运营负责人可使用本体平台通用智能体。调度和现场岗位仅使用各自可见的演示资料。</p>
              <p>演示账号支持自由切换。工单操作由服务端按岗位和进度校验，仅影响本浏览器的演示流程。切换会停止正在生成的回答。</p>
              <p v-if="d.error" role="alert">{{d.error}}</p>
            </template>
            <Handoff v-if="drawer==='handoff'" :key="d.snapshot.role" :snapshot="d.snapshot" :busy="d.busy" :error="d.error" @act="act" @switch="switchRole"/>
            <template v-if="drawer==='delete' && toDelete">
              <p>确认删除「{{toDelete.title}}」和相关成果？工单协作记录会保留。</p>
              <div class="actions"><button @click="modal.close()">取消</button><button @click="remove">确认删除</button></div>
            </template>
          </div>
          <div v-if="toast" class="toast" role="status">{{toast}}</div>
        </div>
      </dialog>
      <div v-if="toast && !drawer" class="toast" role="status">{{toast}}</div>
    </template>
    <div v-else class="connecting">
      <b>{{d.error || '正在加载 AI 工作台…'}}</b>
      <template v-if="d.error"><button @click="d.refresh">重新连接</button><button @click="router.push('/p1')">返回门户</button></template>
    </div>
  </div>
</template>
<style src="./base.css"></style>
