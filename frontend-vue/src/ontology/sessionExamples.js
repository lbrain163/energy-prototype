import { answerQuestion } from './energy.js'
import { projectAnswer, projectList } from './projects.js'
import { boardAnswer } from './workbenchAnswers.js'
import { preset, templateFor } from './workbench.js'
import { askKnowledge } from './knowledgeSearch.js'
import { samples } from './knowledgeSample.js'
import { deviceExamples, opsExamples } from './fieldExamples.js'

const projectExamples = [
  {name:'五莲县医院分区用电', project:'hospital',
    questions:['今天五莲县医院哪个分区用电最多？','住院部目前供电情况如何？'],
    suggestions:['备用电源保障哪些区域？','屋顶光伏今天发了多少电？']},
  {name:'南岸办公楼照明异常', project:'office',
    questions:['南岸分公司今天哪层用电最多？','六层办公区有哪些异常？'],
    suggestions:['空调用电占比是多少？','本月电费是多少？']},
  {name:'雅下微电网供需平衡', project:'grid',
    questions:['雅下微电网当前供需平衡吗？','储能还剩多少电？'],
    suggestions:['当前有哪些告警？','今天的供电来源占比如何？']},
  {name:'武汉基地厂房负荷', project:'wuhan',
    questions:['武汉基地哪栋厂房的负荷最高？','1 号厂房有哪些异常？'],
    suggestions:['1 号厂房还有多少未完成工单？','各厂房今天的用电排名如何？']},
  {name:'苏州光储站分时电价', site:'P0088',
    questions:['苏州光储站 P0088 的峰谷电价时段是什么？','核算前，怎样检查电价方案一致性？'],
    suggestions:['查看苏州光储站资产清单','用电费用怎么估算？']}
]
const boardExamples = [
  {name:'全景看板用电排名',board:'panorama',
    questions:['全景工作台里，各项目今天用电量排名和占比如何？','哪个项目用电增长最多？'],
    suggestions:['各项目用电趋势如何？','各项目有哪些告警？']},
  {name:'光伏发电与用电覆盖',board:'solar',period:'month',
    questions:['光伏工作台本月的发电量比上月变化多少？','光伏发电覆盖了多少用电？'],
    suggestions:['各时段的发电量如何分布？','光伏发电峰值是多少？']},
  {name:'项目看板用电高峰',board:'project',
    questions:['项目工作台里，医院今天用电高峰在什么时候？','那本月呢？'],
    suggestions:['今天的用电费用是多少？','当前有哪些告警？']},
  {name:'告警看板处置进度',board:'alarm',
    questions:['告警工作台里，各状态的告警有多少？','关联工单的进度和负责人呢？'],
    suggestions:['告警等级如何分布？','哪些信号量当前越限？']},
  {name:'跨项目设备在线率',board:'panorama',
    questions:['全景工作台中，哪个项目的设备在线率最低？','五莲县医院有哪些告警？'],
    suggestions:['各项目设备在线率如何？','武汉基地设备运行情况如何？']}
]

const knowledgeExamples = [
  {name:'从设备编码追溯工单',
    questions:['跨表关联设备应该用名称还是设备编码？','按能源业务本体，怎样从项目追溯到工单？'],
    suggestions:['WO2290 的负责人是谁？']},
  {name:'过温告警与恢复确认',
    questions:['按储能柜过温处置规范，柜温超过多少度会告警，多久巡检一次？','交接班时怎样确认告警已恢复？'],
    suggestions:['判断是否恢复时，缺失的柜温采样值应记为零还是未上报？']},
  {name:'微电网功率校核',
    questions:['校核微电网功率平衡时，储能充放电的正负号怎么取？','雅下微电网的负荷有多大，市电和光伏各承担多少？'],
    suggestions:['储能荷电状态 SOC 怎么换算成剩余电量？']},
  {name:'光伏自用与电费核算',
    questions:['五莲县医院的屋顶光伏自用量和购电量分别是多少？','估算电费时，光伏自发自用部分还要计费吗？'],
    suggestions:['同一站点有两份电价方案，如何做一致性检查？']},
  {name:'武汉基地运维交接',
    questions:['武汉基地水系统有哪些异常，分别在哪栋厂房？','武汉基地的厂区巡检工单日报里还有多少未完成工单？'],
    suggestions:['武汉基地的水电气计量日报统计到几点？']}
]

export const exampleGroups = [
  {id:'projects',label:'项目',color:'#5455df',list:projectExamples},
  {id:'devices',label:'设备',color:'#3577d3',list:deviceExamples},
  {id:'ops',label:'运维',color:'#d57429',list:opsExamples},
  {id:'workbench',label:'工作台',color:'#098876',list:boardExamples},
  {id:'knowledge',label:'知识库',color:'#8051ce',list:knowledgeExamples}
]
export const examples = exampleGroups.flatMap(({id,label,list})=>
  list.map(item=>({...item,group:id,label,period:item.period || 'day'})))

export function sessionKeywords(s) {
  const scene = s.scenario
  const questions = s.messages.length ? s.messages.map(m=>m.question) : (scene?.questions || [])
  return [s.name,scene?.name,scene?.label,s.deviceId,scene?.site,scene?.alarmScope,
    ...questions,...(scene?.suggestions || [])].join(' ')
}

// 预置问题与继续追问走同一套业务逻辑。演示资料从内置样本取，用户追问可检索本机文件。
export function exampleAnswer(s,energy,question,docs=samples) {
  const scene = s.scenario
  const previous = s.messages.at(-1)?.answer.contextQuestion
  if (scene.project) {
    const project = projectList.find(p=>p.id===scene.project)
    return projectAnswer(project,scene.period,question,previous)
  }
  if (scene.board || scene.alarmScope) {
    const board = scene.board ? templateFor(scene.board) : templateFor('alarm')
    const item = {...preset(board),name:board.title}
    if (scene.alarmScope) item.scope = [scene.alarmScope]
    return boardAnswer(item,scene.period,energy,question,previous)
  }
  if (scene.group==='knowledge' || scene.site) return askKnowledge(question,docs)
  return answerQuestion(energy,question,s.deviceId,s.agent?.id)
}

export function loadExample(s,energy) {
  if (!s.example || s.messages.length) return
  for (const question of s.scenario.questions) {
    const answer = exampleAnswer(s,energy,question)
    s.messages.push({question,model:s.model.name,answer})
  }
  s.messages.at(-1).answer.followups = s.scenario.suggestions
}
