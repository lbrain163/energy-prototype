import { apiFetch, recordEvent } from './events.js'

// 大屏的画布坐标以 1920 × 1080 为基准。底图保持原比例，面板随容器缩放。
const art = '../shared/art/'
const asset = (src, cls = '') => '<img alt="" class="'+cls+'" draggable="false" src="'+art+src+'">'
const topicIcon = name => '<img alt="" draggable="false" src="../shared/topic/'+name+'.png">'
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
const button = (action, label, classes='', title='') =>
  '<button type="button" data-e="'+esc(action)+'" class="'+classes+'"'+(title?' title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+label+'</button>'
const section = (title, extra='') => '<div class="es-heading">'+title+extra+'</div>'
const timeTabs = () => '<div class="es-period">'+['当日','当月','当年'].map((label,i) => button('period:'+i,label,i===0?'on':'')).join('')+'</div>'
const nav = (name, current) => button('navigate:'+(name==='全景展示'?'panorama':name.replace(/--$/,'')),name,current===name?'on':'')
const extraPages = ['供暖节能--','换电管理','低速充电','视频监控','全景大屏']
const types = ['发电','备电','换电','低速充电','视联类','光伏','汽车充电','能耗','灯联网','照明节能','储能','综合用电']
const marks = [
  ['黑龙江',1484,228,2179],['内蒙古',1175,350,4065],['吉林',1450,370,10267],['辽宁',1369,444,5257],
  ['新疆',520,442,3222],['北京',1228,477,1425],['天津',1249,503,2041],['河北',1184,541,7980],
  ['山西',1134,552,3913],['宁夏',995,561,470],['山东',1268,587,2248],['甘肃',941,596,3653],
  ['青海',764,606,881],['陕西',1057,618,3790],['河南',1164,657,11458],['江苏',1298,681,10173],
  ['安徽',1246,714,9314],['西藏',590,720,739],['上海',1342,732,67],['湖北',1134,735,4019],
  ['四川',916,744,8216],['重庆',1034,758,9514],['浙江',1312,784,5635],['湖南',1121,823,18339],
  ['江西',1212,823,1362],['贵州',1011,843,4317],['福建',1264,864,1304],['云南',888,891,9420],
  ['广西',1054,920,6494],['广东',1160,933,2346],['海南',1076,1032,724]
]
const mapCount = (value, index, filter) => filter < 0 ? value : Math.ceil(value * ((index+1)*(filter+3)%23+2)/46)
function header(current) {
  const group = (label, entries) => '<div class="es-nav-group">'+
    button('dropdown',label+' <span>⌄</span>',entries.includes(current)?'on':'')+
    '<div>'+entries.map(x=>nav(x,current)).join('')+'</div></div>'
  return '<div class="es-header">'+
    button('navigate:nav',asset('icon_banner_tab.svg')+'平台导航','es-switch')+
    '<div class="es-head-left">'+['全景展示','监测告警','油机发电','照明节能'].map(x=>nav(x,current)).join('')+
    group('能耗管理',['能耗计量','供暖节能'])+'</div>'+
    '<div class="es-title">铁塔能源管家平台</div>'+
    '<div class="es-head-right">'+['路灯节能','光伏发电','备电管理','汽车充电'].map(x=>nav(x,current)).join('')+
    group('更多',extraPages)+button('navigate:workbench','工作台')+'</div>'+
    '<div class="es-toolbar">'+button('user',asset('humanImg.png'),'','铁塔账号')+
    button('navigate:p210','<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 18h14l-1-2V9a6 6 0 0 0-12 0v7ZM9 20q3 5 6 0M12 1v2"/></svg><sup>99+</sup>','','消息')+
    button('fullscreen',asset('icon_banner_big.svg'),'','切换全屏')+
    button('navigate:login',asset('icon_banner_out.svg'),'','退出登录')+'</div></div>'
}
function resource() {
  const rows=[['光伏汇流箱',55358,'光伏适配器',220079],['直流智能电表',55215,'光伏逆变器',1508],['叠光控制器',27,'光伏优化器',55]]
  return section('资源概览')+
    button('navigate:p4',asset('icon_stationg.png')+'点位总数（个）<b>154798</b>','es-resource')+
    '<div class="es-devices">'+button('navigate:p5',asset('icon_equ.png')+'设备总数（个）<b>910874</b>','es-resource')+
    rows.map(row=>'<div>'+[0,2].map(i=>button('detail:'+row[i+1],esc(row[i])+'<strong>'+row[i+1]+'</strong>')).join('|')+'</div>').join('')+'</div>'
}
function power() {
  return section('油机发电',timeTabs())+
    '<div class="es-production">'+button('navigate:p93','发电总时长<b data-es-hours>1200071.25</b><small>h</small>')+
    button('navigate:p94','发电总次数<b data-es-times>983</b><small>次</small>')+'</div>'
}
function solar() {
  const block = (yoy, mom, a, b, num1, num2) => '<div class="es-solar-row"><div>'+
    [yoy,mom].map((v,i)=>'<span>'+(i?'环比':'同比')+'<b>'+v+'%</b><i class="'+(v<0?'down':'up')+'"></i></span>').join('')+
    '</div>'+button('navigate:光伏发电','<span>'+a+'(kW.h)<b>'+num1+'</b></span><span>'+b+'(kW.h)<b>'+num2+'</b></span>')+'</div>'
  return section('光伏发电')+block('-100.00','-100.00','今日','昨日',0,'1074797.43')+block('100.00','-61.53','本月','上月','4415416.56','11477191.39')
}
function alarm() {
  return section('告警总览')+'<div class="es-alarm">'+
    button('navigate:p210','今日告警数量<b>0</b>')+
    button('navigate:p211','今日告警完结率<b>0.00 <small>%</small></b>')+
    button('navigate:p210','今日告警处理中<b>0</b><i></i>')+
    ['当月告警数量','当月告警处理中','当月告警完结率'].map((text,i)=>
      button('navigate:'+(i===1?'p210':'p211'),'<b>'+[276,47,82.97][i]+' <small>'+(i===2?'%':'个')+'</small></b>'+text)).join('')+
    '</div>'
}
function lists() {
  return section('实时告警')+'<div class="es-alarm-list"><div class="es-row"><span>等级</span><span>点位名称</span><span>内容</span><span>时间</span></div>'+
    '<div class="es-feed" data-feed="p210"></div></div>'+section('工单管理')+'<div class="es-feed es-orders" data-feed="p213"></div>'
}
const alarmItems = ['过温告警','充电过温中度告警','供电欠压轻度告警','开路告警','模块过流告警','防雷器故障告警','高温告警']
const examples = id => alarmItems.map((type,i) => id==='p210'
  ? [2+i%3,'示范点位 '+(101+i),type,'2026-12-16']
  : ['抢修工单 '+(101+i),['归档','待接单','待回单'][i%3],'2026-11-18 17:32:2'+i,'示范区 · 能源站 '+(i+1)])
function renderRows(id, rows) {
  const render = id==='p210'
    ? row=>button('navigate:p210',row.map((value,j)=>'<span class="'+(j===0?'lv-'+parseInt(value):'')+'">'+esc(value)+'</span>').join(''),'es-row',row.slice(1).join(' '))
    : row=>button('navigate:p213','<b>'+esc(row[0])+'</b><em>'+esc(row[1])+'</em><time>'+esc(row[2])+'</time><span>'+esc(row[3])+'</span>','','工单详情')
  if(!rows.length) return '<div class="es-empty">暂无数据</div>'
  const items = rows.map(render).join('')
  return '<div class="'+(rows.length>4?'es-flow':'')+'">'+items+(rows.length>4?items:'')+'</div>'
}
function weather() {
  return '<div class="es-weather">'+button('weather','<span>⛅</span> <strong>−6°C</strong> 多云 <span>南风2级 ﹀</span> <span>优&nbsp; 0</span>')+
    '<div class="es-search"><select aria-label="搜索类型"><option>区域</option><option>点位</option><option>设备</option></select>'+
    '<select aria-label="选择区域"><option value="">请选择</option>'+marks.map(([region],i)=>'<option value="'+i+'">'+region+'</option>').join('')+'</select>'+
    '<input type="search" hidden placeholder="请输入关键词" aria-label="点位或设备">'+button('search','<i></i>','','搜索')+'</div></div>'
}
function tools() {
  return '<div class="es-tools">'+button('intro','<div>▣</div>介绍视频','es-movie')+
    '<div class="es-map-choice">'+['常规地图','卫星地图'].map((label,i)=>button('layer:'+i,'<span>'+label+'</span>',i?'on':'')).join('')+'</div>'+
    '<div class="es-zoom"><span>5</span>'+button('zoom:1','＋','','放大')+button('zoom:-1','−','','缩小')+'</div>'+
    '<div class="es-ruler"><i></i><span>500 km</span></div>'+
    '<div class="es-mode">'+button('mode:statistics','统计模式')+button('mode:map','地图模式','on')+'</div></div>'
}
function categories() {
  const icons = ['0_l','1_l','2','4','1_l','7_l','8_l','12','1_l','1_l','1_l','0_l']
  return '<div class="es-types">'+button('toggle:bottom',asset('sq_icon.png'),'es-bottom-btn','折叠分类')+
    '<div>'+types.map((type,i)=>button('category:'+i,'<span>'+asset(icons[i]+'.png')+'</span>'+type)).join('')+'</div></div>'
}
function panels(current) {
  const custom = topics[current]
  return '<div class="es-sidebar es-a">'+(custom?topicSummary(custom):resource()+power()+solar())+
    button('toggle:left','','es-side-btn','折叠左侧栏')+'</div>'+
    '<div class="es-sidebar es-b">'+(custom?topicDetails(custom):alarm()+lists())+
    button('toggle:right','','es-side-btn','折叠右侧栏')+'</div>'
}

// 专题页只共用结构，业务指标、状态、图例及工作台链接独立配置。
const topics = {
  '监测告警':['alert','实时告警','告警名称、点位名称、设备名称','p210',-1],
  '油机发电':['generator','油机列表','请输入油机编码','p92',0],
  '光伏发电':['solar','运行清单','请输入站点名称','p11',5],
  '备电管理':['backup','点位列表','请输入内容','p8',1],
  '汽车充电':['car','充电枪设备列表','请输入设备名称','p200',6],
  '低速充电':['car','充电枪设备列表','请输入设备名称','p203',3],
  '照明节能':['light','项目分布','请输入项目名称','p35',9],
  '路灯节能':['road','能耗数据','请输入项目名称','p14',8],
  '能耗管理':['energy','项目列表','请输入项目名称','p103',7],
  '能耗计量':['energy','项目列表','请输入项目名称','p103',7],
  '综合用电':['energy','项目列表','请输入项目名称','p194',11],
  '供暖节能':['energy','供暖项目列表','请输入项目名称','p124',7],
  '换电管理':['swap','换电柜列表','请输入设备名称','p206',2],
  '视频监控':['camera','设备列表','请输入设备名称','p13',4]
}
function donut(center, entries, colors='#22c7e6 0% 74%,#75bc48 74%') {
  return '<div class="es-chart"><div class="es-ring" style="--ring:'+colors+'"><b>'+center+'</b></div><div>'+
    entries.map(([text,val])=>'<p>'+text+'<span>'+val+'</span></p>').join('')+'</div></div>'
}
function columns(data, labels, units='') {
  const max = Math.max(1,...data.flat())
  return '<div class="es-column-chart"><span>'+units+'</span>'+data.map((pair,i) =>
    '<div title="'+labels[i]+'　'+pair.join(' / ')+'">'+pair.map(n=>'<i style="height:'+(Math.max(.7,n/max*90))+'%"></i>').join('')+
    '<small>'+labels[i]+'</small></div>').join('')+'</div>'
}
const days=['12-11','12-12','12-13','12-14','12-15','12-16','12-17']
function lightingCharts(root) {
  const charts = []
  const hours = Array.from({length:25}, (_, i)=>i+'时')
  for (const el of root.querySelectorAll('.es-energy-plot')) {
    const hourly = el.dataset.series==='hourly'
    const plot = window.echarts.init(el)
    const label = {color:'#cbdbe8', fontSize:11, hideOverlap:true}
    plot.setOption({
      animation:false,
      color:hourly ? ['#16bfff'] : ['#2b91ed','#a99a00'],
      grid:hourly ? {left:42,right:16,top:59,bottom:35} : {left:48,right:12,top:46,bottom:29},
      tooltip:{trigger:'axis',confine:true,renderMode:'richText'},
      legend:hourly ? {show:false} : {top:11,textStyle:label,itemWidth:13,itemHeight:10},
      title:hourly ? {text:'峰值  0  kwh',left:9,top:7,textStyle:{...label,fontWeight:400}} : undefined,
      xAxis:{type:'category',data:hourly?hours:days,axisTick:{show:false},
        axisLabel:{...label,interval:hourly?2:0},axisLine:{lineStyle:{color:'#65829b'}}},
      yAxis:{type:'value',min:0,max:hourly?11:1500,splitNumber:hourly?4:3,
        axisLabel:{...label,formatter:val=>String(Math.round(val))},
        splitLine:{lineStyle:{type:'dashed',color:'#ffffff20'}}},
      series:hourly ? [{name:'用电量',type:'line',symbolSize:8,data:hours.map(()=>0)}] :
        [[0,0,0,0,324,101,0],[1036,1091,1064,1050,1260,1398,0]].map((data,i)=>({
          name:i?'改造后':'改造前',type:'bar',data,barWidth:13,itemStyle:{borderRadius:[3,3,0,0]}
        }))
    })
    charts.push(plot)
  }
  return ()=>charts.forEach(chart=>chart.dispose())
}
const tabPair = () => '<div class="es-period es-pair">'+button('controller:0','集中控制器','on')+button('controller:1','单灯控制器')+'</div>'
function topicSummary([kind,,,page]) {
  const total=(label,value,unit)=>button('navigate:'+page, label+'<b>'+value+' <small>'+unit+'</small></b>','es-total-card')
  const online=(a,b,label='在线',offline='离线')=>'<div class="es-online">'+[a,b].map((v,i)=>button('navigate:'+page,
    (i?offline:label)+'<b>'+v+'</b>'+(['car','swap'].includes(kind)?'<small>• '+(i?'离线率':'在线率')+'</small>':''))).join('')+'</div>'
  const monitor=(label,unit,n,m,normal)=>section(label)+'<div class="es-monitor">'+online(n,m,'正常/'+unit,'告警/'+unit)+
    '<div>'+topicIcon('running')+'<span>运行正常率 <b>'+normal+'%</b></span><span>运行异常率 <b>'+(100-normal).toFixed(1)+'%</b></span></div></div>'
  const carCard = (label,unit) => button('navigate:'+page,'<span>'+label+'<small>本月 <i>▲</i> '+unit+'</small></span><b>个</b>','es-total-card es-charger')
  const roadCard = (label,name) => button('navigate:'+page,
    '<span>'+label+'<b>0 <small>%</small></b></span><div><small>'+(label==='亮灯率'?'亮灯数':'在线数')+'<b>0个</b></small><small>'+name+'<b>0个</b></small></div>','es-total-card es-road-card')
  switch(kind) {
    case 'alert':
      return monitor('点位监测','个',89871,64927,58.1)+monitor('设备监测','台',668291,331471,66.8)+
        '<div class="es-device-list"><div>设备类型<span>正常/台</span><span>告警/台</span></div>'+
        ['光伏适配器','光伏汇流箱','直流智能电表','蓄电池','智能电表','充电桩'].map((v,i)=>button('navigate:p5',v+'<span>'+[210042,51015,53545,17832,33312,913][i]+'</span><span>'+[10037,4343,1670,775,391,50][i]+'</span>')).join('')+'</div>'+
        section('告警等级分布')+donut(18903,[['一级告警',856],['二级告警',4405],['三级告警',11141],['四级告警',2499]],'#fb655b 0% 4.5%,#ff984e 4.5% 27.8%,#ffce00 27.8% 86.8%,#229ada 86.8%')
    case 'generator':
      return section('油机概况')+total('油机总数',22355,'个')+online('17011 台','5344 台')+section('油机发电')+
        donut(17011,[['未发电',16028],['发电中',983]],'#229ada 94.2%,#69c335 94.2%')+'<div class="es-power-box">'+power()+'</div>'+
        section('油机近7日发电次数TOP3')+'<div class="es-places">'+['四川省','广西壮族自治区','浙江省'].map((v,i)=>button('navigate:p97',topicIcon(['silver','gold','bronze'][i])+v+'<strong>'+[213,531,59][i]+' 次</strong>')).join('')+'</div>'
    case 'solar':
      return section('光伏概览')+total('光伏总数（个）','','座')+online('0 台','0 台','站点在线','站点离线')+
        '<div class="es-production">'+button('navigate:p11','装机容量<b>0</b>kW')+'</div>'+section('运行分析')+
        '<div class="es-production">'+button('navigate:p48','当前功率<b>0</b>kW')+'</div>'+
        ['今日 昨日','本月 上月','本年 上年'].map(labels=>'<div class="es-solar-row"><div><span>同比<b>—</b></span><span>环比<b>—</b></span></div>'+
          button('navigate:p49',labels.split(' ').map(label=>'<span>'+label+'(kW.h)<b>—</b></span>').join(''))+'</div>').join('')
    case 'backup':
      return section('点位监测')+total('点位总数（个）','--','')+'<div class="es-triple">'+['正常','告警','未知'].map(label=>button('navigate:p8','点位'+label+'数量（个）<b>--</b>')).join('')+'</div>'+
        donut('—',[['正常',''],['告警',''],['未知','']],'#388eca66 100%')+section('设备在线率TOP5')+'<div class="es-empty">暂无数据</div>'+
        section('备电服务统计')+columns([[3,5],[2,6],[0,0],[0,0],[8,39],[29,19],[8,2],[0,0],[0,0],[0,0],[0,0],[0,0]],Array.from({length:12},(_,i)=>i+1),'停电次数 · 备电时长')
    case 'car':
    case 'swap':
      return section('资源概览')+carCard(kind==='car'?'充电场站数':'换电场站数','座')+carCard(kind==='car'?'充电枪数':'换电柜数','个')+
        section(kind==='car'?'充电枪监测':'换电柜监测')+online('— 台','— 台','在线数','离线数')+
        donut(0,[['空闲',''],[kind==='car'?'充电中':'使用中',''],['异常 / 离线','']],'#cfdbef 100%')+
        section((kind==='car'?'充电量':'换电量')+'/次数变化趋势','<select aria-label="变化趋势周期"><option>近七日</option><option>近三十日</option></select>')+
        '<div class="es-empty" data-range>暂无数据</div>'
    case 'light':
      return section('总节电率')+'<div class="es-saved"><b>−62.24<small>%</small></b>总节电率</div>'+
        '<div class="es-gauge">总项目数<b>24</b></div><div class="es-gauge">总设备数<b>165</b></div>'+
        section('碳减总排量')+'<div class="es-carbon"><i></i><span>总碳减排量<b>−394488.23 <small>kg</small></b></span></div>'+
        section('改造前后数据统计')+'<div class="es-energy-plot" data-series="days"></div>'
    case 'road':
      return section('灯控总览')+roadCard('亮灯率','灯具总数')+roadCard('在线率','集控总数')+roadCard('在线率','灯控总数')+
        section('灯控统计')+'<div class="es-production">'+button('navigate:p14','灯杆总数<b>0</b>个')+'</div>'+
        donut(topicIcon('road-meter'),[],'#cfdbef 100%')+section('近七日设备运行图',tabPair())+columns(days.map(()=>[0]),days,'告警数（次）')
    default:
      return section('资源概览')+total(kind==='camera'?'摄像头总数':'项目总数','—','个')+online('— 台','— 台')+
        section('设备状态')+donut('—',[['在线',''],['离线',''],['告警','']],'#cfdbef 100%')+section('近七日运行统计')+columns(days.map(()=>[0]),days)
  }
}
function topicDetails([kind,title,placeholder]) {
  const kindAlert = kind==='alert'
  let before=''
  if(kind==='backup') before=section('告警信息')+button('navigate:p210','今日告警数量<b>0</b>','es-today-alert')+
    '<div class="es-alarm-list"><div class="es-row"><span>等级</span><span>告警名称</span><span>点位名称</span><span>时间</span></div><div class="es-feed" data-feed="p210"></div></div>'
  if(kind==='car'||kind==='swap'||kind==='solar') before=section(kind==='solar'?'发电量TOP5':kind==='car'?'充电排名Top5':'换电排名Top5',
    kind==='solar'?'':'<select aria-label="排名指标"><option>日均充电量</option><option>累计充电量</option></select>')+'<div class="es-empty" data-rank>暂无数据</div>'
  if(kind==='light') before=section('今日节电率')+'<div class="es-saved"><b>0<small>%</small></b>今日节电率</div><div class="es-saved-row"><span>0 kwh<br>今日节电量</span><span>0 kg<br>今日碳减排量</span></div>'+
    section('24小时用电明细')+'<div class="es-energy-plot" data-series="hourly"></div>'
  if(kind==='road') return section('最新告警')+'<div class="es-feed" data-feed="p210"></div>'+section('告警统计',tabPair())+
    '<div class="es-triple">'+['设备总数','告警设备数','告警率'].map((text,i)=>button('navigate:p14',topicIcon(['road-online','road-active','road-rate'][i])+'<b>0'+(i===2?' %':'')+'</b>'+text)).join('')+'</div>'+donut(0,[],'#cfdbef 100%')+section(title)+
    ['昨日','本月','上月','总'].map(v=>button('navigate:p31','<span>'+v+'能耗(KWH)</span><span>额定能耗(KWH)</span><span>节能率(%)</span><b>0</b><b>0</b><b>0</b>','es-kwh')).join('')
  return before+section(title)+(kind==='light'?'<div class="es-list-head">省市区<span>节电量　项目数</span></div>':
    '<div class="es-filter"><input type="search" placeholder="'+placeholder+'" aria-label="'+placeholder+'">'+button('topic-search','⌕','','查找')+
    '<select aria-label="筛选状态"><option value="">'+(kindAlert?'全部':'请选择')+'</option>'+
    (kindAlert?['一级告警','二级告警','三级告警','四级告警']:['在线','离线']).map((v,i)=>'<option value="'+(i+1)+'">'+v+'</option>').join('')+'</select></div>')+
    '<div class="es-results"></div><div class="es-pager"></div>'
}
const keysFor = (row, pattern, fallback='') => row?.[Object.keys(row).find(key=>pattern.test(key))] || fallback
function normalizeFeed(id,row,i) {
  const sample = examples(id)[i%alarmItems.length]
  if(id==='p210') {
    const level = keysFor(row,/等级|level/,sample[0])
    return [
    parseInt(level)||Math.max(1,['','一','二','三','四'].findIndex(s=>s&&String(level).includes(s))),
    keysFor(row,/点位名称|站点名称|site/,sample[1]),
    keysFor(row,/告警名称|告警内容|名称|name/,sample[2]),
    String(keysFor(row,/时间|日期|time|date/,sample[3])).slice(0,10)
    ]
  }
  return [row['工单标题']||keysFor(row,/工单名称|工单编号|工单编码|name/,sample[0]), keysFor(row,/状态|status/,sample[1]),
    keysFor(row,/时间|日期|time|date/,sample[2]),keysFor(row,/地址|地点|点位名称|address/,sample[3])]
}
const extra = kind => kind==='car' ? '<div class="es-carbon-cards">'+['减少CO2排放 (kg)','减少汽油消耗 (kg)','相当于植树 (百棵)'].map((text,i)=>'<div>'+topicIcon(['car-co2','car-fuel','car-tree'][i])+text+'</div>').join('')+'</div>' : ''
const accountWidget = '<div class="es-account">'+button('account','<svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" fill="white"/><circle cx="10" cy="7" r="3" fill="#ff696b"/><path d="M4 16a6 6 0 0 1 12 0" fill="#ff696b"/></svg>»','','切换账号显示')+'<span>铁塔账号</span><span>demo</span></div>'
const heat = [55,199,247,220,259,221,162,635,498,33,157,86,116,469,192,743,1099,45,6,256,974,114,10,1659,17,313,24,903,1314,11,23]
const diesel = [7,222,88,31,419,1,0,7,2,283,8,1014,0,501,16,2,113,31,0,89,3477,6478,1,1559,0,152,3,116,5039,12,5]
const saved = {3:2,6:1,7:13,13:5,16:1,20:1,28:1}
function markerValue(kind, index, filter) {
  if(filter>=0)return mapCount(marks[index][3],index,filter)
  if(kind==='alert')return heat[index]
  if(kind==='generator')return diesel[index]
  if(kind==='light')return saved[index]
  if(kind==='panorama')return marks[index][3]
  return 0
}
function listItems(kind,items) {
  if(kind==='light')return ['河北','陕西','江苏','辽宁','天津','四川'].map((name,i)=>[name, [13,5,1,2,1,1][i],'—',i%2+1])
  if(!items) items = kind==='alert'||kind==='generator'?Array.from({length:28},(_,i)=>({id:1000+i})):[]
  return items.map((row,i)=>{
    const status = keysFor(row,/在线状态|通信状态|工作状态|status/,i%4===2?'离线':'在线')
    const name = keysFor(row,/设备名称|点位名称|站点名称|项目名称|名称|name/,'示范点位 '+(101+i))
    if(kind==='alert') {
      const [level,location,alarm,date] = normalizeFeed('p210',row,i)
      return [alarm,location,date,level]
    }
    const code=keysFor(row,/油机编码|设备编码|编码|code/,row.id)
    return [kind==='generator'?'油机 '+code:name,kind==='generator'?name:code,status,String(status).includes('离线')?2:1]
  })
}

export function mountScreen(el,{navigate, catalog, id='panorama'}) {
  const current=Object.hasOwn(topics,id)||id==='全景大屏'?id:'全景展示'
  const pageId=current==='全景展示'?'panorama':current
  recordEvent('visit',pageId)
  const topic=topics[current]
  const kind=topic?.[0]||'panorama'
  const root=document.createElement('div')
  root.className='es-root es-'+kind
  root.innerHTML='<div class="es-world"><div class="es-surface"><div class="es-terrain"></div><div class="es-pins"></div></div></div>'+
    '<div class="es-screen"><div class="es-bg"></div>'+header(current)+weather()+tools()+panels(current)+extra(kind)+
    (['panorama','alert'].includes(kind)?categories():'')+
    '<div class="es-stats" hidden></div><div class="es-pop" role="dialog" hidden></div><div class="es-coords">经度：0 纬度：0</div>'+
    button('navigate:p319','<video muted autoplay loop playsinline src="../shared/art/mascot.webm"></video>','es-mascot','数字人')+'</div>'+accountWidget
  el.replaceChildren(root)
  const find=selector=>root.querySelector(selector)
  const all=selector=>[...root.querySelectorAll(selector)]
  const world=find('.es-world'), surface=find('.es-surface'), screen=find('.es-screen')
  const disposePlots=lightingCharts(root)
  const stats=find('.es-stats'), pop=find('.es-pop')
  const [searchType,region]=all('.es-search select'), keyword=find('.es-search input')
  const abort=new AbortController()
  const {signal}=abort
  const go=target=>navigate(target)
  const panel=(title,body,detailLabel)=>{
    pop.innerHTML='<strong>'+esc(title)+'</strong>'+button('close','×','es-close','关闭')+body
    pop.hidden=false
    if(detailLabel)recordEvent('detail',pageId,detailLabel)
  }
  const link=(page,label)=>button('navigate:'+page,esc(label),'es-link')
  let level=5, zoom=1, dx=0,dy=0,drag=null,filter=-1,focus=-1,pageNo=1
  let vector=kind==='road', rows=listItems(kind,null), searchId=0
  const count=i=>markerValue(kind,i,filter)
  function transform(){
    const base=Math.max(1,root.clientWidth/1920,root.clientHeight/1080)
    zoom=base*Math.pow(1.36,level-5)
    const marginX=Math.max(0,960*zoom-root.clientWidth/2)
    const marginY=Math.max(0,514.5*zoom-root.clientHeight/2+25.5*root.clientHeight/1080)
    dx=Math.min(marginX, Math.max(-marginX, dx))
    dy=Math.min(marginY, Math.max(-marginY, dy))
    surface.style.transform='translate('+dx+'px,'+(dy+Math.round(25*root.clientHeight/1080))+'px) scale('+zoom+')'
    surface.style.setProperty('--pin-scale', (vector?1:1/zoom).toFixed(4))
    find('.es-zoom span').textContent=level
    find('.es-ruler span').textContent=Math.round(500/zoom)+' km'
  }
  function zoomBy(step, x=0,y=0){
    const next=Math.max(5,Math.min(12,level+step))
    const factor=Math.pow(1.36,next-level)
    dx=x+(dx-x)*factor
    dy=y+(dy-y)*factor
    level=next
    transform()
  }
  function refreshStats(){
    const entries=marks.map(([name],i)=>[name,i,count(i)]).filter(([, , n])=>n>0).sort((a,b)=>b[2]-a[2])
    stats.innerHTML=section((types[filter]||current)+' · 区域统计')+'<div class="es-stats-grid">'+entries.map(([name,i,n])=>
      button('mark:'+i,name+'<span><i style="width:'+n/entries[0][2]*100+'%"></i></span><b>'+n+'</b>')).join('')+'</div>'+
      (entries.length?'':'<div class="es-empty">暂无数据</div>')
  }
  function draw(){
    world.classList.toggle('es-vector',vector)
    all('.es-map-choice button').forEach((item,i)=>item.classList.toggle('on',Number(vector)!==i))
    find('.es-pins').innerHTML=marks.map(([name,x,y,value],i)=>{
      // Only vector tiles have embedded station badges. The road view has no
      // stations, so display clean regional tiles at these locations.
      if(vector && kind==='road'){
        return '<i class="es-vector-patch" style="left:'+x+'px;top:'+(y-51)+'px;--x:'+(31-x)+'px;--y:'+(31-y)+'px"></i>'
      }
      const n=count(i)||(vector?value:0)
      if(!n)return ''
      const draw=!vector||filter>=0||kind==='alert'||kind==='generator'
      // The satellite overview includes 31 cluster badges. Reuse their artwork
      // as individual sprites, and draw the changing labels on filtered views.
      const sprite=kind==='panorama' && !vector && filter===-1
      const compact = y<900 && name!=='浙江' // 浙北标记被小图的图层切换控件遮挡
      const style=sprite?';--sx:'+(24-x)+'px;--sy:'+(24-y)+'px':''
      const className = sprite?'es-badge '+(compact?'small ':''):draw?'is-drawn ':''
      return '<button type="button" class="es-point '+className+(focus===i?'active':'')+'" style="left:'+x+'px;top:'+(y-51)+'px'+style+'" data-e="mark:'+i+'" title="'+name+' · '+n+'">'+(draw&&!sprite?n:'')+'</button>'
    }).join('')
    all('.es-types>div button').forEach((item,i)=>item.classList.toggle('on',filter===i))
    transform()
    if(!stats.hidden)refreshStats()
  }
  function mode(statistics) {
    stats.hidden=!statistics
    if(statistics)refreshStats()
    all('.es-mode button').forEach((btn,i)=>btn.classList.toggle('on',!!statistics===(i===0)))
  }
  function focusArea(i) {
    mode(false)
    focus=i
    region.value=String(i)
    const [name,x,y]=marks[i]
    level=7
    transform()
    dx=(960-x)*zoom;dy=(565.5-y)*zoom
    draw()
    const total=count(i)||(vector?marks[i][3]:0)
    panel(name,'<p>'+(types[filter]||current)+' · '+(kind==='alert'?'告警':'点位')+'数量　'+total+'</p>'+link(topic?.[3]||'p4','查看明细')+button('reset-map','返回全国','es-link'),'区域统计')
  }
  function reset(){
    focus=-1; level=5; dx=0; dy=0; region.value=''
    pop.hidden=true
    draw()
  }
  const resize=new ResizeObserver(()=>{
    screen.style.transform='scale('+(root.clientWidth/1920)+','+(root.clientHeight/1080)+')'
    transform()
  })
  resize.observe(root)
  draw()
  function showRows(){
    const target=find('.es-results')
    if(!target)return
    const q=find('.es-filter input')?.value.trim().toLowerCase()||''
    const filter=Number(find('.es-filter select')?.value||0)
    const matching=rows.filter(row=>(!filter||row[3]===filter)&&row.slice(0,3).join(' ').toLowerCase().includes(q))
    const size=kind==='light'?6:kind==='alert'||kind==='generator'?10:6
    const pages=Math.max(1,Math.ceil(matching.length/size))
    pageNo=Math.max(1,Math.min(pages,pageNo))
    const start=(pageNo-1)*size
    target.innerHTML=matching.slice(start,start+size).map(row=>button('row:'+rows.indexOf(row),
      '<b>'+esc(row[0])+'</b><em>'+esc(row[2])+'</em><span>'+esc(row[1])+'</span>','','查看详情')).join('')||'<div class="es-empty">暂无数据</div>'
    find('.es-pager').innerHTML='第'+pageNo+'页/共'+matching.length+'条　'+button('page:'+(pageNo-1),'‹','','上一页')+
      Array.from({length:Math.min(pages,4)},(_,i)=>Math.min(Math.max(pageNo-1,1),Math.max(1,pages-3))+i).map(n=>button('page:'+n,n,n===pageNo?'on':'')).join('')+button('page:'+(pageNo+1),'›','','下一页')
  }
  async function read(page,query='',size=80){
    if(!catalog?.pages?.some(p=>p.id===page))return null
    const response=await apiFetch('records/'+page+'?'+new URLSearchParams({q:query,page:1,size}), {signal})
    if(!response.ok)throw new Error('本地数据加载失败')
    return (await response.json()).items
  }
  async function load(){
    for(const target of all('[data-feed]')){
      const id=target.dataset.feed
      target.innerHTML=renderRows(id,examples(id))
      try {
        const entries=await read(id,'',10)
        if(entries)target.innerHTML=renderRows(id,entries.map((row,i)=>normalizeFeed(id,row,i)))
      } catch { if(!signal.aborted)target.innerHTML='<div class="es-empty">本地列表加载失败</div>' }
    }
    if(find('.es-results')){
      showRows()
      try {
        const entries=await read(topic[3])
        if(entries){
          rows=listItems(kind,entries)
          showRows()
          const rank=find('select[aria-label="排名指标"]')
          if(rank)rank.onchange=()=>{
            const key=rank.selectedIndex===0?'日均充电量':'充电量(kWh)'
            const sample=entries.filter(item=>Number.isFinite(parseFloat(item[key])))
              .sort((a,b)=>parseFloat(b[key])-parseFloat(a[key])).slice(0,5)
            find('[data-rank]').innerHTML=sample.length?sample.map(item=>
              link(topic[3], (item['设备名称']||item.id)+'　'+item[key]+' kWh')).join(''):'暂无'+esc(rank.value)+'数据'
          }
        }
      } catch { if(!signal.aborted)find('.es-results').innerHTML='<div class="es-empty">本地列表加载失败</div>' }
    }
  }
  load()
  async function search(){
    if(searchType.selectedIndex===0){
      if(region.value==='')reset()
      else focusArea(+region.value)
      return
    }
    const request=++searchId
    const page=searchType.value==='设备'?'p5':searchType.value==='项目'?'p20':'p4'
    const query=keyword.value.trim()
    try {
      const found=await read(page,query,6)
      if(request===searchId&&!signal.aborted)panel(searchType.value+'查询',found?.length?found.map(row=>link(page,keysFor(row,/名称|name/,row.id))).join(''):'<p>暂无数据</p>')
    } catch {if(!signal.aborted)panel('查询失败','<p>请检查本地服务</p>')}
  }
  searchType.onchange=()=>{
    keyword.hidden=searchType.selectedIndex===0
    region.hidden=!keyword.hidden
    keyword.placeholder='请输入'+searchType.value+'名称'
    if(region.hidden)keyword.focus()
  }
  if(['road','light','energy'].includes(kind)){
    searchType.add(new Option('项目','项目'))
    searchType.selectedIndex=3
    region.hidden=true;keyword.hidden=false
    keyword.placeholder='请输入'
  }
  region.onchange=search
  keyword.onkeydown=e=>{if(e.key==='Enter')search()}
  all('.es-filter input,.es-filter select').forEach(node=>node.oninput=()=>{pageNo=1;showRows()})
  if(find('[data-range]'))find('.es-heading select').onchange=e=>{find('[data-range]').textContent=e.target.value+'暂无数据'}
  world.onpointerdown=e=>{
    if(e.button!==0||e.target.closest('button'))return
    pop.hidden=true
    drag=[e.clientX-dx,e.clientY-dy]
    world.setPointerCapture(e.pointerId)
  }
  world.onpointermove=e=>{
    if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];transform()}
    const rect=surface.getBoundingClientRect()
    const x=(e.clientX-rect.left)/zoom-960,y=(e.clientY-rect.top)/zoom-514.5
    const lon=104.5143046+x*360/8192
    const lat=Math.atan(Math.sinh(Math.asinh(Math.tan(39.030006*Math.PI/180))-y*2*Math.PI/8192))*180/Math.PI
    find('.es-coords').textContent='经度：'+lon.toFixed(6)+' 纬度：'+lat.toFixed(6)
  }
  world.onpointercancel=world.onlostpointercapture=world.onpointerup=()=>{drag=null}
  world.addEventListener('wheel',e=>{
    e.preventDefault()
    const rect=world.getBoundingClientRect()
    zoomBy(Math.sign(-e.deltaY),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)
  },{passive:false,signal})
  world.ondblclick=()=>zoomBy(1)
  const typeList=find('.es-types>div')
  if(typeList)typeList.onwheel=e=>{e.preventDefault();typeList.scrollLeft+=e.deltaY||e.deltaX}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){
    if(!pop.hidden) pop.hidden=true
    else if(!stats.hidden)mode(false)
    else reset()
    all('.es-nav-group').forEach(item=>item.classList.remove('active'))
  }},{signal})
  root.onclick=async e=>{
    const node=e.target.closest('[data-e]')
    const [action,value]=(node?.dataset.e||'').split(':')
    if(action!=='dropdown')all('.es-nav-group').forEach(item=>item.classList.remove('active'))
    if(action!=='layer')find('.es-map-choice').classList.remove('open')
    switch(action){
      case 'navigate':go(value);break
      case 'toggle':screen.classList.toggle('hide-'+value);break
      case 'dropdown':node.parentElement.classList.toggle('active');break
      case 'account':find('.es-account').classList.toggle('folded');break
      case 'user':panel('铁塔账号','<p>demo</p>'+link('workbench','工作台')+link('login','退出登录'));break
      case 'fullscreen':
        try {if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()}
        catch {panel('全屏','<p>当前浏览器未启用全屏权限。</p>')}
        break
      case 'close':pop.hidden=true;break
      case 'weather':panel('天气预报','<p>今日　多云　−6°C　南风 2 级</p><p>明日　晴　−5°C　西北风 2 级</p><p>后日　晴　−3°C　西南风 1 级</p>');break
      case 'intro':panel('介绍视频','<p>离线环境未提供视频文件，可通过平台导航查看各业务介绍。</p>'+link('nav','平台导航'));break
      case 'search':search();break
      case 'mark':focusArea(+value);break
      case 'reset-map':reset();break
      case 'category':filter=filter===+value?-1:+value;draw();break
      case 'layer':
        if(vector===!Number(value))node.parentElement.classList.toggle('open')
        else {vector=!Number(value);node.parentElement.classList.remove('open');draw()}
        break
      case 'zoom':zoomBy(+value);break
      case 'mode':mode(value==='statistics');break
      case 'period':
        all('.es-period button').forEach(item=>item.classList.toggle('on',item===node))
        find('[data-es-hours]').textContent=['1200071.25','1635804.32','14538204.86'][value]
        find('[data-es-times]').textContent=[983,8241,78455][value]
        break
      case 'controller':
        node.parentNode.querySelectorAll('button').forEach(item=>item.classList.toggle('on',item===node))
        panel(node.textContent,'<p>设备总数　0</p><p>告警设备数　0</p>'+link(value==='0'?'p22':'p24','查看设备'),'控制器统计');break
      case 'detail':panel(node.firstChild.textContent,'<p>设备数量　'+value+' 台</p>'+link('p5','设备监测'),'设备统计');break
      case 'row':{
        const [title,detail,status]=rows[+value]
        panel(title,'<p>'+esc(detail)+'</p><p>'+esc(status)+'</p>'+link(topic[3],'工作台详情'),'专题列表详情')
        break
      }
      case 'topic-search':pageNo=1;showRows();break
      case 'page':pageNo=+value;showRows();break
    }
  }
  return ()=>{abort.abort();resize.disconnect();disposePlots();root.remove()}
}
