import { reactive } from 'vue'

const key = 'energy.ontology.demo-user.preferences.v1'
const defaults = {
  memoryEnabled: true,
  memories: [
    { id:'format', title:'用能报告格式', text:'汇总用能时先给出结论，再列出本期数据和上期变化。电量用 kWh，功率用 kW。', enabled:true },
    { id:'storage', title:'储能设备巡检', text:'巡检苏州工业园区光储站时，优先关注 ESS-02 的柜温、荷电状态与散热情况。', enabled:true },
    { id:'alarm', title:'告警处置记录', text:'分析告警时，列出设备编码、异常信号量、当前值、正常范围和关联工单。', enabled:true }
  ],
  prompts: [
    { id:'daily', title:'站点运行概览', category:'项目分析', text:'查看苏州工业园区光储站 P0088 的设备和业务关系。' },
    { id:'tariff', title:'分时电价查询', category:'项目分析', text:'查看 P0088 关联的分时电价方案。' },
    { id:'solar', title:'光伏发电分析', category:'光伏发电', text:'对比光伏逆变器 PV-0088 近三次采样的发电功率。' },
    { id:'storage', title:'储能柜过温排查', category:'储能管理', text:'分析储能柜 ESS-02 的过温原因，给出处置建议。' },
    { id:'status', title:'储能柜运行看板', category:'储能管理', text:'生成 ESS-02 储能柜的运行看板。' },
    { id:'alarm', title:'待办工单汇总', category:'告警处置', text:'汇总当前待处理告警，列出关联工单和负责人。' }
  ]
}

const validText = value => typeof value === 'string' && value.trim().length > 0
function validRecord(item) {
  return item && validText(item.id) && validText(item.title) && validText(item.text)
}
function load() {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return defaults
    const data = JSON.parse(raw)
    if (typeof data.memoryEnabled === 'boolean' &&
      Array.isArray(data.memories) && data.memories.every(m => validRecord(m) && typeof m.enabled === 'boolean') &&
      Array.isArray(data.prompts) && data.prompts.every(p => validRecord(p) && validText(p.category))) {
      return data
    }
  } catch { /* 浏览器限制存储或数据损坏时使用演示内容。 */ }
  return { ...defaults, error:'无法读取浏览器中的个人设置，当前显示示例内容。' }
}

export const preferences = reactive({ error:'', ...load(), section:'memory' })

// 只保存当前演示用户主动维护的内容，不写入原始会话或附件。
export function updatePreferences(change) {
  const { memoryEnabled, memories, prompts } = preferences
  const next = { memoryEnabled, memories, prompts, ...change }
  try {
    localStorage.setItem(key, JSON.stringify(next))
    Object.assign(preferences, next, { error:'' })
    return true
  } catch {
    preferences.error = '保存失败，请允许浏览器存储或释放空间后重试。'
    return false
  }
}

export function preferenceId() {
  return crypto.getRandomValues(new Uint32Array(3)).join('-')
}

export function saveMemory(text) {
  const content = text.trim()
  if (!content || preferences.memories.some(item => item.text === content)) return false
  const title = content.replace(/\s+/g,' ').slice(0,24)
  const item = { id:preferenceId(), title, text:content, enabled:true }
  return updatePreferences({ memories:[item, ...preferences.memories] })
}
