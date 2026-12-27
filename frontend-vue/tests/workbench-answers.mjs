import assert from 'node:assert/strict'
import test from 'node:test'
import { createEnergy } from '../src/ontology/energy.js'
import { projectList, projectSnapshot } from '../src/ontology/projects.js'
import { boardAnswer, boardPrompts } from '../src/ontology/workbenchAnswers.js'

const project = id => ({kind:'project',scope:[id]})
const solar = {kind:'solar',scope:['grid']}
const panorama = {kind:'panorama',scope:['hospital','office']}
const alarm = {kind:'alarm',scope:['all']}
const ask = (item,question,period='day',previous='') => boardAnswer(item,period,createEnergy(),question,previous).text

test('所有模板的推荐问句和概览都能按范围返回业务数据',()=>{
  for (const item of [...projectList.map(p=>project(p.id)),solar,panorama,alarm]) {
    const prompts = boardPrompts(item)
    assert.equal(prompts.length,3)
    for (const question of [...prompts,'总结工作台']) {
      const answer = boardAnswer(item,'day',createEnergy(),question)
      assert.match(answer.text,/\d/)
      assert.doesNotMatch(answer.text,/undefined|NaN|未提供|没有这项数据/)
      assert.ok(answer.followups.length && !answer.followups.includes(question))
    }
  }
})

test('项目图表支持分区、节点、设备、分项数据和用电高峰',()=>{
  assert.match(ask(project('hospital'),'各分区用电排名如何？'),/住院部.*4,867.*39.0%/)
  assert.match(ask(project('grid'),'供电来源占比如何？'),/市电.*8,714.*83.6%/)
  assert.match(ask(project('office'),'当前设备在线率是多少？'),/83.*98.8%/)
  assert.match(ask(project('grid'),'各节点的功率是多少？'),/光伏.*186 kW[\s\S]*负荷.*562 kW/)
  assert.match(ask(project('wuhan'),'用电高峰在什么时候？'),/14:00.*13,468[\s\S]*18:00/)
  assert.match(ask(project('grid'),'当前有哪些告警？'),/温差/)
  for (const p of projectList) {
    const {metrics} = projectSnapshot(p,'month')
    for (const {label,value} of metrics.slice(1,3)) {
      assert.ok(ask(project(p.id),label+'比上期变化多少？','month').includes(value),label)
    }
  }
})

test('光伏图表与追问使用选中周期和实际发电数据',()=>{
  const first = boardAnswer(solar,'day',createEnergy(),'光伏发电峰值是多少？')
  assert.match(first.text,/11:00.*184 kWh/)
  assert.match(ask(solar,'那本月呢？','day',first.contextQuestion),/35,240.*\n最高点/)
  assert.match(ask(solar,'光伏发电覆盖了多少用电？'),/1,260.*10,420.*12.1%/)
  assert.match(ask(solar,'光伏发电量比上期变化多少？','month'),/35,240.*-7.7%.*38,200/)
  for(const [period,label] of [['day','10–14 时'],['month','上旬'],['year','四季度']]) {
    assert.ok(ask(solar,'各时段的发电量如何分布？',period).includes(label))
  }
})

test('全景只聚合已选项目，标注武汉当日截止时间',()=>{
  assert.match(ask(panorama,'各项目用电占比如何？'),/14,320.*\n- 五莲.*87\.2%/)
  assert.match(ask(panorama,'各项目用电量比上期变化多少？'),/增加 248 kWh.*\n- 五莲.*384.*\n- 南岸.*136/)
  assert.match(ask(panorama,'各项目设备在线率如何？'),/209 \/ 212/)
  assert.match(ask(panorama,'各项目有哪些告警？'),/共 2 条告警/)
  assert.match(ask(panorama,'武汉用电多少？'),/不在当前/)
  assert.match(ask({...panorama,scope:['hospital','wuhan']},'用电趋势如何？'),/183,026[\s\S]*18:00/)
  assert.doesNotMatch(ask(panorama,'用电趋势如何？'),/武汉|雅下/)
})

test('告警与工单按站点隔离，信号量读数和处理状态分别更新',()=>{
  const energy = createEnergy()
  const answer = q=>boardAnswer(alarm,'day',energy,q).text
  assert.match(answer('告警等级如何分布？'),/重要 2 条.*严重 1 条/)
  assert.match(answer('各状态的告警有多少？'),/待处理 1 条.*已确认 1 条.*已恢复 1 条/)
  assert.match(answer('按时间顺序列出告警'),/08:55.*\n.*09:12.*\n.*09:40/)
  assert.match(answer('工单处置进展如何？'),/WO2290.*工程师乙.*\nWO2291.*工程师甲/)
  energy.alarmStatus['A-2290']='已确认'
  assert.match(answer('各状态的告警有多少？'),/已确认 2 条/)
  assert.match(answer('哪些信号量当前越限？'),/ESS-02.*41.5.*40.*\nPV-0088.*840/)
  energy.metrics['ESS-02'].tempC=37
  assert.doesNotMatch(answer('哪些信号量当前越限？'),/ESS-02/)
  const nanjing = {...alarm,scope:['P0021']}
  assert.match(ask(nanjing,'工单处置进展如何？'),/工单 0 单/)
  assert.match(ask(nanjing,'当前有哪些告警？'),/DG003/)
  assert.match(ask(nanjing,'苏州有几条告警？'),/不在当前/)
  assert.match(ask(nanjing,'WO2290 进度？'),/不在当前/)
  assert.match(ask(nanjing,'ESS-02 告警？'),/不在当前/)
})
