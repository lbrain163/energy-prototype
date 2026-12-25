// Build the local snapshot from the displayed menu, form labels and anonymized categorical observations.
import { readFileSync, writeFileSync } from 'node:fs'
const json=name=>JSON.parse(readFileSync('reference/'+name+'.json','utf8'))
const menus=json('menus'), observed=json('observations'), responses=json('samples')
const paths=(items,path=[])=>items.flatMap(({id,title,children})=>children?.length?paths(children,[...path,title]):[{id,title,path}])
const regions=[
 ['江苏省','南京市','鼓楼区'],['浙江省','杭州市','西湖区'],['河北省','石家庄市','新华区'],['四川省','成都市','成华区'],
 ['山东省','济南市','历下区'],['广东省','广州市','天河区'],['北京市','北京市','海淀区'],['黑龙江省','哈尔滨市','五常市']
]
const pad=n=>String(n).padStart(2,'0')
const clients=['星河科技','明德医院','启航产业园','云海集团','山海物流','万家商贸'].map(x=>x+'（演示）')
const business=['备电','光伏','油机发电','灯联网','汽车充电','低速充电','储能','能耗']
const dicts={
 所在区域:regions.map(r=>r.join(' / ')),省份:regions.map(r=>r[0]),地市:regions.map(r=>r[1]),区县:regions.map(r=>r[2]),
 所属客户:clients,业务类型:business,行业类型:['政府行业','医疗行业','通信行业','教育行业','金融行业'],
 通信状态:['在线','在线','离线','未连接'],运行状态:['告警','正常','正常','正常'],设备状态:['正常','异常','未绑定'],
 设备类型:['直流智能电表','智能网关','光伏逆变器','蓄电池组','单灯控制器','交流电表'],
 设备厂商:['华北设备厂（演示）','明辉电气（演示）','南方科技（演示）'],
 告警内容:['过温告警','充电过温中度告警','供电欠压轻度告警','开路告警','防雷器故障告警'],告警等级:['三级','二级','四级','一级'],
 点位状态:['正常','维护中','停用'],入网验证状态:['已验证','未验证'],状态:['启用','停用'],
 工单状态:['归档','归档','待接单','待回单','处理中'],审批状态:['待审批','已通过','已驳回'],
 跳转大屏:['是','否'],所属合同:['服务合同 01','服务合同 02'],是否启用:['是','否']
}
const columns={
 p4:'点位名称 通信状态 运行状态 省/市/区 点位编码 详细地址 业务类型 经度 纬度',
 p5:'设备名称 设备编码 点位名称 设备类型 所属客户 业务类型 设备状态 通信状态 运行状态',
 p105:'项目 电表名称 时间 用电量(kWh) 功率(kW) 运行状态',p106:'项目 水表名称 时间 用水量(m³) 运行状态',
 p107:'项目 气表名称 时间 用气量(m³) 运行状态',p108:'项目 支路名称 时间 用电量(kWh) 标煤(kgce)',
 p179:'空调名称 运行状态 通信状态 采集时间 用电量(kWh) 功率(kW)',p180:'空调名称 设备编码 设定温度(℃) 实测温度(℃) 运行状态',p189:'照明名称 采集时间 是否在线 是否开灯 功率(kW)',
 p218:'站点名称 储能单元 电池电压(V) 电池电流(A) 运行状态',p219:'站点名称 运行天数 上线时间 充电量(kWh) 放电量(kWh) 收益(元)',
 p221:'站点名称 电池名称 预警类型 预警等级 预警时间 处理状态',p222:'站点名称 电池名称 采集时间 电流(A) 电压(V) 温度(℃)',p223:'站点名称 电池名称 电池健康度(%) 充电量(kWh) 放电量(kWh)',
 p224:'站点名称 时间 出力(kW) 充电量(kWh) 放电量(kWh)',p259:'项目名称 核算周期 用电量(kWh) 碳排放量(kgCO₂) 减排量(kgCO₂)',
 p124:'项目 系统 时间 供热量(GJ) 费用(元)',p125:'项目 系统 时间 室外温度(℃) 供热量(GJ) 供水温度(℃)',
 p242:'省份 地市 日期 FSU总数 在线数 离线数 在线率',p243:'设备厂商 地市 日期 FSU总数 在线数 离线数 在线率',
 p247:'省份 地市 日期 发电时长(h) 发电次数 油机数量',p249:'点位名称 所在区域 停电时间 停电时长(h) 停电次数',
 p250:'点位名称 采集时间 A相电流(A) B相电流(A) C相电流(A) 不平衡率',
 p277:'客户名称 应用名称 所属项目 业务类型 更新时间 状态',p280:'组件名称 组件类型 业务类型 更新时间 状态',
 p281:'组件名称 组件类型 业务类型 更新时间 状态',p282:'组件名称 组件类型 业务类型 更新时间 状态',p294:'所属客户 页面名称 更新时间 状态',
 p44:'项目名称 设备名称 运行状态 调度策略 执行时间 功率(kW)',p46:'策略名称 所属项目 设备类型 执行时间 状态',
 p48:'省份 地市 所属客户 统计时间 点位数 装机容量(kW) 发电量(kWh) 上网电量(kWh) 消纳电量(kWh)',
 p49:'点位名称 点位编码 省份 地市 统计日期 装机容量(kW) 发电量(kWh) 有效小时数',
 p52:'管理公司 点位名称 业务编码 发电账期 发电量(kWh) 应付金额(元) 结算状态',
 p62:'点位名称 业务编码 账期 发电电量(kWh) 电价(元) 结算电费(元) 审批状态',
 p68:'点位名称 设备名称 设备编码 统计日期 当前功率(kW) 发电量(kWh)',
 p73:'点位名称 设备名称 设备编码 故障类型 故障时间 运行状态',
 p210:'点位名称 设备名称 告警内容 告警级别 告警时间 处理状态',p211:'点位名称 设备名称 告警内容 告警级别 告警时间 结束时间',
 p213:'点位名称 省份 地市 区县 工单编码 工单状态 工单类型 创建时间',
 p300:'姓名 所属组织 角色 状态 创建时间',p301:'主题 发送时间 状态',p305:'名称 类型 更新人 更新时间 状态',
 p311:'参数名称 参数类型 说明 创建时间 状态',p313:'文件名称 文件类型 文件大小 上传时间',p317:'用户名称 所属组织 授权时间 状态',
 p318:'查询名称 数据类型 更新时间',p327:'用户名称 所属组织 在线时间 状态',p328:'日期 数据类型 记录数',p329:'时间 CPU利用率 内存利用率 运行状态',
 p330:'报表名称 报表类型 创建时间 状态',p332:'操作人 模块名称 操作内容 时间 状态',p333:'用户名称 登录时间 登录状态'
}
const dedup=arr=>[...new Set(arr.filter(Boolean))]
const fields=s=>s.split(' ')
const clean=s=>s?.replace(/[?？:：*\s]+$/g,'').replace(/^\*+/,'').trim()
const safe=s=>s && s.length<46&&!/密码|密钥|令牌|token|cookie|secret|(^id$)|[0-9]{8}|https?:|@|账号密码|验证码|<|>/i.test(s)
function makePage(route){
 const {title,id,path}=route,o=observed[id]||{}, numeric=Number(id.slice(1))
 // Late route transitions can leave the preceding work-order table or form on screen.
 const mixed=['p88','p115','p116','p128','p324','p269','p274','p275'].includes(id)
 const raw=mixed?[]:(o.columns||[]).map(clean)
 let cols=dedup(raw.filter(k=>safe(k)&&!/^序号$|^操作$|^选择$|^序$|^#|^全选$|^行号$/.test(k)))
 const hasTable=cols.length>=2
 const chart=id==='p49'||o.chart||(!hasTable&&/统计|趋势|分析|概览|监控|看板|流向|拓扑|概况|预测|仪表盘|能效|总览|用能|调控|绩效|监测|运行|大屏|系统$|能耗|报表|指标|安全/.test(title))
 let kind=id==='p1'?'home':id==='p4'||id==='p5'?'cards':chart?'chart':o.tree?'tree':'table'
 if(!hasTable){
   let standard=chart?'所属项目 设备名称 时间 用电量(kWh) 功率(kW) 运行状态':'名称 所属项目 业务类型 更新时间 状态'
   if(/策略|指令|待办|执行|控制|联动/.test(title))standard='策略名称 所属项目 设备类型 生效时间 执行状态'
   if(path.includes('光伏应用')) standard='点位名称 省份 地市 统计日期 发电量(kWh) 装机容量(kW) 运行状态'
   if(path.includes('油机发电'))standard='点位名称 油机名称 设备编码 发电时长(h) 发电次数 运行状态'
   if(/充电|换电/.test(path[0]))standard='站点名称 设备名称 通信状态 运行状态 充电量(kWh) 订单数'
   if(numeric>=8&&numeric<=14){kind='table';standard='设备名称 设备类型 设备编码 点位名称 点位编码 省份 地市 区县 所属客户 时间 通信状态 运行状态'}
   cols=fields(columns[id]||standard)
 }
 if(id==='g16')kind='empty'
 if(id==='p29')cols=dedup([...cols,'照明状态','亮度'])
 if(id==='p210')cols=dedup(['告警状态',...cols])
 if(id==='p88')cols=fields('所属项目 点位名称 账期 累计发电量(kWh) 异常类型 异常日期')
 if(id==='p5')cols=fields('设备名称 设备编码 点位名称 设备类型 所属客户 业务类型 设备状态 通信状态 运行状态')
 if(['p115','p116','p324'].includes(id))cols=fields('项目 时间 用电量(kWh) 功率(kW) 能源费用(元) 运行状态')
 if(id==='p269')cols=fields('报文名称 设备编码 接收时间 报文类型 处理状态')
 if(['p274','p275'].includes(id))cols=fields('项目名称 所属客户 所在区域 业务类型 创建时间 状态')
 if(id==='p267')cols=dedup(['设备名称','设备编码','点位名称',...cols])
 if(numeric>=8&&numeric<=14&&hasTable)cols=dedup([...fields('设备名称 设备类型 设备编码 点位名称'),...cols])
 const widths=cols.map(c=>o.widths?.[raw.indexOf(c)]||0)
 const actions=dedup((o.actions||[]).map(s=>s.replace(/\s+/g,'')).filter(s=>safe(s)&&!/^查询$|^搜索$|^重置$|^展开$|^收起$|^清空$|^取消$|^返回$|^确定$|^\d+$/.test(s)))
 const writing=actions.some(a=>/新增|添加|新建|创建/.test(a))
 let ops=dedup((o.rowActions||[]).filter(x=>safe(x)&&x.length<=10))
 if(['p210','p211','p306','p319','p269','p274','p275'].includes(id))ops=[]
 if(id==='p1'||id==='g16')ops=[]
 else if(id==='p4')ops=['AI健康度分析','详情']
 else if(!ops.length)ops=writing?['编辑','删除']:['详情']
 const form=id==='p298'?fields('图片名称 业务类型 设备类型 效果图'):dedup((o.form||[]).map(clean).filter(safe))
 if(id==='p266'&&form[0]==='名称')form[0]='点位名称'
 if(id==='p274'&&!actions.includes('新建'))actions.unshift('新建')
 if(id==='p275')ops=['编辑','详情']
 const used=new Set(), filters=[]
 for(const f of ['p88','p128','p269'].includes(id)?[]:o.filters||[]){
   const key=clean(f.label)
   if(!safe(key)||used.has(key))continue
   used.add(key)
   filters.push({...f,key,placeholder:safe(f.placeholder)?f.placeholder:f.type==='select'?'请选择'+key:'请输入'+key})
 }
 if(!filters.length){
   for(const key of cols.slice(0,2))filters.push({key,label:key,type:dicts[key]?'select':'text',placeholder:(dicts[key]?'请选择':'请输入')+key})
 }
 const tabs=dedup((['p324','p88'].includes(id)?[]:o.tabs||[]).filter(s=>safe(s)&&s.length<=16))
 const source=id==='p1'?'首页实测':id==='g16'?'空分组':!o?'仅菜单':o.empty?'未读取到业务内容，使用模拟页':hasTable||kind==='cards'?'已读界面字段':'已读部分控件，模拟布局'
 return {...route,columns:cols,widths,filters,actions,rowActions:ops,form,tabs,kind,source,collapsed:o.collapsed|| (filters.length>8?8:0),headings:(o.headings||[]).filter(safe),sampleCount:o.samples?.length||0,responseCount:responses[id]?.rows?.length||0}
}
const pages=paths(menus).map(makePage)
const records={}
function sample(page,i){
 const j=i+1,seq=pad(j),r=regions[i%regions.length],branch=r[1]+['中心','东部','西郊','南站','港区'][i%5]
 const code=business[i%business.length],prefix=page.path[0]||page.title
 const row={id:String(j)},measures=observed[page.id]?.samples||[]
 const defaults={
  '照明状态':'已关闭','亮度':'0%','告警状态':'处理中','告警类别':['设备异常','通信异常','环境监控'][i%3],
  '信号量':['电压','温度','通信状态'][i%3],'告警详情':dicts.告警内容[i%5],'示意图':'演示图 '+seq,
  '工单标题':branch+'站点维护工单 '+seq,'接单考核':i%2?'超时':'按时','回单考核':'按时',
  '故障类型':['通信中断','站点离线','电池过温'][i%3],'故障来源':i%2?'监控告警':'人工上报',
  '文件大小':(28+j)+' KB','当前策略':'节能模式','项目':'示范园区 '+seq,
  '电表名称':'电表 '+seq,'气表名称':'气表 '+seq,'水表名称':'水表 '+seq,'支路名称':'支路 '+seq,
  城市:r[1],省:r[0],市:r[1],县:r[2],所属区域:r.join(' / '),'省/市/区':r.join(' - '),
  项目名称:branch+'节能改造项目 '+seq,所属项目:branch+'节能改造项目 '+seq,
  点位名称:branch+'示范站 '+seq,站点名称:branch+'示范站 '+seq,详细地址:r[2]+'示范路 '+j+' 号（模拟）',
  点位编码:'ST-2026-'+seq,业务编码:'BIZ-'+seq,设备编码:'DEV-00'+seq,工单编码:'YH-00-01-20261118-'+seq,
  设备名称:dicts.设备类型[i%6]+' '+seq,经度:(116.3+i/100).toFixed(4),纬度:(39.88+i/100).toFixed(4),
  所属客户:clients[i%clients.length],客户名称:clients[i%clients.length],名称:page.title+' '+seq,效果图:'',
  业务类型:prefix==='路灯管理'?'灯联网':code,告警名称:dicts.告警内容[i%5],告警级别:dicts.告警等级[i%4],创建人:'演示用户',更新时间:'2026-12-'+pad(16-i%15)+' 10:26:05',
  说明:'产品评审演示数据',备注:'本地演示',状态:i%4?'启用':'停用',上报状态:i%3?'已上报':'未上报',
  合同名称:'能源服务合同 '+seq,工单类型:['故障处理','设备巡检','停电保障'][i%3],组织名称:r[1]+'分公司',道路名称:'示范路 '+seq
 }
 const field=k=>{
   if(defaults[k]!=null)return defaults[k]
   if(dicts[k])return dicts[k][i%dicts[k].length]
   if(k==='标煤(kgce)')return (Number(field('用电量(kWh)'))*0.1229).toFixed(2)
   if(/身份证|执照|银行账户|邮箱账号|会话编号/.test(k))return '演示-'+seq
   if(/电话|手机|联系方式/.test(k))return '138****'+String(1000+j)
   if(/邮箱/.test(k))return 'demo'+seq+'@example.invalid'
   if(/账号|人员|用户|姓名|负责人|操作人|提交人|处理人|维护人|更新人|联系人/.test(k))return '演示人员 '+seq
   if(/管理公司|分公司|所属组织|组织架构/.test(k))return r[1]+'分公司'
   if(/区域|所属地区/.test(k))return r.join(' / ')
   if(/地址|地点|位置/.test(k))return defaults.详细地址
   if(/时间|日期|时期|账期|月份|截止|有效期|时刻|周期|年月|时间段/.test(k))return '2026-12-'+pad(16-i%15)
   if(/名称|标题|编号|号$|编码|ID|型号|类型|内容|项目|分组|模式|所属|规则|线路|节点|描述|类型|厂商|通道|原因|类别|用途|来源|名称|站点|文本|设备|策略/.test(k)&&!/(数量|总数|数目|次数|台数)/.test(k))return k.replace(/名称|所属|类型/g,'')+' '+seq
   if(/^是否|启用|生效/.test(k))return i%3?'是':'否'
   if(/状态|在线|结果/.test(k))return i%3?'正常':'待处理'
   if(/率|占比|%/.test(k)&&!k.includes('功率'))return (88+(i*3.43)%12).toFixed(2)+'%'
   if(/个|次|数|台|等级|排序/.test(k))return String((j*13+k.length)%87+1)
   if(/单位/.test(k))return 'kWh'
   return (36.2+(j*13.71+k.length*7.29)%90).toFixed(2)
 }
 for(const k of dedup([...page.columns,...page.form,...page.filters.map(f=>f.key),...(page.id==='p213'?fields(columns.p213):[])]))row[k]=field(k)
 if(page.tabs.length)row.分类=page.tabs[i%page.tabs.length]
 for(const f of page.filters)if(f.type==='date')row[f.key]='2026-12-'+pad(16-i%15)
 if(measures.length&&page.id!=='p20')for(const [k,v] of Object.entries(measures[i%measures.length]))if(k in row&&!/省|市|区|客户/.test(k))row[k]=v
 const response=responses[page.id]?.rows?.[i]
 if(response){
   const mappings={serviceTypeName:'业务类型',businessTypeName:'业务类型',stationStatusName:'点位状态',onlineStatusName:'通信状态',runStatusName:'运行状态',deviceTypeName:'设备类型',alarmName:'告警名称'}
   if(response.provinceName&&response.cityName){
     const area=[response.provinceName,response.cityName,'示范区']
     const geo={省份:area[0],地市:area[1],城市:area[1],区县:area[2],所在区域:area.join(' / '),'省/市/区':area.join(' - '),详细地址:'示范区演示路 '+j+' 号（模拟）'}
     for(const [k,v] of Object.entries(geo))if(k in row)row[k]=v
     for(const k of ['点位名称','项目名称'])if(k in row)row[k]=row[k].replace(r[1],area[1])
   }
   for(const [key,field] of Object.entries(mappings))if(response[key]&&field in row)row[field]=response[key]
   if(response.alarmLevel)row.告警等级='一二三四'[Number(response.alarmLevel)-1]+'级'
   if(row.设备名称&&row.设备类型)row.设备名称=row.设备类型+' '+seq
 }
 if(page.id==='p213')row.工单编号=row.工单编码
 return row
}
for(const page of pages){
 const rows=records[page.id]=Array.from({length:page.id==='p1'||page.id==='g16'?0:page.id==='p20'?43:24},(_,i)=>sample(page,i))
 for(const {key,type} of page.filters)if(type==='select')dicts[key]=dedup([...(dicts[key]||[]),...rows.map(r=>r[key])])
}
// Use the same synthetic site and device identifiers in lists, alarms and orders.
for (const [id,rows] of Object.entries(records)) rows.forEach((row,i)=>{
  const site=records.p4[i],device=records.p5[i]
  if(!site || !device)return
  if(row.点位编码||row.点位名称){
    const [province,city,district]=site.所在区域.split(' / ')
    const linked={点位编码:site.点位编码,点位名称:site.点位名称,点位业务编码:site.业务编码,所在区域:site.所在区域,
      所属客户:site.所属客户,省份:province,城市:city,地市:city,区县:district,区域:site.所在区域}
    for (const [k,v] of Object.entries(linked))if(k in row)row[k]=v
    if(row.工单标题)row.工单标题=site.点位名称+'维护工单'
  }
  if((row.设备编码||row.告警设备名称)&&['p210','p211','p213','p267'].includes(id)){
    row.设备编码=device.设备编码
    for(const key of ['告警设备名称','设备名称','设备类型'])if(key in row)row[key]=key==='设备类型'?device.设备类型:device.设备名称
  }
  if(row.告警名称)row.告警详情=row.告警名称
})
for(const page of pages)for(const {key,type} of page.filters)if(type==='select'){
  dicts[key]=dedup([...dicts[key],...records[page.id].map(row=>row[key])])
}
for(const k of Object.keys(dicts))dicts[k]=dedup(dicts[k])
writeFileSync('reference/catalog.json',JSON.stringify({menus,pages,dicts,records,samples:responses}))
console.log(pages.length,'routes /',Object.keys(observed).length,'observed /',Object.values(records).flat().length,'demo records')
