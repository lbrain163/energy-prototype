<script setup>
const sharedModule = new URL('../shared/common.js', document.baseURI).href
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import {request, useWorkbench} from './store'
import Glyph from './Glyph.vue'
import RecordDialog from './RecordDialog.vue'
import {downloadCSV, resolveAction, requiresRows, detailSummary, filterParams} from '../../shared/actions.js'
const {page} = defineProps({page:Object})
const store = useWorkbench()
const filters = ref({}), applied=ref({}), expanded=ref(false), tab=ref(page.tabs?.[0])
const items=ref([]), total=ref(0), size=ref(10), current=ref(1), order=ref('asc'), sorted=ref('')
const busy=ref(false), error=ref(''), dialog=ref(null), chart=ref(), scroll=ref(), selected=ref([])
const url='records/'+page.id
const isTree=page.kind==='tree'
const treeKey=page.columns.find(k=>/区域|项目|省份|所属|站点|点位/.test(k)) || page.columns[0]
const treeItems=ref([]), treeFilter=ref(''), branch=ref('')
function loadTree(){
  if(!isTree)return
  request(url+'?size=1000').then(({items})=>{
    treeItems.value=[...new Set(items.map(row=>row[treeKey]).filter(Boolean))]
  }).catch(e=>store.flash(e.message))
}
loadTree()
const cardMode=ref(page.kind==='cards')
const filterList=computed(()=>!expanded.value && page.collapsed ? page.filters.slice(0,page.collapsed) : page.filters)
const span = computed(()=> 4 - filterList.value.length%4)
const pages=computed(()=>Math.max(1,Math.ceil(total.value/size.value)))
const numbers = computed(()=>{
  const n=pages.value, i=current.value
  if(n<8) return Array.from({length:n},(_,j)=>j+1)
  const start=Math.max(2,Math.min(i-2,n-5))
  return [1,...(start>2?['…']:[]),...Array.from({length:5},(_,j)=>j+start),...(start<n-5?['…']:[]),n]
})
const visible=ref([...page.columns]), draft=ref(null)
const columns=computed(()=>page.columns.filter(key=>visible.value.includes(key)))
function saveColumns(){
  if(!draft.value.length)return store.flash('请至少选择一列')
  visible.value=draft.value
  draft.value=null
}
const batch = computed(()=>page.actions.some(requiresRows))
const allSelected = computed(()=>items.value.length>0 && selected.value.length===items.value.length)
const options=f=>store.catalog.dicts[f.key] || store.catalog.dicts[f.label] || [...new Set(items.value.map(item=>item[f.key]).filter(Boolean))]
const width=(key,i)=> {
  if(page.id==='p20')return [180,80,80,80,''][i]
  if(i===page.columns.length-1 && page.columns.length<7)return ''
  return Math.max(80, page.widths?.[i] || (key.length>7 ? 180:135))
}
const actionWidth = computed(()=>page.id==='p20'?280:Math.max(100,page.rowActions.reduce((n,a)=>n+46+a.length*12,10)))
const tableMin = computed(()=>80+(batch.value?50:0)+columns.value.reduce((n,k)=>n+(width(k,page.columns.indexOf(k))||150),0)+(page.rowActions.length?actionWidth.value:0))
let serial=0, unmountChart
function query(number,count=size.value){
  return url+'?'+new URLSearchParams({page:number,size:count,sort:sorted.value,order:order.value,...filterParams(page,applied.value,tab.value,treeKey,branch.value)})
}
async function refresh(number=current.value){
  const call = ++serial
  error.value=''; busy.value=true
  try {
    const response=page.id==='g16'?{items:[],total:0}:await request(query(number))
    if(call!==serial)return
    total.value=response.total
    if(number>pages.value) return refresh(pages.value)
    items.value=response.items
    current.value=number
    selected.value=[]
    if(scroll.value) scroll.value.scrollTop=0
  } catch(e){ if(call===serial) error.value=e.message }
  finally { if(call===serial) busy.value=false }
}
refresh()
watch([chart,items,tab], async ([target,rows,tabTitle],_,onCleanup)=>{
  let stale=false
  onCleanup(()=>{stale=true; unmountChart?.(); unmountChart=undefined})
  if(!target || !rows.length) return
  try{
    const {mountChart}=await import(/* @vite-ignore */ sharedModule)
    if(!stale) unmountChart=mountChart(target,{...page,tab:tabTitle},rows)
  } catch(e){store.flash(e.message)}
},{flush:'post'})
onBeforeUnmount(()=>{serial++})
function search(){
  applied.value={...filters.value}
  refresh(1)
}
function reset(){
  filters.value={}
  branch.value=''
  order.value='asc'
  sorted.value=''
  search()
}
function sort(key){
  order.value=sorted.value===key && order.value==='asc'?'desc':'asc'
  sorted.value=key
  refresh(1)
}
function jump(event){
  const number = Math.trunc(Number(event.target.value))
  event.target.value=current.value
  refresh(Math.max(1,Math.min(number||1,pages.value)))
}
async function action(label,row){
  try{
    if(label==='字段'){draft.value=[...visible.value];return}
    const mode=resolveAction(label,!!row)
    if(mode==='export'){
      const data=row?[row]:(await request(query(1,1000))).items
      downloadCSV({...page,columns:columns.value},data)
      return
    }
    if(mode==='refresh') return refresh()
    if(!row && requiresRows(label) && !selected.value.length) return store.flash('请先选择记录')
    const targets=row?[row]:items.value.filter(item=>selected.value.includes(item.id))
    if(row && mode!=='delete') row=await request(url+'/'+encodeURIComponent(row.id))
    if(mode==='detail')row=detailSummary(label,row,page,items.value,total.value)
    dialog.value={label,row,mode,targets,tab:tab.value}
  }catch(e){store.flash(e.message)}
}
function saved(mode){
  dialog.value=null
  loadTree()
  store.flash(mode==='delete'?'删除成功':'操作成功')
  if(mode==='add' || mode==='import')reset()
  else refresh()
}
</script>
<template>
  <section class="wb-page" :class="{'wb-card-page':cardMode}" :data-page="page.id">
    <div v-if="page.tabs?.length" class="wb-subtabs">
      <button v-for="t in page.tabs" :key="t" :class="{active:t===tab}" @click="tab=t;reset()">{{t}}</button>
    </div>
    <div :class="isTree?'wb-tree':'wb-contents'">
      <aside v-if="isTree">
        <input v-model="treeFilter" :placeholder="'搜索'+treeKey">
        <button :class="{active:!branch}" @click="branch='';search()">全部{{treeKey}}</button>
        <button v-for="v in treeItems.filter(v=>String(v).includes(treeFilter))" :key="v" :title="v" :class="{active:branch===v}" @click="branch=v;search()">{{v}}</button>
      </aside>
      <div :class="isTree?'wb-center':'wb-contents'">
    <form class="wb-query" @submit.prevent="search">
      <label v-for="f in filterList" :key="f.key" class="wb-field">
        <span :title="f.label">{{f.label}}</span>
        <div v-if="f.type==='select'" class="wb-select">
          <select :name="f.key" v-model="filters[f.key]" :class="{blank:!filters[f.key]}">
            <option :value="undefined">{{page.id==='p4' && ['通信状态','运行状态'].includes(f.key)?f.key:f.placeholder||'请选择'}}</option>
            <option v-for="o in options(f)" :key="o" :value="o">{{o}}</option>
          </select>
        </div>
        <input v-else v-model.trim="filters[f.key]" :name="f.key" :type="f.type==='date'?'date':'text'" :placeholder="f.placeholder || '请输入'+f.label">
      </label>
      <div class="wb-search" :style="{gridColumn:'span '+span}">
        <template v-if="page.kind==='cards'">
          <button type="button" v-for="a in page.actions" :key="a" class="wb-btn" @click="action(a)"><Glyph v-if="a==='导出'" name="task"/>{{a}}</button>
          <div style="flex:1"></div>
        </template>
        <button type="submit" class="wb-btn primary"><Glyph name="search"/>搜索</button>
        <button type="button" class="wb-btn" @click="reset"><Glyph name="reset"/>重置</button>
        <button type="button" class="wb-btn" v-if="page.collapsed && page.collapsed<page.filters.length" @click="expanded=!expanded">
          <Glyph name="expand"/>{{expanded?'收起':'展开'}}
        </button>
        <div class="wb-modes" v-if="page.kind==='cards'">
          <button type="button" title="卡片视图" :class="{active:cardMode}" @click="cardMode=true"><Glyph name="grid"/></button>
          <button type="button" title="列表视图" :class="{active:!cardMode}" @click="cardMode=false"><Glyph name="list"/></button>
        </div>
      </div>
    </form>
    <div v-if="page.kind!=='cards' && page.actions?.length" class="wb-actions">
      <button v-for="a in page.actions" :key="a" class="wb-btn primary" @click="action(a)">{{a}}</button>
    </div>
    <div v-if="page.kind==='chart' && items.length" class="wb-chart" ref="chart"></div>
    <div v-if="error" class="wb-empty" role="alert">{{error}}<button class="wb-btn" @click="refresh()">重试</button></div>
    <div v-else class="wb-list" :aria-busy="busy">
      <div v-if="!items.length" class="wb-empty">{{busy?'加载中…':'暂无数据'}}</div>
      <div v-else-if="cardMode" class="wb-cards" ref="scroll">
        <article class="wb-card" v-for="row in items" :key="row.id" @dblclick="action('详情',row)">
          <header>
            <strong :title="row[page.columns[0]]">{{row[page.columns[0]]}}</strong>
            <small>通信状态:</small><b :class="{red:row['通信状态']==='未连接',offline:row['通信状态']==='离线'}">{{row['通信状态']||'在线'}}</b>
            <small>运行状态:</small><b :class="{red:row['运行状态']==='告警',offline:row['运行状态']==='未知'}">{{row['运行状态']||'正常'}}</b>
          </header>
          <div class="wb-card-body">
            <div v-for="k in page.id==='p4'?['省/市/区','点位编码','详细地址','业务类型','经度','纬度']:page.columns.slice(1,7)" :key="k" :title="row[k]">
              <span>{{k}}:</span> {{row[k]||'—'}}
            </div>
          </div>
          <footer>
            <button v-for="a in page.rowActions" :key="a" :class="{ai:a.includes('AI')}" @dblclick.stop @click="action(a,row)">{{a}}</button>
          </footer>
        </article>
      </div>
      <div v-else class="wb-scroll" ref="scroll">
        <table class="wb-table" :style="{minWidth:tableMin+'px'}">
          <colgroup>
            <col v-if="batch" width="50"><col width="80">
            <col v-for="k in columns" :key="k" :width="width(k,page.columns.indexOf(k))">
            <col v-if="page.rowActions.length" :width="actionWidth">
          </colgroup>
          <thead><tr>
            <th v-if="batch"><input type="checkbox" aria-label="全选" :checked="allSelected" @change="selected=$event.target.checked?items.map(r=>r.id):[]"></th>
            <th>序号</th>
            <th v-for="k in columns" :key="k" :title="k" @click="sort(k)">{{k}}{{sorted===k?(order==='asc'?' ↑':' ↓'):''}}</th>
            <th v-if="page.rowActions.length" class="wb-ops">操作</th>
          </tr></thead>
          <tbody>
            <tr v-for="(row,i) in items" :key="row.id" @dblclick="action('详情',row)">
              <td v-if="batch"><input type="checkbox" :aria-label="'选择第'+(i+1)+'行'" v-model="selected" :value="row.id"></td>
              <td>{{(current-1)*size+i+1}}</td>
              <td v-for="k in columns" :key="k" :title="row[k]"><button v-if="k==='示意图' && row.效果图" @click="action('详情',row)" class="wb-photo">查看图片</button><template v-else>{{row[k]}}</template></td>
              <td class="wb-ops" v-if="page.rowActions.length">
                <button v-for="a in page.rowActions" :key="a" class="wb-btn primary" @dblclick.stop @click="action(a,row)">{{a}}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="wb-pager">
        共 {{total}} 条
        <div class="wb-select"><select aria-label="每页条数" v-model="size" @change="refresh(1)">
          <option v-for="s in [10,20,50,100]" :key="s" :value="s">{{s}}条/页</option>
        </select></div>
        <button aria-label="上一页" :disabled="current<=1" @click="refresh(current-1)">‹</button>
        <button v-for="(n,i) in numbers" :key="i" :class="{active:n===current}" @click="refresh(n==='…'?(i===1?current-4:current+4):n)">{{n}}</button>
        <button aria-label="下一页" :disabled="current>=pages" @click="refresh(current+1)">›</button>
        <label>前往<input :value="current" aria-label="前往" @change="jump" @keydown.enter="$event.target.blur()">页</label>
      </div>
    </div>
      </div>
    </div>
    <div v-if="draft" class="wb-overlay" @click.self="draft=null">
      <form class="wb-dialog small" role="dialog" @submit.prevent="saveColumns">
        <header>字段</header>
        <div class="wb-field-list">
          <label v-for="key in page.columns" :key="key"><input type="checkbox" :value="key" v-model="draft">{{key}}</label>
        </div>
        <footer>
          <button type="button" class="wb-btn" @click="draft=null">取消</button>
          <button type="submit" class="wb-btn primary">确定</button>
        </footer>
      </form>
    </div>
    <RecordDialog v-if="dialog" :page="page" :dialog="dialog" @close="dialog=null" @saved="saved"/>
  </section>
</template>
