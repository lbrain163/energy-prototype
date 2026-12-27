import { ALARMS, WORK_ORDERS, DEVICES, alarmReading } from './energy.js'
import { projectList, projectSnapshot } from './projects.js'

export const periods = {day:'今日', month:'本月', year:'本年'}
export const sum = values => values.reduce((a,b) => a+b,0)
export const fmt = n => n.toLocaleString('zh-CN')
export const share = (part,total) => total ? (part * 100 / total).toFixed(1)+'%' : '—'

// 当日按早间、正午、午后划分，月按旬，年按季度。
export function solarSegments(values,period) {
  const groups = {
    day: [[0,10,'10 时前'],[10,14,'10–14 时'],[14,24,'14 时起']],
    month: [[0,10,'上旬'],[10,20,'中旬'],[20,30,'下旬']],
    year: [[0,3,'一季度'],[3,6,'二季度'],[6,9,'三季度'],[9,12,'四季度']]
  }
  return groups[period].map(([a,b,name])=>({name,value:sum(values.slice(a,b))}))
}

// 看板、图表和会话从同一组项目快照或运维状态取数。
export function boardStats(item, period, energy) {
  const {kind,scope} = item
  if (kind === 'alarm') {
    const alarms = ALARMS.filter(a => scope.includes('all') ||
      scope.includes(DEVICES.find(d=>d.id===a.deviceCode)?.siteId))
    const orders = WORK_ORDERS.filter(o => alarms.some(a=>a.id===o.alarmId))
    const metrics = [
      {label:'告警总数',value:alarms.length,unit:'条',note:'当前站点范围'},
      {label:'待处理',value:alarms.filter(a=>energy.alarmStatus[a.id]==='待处理').length,unit:'条',note:'需跟进的事件'},
      {label:'当前越限',value:alarms.filter(a=>alarmReading(energy,a)?.abnormal).length,unit:'项',note:'按最新信号量判断'},
      {label:'关联工单',value:orders.length,unit:'单',note:orders.filter(o=>energy.orderStatus[o.id]==='处理中').length+' 单处理中'}
    ]
    return {alarms,orders,metrics}
  }

  const projects = projectList.filter(p=>scope.includes(p.id))
  const ranked = projects.map(p=>{
    const snapshot = projectSnapshot(p,period)
    const usage = snapshot.series[0]
    return {...p,snapshot,usage:sum(usage.values),previous:sum(usage.previous)}
  }).sort((a,b)=>b.usage-a.usage)
  const base = {projects,ranked}
  if (kind === 'panorama') {
    const hours = period==='day' && scope.includes('wuhan') ? '武汉基地计至 18:00' : '已选项目合计'
    // 设备与插座不能共用分母。混选时汇总设备，插座在线率在项目明细单列。
    const devices = projects.filter(p=>!p.portUnit)
    const counted = devices.length ? devices : projects
    const count = sum(counted.map(p=>p.total))
    const online = sum(counted.map(p=>p.online))
    const unit = devices.length ? '台' : counted[0].portUnit
    const note = online+' / '+count+' '+unit+(counted.length<projects.length ? '（插座另计）' : '')
    const metrics = [
      {label:'项目数量',value:projects.length,unit:'个',note:'当前统计范围'},
      {label:'合计用电量',value:fmt(sum(ranked.map(p=>p.usage))),unit:'kWh',note:hours},
      {label:devices.length?'设备在线率':'插座在线率',value:share(online,count),note},
      {label:'项目告警',value:sum(projects.map(p=>p.alerts.length)),unit:'条',note:'当前全部项目告警'}
    ]
    return {...base,metrics}
  }

  const project = projects[0]
  const {snapshot,usage} = ranked[0]
  if (kind === 'project') return {...base,project,snapshot,metrics:snapshot.metrics}
  const generated = snapshot.series[1]
  const peak = Math.max(...generated.values)
  const ratio = share(sum(generated.values),usage)
  const metrics = [
    snapshot.metrics[1],
    {label:'当前光伏功率',value:project.nodes.find(n=>n.id==='solar').value,note:'并网运行'},
    {label:'单' + ({day:'小时',month:'日',year:'月'})[period] + '最大发电量',value:fmt(peak),unit:'kWh',note:snapshot.labels[generated.values.indexOf(peak)]},
    {label:'用电覆盖率',value:ratio,note:'光伏发电占比'}
  ]
  return {...base,project,snapshot,generated,ratio,metrics}
}
