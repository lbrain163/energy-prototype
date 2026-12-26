import {SAMPLE_SOP, TECH_DOCS} from './energy.js'

// 本地演示目录。接入 OpenAPI 后，在此处映射平台返回的模型和智能体。
export const documents = [
  {id:'sop', name:'储能柜过温处置规范', text:SAMPLE_SOP},
  ...Object.entries(TECH_DOCS).map(([id,text]) => ({
    id, name:text.split('\n')[0].replace(/^技术文档：/, ''), text
  }))
]

export const models = [
  {id: 'deepseek-v3', name: 'DeepSeek-V3', info: '深度求索 · 通用问答'},
  {id: 'qwen-plus', name: 'Qwen-Plus', info: '通义千问 · 文档与长文本'},
  {id: 'deepseek-r1', name: 'DeepSeek-R1', info: '深度求索 · 复杂推理'}
]

export const agents = [
  {id: 'diagnosis', name: '设备诊断智能体', info: '排查储能、光伏设备异常', icon: 'activity'},
  {id: 'knowledge', name: '本体知识智能体', info: '追溯项目、站点与设备关系', icon: 'network'},
  {id: 'operations', name: '运维工单智能体', info: '查询告警、工单及负责人', icon: 'orders'},
  {id: 'analysis', name: '能源分析智能体', info: '对比功率、负荷和采样趋势', icon: 'chart'}
]

export const prompts = [
  {name: '储能过温排查', icon: 'activity', color: '#7357ec', text: '分析储能柜 ESS-02 的过温原因，给出处置建议。'},
  {name: '站点关系查询', icon: 'network', color: '#367ef0', text: '查看苏州工业园区光储站 P0088 的设备和业务关系。'},
  {name: '告警工单汇总', icon: 'bell', color: '#ee8839', text: '汇总当前待处理告警，列出关联工单和负责人。'},
  {name: '光伏功率分析', icon: 'chart', color: '#0aa68c', text: '对比光伏逆变器 PV-0088 近三次采样的发电功率。'}
]
