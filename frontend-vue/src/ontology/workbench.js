import { computed, reactive } from 'vue'
import { projectList } from './projects.js'
import { ALARMS, DEVICES, SITES } from './energy.js'

const projects = projectList.map(({id,name}) => ({id,name}))
const solarProjects = projectList.filter(p => p.nodes.some(n => n.id === 'solar'))
const sites = SITES.filter(site => ALARMS.some(a => DEVICES.find(d => d.id === a.deviceCode)?.siteId === site.id))

export const templates = [
  {id:'project', title:'项目工作台', tag:'项目管理', icon:'projects', color:'#5058d8', tint:'#e9eeff',
    intro:'掌握单个项目的用能与异常', scopes:projects, modules:['核心指标','用能趋势','项目告警']},
  {id:'solar', title:'光伏工作台', tag:'能源监测', icon:'solar', color:'#087d79', tint:'#ddf5f4',
    intro:'查看光伏出力与用电覆盖率', scopes:solarProjects, modules:['发电指标','发电趋势','用电覆盖率']},
  {id:'panorama', title:'全景工作台', tag:'综合总览', icon:'work', color:'#2864bf', tint:'#e4f2ff',
    intro:'对比多项目能耗与设备在线率', scopes:projects, modules:['汇总指标','用电排名','项目概览']},
  {id:'alarm', title:'告警工作台', tag:'运维管理', icon:'bell', color:'#c34754', tint:'#ffedef',
    intro:'跟踪告警状态和工单处置进度', scopes:[{id:'all',name:'全部告警站点'}, ...sites], modules:['告警统计','事件明细','关联工单']}
]
export const templateFor = id => templates.find(t=>t.id === id)
const key = 'energy.ontology.demo.workbenches.v1'

function valid(item) {
  const template = templateFor(item?.kind)
  return !!template && typeof item.id === 'string' && typeof item.name === 'string' && item.name.trim() &&
    Array.isArray(item.scope) && item.scope.length && item.scope.every(id => template.scopes.some(s => s.id === id)) &&
    Array.isArray(item.modules) && item.modules.length && item.modules.every(i => template.modules[i])
}
function restore() {
  try {
    const boards = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(boards) && boards.every(valid)) return {boards}
    return {boards:[], warning:'本地工作台数据格式已变化，暂时无法读取。'}
  } catch {
    return {boards:[], warning:'无法读取本地工作台，请检查浏览器存储权限。'}
  }
}

export const desk = reactive({view:'gallery', category:'all', warning:'', ...restore()})
export const activeBoard = computed(() => desk.boards.find(b => b.id === desk.view))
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
