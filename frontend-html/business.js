import { api, esc, glyph, button, select, toast, modal } from './ui.js'
import { mountChart } from '../shared/common.js'
import { resolveAction, downloadCSV, requiresRows, detailSummary, filterParams } from '../shared/actions.js'
import { recordDialog } from './dialog.js'

export function business(host,page,dicts){
  const $=selector=>host.querySelector(selector),path='records/'+page.id
  let draft={},filters={},expanded=false,card=page.kind==='cards',items=[],total=0,current=1,size=10
  let columns=page.columns,tab=page.tabs[0],branch='',sort='',order='asc',serial=0,removePlot
  const tree=page.kind==='tree',key=columns.find(k=>/区域|项目|省份|所属|站点|点位/.test(k))||columns[0]
  const batch=page.actions.some(requiresRows)
  const act=(a,primary=true)=>button(a,`data-action="${esc(a)}"`,primary,!primary&&a==='导出'?'task':'')
  const selected=new Set()
  host.innerHTML=`<section class="wb-page" data-page="${page.id}">
    ${page.tabs.length?`<div class="wb-subtabs">${page.tabs.map((t,i)=>`<button class="${i?'':'active'}" data-sub="${i}">${esc(t)}</button>`).join('')}</div>`:''}
    <div class="${tree?'wb-tree':'wb-contents'}">
    ${tree?`<aside><input placeholder="搜索${esc(key)}"><button class="active" data-branch="">全部${esc(key)}</button></aside>`:''}
    <div class="${tree?'wb-center':'wb-contents'}"><form class="wb-query"></form>
    ${page.kind!=='cards'&&page.actions.length?`<div class="wb-actions">${page.actions.map(a=>act(a)).join('')}</div>`:''}
    <div class="wb-list"></div></div></div></section>`
  const list=$('.wb-list'), query=$('.wb-query'),section=$('.wb-page')
  function loadTree(){
    if(!tree)return
    const aside=$('aside')
    api(path+'?size=500').then(r=>{
      for(const b of aside.querySelectorAll('button:not(:first-of-type)'))b.remove()
      for(const name of new Set(r.items.map(item=>item[key]).filter(Boolean)))
        aside.insertAdjacentHTML('beforeend',`<button data-branch="${esc(name)}" title="${esc(name)}">${esc(name)}</button>`)
    }).catch(e=>toast(e.message))
    aside.firstElementChild.oninput=e=>{for(const b of aside.querySelectorAll('button'))b.hidden=!!b.dataset.branch&&!b.innerText.includes(e.target.value)}
  }
  loadTree()
  function form(){
    const fields=page.collapsed&&!expanded?page.filters.slice(0,page.collapsed):page.filters
    section.classList.toggle('wb-card-page',card)
    query.innerHTML=fields.map(({label,key,type,placeholder})=>`<label class="wb-field"><span title="${esc(label)}">${esc(label)}</span>${
      type==='select'?select(key,dicts[key]||[],page.id==='p4'&&['通信状态','运行状态'].includes(key)?key:placeholder,draft[key]):
      `<input type="${type==='date'?'date':'text'}" name="${esc(key)}" placeholder="${esc(placeholder)}" value="${esc(draft[key])}">`}</label>`).join('')+
    `<div class="wb-search" style="grid-column:span ${4-fields.length%4}">
      ${page.kind==='cards'?page.actions.map(a=>act(a,false)).join('')+'<div style="flex:1"></div>':''}
      <button type="submit" class="wb-btn primary">${glyph('search')}搜索</button>
      ${button('重置','data-op="reset"',false,'reset')}
      ${page.collapsed&&page.collapsed<page.filters.length?button(expanded?'收起':'展开','data-op="expand"',false,'expand'):''}
      ${page.kind==='cards'?`<div class="wb-modes"><button type="button" title="卡片视图" class="${card?'active':''}" data-op="cards">${glyph('grid')}</button>
        <button type="button" title="列表视图" class="${card?'':'active'}" data-op="list">${glyph('list')}</button></div>`:''}
    </div>`
  }
  query.oninput=e=>{draft[e.target.name]=e.target.value.trim();if(e.target.tagName==='SELECT')e.target.classList.toggle('blank',!e.target.value)}
  query.onsubmit=e=>{e.preventDefault();filters={...draft};refresh(1)}
  function reset(){
    branch='';filters={};draft={};sort='';order='asc'
    if(tree)for(const b of host.querySelectorAll('aside button'))b.classList.toggle('active',b.dataset.branch==='')
    form();refresh(1)
  }
  const params=(n,s)=>path+'?'+new URLSearchParams({page:n,size:s,sort,order,...filterParams(page,filters,tab,key,branch)})
  async function refresh(n=current){
    const call=++serial
    list.setAttribute('aria-busy','true')
    if(!items.length)list.innerHTML='<div class="wb-empty">加载中…</div>'
    try{
      const data=await api(params(n,size))
      if(call!==serial)return
      total=data.total
      if(n>1&&n>Math.ceil(total/size))return refresh(Math.max(1,Math.ceil(total/size)))
      current=n;items=data.items;selected.clear();draw()
    }catch(e){
      if(call===serial)list.innerHTML=`<div role="alert" class="wb-empty">${esc(e.message)}${button('重试','data-op="retry"')}</div>`
    }finally{if(call===serial)list.setAttribute('aria-busy','false')}
  }
  function pager(){
    const count=Math.max(1,Math.ceil(total/size)),start=Math.max(2,Math.min(current-2,count-5))
    const ns=count<8?Array.from({length:count},(_,i)=>i+1):[1,...(start>2?['…']:[]),start,start+1,start+2,start+3,start+4,...(start<count-5?['…']:[]),count]
    return `<div class="wb-pager">共 ${total} 条 <div class="wb-select"><select aria-label="每页条数">${[10,20,50,100].map(n=>`<option value="${n}" ${size===n?'selected':''}>${n}条/页</option>`).join('')}</select></div>
      <button aria-label="上一页" data-num="${current-1}" ${current===1?'disabled':''}>‹</button>
      ${ns.map((n,i)=>`<button data-num="${n==='…'?i===1?current-4:current+4:n}" class="${current===n?'active':''}">${n}</button>`).join('')}
      <button aria-label="下一页" data-num="${current+1}" ${current===count?'disabled':''}>›</button>
      <label>前往<input aria-label="前往" value="${current}">页</label></div>`
  }
  function table(){
    const widths=columns.map(k=>{
      const i=page.columns.indexOf(k)
      if(page.id==='p20')return [180,80,80,80,''][i]
      if(i===page.columns.length-1&&page.columns.length<7)return ''
      return Math.max(80,page.widths[i]||(k.length>7?180:135))
    })
    const ops=page.rowActions.length,opWidth=page.id==='p20'?280:Math.max(100,page.rowActions.reduce((n,a)=>n+46+a.length*12,10))
    const minWidth=80+(batch?50:0)+widths.reduce((n,v)=>n+(v||150),0)+(ops?opWidth:0)
    return `<div class="wb-scroll"><table class="wb-table" style="min-width:${minWidth}px"><colgroup>
      ${batch?'<col width="50">':''}<col width="80">${widths.map(v=>`<col width="${v}">`).join('')}${ops?`<col width="${opWidth}">`:''}</colgroup>
      <thead><tr>${batch?'<th><input type="checkbox" aria-label="全选" data-all></th>':''}<th>序号</th>
      ${columns.map(k=>`<th title="${esc(k)}" data-sort="${esc(k)}">${esc(k)}${sort===k?order==='asc'?' ↑':' ↓':''}</th>`).join('')}
      ${ops?'<th class="wb-ops">操作</th>':''}</tr></thead><tbody>
      ${items.map((r,i)=>`<tr data-row="${i}">${batch?`<td><input type="checkbox" aria-label="选择第${i+1}行" data-select="${i}"></td>`:''}
        <td>${(current-1)*size+i+1}</td>${columns.map(k=>`<td title="${esc(r[k])}">${k==='示意图'&&r.效果图?'<button class="wb-photo" data-action="详情">查看图片</button>':esc(r[k])}</td>`).join('')}
        ${ops?`<td class="wb-ops">${page.rowActions.map(a=>act(a)).join('')}</td>`:''}</tr>`).join('')}
      </tbody></table></div>`
  }
  function cards(){
    const keys=page.id==='p4'?['省/市/区','点位编码','详细地址','业务类型','经度','纬度']:columns.slice(1,7)
    return `<div class="wb-cards">${items.map((r,i)=>`<article class="wb-card" data-row="${i}">
      <header><strong title="${esc(r[page.columns[0]])}">${esc(r[page.columns[0]])}</strong>
      <small>通信状态:</small><b class="${r.通信状态==='未连接'?'red':r.通信状态==='离线'?'offline':''}">${esc(r.通信状态||'在线')}</b>
      <small>运行状态:</small><b class="${r.运行状态==='告警'?'red':r.运行状态==='未知'?'offline':''}">${esc(r.运行状态||'正常')}</b></header>
      <div class="wb-card-body">${keys.map(k=>`<div title="${esc(r[k])}"><span>${esc(k)}:</span> ${esc(r[k]||'—')}</div>`).join('')}</div>
      <footer>${page.rowActions.map(a=>`<button data-action="${esc(a)}" class="${a.includes('AI')?'ai':''}">${esc(a)}</button>`).join('')}</footer></article>`).join('')}</div>`
  }
  function draw(){
    removePlot?.();removePlot=null;section.querySelector('.wb-chart')?.remove()
    if(page.kind==='chart'&&items.length){
      const node=document.createElement('div')
      node.className='wb-chart';list.before(node);removePlot=mountChart(node,{...page,tab},items)
    }
    list.innerHTML=(items.length?card?cards():table():'<div class="wb-empty">暂无数据</div>')+pager()
  }
  async function action(label,row){
    try{
      if(label==='字段'){
        const dlg=modal('字段',`<div class="wb-field-list">${page.columns.map(k=>`<label><input type="checkbox" name="visible" value="${esc(k)}" ${columns.includes(k)?'checked':''}>${esc(k)}</label>`).join('')}</div>`,'确定',true)
        dlg.save=()=>{const next=new FormData(dlg).getAll('visible');if(!next.length)throw Error('请至少选择一个字段');columns=next;selected.clear();draw()}
        return
      }
      const mode=resolveAction(label,!!row)
      if(mode==='refresh')return refresh()
      if(mode==='export')return downloadCSV({...page,columns},row?[row]:(await api(params(1,1000))).items)
      if(!row&&requiresRows(label)&&!selected.size)return toast('请先选择记录')
      const targets=row?[row]:items.filter(x=>selected.has(x.id))
      if(row&&mode!=='delete')row=await api(path+'/'+encodeURIComponent(row.id))
      if(mode==='detail')row=detailSummary(label,row,page,items,total)
      recordDialog({page,label,row,targets,mode,dicts,tab,saved:m=>{loadTree();m==='add'||m==='import'?reset():refresh()}})
    }catch(e){toast(e.message)}
  }
  list.onchange=e=>{
    const t=e.target
    if(t.matches('select')){size=+t.value;refresh(1)}
    else if(t.matches('[data-all]')){
      selected.clear()
      for(const box of list.querySelectorAll('[data-select]')){box.checked=t.checked;if(t.checked)selected.add(items[+box.dataset.select].id)}
    }else if(t.matches('[data-select]')){
      const id=items[+t.dataset.select].id
      t.checked?selected.add(id):selected.delete(id)
      list.querySelector('[data-all]').checked=selected.size===items.length
    }else refresh(Math.min(Math.max(1,Math.trunc(+t.value)||1),Math.max(1,Math.ceil(total/size))))
  }
  list.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input'))e.target.blur()}
  list.ondblclick=e=>{const r=e.target.closest('[data-row]');if(r&&!e.target.closest('button'))action('详情',items[+r.dataset.row])}
  section.onclick=e=>{
    const node=e.target.closest('button,th'),row=e.target.closest('[data-row]')
    if(!node)return
    const d=node.dataset
    if(d.action)return action(d.action,row?items[+row.dataset.row]:undefined)
    if(d.sub!=null||d.branch!=null){
      for(const b of node.parentNode.querySelectorAll('button'))b.classList.toggle('active',b===node)
      if(d.sub!=null){tab=page.tabs[d.sub];reset()}else{branch=d.branch;refresh(1)}
    }
    if(d.sort){order=sort===d.sort&&order==='asc'?'desc':'asc';sort=d.sort;refresh(1)}
    if(d.num)refresh(+d.num)
    if(d.op==='reset')reset()
    if(d.op==='retry')refresh()
    if(d.op==='expand'){expanded=!expanded;form()}
    if(d.op==='cards'||d.op==='list'){card=d.op==='cards';form();draw()}
  }
  form();refresh()
  return ()=>{serial++;removePlot?.()}
}
