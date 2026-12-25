import { api, esc, glyph, toast, modal } from './ui.js'
import { mountSpecial } from '../shared/common.js'
import { recordEvent } from '../shared/events.js'
import { business } from './business.js'

const app=document.querySelector('#app')
const parents={},pages={},groups={}
let catalog, active, dispose, expanded=[],tabs=['p1'],mini=false,pinned=true

function index(items,path=[]){
  for(const item of items){
    parents[item.id]=path
    if(item.children.length){groups[item.id]=true;index(item.children,[...path,item.id])}
  }
}
function navigate(id){
  if(id==='workbench')id='p1'
  if(active===id)route()
  else location.hash='/'+encodeURIComponent(id)
}
function menu(items,level=0){
  return items.map(({id,title,children,icon})=>{
    const open=expanded.includes(id), parent=!!children.length
    return `<button class="wb-entry ${parent?'':'leaf'} ${open?'open':''} ${id===active?'active':''}" data-id="${id}" title="${esc(title)}" style="--level:${level}" ${parent?'aria-expanded="'+open+'"':''}>
      ${icon?`<svg aria-hidden="true"><use href="../shared/icons.svg#${icon}"/></svg>`:''}<span>${esc(title)}</span>${parent?'<i></i>':''}</button>
      ${open?`<div class="wb-group">${menu(children,level+1)}</div>`:''}`
  }).join('')
}
const links=[['数字人','robot','p319'],['任务管理','task','p316'],['大屏展示','screen','panorama'],['搜索','search'],['消息列表','bell','p264'],['更多','more'],['演示用户','user']]
function role(){
  return pinned?`<button class="wb-role" title="收起账号">${glyph('user')} 》<span>铁塔账号<br>演示用户</span></button>`:'<button class="wb-unpin" title="展开账号">《</button>'
}
function makeTabs(){
  return tabs.map(id=>`<button class="wb-tab ${id===active?'active':''}" data-tab="${id}">${esc(pages[id].title)}${id==='p1'?'':'<span title="关闭">×</span>'}</button>`).join('')
}
function search(){
  const box=modal('搜索','<div class="wb-results"><input placeholder="请输入菜单名称"><div></div></div>','',true)
  const input=box.querySelector('input'),results=input.nextElementSibling
  function list(){
    results.innerHTML=catalog.pages.map(p=>({...p,name:[...p.path,p.title].join(' / ')})).filter(p=>p.name.includes(input.value.trim()))
      .map(p=>`<button type="button" data-go="${p.id}">${esc(p.name)}</button>`).join('')||'<p>暂无数据</p>'
  }
  list();input.focus();input.oninput=list
  box.save=()=>results.querySelector('button')?.click()
}
function shell(){
  const top=app.querySelector('.wb-menu')?.scrollTop||0
  app.innerHTML=`<div class="wb ${mini?'mini':''}"><aside class="wb-side">
    <button class="wb-brand" data-go="p1"><img src="../shared/art/white.svg" alt="中国铁塔"><span>铁塔能源管家平台</span></button>
    <nav class="wb-menu">${menu(catalog.menus)}</nav></aside>
    <section class="wb-body"><header class="wb-header"><button class="wb-fold" aria-label="折叠菜单">${glyph('fold')}</button>
    <div class="wb-tools"><button class="wb-ontology-entry" data-ontology-demo title="打开 Ontology 智能平台"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="4.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="4.4" cy="15.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="15.6" cy="15.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10 6.1L5.3 13.4M10 6.1l4.7 7.3M6.2 15.2h7.6" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><span>Ontology 智能平台</span></button><button class="wb-chat-mode" data-chat-mode title="切换到对话模式"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.5h12v7.2H9.2L5.6 15v-2.3H4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 8.6h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg><span>对话模式</span></button>${links.map(([name,key,target])=>`<button class="wb-${key}" ${target?'data-go="'+target+'"':''}>
      ${key==='robot'?'<img src="../shared/art/humanImgWork.png" alt="">':glyph(key)}${key==='bell'?'<em>99+</em>':''}<span>${name}</span>${key==='user'?'<i></i>':''}</button>`).join('')}</div></header>
    <div class="wb-tabs">${makeTabs()}</div><main class="wb-main"></main></section><button class="wb-assistant" data-go="p319" title="数字人"><video src="../shared/art/mascot.webm" autoplay loop muted playsinline></video></button>${role()}</div>`
  const nav=app.querySelector('nav'),wb=app.firstElementChild
  nav.scrollTop=top
  nav.querySelector('.active')?.scrollIntoView({block:'nearest'})
  wb.querySelector('.wb-tab.active')?.scrollIntoView({block:'nearest',inline:'nearest'})
  wb.onkeydown=e=>{if(e.key==='Escape')wb.querySelector('.wb-popup')?.remove()}
  wb.onclick=e=>{
    const btn=e.target.closest('button'),pop=wb.querySelector('.wb-popup')
    pop?.remove()
    if(!btn)return
    const {id,go,tab}=btn.dataset
    if(go)return navigate(go)
    if(tab){
      if(e.target.tagName!=='SPAN')return navigate(tab)
      const index=tabs.indexOf(tab)
      tabs.splice(index,1)
      if(active===tab)return navigate(tabs[index-1])
      wb.querySelector('.wb-tabs').innerHTML=makeTabs()
    }
    if(id){
      if(!groups[id])return navigate(id)
      mini=false;wb.classList.remove('mini')
      expanded=expanded.includes(id)?parents[id]:[...parents[id],id]
      nav.innerHTML=menu(catalog.menus)
      nav.querySelector('[data-id="'+id+'"]').scrollIntoView({block:'nearest'})
    }
    if(btn.matches('[data-ontology-demo]')){location.href='../shared/ontology-demo/index.html';return}
    if(btn.matches('[data-chat-mode]')){import('../shared/chat.js').then(m=>m.openChat({navigate}));return}
    if(btn.matches('.wb-fold'))wb.classList.toggle('mini',mini=!mini)
    if(btn.matches('.wb-role,.wb-unpin')){pinned=!pinned;btn.outerHTML=role()}
    if(btn.matches('.wb-tools>.wb-search'))search()
    if(btn.matches('.wb-more,.wb-user')&&!pop)btn.parentElement.insertAdjacentHTML('beforeend',
      '<div class="wb-popup"><button data-go="nav">平台导航</button><button data-go="p318">数据查询</button><button data-reset>重置演示数据</button><button data-go="login">退出登录</button></div>')
    if(btn.hasAttribute('data-reset')){
      const form=modal('重置演示数据','<p>两个版本将恢复初始样本，增删改次数归零，操作日志保留。确定继续吗？</p>','确定',true)
      form.save=async()=>{await api('reset','POST');route();toast('已恢复初始样本，操作日志已保留')}
    }
  }
  return wb.querySelector('main')
}
function route(){
  dispose?.();dispose=null
  const previous=active
  active=decodeURIComponent(location.hash.slice(2))||'login'
  if(active==='workbench')active='p1'
  if(active==='login')tabs=['p1']
  const options={navigate,catalog,id:active}
  if(!pages[active]){
    app.innerHTML='<div class="wb-full"></div>'
    dispose=mountSpecial(app.firstElementChild,options)
    return
  }
  if(previous!==active)recordEvent('visit',pages[active].id)
  expanded=parents[active]||[]
  if(!tabs.includes(active))tabs.push(active)
  const host=shell()
  if(active==='p1'){
    host.innerHTML='<div class="wb-home"></div>'
    dispose=mountSpecial(host.firstElementChild,options)
  }else dispose=business(host,pages[active],catalog.dicts)
}
try{
  catalog=await api('catalog')
  for(const p of catalog.pages)pages[p.id]=p
  index(catalog.menus)
  window.addEventListener('hashchange',route)
  route()
}catch(err){app.textContent='页面加载失败，'+err.message}
