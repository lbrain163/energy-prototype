import { api, esc, modal, button, select, toast } from './ui.js'
import {parseCSV,simulationChoices,localChange,completeImageRecord,freeText} from '../shared/actions.js'
import {recordEvent} from '../shared/events.js'

function image(src) {
  return /^data:image\/(png|jpeg);base64,/.test(src||'')?`<img src="${esc(src)}" alt="效果图" width="90">`:''
}
function fileData(file){
  if(!file?.size)return
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>524288)throw Error('请选择 512 KB 以内的 PNG 或 JPG 图片')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
}
export function recordDialog({page,label,row,targets,mode,dicts,saved,tab}){
  const project=page.id==='p20'&&label!=='指标配置'
  const fields=label==='指标配置'?['亮灯率','节能率','计划用电量','说明']:page.form.length?page.form:page.columns
  const path='records/'+page.id, url=target=>path+'/'+encodeURIComponent(target.id)
  const initial={...(project?{行业类型:'政府行业',业务类型:'灯联网'}:{}),...row}
  const editing=['edit','add'].includes(mode)
  function input(key){
    const val=initial[key]||'',cap=esc(key)
    if(key==='效果图')return `<div class="wb-upload"><input type="file" name="效果图" accept="image/png,image/jpeg"><span>${image(val)||'＋'}</span></div>`
    if(/备注|说明/.test(key))return `<textarea name="${cap}" placeholder="请输入${cap}">${esc(val)}</textarea>`
    if(!freeText(key)&&dicts[key]?.length)return select(key,[...new Set([...dicts[key],val])],'请选择',val,project&&['行业类型','业务类型'].includes(key)?'disabled':'')
    return `<input type="${project&&key.includes('时间')?'date':'text'}" name="${cap}" placeholder="请输入${cap}" value="${esc(val)}">`
  }
  function field(key,i){
    const cls=['详细地址','跳转大屏'].includes(key)?'wide':/说明|备注/.test(key)?'wb-remark':key==='效果图'?'wb-tall':''
    const required=!i||project&&['所属客户','所在区域','行业类型','经度','纬度','业务类型','效果图'].includes(key)
    const suffix=project&&['所在区域','业务类型','跳转大屏','项目开始时间','项目结束时间','所属合同','效果图'].includes(key)?'':':'
    return `<label class="wb-field ${cls}"><span class="${required?'required':''}" title="${esc(key)}">${esc(key)+suffix}</span>${input(key)}</label>`+
      (project&&key==='纬度'?`<div style="grid-column:span 2;padding-left:43px">${button('拾取经纬度','data-pick')}</div>`:'')
  }
  const choices=simulationChoices(label)
  const views={
    delete:`<p>确定删除${targets.length}条记录吗？</p>`,
    simulate:`<p>确定在本地模拟“${esc(label)}”${targets.length?'（'+targets.length+' 条记录）':''}吗？不会向外部系统发送指令。</p>${choices.length?'<p>'+select('choice',choices,'请选择',choices[0])+'</p>':''}`,
    import:'<p>请按本页导出格式选择 CSV 文件。</p><p><input type="file" name="csv" accept=".csv,text/csv"></p>',
    detail:`<div class="wb-details">${Object.keys(row||{}).filter(k=>k!=='id')
      .map(k=>`<div><span>${esc(k)}</span>${k==='效果图'?image(row?.[k]):esc(row?.[k]??'—')}</div>`).join('')}</div>`
  }
  const form=modal(project&&editing?page.title:label,editing?`<div class="wb-form ${project?'project':''}">${fields.map(field).join('')}</div>`:views[mode],
    editing?'保存':mode==='detail'?'':'确定',!editing&&mode!=='detail')
  const pick=form.querySelector('[data-pick]'),upload=form.querySelector('[name="效果图"]')
  if(pick)pick.onclick=()=>{form.elements.经度.value='116.397';form.elements.纬度.value='39.908';toast('已填入演示坐标')}
  if(upload)upload.oninput=async()=>{try{if(page.id==='p298'&&!form.elements.图片名称.value)form.elements.图片名称.value=upload.files[0]?.name||'';upload.nextElementSibling.innerHTML=image(await fileData(upload.files[0]))||'＋'}catch(e){toast(e.message)}}
  form.save=async()=>{
    if(editing){
      const data=Object.fromEntries(fields.map(k=>[k,form.elements.namedItem(k)?.value?.trim()||'']))
      if(!data[fields[0]])throw Error('请填写'+fields[0])
      if(upload)data.效果图=await fileData(upload.files[0])||initial.效果图||''
      if(project){
        if(data.项目开始时间&&data.项目结束时间&&data.项目开始时间>data.项目结束时间)throw Error('结束时间不能早于开始时间')
        if(data.所在区域&&data.所在区域!==row?.所在区域){
          const [省份,地市='',区县='']=data.所在区域.split(/\s*[/\-]\s*/)
          Object.assign(data,{省份,地市,区县})
        }
      }
      if(page.id==='p298')completeImageRecord(data,row)
      if(tab)data.分类=tab
      await api(mode==='add'?path:url(row),mode==='add'?'POST':'PUT',data)
    }else if(mode==='delete'){
      if(!targets.length)throw Error('请先选择记录')
      await api('batch/'+page.id,'POST',{delete:targets.map(r=>r.id)})
    }else if(mode==='import'){
      const file=form.elements.csv.files[0]
      if(!file)throw Error('请选择 CSV 文件')
      const rows=parseCSV(await file.text(),page.columns)
      await api('batch/'+page.id,'POST',{create:rows.map(item=>tab?{...item,分类:tab}:item)})
    }else if(mode==='simulate'){
      if(!targets.length){
        recordEvent('simulate',page.id,label)
        return toast('已在本地模拟'+label)
      }
      const update=targets.map(r=>localChange(label,r,form.elements.choice?.value))
      await api('batch/'+page.id,'POST',{update})
    }else return
    toast(mode==='delete'?'删除成功':'操作成功')
    saved(mode)
  }
}
