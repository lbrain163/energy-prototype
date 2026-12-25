import { mountPortal } from './portal.js'
import { mountScreen } from './screen.js'
import { mountHome } from './home.js'
import './vendor/echarts.min.js'
import {energyOptions} from './energy.js'

export function mountSpecial(el, options) {
  if (options.id==='login'||options.id==='nav') return mountPortal(el, options)
  if (options.id==='p1') return mountHome(el,options)
  return mountScreen(el,options)
}
export function mountChart(el,page,items){
  const xKey=page.columns.find(k=>/日期|时间|月份|区域|地区|省份|名称/.test(k))||page.columns[0]
  const numbers=page.columns.filter(k=>!/(编号|编码|经度|纬度|id|ID|电话|时间|名称)/.test(k)&&items.some(r=>Number.isFinite(parseFloat(r[k])))).slice(0,3)
  const values=numbers.length ? items.map(r=>r[xKey]) : [...new Set(items.map(r=>r[xKey]))]
  const series=(numbers.length?numbers:['记录数']).map((name,i)=>({
    name, type:i===0&&/趋势|变化|曲线|预测|分时/.test(page.title)?'line':'bar',smooth:true,barMaxWidth:36,
    data:numbers.length?items.map(r=>parseFloat(r[name])||0):values.map(x=>items.filter(r=>r[xKey]===x).length)
  }))
  const topology=(['p105','p106','p107'].includes(page.id)&&page.tab==='拓扑')||page.id==='p108'
  el.style.height=topology?'340px':''
  const chart=window.echarts.init(el)
  chart.setOption(topology?energyOptions(page,items):{
    title:{text:page.tab||page.headings?.[0]||page.title,left:12,top:8,textStyle:{fontSize:15,fontWeight:500}},
    legend:{right:15,top:8},color:['#5b8ff9','#5ad8a6','#ff9065'],animation:false,
    grid:{left:22,right:28,top:48,bottom:8,containLabel:true},tooltip:{trigger:'axis',renderMode:'richText'},
    xAxis:{type:'category',data:values,axisLabel:{width:96,overflow:'truncate'}},yAxis:{type:'value'},series
  })
  const watcher=new ResizeObserver(()=>chart.resize())
  watcher.observe(el)
  return ()=>{watcher.disconnect();chart.dispose()}
}
