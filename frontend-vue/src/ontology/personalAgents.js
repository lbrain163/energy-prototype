import { computed, ref } from 'vue'
import { agents as mockAgents, models } from './catalog.js'
import { integrated, platform } from './openPlatform.js'
import { knowledge } from './librarySource.js'
import { preferenceId } from './preferences.js'

const key = 'energy.ontology.demo-user.agents.v1'
const sessionKey = 'energy.ontology.demo-user.agent-session.v1.'
export const agentError = ref('')
export const categories = ['通用', '项目', '设备', '运维', '经营', '知识']
export const symbols = ['bot', 'activity', 'orders', 'chart', 'book', 'plug', 'solar', 'storage']
export const templates = [
  {
    name:'设备诊断助手', icon:'activity', category:'设备', mockBase:'diagnosis', matchBase:/设备.*诊断/,
    description:'排查异常读数，梳理设备告警与工单。',
    instructions:'你是设备诊断助手。先列出设备编号、异常信号和当前读数，再结合告警和工单说明已知情况。将可能原因与已确认事实分开，缺少数据时向用户说明需要补充的记录。',
    starters:['排查储能柜 ESS-02 的过温原因', '查看光伏逆变器 PV-0088 的运行看板']
  },
  {
    name:'运维交接助手', icon:'orders', category:'运维', mockBase:'operations', matchBase:/运维|工单|值班/,
    description:'汇总待办工单，整理当班交接清单。',
    instructions:'你负责能源站点的值班交接。按紧急程度整理待处理告警，列出设备、告警编号、关联工单、负责人和下一步需要确认的事项。没有记录时标注待核实，不代替用户执行处理操作。',
    starters:['汇总待处理告警和关联工单', '查看 WO2290 的负责人和处理进度']
  },
  {
    name:'用能分析助手', icon:'chart', category:'经营', mockBase:'analysis', matchBase:/(?:能源|能耗|用能).*分析/,
    description:'对比用能变化，分析峰谷与电费。',
    instructions:'你是用能分析助手。先说明统计对象、时间范围与数据来源，再用表格对比本期和上期的用能指标，标明单位。最后给出两条可核实的观察，缺失读数不可按零计算。',
    starters:['查看 P0088 的分时电价方案', '对比 PV-0088 近三次功率采样']
  }
]

const validIds = ids => Array.isArray(ids) && ids.length <= 3 && ids.every(id => typeof id === 'string' && id)
function valid(item) {
  return item && typeof item.id === 'string' && /^personal-[\d-]+$/.test(item.id) &&
    typeof item.enabled === 'boolean' && typeof item.name === 'string' && item.name.trim() && item.name.length <= 24 &&
    typeof item.description === 'string' && item.description.length <= 100 &&
    typeof item.instructions === 'string' && item.instructions.trim() && item.instructions.length <= 1500 &&
    Array.isArray(item.starters) && item.starters.length <= 3 && item.starters.every(t => typeof t === 'string' && t.length <= 80) &&
    symbols.includes(item.icon) && categories.includes(item.category) && mockAgents.some(a => a.id === item.mockBase) &&
    Number.isSafeInteger(item.sourceId) && item.sourceId >= 0 && validIds(item.openDocs) && validIds(item.mockDocs)
}
function load() {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(rows) && rows.every(valid)) return rows
  } catch { /* 不覆盖无法读取的个人设置。 */ }
  agentError.value = '无法读取个人智能体，请检查浏览器存储后刷新页面。'
  return []
}
const profiles = ref(load())
function persist(next) {
  if (agentError.value) throw new Error(agentError.value)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    throw new Error('未能保存，请检查浏览器的存储权限和可用空间。')
  }
  profiles.value = next
}

// 配置型智能体接受普通问答。工作流的执行由编排定义，不用它承载个人指令。
export const bases = computed(() => platform.agents.filter(a => a.agentKind !== 'workflow'))
export const automaticBase = computed(() =>
  bases.value.find(a => /知识问答|通用问答/.test(a.name)) || bases.value[0])
export const docKey = computed(() => integrated.value ? 'openDocs' : 'mockDocs')
export const libraryPending = computed(() => integrated.value && (!platform.ready || platform.busy || !!platform.libraryError))
export const selectableDocs = computed(() => knowledge.value.docs.filter(d => d.searchable && d.text?.trim()))
function resolve(item) {
  const base = item.sourceId ? bases.value.find(a => a.id === item.sourceId) : automaticBase.value
  const mock = mockAgents.find(a => a.id === item.mockBase)
  return { ...item, personal:true, baseId:base?.id ?? null,
    baseName:integrated.value ? base?.name : mock.name,
    model:integrated.value ? base?.model : models[0].name,
    info:['个人',item.category,item.description].filter(Boolean).join(' · ') }
}
export const personalAgents = computed(() => profiles.value.map(resolve))
export const findPersonal = id => personalAgents.value.find(a => a.id === id)
export const personalDocs = agent => agent[docKey.value].map(id => selectableDocs.value.find(doc => doc.id === id)).filter(Boolean)
export function personalProblem(agent) {
  if (!agent || !findPersonal(agent.id)) return '该智能体已删除，请新建会话。'
  if (!agent.enabled) return '该智能体已停用，请在设置中启用。'
  if (integrated.value && !agent.baseId) return platform.busy ? '正在加载基础智能体…' :
    !platform.ready ? '尚未连接本体平台，连接后可对话。' : '基础智能体不可用，请编辑后重新选择。'
  if (agent[docKey.value].length && libraryPending.value) return platform.busy ? '正在加载知识文件…' : '未能同步知识文件，请刷新后再试。'
  if (personalDocs(agent).length !== agent[docKey.value].length) return '部分知识文件不可用，请编辑后重新关联。'
  return ''
}
export const availableAgents = computed(() => [
  ...personalAgents.value.filter(a => !personalProblem(a)),
  ...(integrated.value ? platform.agents : mockAgents)
])

export function saveAgent(draft) {
  const { id, name, description, instructions, starters, category, icon, mockBase, sourceId, openDocs, mockDocs, enabled } = draft
  const item = { id:id || 'personal-' + preferenceId(), name:name.trim(), description:description.trim(),
    instructions:instructions.trim(), starters:starters.map(s => s.trim()).filter(Boolean),
    category, icon, mockBase, sourceId, openDocs:[...openDocs], mockDocs:[...mockDocs], enabled }
  if (!item.name || !item.instructions) throw new Error('请填写智能体名称和角色指令。')
  if (!valid(item)) throw new Error('请检查配置内容和长度。')
  const sameName = a => a.id !== id && a.name.toLowerCase() === item.name.toLowerCase()
  if ([...profiles.value,...mockAgents,...platform.agents].some(sameName)) throw new Error('智能体名称已存在，请换一个名称。')
  if (new Set(item.starters).size !== item.starters.length) throw new Error('推荐问题不能重复。')
  if (!libraryPending.value && personalDocs(item).length !== item[docKey.value].length) throw new Error('请移除已失效的知识文件。')
  if (integrated.value && sourceId && platform.ready && !bases.value.some(a => a.id === sourceId)) {
    throw new Error('请选择可用的基础智能体。')
  }
  persist([item, ...profiles.value.filter(a => a.id !== id)])
  return findPersonal(item.id)
}
export function toggleAgent(id) {
  persist(profiles.value.map(a => a.id === id ? { ...a, enabled:!a.enabled } : a))
}
export function deleteAgent(id) {
  persist(profiles.value.filter(a => a.id !== id))
}

// 历史接口只返回平台智能体 ID。仅保存两个 ID 的对应关系，不复制问题、文件或指令。
export function rememberPersonalSession(remoteId, agent) {
  try {
    localStorage.setItem(sessionKey + remoteId, JSON.stringify({ id:agent.id, baseId:agent.baseId }))
    return true
  } catch { return false }
}
export function restorePersonalSession(remoteId, baseId) {
  try {
    const link = JSON.parse(localStorage.getItem(sessionKey + remoteId))
    if (!link || link.baseId !== baseId) return null
    return findPersonal(link.id) || { personal:true, id:link.id, name:'已删除的智能体', icon:'bot', baseId, enabled:false }
  } catch { return null }
}
