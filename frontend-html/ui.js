import { apiFetch } from '../shared/events.js'

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const glyph=name=>`<svg class="wb-glyph" aria-hidden="true"><use href="../shared/work-icons.svg#${name}"/></svg>`
export const button=(label,attrs='',primary=true,icon='')=>`<button type="button" class="wb-btn${primary?' primary':''}" ${attrs}>${icon?glyph(icon):''}${esc(label)}</button>`
export const select=(name,items,placeholder,value='',attributes='')=>`<div class="wb-select"><select name="${esc(name)}" class="${value?'':'blank'}" ${attributes}>
  <option value="">${esc(placeholder)}</option>${items.filter(Boolean).map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('')}</select></div>`
export async function api(path,method='GET',data){
  const res=await apiFetch(path,{method,headers:data?{'Content-Type':'application/json'}:{},body:JSON.stringify(data)})
  if(!res.ok)throw Error((await res.json().catch(()=>({}))).message||'本地服务不可用')
  return res.json()
}
export function toast(message){
  document.querySelector('.wb-toast')?.remove()
  const node=document.createElement('div')
  node.className='wb-toast'
  node.setAttribute('role','status')
  node.textContent=message
  document.querySelector('.wb')?.append(node)
  setTimeout(()=>node.remove(),2350)
}
export function modal(title,content,submit='',small=false){
  const backdrop=document.createElement('div')
  backdrop.className='wb-overlay'
  backdrop.innerHTML=`<form class="wb-dialog${small?' small':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}" novalidate tabindex="-1">
    <header>${esc(title)}</header>${content}<div class="wb-error" role="alert" hidden></div>
    <footer>${button(submit?'取消':'关闭','data-cancel',false)}${submit?`<button class="wb-btn primary">${submit}</button>`:''}</footer></form>`
  const form=backdrop.firstElementChild
  const close=()=>{if(!form.busy)backdrop.remove()}
  backdrop.onclick=e=>{if(e.target===backdrop||e.target.closest('[data-cancel]'))close()}
  form.onkeydown=e=>{if(e.key==='Escape')close()}
  form.onchange=e=>{if(e.target.tagName==='SELECT')e.target.classList.toggle('blank',!e.target.value)}
  form.onsubmit=async e=>{
    e.preventDefault()
    if(form.busy)return
    form.busy=true
    try{await form.save?.();backdrop.remove()}
    catch(err){const node=form.querySelector('.wb-error');node.hidden=false;node.textContent=err.message}
    finally{form.busy=false}
  }
  document.querySelector('.wb').append(backdrop)
  form.focus()
  return form
}
