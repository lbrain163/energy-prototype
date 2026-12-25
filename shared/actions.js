import { recordEvent } from './events.js'

// Both renderers classify observed labels the same way. Simulations only update local rows.
export function resolveAction(label, hasRow) {
  const text = label.replace(/\s+/g, '')
  if (/导出|下载|导表/.test(text)) return 'export'
  if (text==='上传图片') return 'add'
  if (/导入|上传/.test(text)) return 'import'
  if (/删除|移除/.test(text)) return 'delete'
  if (/新增|^添加|^创建|^新建|^录入|^复制/.test(text)) return 'add'
  if (/^(搜索|重置|查询|刷新)$/.test(text)) return 'refresh'
  if (/查看|详情|明细|预览|分析|记录|日志|趋势|图表|监测|历史|统计/.test(text)) return 'detail'
  if (hasRow && /编辑|修改|配置|设置|维护/.test(text)) return 'edit'
  return 'simulate'
}

function csvValue(input) {
  let text=String(input??'')
  if (/^\s*[=+@-]/.test(text) && !Number.isFinite(Number(text))) text="'"+text
  return '"'+text.replace(/"/g,'""')+'"'
}
export function downloadCSV(page, rows) {
  const columns=page.columns
  const csv=[columns,...rows.map(row=>columns.map(column=>row[column]))]
    .map(fields=>fields.map(csvValue).join(',')).join('\r\n')
  const link = document.createElement('a')
  link.download = page.title+'.csv'
  link.href = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  link.click()
  recordEvent('export',page.id,'导出 CSV')
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

export function parseCSV(text,columns) {
  const source = text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')+'\n'
  const lines=[]
  let line=[], quoted=false, field=''
  for(let i=0;i<source.length;i++){
    const c=source[i]
    if(c==='"'){
      if (quoted && source[i+1]==='"') {field+='"'; i++}
      else quoted=!quoted
    } else if (!quoted && (c===',' || c==='\n')){
      line.push(field.trim())
      field=''
      if(c==='\n'){
        if(line.some(Boolean))lines.push(line)
        line=[]
      }
    } else field+=c
  }
  if(quoted) throw Error('CSV 中的引号未闭合')
  const headers=lines.shift()
  if(!headers?.length || !lines.length)throw Error('CSV 需包含字段名和至少一行数据')
  if(headers.some(h=>!columns.includes(h)) || new Set(headers).size!==headers.length)
    throw Error('请参照本页导出的 CSV，检查字段名和列数')
  if(lines.length>500)throw Error('每次最多导入 500 行')
  return lines.map((values,index)=>{
    if(values.length!==headers.length)throw Error('第 '+(index+2)+' 行的列数与表头不一致')
    return Object.fromEntries(headers.map((key,j)=>[key,values[j]]))
  })
}

// Exact matches prevent a shorter category such as “月” from matching “上月”.
export function filterParams(page, fields, tab, treeKey, branch) {
  const exact={}, filters={}
  for(const [k,v] of Object.entries(fields)) {
    if(v===''||v==null)continue
    const field=page.filters.find(f=>f.key===k)
    if(field?.type==='select')exact[k]=v
    else filters[k]=v
  }
  if(tab)exact.分类=tab
  if(branch)exact[treeKey]=branch
  return {filters:JSON.stringify(filters),exact:JSON.stringify(exact)}
}
export const requiresRows = label=>/批量|选中|删除|开灯|调光|关灯|手动清除|分配策略|策略取消|更换策略|部署设置|人工控制|策略控制|参数更新|编辑策略|重启站点/.test(label)

export function localChange(label,record,selection){
  const update={id:record.id,最近操作:label}
  if(['开灯','关灯','调光'].includes(label)){
    update.照明状态=label==='关灯'?'已关闭':'已开启'
    update.亮度=label==='关灯'?'0%':label==='调光'?selection:'100%'
  }else if(label==='手动清除')update.告警状态='已清除'
  else if(label==='策略取消')update.当前策略='未分配'
  else if(selection){
    const k=['当前策略','策略名称','策略详情','调度策略'].find(key=>key in record)||'当前策略'
    update[k]=selection
  }else if(label==='批量发起')update.上报状态='已发起'
  else if(label==='部署设置')update.执行状态='已部署'
  else if(label==='参数更新')update.最近操作='参数已更新'
  else if(label==='批量调度')update.运行状态='已调度'
  else if(label.endsWith('控制'))update.控制模式=label
  return update
}
export function simulationChoices(label){
  if(label==='调光')return ['25%','50%','75%','100%']
  if(['分配策略','更换策略','编辑策略','批量编辑站点策略'].includes(label))return ['工作日节能','周末节能','夜间模式']
  return []
}
export function detailSummary(label,row,page,rows,total){
  if(row && label==='AI健康度分析'){
    const offline=row.通信状态!=='在线',alert=row.运行状态==='告警'
    return {点位名称:row.点位名称,通信状态:row.通信状态,运行状态:row.运行状态,
      演示健康度:(offline?45:alert?73:98)+' / 100',模拟分析:offline?'通信不可用，当前数据可能已过时':alert?'存在活动告警，建议核对告警明细':'当前监测指标正常'}
  }
  // A row was already fetched by GET /records/{page}/{id}, including AI analysis.
  if(row)return row
  recordEvent('detail',page.id,label)
  const overview={页面:page.title,匹配总数:total,本页条数:rows.length}
  if(!rows.length)return {...overview,提示:'没有符合条件的记录'}
  for(const name of page.columns){
    const values=rows.map(item=>item[name]).filter(v=>v!=null&&v!=='')
    if(!values.length)continue
    if(values.every(v=>Number.isFinite(Number(v)))&&!/编码|编号|主键|电话/.test(name)){
      overview[name+'（本页平均）']=(values.reduce((a,b)=>a+Number(b),0)/values.length).toFixed(2)
    }else overview[name]=[...new Set(values)].slice(0,4).join('、')
  }
  return overview
}

export function completeImageRecord(data,row){
  if(!data.效果图 && !row?.id)throw Error('请上传图片')
  if(!data.效果图)return
  const length=data.效果图.split(',')[1]?.length||0
  data.示意图='查看图片'
  data.文件大小=(length*0.75/1024).toFixed(1)+' KB'
  data.上传时间=new Date().toISOString().slice(0,10)
}
export function freeText(key){
  return /^(客户名称|点位名称|项目名称|分组名称|名称|用户名|姓名|设备名称|策略名称|站点名称|产品名称)$/.test(key)
}
