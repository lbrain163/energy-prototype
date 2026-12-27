import { computed, reactive } from 'vue'
import { projectList } from './projects.js'
import { ALARMS, DEVICES, SITES } from './energy.js'

const projects = projectList.map(({id,name}) => ({id,name}))
const solarProjects = projectList.filter(p => p.nodes.some(n => n.id === 'solar'))
const sites = SITES.filter(site => ALARMS.some(a => DEVICES.find(d => d.id === a.deviceCode)?.siteId === site.id))

// 已保存工作台以数组下标记录组件，在原有三个组件之后追加新图表。
const part = (id, name, icon, question) => ({id,name,icon,question})
const metrics = name => part('metrics',name,'workbench','总结工作台')
export const templates = [
  {id:'project', title:'项目工作台', tag:'项目管理', icon:'projects', color:'#585ce8', tint:'#e9eeff',
    intro:'掌握单个项目的用能与异常', scopes:projects, preset:[0,1,3,4,2],
    modules:[
      metrics('核心指标'),
      part('usage','用能趋势','chart','用电高峰在什么时候？'),
      part('alerts','项目告警','bell','当前有哪些告警？'),
      part('areas','用电构成','donut','各分区用电排名如何？'),
      part('availability','设备在线率','gauge','当前设备在线率是多少？'),
      part('utility','分项趋势','bars',''),
      part('power','节点功率','bolt','各节点的功率是多少？')
    ]},
  {id:'solar', title:'光伏工作台', tag:'能源监测', icon:'solar', color:'#008f82', tint:'#ddf5f4',
    intro:'查看光伏出力与用电覆盖率', scopes:solarProjects, preset:[0,1,2,3,4],
    modules:[
      metrics('发电指标'),
      part('solar','发电趋势','chart','光伏发电峰值是多少？'),
      part('coverage','用电覆盖率','gauge','光伏发电覆盖了多少用电？'),
      part('balance','发电与用电','bars','光伏发电覆盖了多少用电？'),
      part('generation','发电时段分布','donut','各时段的发电量如何分布？'),
      part('cumulative','累计发电','chart','光伏发电量比上期变化多少？')
    ]},
  {id:'panorama', title:'全景工作台', tag:'综合总览', icon:'work', color:'#3575e1', tint:'#e4f2ff',
    intro:'对比多项目能耗与设备在线率', scopes:projects, preset:[0,3,5,1,4,2,6],
    modules:[
      metrics('汇总指标'),
      part('rank','用电排名','bars','各项目用电排名和占比？'),
      part('overview','项目概览','projects','各项目有哪些告警？'),
      part('compare','多项目用电趋势','chart','各项目用电量比上期变化多少？'),
      part('online','项目在线率','gauge','各项目设备在线率如何？'),
      part('mix','用电占比','donut','各项目用电占比如何？'),
      part('change','用电增减','activity','各项目用电量比上期变化多少？')
    ]},
  {id:'alarm', title:'告警工作台', tag:'运维管理', icon:'bell', color:'#cf4357', tint:'#ffedef',
    intro:'跟踪告警状态和工单处置进度', scopes:[{id:'all',name:'全部告警站点'}, ...sites], preset:[0,3,4,1,2],
    modules:[
      metrics('告警统计'),
      part('events','事件明细','bell','当前有哪些待处理告警？'),
      part('orders','关联工单','orders','工单处置进展如何？'),
      part('status','告警状态','donut','各状态的告警有多少？'),
      part('severity','告警级别','bars','告警等级如何分布？'),
      part('timeline','告警时间线','clock','按时间顺序列出告警'),
      part('signals','越限信号量','warning','哪些信号量当前越限？')
    ]}
]
export function preset(t) {
  // 原全景模板按设备统计，按插座统计的站点由用户手动加入。
  return { kind:t.id, scope:t.id==='panorama' ? projectList.filter(p=>!p.portUnit).map(p=>p.id) : [t.scopes[0].id],
    modules:[...t.preset], period:'day', chart:'auto' }
}
const chargingParts = {
  usage:part('usage','充电趋势','chart','充电高峰在什么时候？'),
  areas:part('areas','分区充电量','donut','各分区充电量排名如何？'),
  availability:part('availability','插座在线率','gauge','当前插座在线率是多少？'),
  online:part('online','项目在线率','gauge','各项目在线率如何？')
}
export function templateFor(id,scope=[]) {
  const template = templates.find(t=>t.id===id)
  if (!template || !scope.includes('charging')) return template
  return {...template,modules:template.modules.map(m=>chargingParts[m.id] || m)}
}
const key = 'energy.ontology.demo.workbenches.v1'

function valid(item) {
  const template = templateFor(item?.kind)
  return !!template && typeof item.id === 'string' && typeof item.name === 'string' && item.name.trim() &&
    Array.isArray(item.scope) && item.scope.length && (item.kind==='panorama' || item.scope.length===1) &&
    new Set(item.scope).size===item.scope.length && item.scope.every(id => template.scopes.some(s => s.id === id)) &&
    Array.isArray(item.modules) && item.modules.length && item.modules.every(i => Number.isInteger(i) && template.modules[i]) &&
    new Set(item.modules).size === item.modules.length && ['day','month','year'].includes(item.period) && ['auto','line','bar'].includes(item.chart)
}
function restore() {
  try {
    const boards = JSON.parse(globalThis.window?.localStorage?.getItem(key) || '[]').map(item=>({period:'day',chart:'line',...item}))
    if (Array.isArray(boards) && boards.every(valid)) return {boards}
    return {boards:[], warning:'本地工作台数据格式已变化，暂时无法读取。'}
  } catch {
    return {boards:[], warning:'无法读取本地工作台，请检查浏览器存储权限。'}
  }
}

export const desk = reactive({view:'gallery', category:'all', warning:'', ...restore()})
export const activeBoard = computed(() => {
  const t = templates.find(t => desk.view === 'preview-'+t.id)
  return t ? { ...preset(t), id:desk.view, name:t.title, preview:true } : desk.boards.find(b=>b.id===desk.view)
})
export function openDesk(view) {
  if (view === 'gallery') desk.category = 'all'
  desk.view = view
}
export function saveBoard(item, remove = false) {
  const others = desk.boards.filter(b => b.id !== item.id)
  if (!remove) {
    if (!valid(item)) return '请填写名称，选择数据范围和展示组件。'
    if (others.some(b => b.name === item.name)) return '已有同名工作台，请更换名称。'
  }
  const boards = remove ? others : [item,...others]
  try {
    localStorage.setItem(key, JSON.stringify(boards))
  } catch {
    return '保存失败，请检查本地存储空间和站点权限后重试。'
  }
  desk.warning = ''
  desk.boards = boards
  openDesk(remove ? 'mine' : item.id)
  return ''
}
