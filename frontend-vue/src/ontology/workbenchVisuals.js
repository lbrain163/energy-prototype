import { periods, solarSegments, sum } from './workbenchStats.js'

export const palette = ['#605fea','#0bb39c','#478ee9','#f7aa50','#e56d87','#9571da']
export const stateColors = {待处理:'#ee5764',已确认:'#6386f7',已恢复:'#0aaa95',严重:'#ed5060',重要:'#fb9a42',一般:'#5587ee'}
const tinted = (entry,i) => ({...entry,color:entry.color || palette[i]})
const accumulate = list => {
  let total = 0
  return list.map(v=>total+=v)
}
const metricIcons = {
  充电量:'bolt', 充电订单:'orders', 充电收入:'cost', 插座在线率:'gauge',
  用电量:'bolt', 光伏发电量:'solar', 用电费用:'cost', 设备在线率:'devices', 天然气用量:'gas', 用水量:'water', 荷电状态:'storage',
  空调用电量:'ac', 储能放电量:'storage', 用电负荷:'activity', 项目数量:'projects', 合计用电量:'bolt', 项目告警:'bell',
  告警总数:'bell', 待处理:'clock', 当前越限:'warning', 关联工单:'orders', 当前光伏功率:'activity', 用电覆盖率:'gauge'
}
export function metricStyle(label,i) {
  return {icon:metricIcons[label] || 'chart',color:/告警|越限/.test(label) ? '#e54860' : palette[i]}
}

export function breakdown(id,stats,period) {
  switch (id) {
    case 'areas': return {items:stats.snapshot.ranking.map(tinted),unit:'kWh',label:stats.project.id==='grid'?'总供电量':'总'+stats.snapshot.series[0].label}
    case 'generation': return {items:solarSegments(stats.generated.values,period).map(tinted),unit:'kWh',label:'发电量'}
    case 'mix': return {items:stats.ranked.map((p,i)=>tinted({name:p.name,value:p.usage},i)),unit:'kWh',label:'总用电量'}
  }
}

export function distribution(names, alarms, category) {
  return names.map(name=>({name,color:stateColors[name],value:alarms.filter(a=>category(a)===name).length}))
}

export function trend(id,stats,period,utility,color) {
  const {snapshot,ranked,generated} = stats
  if (id==='compare') {
    // 武汉当日只有 18 小时数据，保留缺失值，避免误读为用电突然归零。
    const labels = ranked.map(p=>p.snapshot.labels).sort((a,b)=>b.length-a.length)[0]
    const series = ranked.map((p,i)=>({name:p.name, color:palette[i],
      values:labels.map((_,j)=>p.snapshot.series[0].values[j] ?? null)}))
    return {series,labels,unit:'kWh'}
  }
  const labels = snapshot.labels
  if (id==='balance') return { labels, unit:'kWh', series:[
    {name:'用电量',values:snapshot.series[0].values,color:palette[0]},
    {name:'发电量',values:generated.values,color:palette[1]}
  ]}
  const measure = generated || snapshot.series[id==='utility' ? utility : 0]
  const points = values => id==='cumulative' ? accumulate(values) : values
  return {labels,unit:measure.unit,series:[
    {name:periods[period],values:points(measure.values),color},
    {name:snapshot.before,values:points(measure.previous),color:'#93a7c8',dashed:true}
  ]}
}

export function gauge(id,stats) {
  if (id==='availability') {
    const {online,total,portUnit} = stats.project
    const name = portUnit ? '插座' : '设备'
    return {value:online, total, name:'当前在线率', unit:portUnit?'个':'台', lines:[['在线'+name,online],['离线'+name,total-online]]}
  }
  const value = sum(stats.generated.values)
  const total = stats.ranked[0].usage
  return {value,total,name:'光伏覆盖率',unit:'kWh',lines:[['光伏发电',value],['项目用电',total]]}
}
