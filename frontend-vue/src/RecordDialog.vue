<script setup>
import {computed, ref, onMounted} from 'vue'
import {request,useWorkbench} from './store'
import {parseCSV,simulationChoices,localChange,completeImageRecord,freeText} from '../../shared/actions.js'
import {recordEvent} from '../../shared/events.js'
const {page,dialog}=defineProps({page:Object,dialog:Object})
const emit=defineEmits(['close','saved'])
const store=useWorkbench()
const {mode,label,row,targets,tab}=dialog
const form=ref(null), input=ref({...row}), error=ref(''), saving=ref(false), upload=ref(null)
const choices=simulationChoices(label),choice=ref(choices[0])
const project=page.id==='p20' && label!=='指标配置'
const endpoint='records/'+page.id
const keys = computed(()=>{
  if (label==='指标配置') return ['亮灯率','节能率','计划用电量','说明']
  return [...new Set((page.form?.length ? page.form : page.columns)
    .map(key=>key.replace(/[?？:：*\s]+$/g,'').replace(/^\*+/,'')))].filter(Boolean)
})
const required=key=>key===keys.value[0]
const viewKeys=computed(()=>Object.keys(row||{}).filter(k=>k!=='id'))
const region=()=>[row?.省份,row?.地市,row?.区县].filter(Boolean).join(' / ')||undefined
if(project) input.value={业务类型:'灯联网',行业类型:'政府行业',所在区域:region(),...row}
function options(key){
  if(freeText(key))return []
  const staticOptions={
    '跳转大屏':['是','否'],'所属合同':['演示合同 01','演示合同 02'],
    '行业类型':['政府行业','教育行业','医疗行业'],'业务类型':['灯联网','光伏','备电'],
    '所属客户':['演示客户 01','演示客户 02'],'所在区域':['北京市 / 北京市 / 海淀区','江苏省 / 南京市 / 鼓楼区']
  }
  const list=store.catalog.dicts[key] || staticOptions[key] || []
  return list.length ? [...new Set([...list,input.value[key]])].filter(Boolean) : []
}
function pick(){
  input.value.经度='116.397'
  input.value.纬度='39.908'
  store.flash('已填入演示坐标')
}
function image(event){
  const file = event.target.files[0]
  if(!file)return
  if(!['image/png','image/jpeg'].includes(file.type) || file.size>512*1024){
    error.value='请选择 512 KB 以内的 PNG 或 JPG 图片'
    return
  }
  const reader=new FileReader()
  reader.onload=()=>{ input.value.效果图=reader.result; if(page.id==='p298'&&!input.value.图片名称)input.value.图片名称=file.name; error.value='' }
  reader.onerror=()=>{error.value='图片读取失败'}
  reader.readAsDataURL(file)
}
onMounted(()=>form.value?.focus())
async function submit(){
  if(saving.value) return
  error.value=''
  const path=id=>endpoint+'/'+encodeURIComponent(id)
  saving.value=true
  try{
    if(mode==='detail') return emit('close')
    if(mode==='edit'||mode==='add'){
      const data=Object.fromEntries(keys.value.map(k=>[k,input.value[k]??'']))
      if(!String(data[keys.value[0]]??'').trim())throw Error('请填写'+keys.value[0])
      if(project){
        if(data.项目开始时间 && data.项目结束时间 && data.项目结束时间<data.项目开始时间)throw Error('结束时间不能早于开始时间')
        if(data.所在区域 && data.所在区域!==row?.所在区域){
          const [省份,地市='',区县='']=data.所在区域.split(/\s*[/\-]\s*/)
          Object.assign(data,{省份,地市,区县})
        }
      }
      if(page.id==='p298')completeImageRecord(data,row)
      if(tab) data.分类=tab
      if(mode==='add') await request(endpoint,'POST',data)
      else await request(path(row.id),'PUT',data)
    } else if(mode==='delete'){
      if(!targets.length)throw Error('请先选择记录')
      await request('batch/'+page.id,'POST',{delete:targets.map(r=>r.id)})
    } else if(mode==='import'){
      if(!upload.value)throw Error('请选择 CSV 文件')
      const data=parseCSV(await upload.value.text(),page.columns)
      await request('batch/'+page.id,'POST',{create:data.map(item=>tab?{...item,分类:tab}:item)})
    } else {
      if(targets.length)await request('batch/'+page.id,'POST',{update:targets.map(r=>localChange(label,r,choice.value))})
      if(!targets.length) {
        recordEvent('simulate',page.id,label)
        store.flash('已在本地模拟'+label)
        return emit('close')
      }
    }
    emit('saved',mode)
  }catch(e){ error.value=e.message }
  finally{saving.value=false}
}
</script>

<template>
  <div class="wb-overlay" @click.self="!saving && emit('close')">
    <form ref="form" class="wb-dialog" role="dialog" aria-modal="true" :aria-label="label"
          :class="{small:['delete','simulate','import'].includes(mode)}" @submit.prevent="submit"
          @keydown.esc.stop="!saving && emit('close')" tabindex="-1" novalidate>
      <header>{{project && ['add','edit'].includes(mode) ? page.title:label}}</header>
      <p v-if="mode==='delete'">确定删除{{ targets.length }}条记录吗？</p>
      <p v-else-if="mode==='simulate'">确定在本地模拟“{{label}}”{{targets.length?'（'+targets.length+' 条记录）':''}}吗？不会向外部系统发送指令。<span v-if="choices.length" class="wb-select"><select v-model="choice" name="choice"><option v-for="c in choices" :key="c">{{c}}</option></select></span></p>
      <div v-else-if="mode==='import'">
        <p>请按本页导出格式选择 CSV 文件。</p>
        <p><input type="file" accept=".csv,text/csv" @change="upload=$event.target.files[0]"></p>
      </div>
      <div v-else-if="mode==='detail'" class="wb-details">
        <div v-for="k in viewKeys" :key="k">
          <span>{{k}}</span>
          <img v-if="k==='效果图' && row?.[k]?.startsWith('data:image/')" :src="row[k]" alt="效果图" width="90">
          <template v-else>{{ row?.[k]??'—' }}</template>
        </div>
      </div>
      <div v-else class="wb-form" :class="{project}">
        <template v-for="key in keys" :key="key">
          <label class="wb-field" :class="{wide:key==='详细地址'||key==='跳转大屏','wb-remark':/说明|备注/.test(key),'wb-tall':key==='效果图'}">
            <span :title="key" :class="{required:required(key)||project && ['所属客户','所在区域','行业类型','经度','纬度','业务类型','效果图'].includes(key)}">{{key}}{{project && ['所在区域','业务类型','跳转大屏','项目开始时间','项目结束时间','所属合同','效果图'].includes(key)?'':':'}}</span>
            <div v-if="key==='效果图'" class="wb-upload">
              <input type="file" name="效果图" accept="image/png,image/jpeg" @change="image">
              <img v-if="input[key]?.startsWith('data:image/')" :src="input[key]" alt="点击更换">
              <template v-else>＋</template>
            </div>
            <textarea v-else-if="/备注|说明/.test(key)" v-model.trim="input[key]" :name="key" :placeholder="'请输入'+key"></textarea>
            <div v-else-if="options(key).length" class="wb-select">
              <select v-model="input[key]" :name="key" :class="{blank:!input[key]}" :disabled="project && ['行业类型','业务类型'].includes(key)">
                <option :value="undefined">请选择</option>
                <option v-for="o in options(key)" :key="o" :value="o">{{o}}</option>
              </select>
            </div>
            <input v-else v-model.trim="input[key]" :name="key" :required="required(key)" :type="project && key.includes('时间')?'date':'text'" :placeholder="'请输入'+key">
          </label>
          <div v-if="project && key==='纬度'" style="grid-column:span 2;padding-left:43px">
            <button type="button" class="wb-btn primary" @click="pick">拾取经纬度</button>
          </div>
        </template>
      </div>
      <div v-if="error" class="wb-error" role="alert">{{error}}</div>
      <footer>
        <button type="button" class="wb-btn" :disabled="saving" @click="emit('close')">{{mode==='detail'?'关闭':'取消'}}</button>
        <button type="submit" class="wb-btn primary" :disabled="saving" v-if="mode!=='detail'">{{mode==='add'||mode==='edit'?'保存':'确定'}}</button>
      </footer>
    </form>
  </div>
</template>
