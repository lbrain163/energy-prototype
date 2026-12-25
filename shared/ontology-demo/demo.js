import {
  ALARMS,
  CUSTOMERS,
  DEVICE_COMMANDS,
  DEVICE_GROUPS,
  DEVICES,
  NAMEPLATES,
  PRICE_PLANS,
  PROJECTS,
  QUALITY_ISSUES,
  SITES,
  TECH_DOCS,
  TYPE_ATTRS,
  WORK_ORDERS
} from './data.js?v=hubport-purple-20261225l'

const NAV = [
  { id: 'chat', title: '对话', ico: '💬' },
  { id: 'devices', title: '设备', ico: '▣' },
  { id: 'ops', title: '运维', ico: '⚠' }
]

const METRIC_LABEL = {
  capacityKwh: '额定容量',
  soc: 'SOC',
  powerKw: '功率',
  tempC: '柜温',
  capacityKw: '额定功率',
  irr: '辐照度',
  outputKw: '输出功率',
  slotCount: '仓位数'
}

const state = {
  page: 'chat',
  sessions: [{ id: 's1', name: '当前会话', messages: [], boundDeviceId: '', draft: '', pointPanelOpen: false }],
  activeSessionId: 's1',
  sessionQuery: '',
  mentionOpen: false,
  mentionQuery: '',
  mentionStatus: '全部',
  mentionGroup: '',
  mentionOpenGroups: { 'g-pr012': true, 'g-p0088': true, 'g-pr019': true },
  chatPointTab: '全部',
  chatPointQuery: '',
  onboardOpen: false,
  onboard: { device: '', link: '', doc: '', note: '' },
  deviceView: 'list',
  deviceBrowseId: 'ESS-02',
  deviceQuery: '',
  pointQuery: '',
  pointType: '全部',
  openGroups: { 'g-pr012': true, 'g-p0088': true, 'g-pr019': true },
  opsSection: 'events',
  opsStatus: '全部',
  opsQuery: '',
  opsFocusId: '',
  trendId: '',
  ruleId: '',
  onboarded: new Set(['ESS-02', 'PV-0088']),
  aligned: {},
  liveMetrics: {},
  rules: { 'ESS-02': '柜温超过 40℃ 生成过温告警' },
  links: { 'ESS-02': 'WO2290' },
  extraAttrs: {},
  alarmStatus: Object.fromEntries(ALARMS.map(item => [item.id, item.status])),
  driverLogs: ['本地模拟引擎已就绪。ESS-02、PV-0088 已接入。'],
  simNote: '',
  streaming: false
}

DEVICES.forEach(device => {
  if (!device.connection) device.connection = { host: '192.0.2.10', port: 502, addr: '1' }
  if (state.onboarded.has(device.id)) {
    state.aligned[device.id] = true
    state.liveMetrics[device.id] = { ...device.metrics }
  }
})

function byId(list, id) { return list.find(item => item.id === id) }
function deviceById(id) { return byId(DEVICES, id) }
function siteOf(device) { return byId(SITES, device.siteId) }
function projectOf(site) { return byId(PROJECTS, site.projectId) }
function customerOf(project) { return byId(CUSTOMERS, project.customerId) }
function alarmsOf(deviceId) { return ALARMS.filter(item => item.deviceCode === deviceId) }
function ordersOf(alarmId) { return WORK_ORDERS.filter(item => item.alarmId === alarmId) }
function pricesOf(siteId) { return PRICE_PLANS.filter(item => item.siteId === siteId) }
function leafGroups() { return DEVICE_GROUPS.flatMap(item => item.children || [item]) }
function groupOfDevice(id) { return leafGroups().find(item => item.deviceIds.includes(id)) }
function parentOf(leafId) { return DEVICE_GROUPS.find(item => (item.children || []).some(child => child.id === leafId)) }
function activeSession() { return state.sessions.find(item => item.id === state.activeSessionId) }
function bindSessionDevice(session, deviceId) {
  session.boundDeviceId = deviceId || ''
  session.pointPanelOpen = Boolean(deviceId)
}
function metricsOf(device) { return state.liveMetrics[device.id] || { ...device.metrics } }
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}
function relationLine(from, name, to) { return `${from} —${name}→ ${to}` }
function pushLog(text) { state.driverLogs.unshift(text); state.driverLogs = state.driverLogs.slice(0, 12) }
function toast(text) {
  const el = document.querySelector('.toast')
  if (!el) return
  el.textContent = text
  el.classList.add('show')
  setTimeout(() => el.classList.remove('show'), 1800)
}

function contextOf(id) {
  const device = deviceById(id)
  if (!device) return null
  const site = siteOf(device)
  const project = projectOf(site)
  const alarms = alarmsOf(device.id)
  return {
    device, site, project, customer: customerOf(project),
    alarms, orders: alarms.flatMap(alarm => ordersOf(alarm.id)), prices: pricesOf(site.id)
  }
}

function boardHtml(device) {
  const metrics = metricsOf(device)
  return `<div class="board">
    <div class="board-title">${escapeHtml(device.name)} 2D 运行看板</div>
    ${Object.entries(metrics).map(([key, value]) => `<div class="board-cell"><span>${escapeHtml(METRIC_LABEL[key] || key)}</span><b>${escapeHtml(value)}</b></div>`).join('')}
  </div>`
}

function chainHtml(ctx) {
  if (!ctx) {
    return `<div class="rel-chain">
      <div>C0042 示例投资集团</div>
      <div class="rel-edge">服务于</div>
      <div>PR012 智慧能源一期</div>
      <div class="rel-edge">组织为</div>
      <div>P0088 苏州工业园区光储站</div>
      <div class="rel-edge">挂载于</div>
      <div>ESS-02 储能柜 ESS-02</div>
      <div class="rel-edge">产生告警</div>
      <div>A-2290 储能柜过温告警</div>
      <div class="rel-edge">驱动工单</div>
      <div>WO2290 储能柜过温处置单</div>
    </div>
    <p class="muted">当前会话还没有选定设备。上面是样例主路径。</p>`
  }
  const alarm = ctx.alarms[0]
  const order = ctx.orders[0]
  return `<div class="rel-chain">
    <div>${escapeHtml(ctx.customer.id)} ${escapeHtml(ctx.customer.name)}</div>
    <div class="rel-edge">服务于</div>
    <div>${escapeHtml(ctx.project.id)} ${escapeHtml(ctx.project.name)}</div>
    <div class="rel-edge">组织为</div>
    <div>${escapeHtml(ctx.site.id)} ${escapeHtml(ctx.site.name)}</div>
    <div class="rel-edge">挂载于</div>
    <div>${escapeHtml(ctx.device.id)} ${escapeHtml(ctx.device.name)}</div>
    ${alarm ? `<div class="rel-edge">产生告警</div><div>${escapeHtml(alarm.id)} ${escapeHtml(alarm.name)}</div>` : ''}
    ${order ? `<div class="rel-edge">驱动工单</div><div>${escapeHtml(order.id)} ${escapeHtml(order.name)}</div>` : ''}
  </div>`
}

function findMentionedId(text) {
  const ids = [...DEVICES.map(item => item.id), ...SITES.map(item => item.id), ...ALARMS.map(item => item.id)]
    .sort((a, b) => b.length - a.length)
  return ids.find(id => text.toUpperCase().includes(id.toUpperCase()))
}

function detectProtocol(text, device) {
  const fallback = text.match(/Modbus\s*TCP|Modbus\s*RTU|IEC\s*104|OPC\s*UA|MQTT/i)
  return fallback ? fallback[0].replace(/\s+/g, ' ') : device.protocol
}

function onboardDevice(device, text) {
  const protocol = detectProtocol(text, device)
  state.onboarded.add(device.id)
  state.aligned[device.id] = true
  state.liveMetrics[device.id] = { ...device.metrics }
  device.protocol = protocol
  pushLog(`已接入 ${device.id}，协议自适配 ${protocol}，点位已对齐。`)
  return protocol
}

function statusOfDevice(device) {
  if (!device.online) return '离线'
  if (alarmsOf(device.id).some(item => state.alarmStatus[item.id] === '待处理')) return '异常'
  return '在线'
}

function matchStatus(device, status) {
  if (!status || status === '全部') return true
  return statusOfDevice(device) === status
}

function commandsOf(device) {
  return DEVICE_COMMANDS[device.type] || [{ id: 'start-driver', name: '启动驱动', desc: '本地模拟启动该设备驱动' }]
}

function attrRows(device) {
  return [
    { name: '设备编码', kind: '属性', value: device.id },
    { name: '对象类型', kind: '属性', value: device.type },
    { name: '通信协议', kind: '属性', value: device.protocol },
    { name: '点位编号', kind: '属性', value: device.pointNo }
  ]
}

function metricRows(device) {
  const reported = state.onboarded.has(device.id)
  return Object.entries(metricsOf(device)).map(([key, value]) => ({
    name: METRIC_LABEL[key] || key,
    kind: '测量值',
    value: reported ? value : '未上报',
    key
  }))
}

function pointRows(device) {
  const rows = [
    ...attrRows(device).map(item => ({ ...item, kind: '设备属性' })),
    ...metricRows(device)
  ]
  return rows.filter(item => {
    if (state.pointType !== '全部' && item.kind !== state.pointType) return false
    const q = state.pointQuery.trim()
    return !q || item.name.includes(q)
  })
}

function mentionToken(device) {
  const group = groupOfDevice(device.id)
  return `@${group?.name || '分组'}.${device.id}`
}

function groupById(id) {
  for (const group of DEVICE_GROUPS) {
    if (group.id === id) return group
    const child = (group.children || []).find(item => item.id === id)
    if (child) return child
  }
  return null
}

function closeMention(focusSel = '#draft') {
  state.mentionOpen = false
  document.querySelector('.mention-box')?.remove()
  return render(focusSel)
}

function fillDraft(text) {
  const session = activeSession()
  session.draft = text
  return closeMention('#draft')
}

function writeDraftKeepMention(text) {
  const session = activeSession()
  session.draft = text
  state.mentionOpen = true
  return render('#draft')
}

function revealDeviceInTree(deviceId) {
  const site = groupOfDevice(deviceId)
  const project = parentOf(site?.id)
  if (project) state.openGroups[project.id] = true
  if (site) state.openGroups[site.id] = true
}

function devicesForSite(site, query = '', status = '') {
  const q = String(query || '').trim().toLowerCase()
  return (site.deviceIds || []).map(deviceById).filter(device => {
    if (!device) return false
    if (status && status !== '全部' && !matchStatus(device, status)) return false
    return !q || `${device.name} ${device.id}`.toLowerCase().includes(q)
  })
}

function renderDeviceTree({ kind, query = '', status = '', selectedId = '' }) {
  const openMap = kind === 'mention' ? state.mentionOpenGroups : state.openGroups
  const q = String(query || '').trim().toLowerCase()
  const filtering = Boolean(q) || (status && status !== '全部')
  const html = DEVICE_GROUPS.map(project => {
    const sites = (project.children || []).map(site => ({
      site,
      devices: devicesForSite(site, q, status)
    })).filter(item => !filtering || item.devices.length)
    if (filtering && !sites.length) return ''
    const projectOpen = filtering || openMap[project.id]
    const projectAttr = kind === 'mention' ? `data-mention-group="${project.id}"` : `data-toggle-group="${project.id}"`
    return `<div class="tree-node">
      <button class="group-item ${openMap[project.id] ? 'active' : ''}" ${projectAttr}><b>${escapeHtml(project.name)}</b></button>
      ${projectOpen ? sites.map(({ site, devices }) => {
        const siteOpen = filtering || openMap[site.id]
        const siteAttr = kind === 'mention' ? `data-mention-group="${site.id}"` : `data-toggle-group="${site.id}"`
        return `<div class="tree-site">
          <button class="group-item child-group ${openMap[site.id] ? 'active' : ''}" ${siteAttr}>${escapeHtml(site.siteId)} ${escapeHtml(site.name)} · ${site.deviceIds.length} 台</button>
          ${siteOpen ? `<div class="tree-devices">${devices.map(device => {
            const pickAttr = kind === 'mention' ? `data-pick-device="${device.id}"` : `data-open-device="${device.id}"`
            return `<button class="device-row tree-device ${selectedId === device.id ? 'active' : ''}" ${pickAttr}>
              <b>${escapeHtml(device.name)}</b>
              <div class="muted">${escapeHtml(device.protocol)} · ${statusOfDevice(device)} · ${state.onboarded.has(device.id) ? '已接入' : '待接入'}</div>
            </button>`
          }).join('') || '<p class="muted tree-empty">该站点下没有匹配设备。</p>'}</div>` : ''}
        </div>`
      }).join('') : ''}
    </div>`
  }).join('')
  return html || '<p class="muted">没有匹配的设备。</p>'
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function thinkingText(text, session) {
  const device = deviceById(session.boundDeviceId) || deviceById(findMentionedId(text))
  const lines = [
    '正在理解当前问题，并确认会话上下文。',
    device ? `已定位设备 ${device.id} ${device.name}，准备读取对应 Ontology 对象。` : '当前还没有选定设备，先判断这句话是否需要对象。',
    /柜温|点位|读取|测量|属性/.test(text) ? '准备读取目标点位的最新值、品质和数据时刻。' : '准备按本地样例组织回答，并核对相关告警、工单或关系。',
    '思考完成，开始整理回答。'
  ]
  return lines.join('\n')
}

function assistantBody(item) {
  if (!item || item.role !== 'assistant') return item?.html || ''
  const thinking = item.thinking
    ? `<div class="think-box"><b>思考</b><div>${escapeHtml(item.thinking).replace(/\n/g, '<br>')}</div></div>`
    : ''
  if (item.streaming && !item.html) {
    const body = item.plain
      ? `<div class="stream-body">${escapeHtml(item.plain).replace(/\n/g, '<br>')}<span class="stream-caret">▍</span></div>`
      : '<div class="stream-body muted">正在思考…</div>'
    return thinking + body
  }
  return thinking + (item.html || '') + (item.followups || '')
}

function paintAssistant(item) {
  const nodes = document.querySelectorAll('.bubble.assistant')
  const last = nodes[nodes.length - 1]
  if (last) last.innerHTML = assistantBody(item)
  const log = document.querySelector('.chat-log')
  if (log) log.scrollTop = log.scrollHeight
}

async function streamText(item, field, text, delay) {
  item[field] = ''
  for (const char of text) {
    item[field] += char
    if (state.page === 'chat') paintAssistant(item)
    await wait(delay)
  }
}

function parsePointName(text, device) {
  if (!device) return ''
  const escaped = device.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = text.match(new RegExp(escaped + '\\.([^\\s@]+)'))
  return match ? match[1] : ''
}

function findCatalogItem(device, name) {
  const q = String(name || '').trim()
  if (!q) return null
  return [...metricRows(device), ...attrRows(device)].find(item => item.name === q || item.key === q) || null
}

function readPointHtml(device, item) {
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ')
  return `正在读取「${escapeHtml(device.name)}」的${escapeHtml(item.name)}最新值。<br>
    已读取「${escapeHtml(device.name)}」的${escapeHtml(item.name)}：<b>${escapeHtml(item.value)}</b>，质量正常。<br>
    点位：${escapeHtml(item.name)}${item.key ? `（${escapeHtml(item.key)}）` : ''}，类型 ${escapeHtml(item.kind)}。<br>
    数据时刻：${escapeHtml(stamp)}<br>
    数据来源：本地样例点位直读，品质 good；本次只读了这一个点位。`
}

function executeCommand(device, command) {
  pushLog(`已在本地模拟执行 ${device.id} 的「${command.name}」。`)
  if (command.id === 'refresh-points' && state.liveMetrics[device.id]) {
    const live = state.liveMetrics[device.id]
    if (live.tempC != null) live.tempC = Math.round((live.tempC + 0.1) * 10) / 10
  }
  return `已查询并在本地模拟执行 <b>${escapeHtml(device.id)}</b> 的命令「${escapeHtml(command.name)}」。<br>${escapeHtml(command.desc)}。结果已回写到当前会话和驱动日志。`
}

function eventHtml(device) {
  const alarms = alarmsOf(device.id)
  if (!alarms.length) return `${escapeHtml(device.id)} 当前没有事件。`
  return `${escapeHtml(device.id)} 事件：<br>` + alarms.map(alarm => {
    const order = ordersOf(alarm.id)[0]
    return `${escapeHtml(alarm.id)} ${escapeHtml(alarm.name)} · 变量 ${escapeHtml(alarm.variable)} · ${escapeHtml(state.alarmStatus[alarm.id])}${order ? ` · 工单 ${escapeHtml(order.id)}` : ''}`
  }).join('<br>')
}

function followupHtml(session) {
  const device = deviceById(session.boundDeviceId)
  const metric = device ? (metricRows(device)[0]?.name || '测量值') : '柜温'
  const items = device
    ? [
        `读取 ${device.id} ${metric}`,
        `查看 ${device.id} 事件`,
        `查询 ${device.id} 命令`,
        `检查 ${device.id} 采样质量`
      ]
    : ['读取 ESS-02 柜温', '查看 ESS-02 告警', '查看 P0088 关系', '开始接入']
  return `<div class="followups"><span class="muted">你可以继续：</span>${items.map(item => `<button class="chip" data-send="${escapeHtml(item)}">${escapeHtml(item)}</button>`).join('')}</div>`
}

function welcomeAsks() {
  return ['读取 ESS-02 柜温', '查看 ESS-02 告警', '查看 P0088 关系', '把 ESS-02 做成看板']
}

function jumpButtons(deviceId) {
  return `<div class="actions" style="margin-top:8px">
    <button class="btn" data-jump-device="${escapeHtml(deviceId)}">去设备监控</button>
    <button class="btn" data-jump-ops="${escapeHtml(deviceId)}">去运维查看</button>
  </div>`
}

function converse(raw, session) {
  const text = raw.trim()
  if (!text) return '请先输入内容。'
  const mentioned = findMentionedId(text)
  if (mentioned && deviceById(mentioned)) bindSessionDevice(session, mentioned)
  const device = deviceById(session.boundDeviceId)

  if (/开始接入|接入设备|接入引导/.test(text)) {
    state.onboardOpen = true
    return '已打开会话内接入引导。填写设备、连接、资料或交代中的任意一项即可开始。'
  }
  if (/铭牌|文档|接入|设备编码|技术文档|接口说明/.test(text) || (mentioned && deviceById(mentioned) && /接入|铭牌|文档/.test(text))) {
    const target = deviceById(mentioned) || device
    if (!target) return '没有解析到已知设备。请先 @ 分组并选定设备，或在铭牌中写上 ESS-02、PV-0088。'
    const protocol = onboardDevice(target, text)
    bindSessionDevice(session, target.id)
    const ctx = contextOf(target.id)
    return `已接入 <b>${escapeHtml(target.name)}</b>，对象类型 ${escapeHtml(target.type)}。<br>
      协议自适配 ${escapeHtml(protocol)}，点位已对齐。<br>
      挂载点位 ${escapeHtml(ctx.site.id)} ${escapeHtml(ctx.site.name)}，项目 ${escapeHtml(ctx.project.id)}，客户 ${escapeHtml(ctx.customer.id)}。<br>
      ${relationLine(ctx.site.id, '挂载于', target.id)}。${jumpButtons(target.id)}`
  }
  const pointName = parsePointName(text, device || deviceById(mentioned))
  if (pointName) {
    const target = device || deviceById(mentioned)
    if (!target) return '请先输入 @，选择业务分组并选定一台设备。'
    bindSessionDevice(session, target.id)
    const item = findCatalogItem(target, pointName)
    if (!item) return `没有找到 ${escapeHtml(target.id)} 的点位「${escapeHtml(pointName)}」。可在分类面板里选择测量值或属性。`
    return readPointHtml(target, item)
  }
  if (!device && /告警|联动|排障|故障排查|查询|统计|规则|看板|扩展|属性|命令|事件|采样/.test(text)) {
    return '请先输入 @，选择业务分组并选定一台设备。'
  }
  if (device && /读取|最新值/.test(text)) {
    const names = [...metricRows(device), ...attrRows(device)].map(item => item.name).sort((a, b) => b.length - a.length)
    const hit = names.find(name => text.includes(name))
    const item = findCatalogItem(device, hit)
    if (item) return readPointHtml(device, item)
  }
  if (device && /采样质量|采样|延迟/.test(text)) {
    const metric = metricRows(device)[0]
    const history = (device.history || []).map(row => `${row.time} ${Object.entries(row).filter(([key]) => key !== 'time').map(([key, value]) => `${METRIC_LABEL[key] || key} ${value}`).join(' ')}`).join('；')
    return `已检查 <b>${escapeHtml(device.id)}</b> 的采样质量与延迟。<br>
      当前 ${escapeHtml(metric?.name || '测量值')} ${escapeHtml(metric?.value ?? '未上报')}，品质 good。<br>
      历史样例：${escapeHtml(history || '暂无历史')}。<br>
      本地模拟结论：采样连续，未见停更。`
  }
  if (device && /命令/.test(text)) {
    const hit = commandsOf(device).find(item => text.includes(item.name))
    if (hit && /执行|启动|刷新/.test(text)) return executeCommand(device, hit)
    return `${escapeHtml(device.id)} 可执行命令：<br>` + commandsOf(device).map(item => `${escapeHtml(item.name)} · ${escapeHtml(item.desc)}`).join('<br>') +
      `<div class="followups">${commandsOf(device).map(item => `<button class="chip" data-run-command="${escapeHtml(device.id)}:${escapeHtml(item.id)}">执行 ${escapeHtml(item.name)}</button>`).join('')}</div>`
  }
  if (device && /事件/.test(text)) {
    return eventHtml(device) + jumpButtons(device.id)
  }
  if (/扩展|二开|增加.+属性|行业属性/.test(text) && device) {
    const name = (text.match(/增加(.+?)属性/) || [])[1] || '过温阈值'
    const key = name.replace(/\s+/g, '')
    state.extraAttrs[device.type] = state.extraAttrs[device.type] || []
    if (!state.extraAttrs[device.type].includes(key)) state.extraAttrs[device.type].push(key)
    return `已为对象类型 <b>${escapeHtml(device.type)}</b> 与实例 <b>${escapeHtml(device.id)}</b> 增加行业属性「${escapeHtml(key)}」。可在设备详情核对。`
  }
  if (/看板|数据大屏/.test(text) && device) {
    const ctx = contextOf(device.id)
    return `已在当前会话生成 <b>${escapeHtml(device.name)}</b> 的 2D 运行看板。<br>
      绑定 ${escapeHtml(device.id)}、${escapeHtml(ctx.site.id)}、告警 ${escapeHtml(ctx.alarms[0]?.id || '无')}、工单 ${escapeHtml(ctx.orders[0]?.id || '无')}。无需拖拽绑点。${boardHtml(device)}`
  }
  if (/排障|故障排查|查询|统计/.test(text) && device) {
    const ctx = contextOf(device.id)
    const alarm = ctx.alarms[0]
    const order = ctx.orders[0]
    const metrics = Object.entries(metricsOf(device)).map(([key, value]) => `${METRIC_LABEL[key] || key}=${value}`).join('，')
    if (/统计/.test(text)) return `已统计 <b>${escapeHtml(device.id)}</b>：${escapeHtml(metrics)}。关联告警 ${escapeHtml(alarm?.id || '无')}，工单 ${escapeHtml(order?.id || '无')}。`
    if (/查询/.test(text) && !/故障排查/.test(text)) return `查询落到 <b>${escapeHtml(device.id)}</b>：${escapeHtml(ctx.site.name)} / ${escapeHtml(ctx.project.id)} / ${escapeHtml(ctx.customer.id)}。<br>${escapeHtml(metrics)}。${alarm ? `告警 ${escapeHtml(alarm.id)}。` : ''}`
    return alarm
      ? `故障排查落到 <b>${escapeHtml(device.id)}</b>：${escapeHtml(alarm.id)}「${escapeHtml(alarm.name)}」。<br>${order ? `工单 ${escapeHtml(order.id)}，状态 ${escapeHtml(order.status)}。<br>` : ''}${relationLine(device.id, '产生告警', alarm.id)}${order ? '，' + relationLine(alarm.id, '驱动工单', order.id) : ''}。${jumpButtons(device.id)}`
      : `故障排查落到 <b>${escapeHtml(device.id)}</b>，当前没有活动告警。`
  }
  if (/告警|联动|规则/.test(text) && device) {
    const ctx = contextOf(device.id)
    const alarm = ctx.alarms[0]
    const order = ctx.orders[0]
    if (/规则/.test(text)) {
      state.rules[device.id] = device.type === 'StorageCabinet' ? '柜温超过 40℃ 生成过温告警' : '关键运行指标越限时生成告警'
      return `@${escapeHtml(device.id)} 已启用规则：${escapeHtml(state.rules[device.id])}。可到运维页查看。${jumpButtons(device.id)}`
    }
    if (/联动/.test(text) && order) {
      state.links[device.id] = order.id
      return `@${escapeHtml(device.id)} 已联动 ${escapeHtml(order.id)}。关系：${relationLine(device.id, '产生告警', alarm.id)}，${relationLine(alarm.id, '驱动工单', order.id)}。${jumpButtons(device.id)}`
    }
    if (alarm) {
      return `@${escapeHtml(device.id)} 当前告警 <b>${escapeHtml(alarm.id)}</b>「${escapeHtml(alarm.name)}」，变量 ${escapeHtml(alarm.variable)}。<br>${order ? `工单 ${escapeHtml(order.id)}。<br>` : ''}${relationLine(device.id, '产生告警', alarm.id)}${order ? '，' + relationLine(alarm.id, '驱动工单', order.id) : ''}。${jumpButtons(device.id)}`
    }
    return `@${escapeHtml(device.id)} 当前没有活动告警。`
  }
  if (/关系|电价|图谱/.test(text)) {
    return `当前业务主路径：C0042 示例投资集团 → PR012 智慧能源一期 → P0088 苏州工业园区光储站 → ESS-02 → A-2290 → WO2290。<br>点位 P0088 关联 PP-2026-12，并存在质量问题「电价方案唯一性」：${escapeHtml(QUALITY_ISSUES[0].desc)}。`
  }
  return '可以开始接入、输入 @ 选择业务分组和设备，或询问告警、排障、查询、统计。'
}

async function sendDraft(text) {
  if (state.streaming) return toast('正在生成回答，请稍候')
  const session = activeSession()
  const content = (text ?? session.draft).trim()
  if (!content) return toast('请先输入会话内容')
  session.messages.push({ role: 'user', html: escapeHtml(content).replace(/\n/g, '<br>') })
  const answer = converse(content, session)
  const thinking = thinkingText(content, session)
  const message = { role: 'assistant', thinking: '', plain: '', html: '', followups: '', streaming: true }
  session.messages.push(message)
  session.draft = ''
  state.mentionOpen = false
  state.onboardOpen = false
  state.streaming = true
  render()
  await streamText(message, 'thinking', thinking, 16)
  await streamText(message, 'plain', htmlToText(answer), 12)
  message.html = answer
  message.plain = ''
  message.followups = followupHtml(session)
  message.streaming = false
  state.streaming = false
  if (state.page === 'chat' && activeSession().id === session.id) render()
}

function startOnboard() {
  const text = [state.onboard.device, state.onboard.link, state.onboard.doc, state.onboard.note].filter(item => item.trim()).join('\n')
  if (!text.trim()) return toast('填写任意一项后再开始')
  const session = activeSession()
  session.draft = text
  state.onboardOpen = false
  sendDraft('接入\n' + text)
}

function mentionDevices() {
  const leaves = leafGroups().filter(group => !state.mentionGroup || group.id === state.mentionGroup || parentOf(group.id)?.id === state.mentionGroup)
  return leaves.flatMap(group => group.deviceIds.map(deviceById).filter(Boolean)).filter(device => {
    if (!matchStatus(device, state.mentionStatus)) return false
    const q = state.mentionQuery.trim().toLowerCase()
    return !q || `${device.name} ${device.id}`.toLowerCase().includes(q)
  })
}

function chatPage() {
  const session = activeSession()
  const sessions = state.sessions.filter(item => !state.sessionQuery || item.name.includes(state.sessionQuery))
  return `<div class="chat-shell">
    <aside class="session-pane">
      <div class="page-title" style="font-size:16px">工作会话 ${state.sessions.length}</div>
      <input style="margin-top:8px" placeholder="搜索会话" value="${escapeHtml(state.sessionQuery)}" data-session-query>
      <button class="btn" data-new-session style="width:100%;margin-top:8px">新建会话</button>
      ${sessions.map(item => `<button class="session-item ${item.id === session.id ? 'active' : ''}" data-session="${item.id}">
        <b>${escapeHtml(item.name)}</b>
        <div class="muted">${item.boundDeviceId ? '已关联 ' + escapeHtml(item.boundDeviceId) : '未关联设备'}</div>
      </button>`).join('') || '<p class="muted">没有匹配的会话。</p>'}
    </aside>
    <section class="chat-pane">
      ${session.messages.length ? `<div class="chat-log">${session.messages.map(item => `<div class="bubble ${item.role}">${item.role === 'assistant' ? assistantBody(item) : item.html}</div>`).join('')}</div>` : `<div class="welcome">
        <h1>对接难、调试烦，就用本地协议智能体</h1>
        <p class="muted">先 @ 业务分组并选定一台设备，再读取测量值、属性、命令或事件。</p>
        <div class="actions" style="margin-top:12px">
          <button class="btn btn-primary" data-ob-open>开始接入</button>
          <button class="btn" data-send="查看 P0088 关系">查看关系链</button>
        </div>
        <div class="followups">${welcomeAsks().map(item => `<button class="chip" data-send="${escapeHtml(item)}">${escapeHtml(item)}</button>`).join('')}</div>
      </div>`}
      ${state.onboardOpen ? onboardCard() : ''}
      ${session.boundDeviceId && session.pointPanelOpen ? chatPointPanel(deviceById(session.boundDeviceId)) : ''}
      <div class="ask-row">
        <span class="muted">你可以试试</span>
        ${(session.boundDeviceId ? [`读取 ${session.boundDeviceId} ${metricRows(deviceById(session.boundDeviceId)).find(item => item.name === '柜温')?.name || metricRows(deviceById(session.boundDeviceId))[0]?.name || '测量值'}`, `查看 ${session.boundDeviceId} 事件`, `查询 ${session.boundDeviceId} 命令`] : welcomeAsks()).map(item => `<button class="chip" data-send="${escapeHtml(item)}">${escapeHtml(item)}</button>`).join('')}
      </div>
      <div class="composer">
        ${state.mentionOpen ? mentionBox() : ''}
        <textarea id="draft" rows="3" placeholder="输入您的问题... 输入 @ 选择业务分组">${escapeHtml(session.draft)}</textarea>
        <div class="composer-bar">
          <button class="chip" data-mention>@ 业务分组</button>
          <span class="grow muted">${session.boundDeviceId ? '当前这句话落到 ' + escapeHtml(session.boundDeviceId) : '尚未选定设备'}</span>
          <button class="btn btn-primary" data-send-draft ${state.streaming ? 'disabled' : ''}>发送</button>
        </div>
      </div>
    </section>
  </div>`
}

function chatPointPanel(device) {
  if (!device) return ''
  const q = state.chatPointQuery.trim()
  const tab = state.chatPointTab
  const metrics = metricRows(device).filter(item => !q || item.name.includes(q))
  const attrs = attrRows(device).filter(item => !q || item.name.includes(q))
  const commands = commandsOf(device).filter(item => !q || item.name.includes(q) || item.desc.includes(q))
  const events = alarmsOf(device.id).filter(item => !q || `${item.id} ${item.name} ${item.variable}`.includes(q))
  const show = kind => tab === '全部' || tab === kind
  return `<div class="point-panel">
    <div class="point-panel-head">
      <div><b>${escapeHtml(device.name)}</b> <span class="muted">可点选或手写 ${escapeHtml(mentionToken(device))}.点位</span></div>
      <button class="chip" data-point-panel-close>关闭</button>
    </div>
    <div class="chip-row">
      ${['全部', '测量值', '属性', '命令·动作', '事件'].map(item => `<button class="chip ${tab === item ? 'active' : ''}" data-chat-point-tab="${item}">${item}</button>`).join('')}
      <input style="max-width:180px" placeholder="搜索点位" value="${escapeHtml(state.chatPointQuery)}" data-chat-point-query>
    </div>
    ${show('测量值') ? metrics.map(item => `<button class="point-item" data-read-point="${escapeHtml(device.id)}:${escapeHtml(item.name)}">${escapeHtml(item.name)} · ${escapeHtml(item.value)}</button>`).join('') : ''}
    ${show('属性') ? attrs.map(item => `<button class="point-item" data-read-point="${escapeHtml(device.id)}:${escapeHtml(item.name)}">${escapeHtml(item.name)} · ${escapeHtml(item.value)}</button>`).join('') : ''}
    ${show('命令·动作') ? commands.map(item => `<button class="cmd-item" data-run-command="${escapeHtml(device.id)}:${escapeHtml(item.id)}">${escapeHtml(item.name)} · ${escapeHtml(item.desc)}</button>`).join('') : ''}
    ${show('事件') ? (events.map(item => `<button class="event-item" data-read-event="${escapeHtml(device.id)}">${escapeHtml(item.id)} ${escapeHtml(item.name)} · ${escapeHtml(item.variable)}</button>`).join('') || '<p class="muted">该设备暂无事件。</p>') : ''}
  </div>`
}

function mentionBox() {
  return `<div class="mention-box">
    <div class="mention-head">
      <b>@ 业务分组</b>
      <button class="chip" data-mention-close>关闭</button>
    </div>
    <div class="chip-row" style="margin-top:8px">
      ${['全部', '在线', '异常', '离线'].map(item => `<button class="chip ${state.mentionStatus === item ? 'active' : ''}" data-mention-status="${item}">${item}</button>`).join('')}
    </div>
    <input style="margin-top:8px" placeholder="输入名称或编号过滤" value="${escapeHtml(state.mentionQuery)}" data-mention-query>
    <div class="mention-tree">
      ${renderDeviceTree({ kind: 'mention', query: state.mentionQuery, status: state.mentionStatus, selectedId: activeSession().boundDeviceId })}
    </div>
  </div>`
}

function onboardCard() {
  return `<div class="card onboard-card">
    <b>接入引导</b> <span class="muted">可跳过，填任意一项即可开始</span>
    <div class="onboard-grid">
      <div class="field"><label>要接什么设备</label><input id="ob-device" value="${escapeHtml(state.onboard.device)}" placeholder="储能柜 ESS-02"></div>
      <div class="field"><label>它怎么连</label><input id="ob-link" value="${escapeHtml(state.onboard.link)}" placeholder="Modbus TCP 502"></div>
      <div class="field"><label>有资料直接给我</label><textarea id="ob-doc" rows="3">${escapeHtml(state.onboard.doc)}</textarea>
        <div class="chip-row" style="margin-top:6px"><button class="chip" data-ob-doc="ESS-02">ESS-02 铭牌</button><button class="chip" data-ob-doc-tech="PV-0088">PV-0088 文档</button></div>
      </div>
      <div class="field"><label>还要交代什么</label><input id="ob-note" value="${escapeHtml(state.onboard.note)}"></div>
    </div>
    <div class="actions" style="margin-top:10px"><button class="btn btn-primary" data-ob-start>开始</button><button class="btn" data-ob-close>关闭</button></div>
  </div>`
}

function devicesPage() {
  if (!deviceById(state.deviceBrowseId)) state.deviceBrowseId = DEVICES[0].id
  return `<div class="device-page">
    <div class="page-title">设备</div>
    <p class="muted">左侧按项目、站点、设备树选择，设备挂在所属站点下。点选不会改当前会话。</p>
    <div class="stat-row">
      <div class="stat">设备总数<b>${DEVICES.length}</b></div>
      <div class="stat">在线<b>${DEVICES.filter(item => statusOfDevice(item) === '在线').length}</b></div>
      <div class="stat">异常<b>${DEVICES.filter(item => statusOfDevice(item) === '异常').length}</b></div>
      <div class="stat">离线<b>${DEVICES.filter(item => statusOfDevice(item) === '离线').length}</b></div>
    </div>
    <div class="device-split">
      <aside class="card device-side">
        <input placeholder="搜索设备" value="${escapeHtml(state.deviceQuery)}" data-device-query>
        <div class="device-tree">
          ${renderDeviceTree({ kind: 'device', query: state.deviceQuery, selectedId: state.deviceBrowseId })}
        </div>
      </aside>
      <section class="device-main">${deviceDetail()}</section>
    </div>
  </div>`
}

function deviceDetail() {
  const device = deviceById(state.deviceBrowseId) || DEVICES[0]
  const ctx = contextOf(device.id)
  const parent = parentOf(groupOfDevice(device.id)?.id)
  const rows = pointRows(device)
  const attrs = [...(TYPE_ATTRS[device.type] || []), ...(state.extraAttrs[device.type] || [])]
  const conn = device.connection
  return `<div>
    <div class="crumb">全部实例 / ${escapeHtml(parent?.name || '')} / ${escapeHtml(ctx.site.name)} / ${escapeHtml(device.name)}</div>
    <div class="card">
      <div class="detail-head">
        <div>
          <div class="page-title">${escapeHtml(device.name)} <span class="tag ${device.online ? 'green' : 'red'}">${statusOfDevice(device)}</span> <span class="tag">${state.onboarded.has(device.id) ? '已接入' : '待接入'}</span></div>
          <p class="muted" style="margin-top:6px">归属分组 ${escapeHtml(parent?.name || '')} / ${escapeHtml(ctx.site.id)} ${escapeHtml(ctx.site.name)}</p>
      ${state.onboarded.has(device.id) ? '' : '<p class="muted">该设备尚未接入，点位显示未上报。可去会话接入。</p>'}
        </div>
        <div class="actions">
          <button class="btn btn-primary" data-sim="已在本地模拟启动 ${device.id} 的驱动">启动驱动</button>
          <button class="btn btn-danger" data-sim="删除只作本地模拟，未移除样例 ${device.id}">删除</button>
          <button class="btn" data-sim="已把 ${device.id} 记入本地复用清单">入库复用</button>
          <button class="btn" data-sim="已导出 ${device.id} 的本地样例说明">导出</button>
        </div>
      </div>
      <div class="meta-grid">
        <div><div class="muted">协议驱动</div><b>${escapeHtml(device.protocol)} v1.0.0</b></div>
        <div><div class="muted">完整信息</div><div>${attrs.map(item => `<span class="tag">${escapeHtml(item)}</span>`).join(' ')}</div></div>
      </div>
      <p style="margin-top:10px">连接配置 · 地址 ${escapeHtml(conn.host)} · 端口 ${escapeHtml(conn.port)} · 从站 ${escapeHtml(conn.addr)}</p>
      <div class="actions" style="margin-top:10px">
        <button class="btn" data-jump-chat="${device.id}">去会话询问</button>
        <button class="btn" data-jump-ops="${device.id}">去运维查看</button>
      </div>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="chip-row">
        ${['全部', '设备属性', '测量值'].map(item => `<button class="chip ${state.pointType === item ? 'active' : ''}" data-point-type="${item}">${item}</button>`).join('')}
        <input style="max-width:220px" placeholder="搜索点位名称" value="${escapeHtml(state.pointQuery)}" data-point-query>
      </div>
      <table>
        <thead><tr><th>名称</th><th>类型</th><th>实际值</th><th>通信质量</th><th>更新时间</th></tr></thead>
        <tbody>
          ${rows.map(item => `<tr><td>${escapeHtml(item.name)}</td><td><span class="tag ${item.kind === '测量值' ? 'blue' : ''}">${escapeHtml(item.kind)}</span></td><td data-live="${device.id}:${escapeHtml(item.key || '')}">${escapeHtml(item.value)}</td><td>${state.onboarded.has(device.id) ? '良好' : '—'}</td><td>${state.onboarded.has(device.id) ? '刚刚' : '—'}</td></tr>`).join('') || '<tr><td colspan="5">没有匹配点位。</td></tr>'}
        </tbody>
      </table>
      <p style="margin-top:12px"><b>驱动日志</b></p>
      ${state.driverLogs.slice(0, 4).map(item => `<div class="muted">${escapeHtml(item)}</div>`).join('')}
      <p style="margin-top:12px"><b>事件流</b></p>
      ${ctx.alarms.map(alarm => `<div>${escapeHtml(alarm.id)} ${escapeHtml(alarm.name)} · ${escapeHtml(state.alarmStatus[alarm.id])}</div>`).join('') || '<div class="muted">暂无事件</div>'}
    </div>
    ${state.simNote ? `<p class="muted" style="margin-top:8px">${escapeHtml(state.simNote)}</p>` : ''}
  </div>`
}

function opsPage() {
  const q = state.opsQuery.trim().toLowerCase()
  const events = ALARMS.filter(item => {
    if (state.opsStatus !== '全部' && state.alarmStatus[item.id] !== state.opsStatus) return false
    return !q || `${item.name} ${item.id} ${item.deviceCode} ${item.variable}`.toLowerCase().includes(q)
  })
  const counts = {
    待处理: ALARMS.filter(item => state.alarmStatus[item.id] === '待处理').length,
    已确认: ALARMS.filter(item => state.alarmStatus[item.id] === '已确认').length,
    已恢复: ALARMS.filter(item => state.alarmStatus[item.id] === '已恢复').length
  }
  return `<div class="ops-page">
    <div class="ops-head">
      <div>
        <div class="page-title">告警与任务</div>
        <p class="muted">事件、规则、联动。这里的点选不会改当前会话。</p>
      </div>
      <div class="ops-kpis">
        <div class="ops-kpi"><span>待处理</span><b>${counts['待处理']}</b></div>
        <div class="ops-kpi"><span>已确认</span><b>${counts['已确认']}</b></div>
        <div class="ops-kpi"><span>已恢复</span><b>${counts['已恢复']}</b></div>
      </div>
    </div>
    <div class="ops-tabs">
      <button class="tab ${state.opsSection === 'events' ? 'active' : ''}" data-ops-section="events">事件中心</button>
      <button class="tab ${state.opsSection === 'rules' ? 'active' : ''}" data-ops-section="rules">告警规则</button>
      <button class="tab ${state.opsSection === 'links' ? 'active' : ''}" data-ops-section="links">联动动作</button>
    </div>
    <div class="ops-toolbar">
      ${['全部', '待处理', '已确认', '已恢复'].map(item => `<button class="chip ${state.opsStatus === item ? 'active' : ''}" data-ops-status="${item}">${item}</button>`).join('')}
      <input placeholder="搜索设备或告警" value="${escapeHtml(state.opsQuery)}" data-ops-query>
    </div>
    ${state.opsSection === 'events' ? `<div class="ops-list">${events.map(alarm => {
      const order = ordersOf(alarm.id)[0]
      const device = deviceById(alarm.deviceCode)
      const status = state.alarmStatus[alarm.id]
      return `<article class="ops-row ${alarm.severity === '严重' ? 'severe' : 'major'}">
        <div class="ops-row-main">
          <div class="ops-row-title">
            <b>${escapeHtml(alarm.name)}</b>
            <span class="tag ${status === '待处理' ? 'red' : status === '已恢复' ? 'green' : 'blue'}">${escapeHtml(status)}</span>
            <span class="tag">${escapeHtml(alarm.severity)}</span>
            <span class="muted">${escapeHtml(alarm.id)}</span>
          </div>
          <div class="ops-meta">
            <span>设备 ${escapeHtml(device?.name || alarm.deviceCode)}</span>
            <span>变量 ${escapeHtml(alarm.variable)} ${escapeHtml(alarm.value || '')}</span>
            <span>时间 ${escapeHtml(alarm.occurTime)}</span>
          </div>
          <p class="ops-rel">${relationLine(alarm.deviceCode, '产生告警', alarm.id)}${order ? '，' + relationLine(alarm.id, '驱动工单', order.id) : ''}</p>
          ${state.ruleId === alarm.deviceCode ? `<div class="ops-expand">规则：${escapeHtml(state.rules[alarm.deviceCode] || '尚未配置规则')}</div>` : ''}
          ${state.trendId === alarm.id ? `<div class="ops-expand">趋势样例：${(device?.history || []).map(row => Object.entries(row).map(([key, value]) => key + ' ' + value).join(' ')).join(' / ') || '暂无趋势'}</div>` : ''}
        </div>
        <div class="ops-row-actions">
          <button class="btn" data-confirm-alarm="${alarm.id}">确认</button>
          <button class="btn" data-view-rule="${alarm.deviceCode}">查看规则</button>
          <button class="btn" data-view-trend="${alarm.id}">查看趋势</button>
          <button class="btn" data-jump-chat="${alarm.deviceCode}">去会话处置</button>
          <button class="btn" data-jump-device="${alarm.deviceCode}">去设备监控</button>
        </div>
      </article>`
    }).join('') || '<p class="muted">没有匹配的事件。</p>'}</div>` : ''}
    ${state.opsSection === 'rules' ? `<div class="card"><table><thead><tr><th>设备</th><th>规则</th></tr></thead><tbody>${Object.entries(state.rules).map(([id, rule]) => `<tr><td>${escapeHtml(id)}</td><td>${escapeHtml(rule)}</td></tr>`).join('') || '<tr><td colspan="2">还没有规则。</td></tr>'}</tbody></table></div>` : ''}
    ${state.opsSection === 'links' ? `<div class="card"><table><thead><tr><th>设备</th><th>联动工单</th></tr></thead><tbody>${Object.entries(state.links).map(([id, orderId]) => `<tr><td>${escapeHtml(id)}</td><td>${escapeHtml(orderId)}</td></tr>`).join('') || '<tr><td colspan="2">还没有联动。</td></tr>'}</tbody></table></div>` : ''}
  </div>`
}

function layout(content) {
  return `<div class="layout">
    <aside class="sidebar">
      <div class="logo-mark">O</div>
      ${NAV.map(item => `<button class="nav-item ${state.page === item.id ? 'active' : ''}" data-go="${item.id}"><span>${item.ico}</span>${item.title}</button>`).join('')}
    </aside>
    <section class="main">
      <header class="topbar">
        <b>Ontology 智能平台</b>
        <span class="grow muted">本地模拟 · 对话 / 设备 / 运维</span>
        <button class="btn" data-back>返回能源管家</button>
      </header>
      <div class="page">${content}</div>
    </section>
    <div class="toast" role="status"></div>
  </div>`
}

function render(focusSel) {
  const pages = { chat: chatPage, devices: devicesPage, ops: opsPage }
  document.querySelector('#app').innerHTML = layout((pages[state.page] || chatPage)())
  if (!focusSel) return
  const el = document.querySelector(focusSel)
  if (!el) return
  el.focus()
  if (typeof el.setSelectionRange === 'function' && el.value != null) {
    const end = el.value.length
    el.setSelectionRange(end, end)
  }
}

function go(page) {
  state.page = page
  location.hash = '/' + page
  render()
}

document.addEventListener('click', event => {
  if (state.mentionOpen && !event.target.closest('.mention-box') && !event.target.closest('[data-mention]')) {
    return closeMention('#draft')
  }
  const goBtn = event.target.closest('[data-go]')
  if (goBtn) return go(goBtn.dataset.go)
  if (event.target.closest('[data-back]')) { location.href = new URLSearchParams(location.search).get('from') === 'vue' ? '../../vue/#/p1' : '../../html/#/p1'; return }
  if (event.target.closest('[data-new-session]')) {
    const id = 's' + (state.sessions.length + 1)
    state.sessions.unshift({ id, name: '会话 ' + (state.sessions.length + 1), messages: [], boundDeviceId: '', draft: '', pointPanelOpen: false })
    state.activeSessionId = id
    state.page = 'chat'
    return render()
  }
  const sessionBtn = event.target.closest('[data-session]')
  if (sessionBtn) { state.activeSessionId = sessionBtn.dataset.session; state.page = 'chat'; return render() }
  if (event.target.closest('[data-mention-close]')) return closeMention('#draft')
  if (event.target.closest('[data-point-panel-close]')) {
    activeSession().pointPanelOpen = false
    return render('#draft')
  }
  if (event.target.closest('[data-mention]')) {
    state.mentionOpen = !state.mentionOpen
    if (!state.mentionOpen) return closeMention('#draft')
    return render('[data-mention-query]')
  }
  const statusBtn = event.target.closest('[data-mention-status]')
  if (statusBtn) { state.mentionStatus = statusBtn.dataset.mentionStatus; return render() }
  const groupBtn = event.target.closest('[data-mention-group]')
  if (groupBtn) {
    const groupId = groupBtn.dataset.mentionGroup
    const group = groupById(groupId)
    state.mentionGroup = groupId
    state.mentionOpenGroups[groupId] = true
    const parent = parentOf(groupId)
    if (parent) state.mentionOpenGroups[parent.id] = true
    return writeDraftKeepMention(`@${group?.name || '分组'} `)
  }
  const pick = event.target.closest('[data-pick-device]')
  if (pick) {
    const session = activeSession()
    const device = deviceById(pick.dataset.pickDevice)
    bindSessionDevice(session, pick.dataset.pickDevice)
    state.chatPointTab = '全部'
    return fillDraft(`${mentionToken(device)} `)
  }
  if (event.target.closest('[data-ob-open]')) { state.onboardOpen = true; state.page = 'chat'; return render() }
  if (event.target.closest('[data-ob-close]')) { state.onboardOpen = false; return render() }
  const docBtn = event.target.closest('[data-ob-doc]')
  if (docBtn) { state.onboard.doc = NAMEPLATES[docBtn.dataset.obDoc] || ''; return render() }
  const techBtn = event.target.closest('[data-ob-doc-tech]')
  if (techBtn) { state.onboard.doc = TECH_DOCS[techBtn.dataset.obDocTech] || ''; return render() }
  if (event.target.closest('[data-ob-start]')) return startOnboard()
  const sendBtn = event.target.closest('[data-send]')
  if (sendBtn) return sendDraft(sendBtn.dataset.send)
  if (event.target.closest('[data-send-draft]')) {
    activeSession().draft = document.querySelector('#draft')?.value || ''
    return sendDraft()
  }
  const openDevice = event.target.closest('[data-open-device]')
  if (openDevice) {
    state.deviceBrowseId = openDevice.dataset.openDevice
    revealDeviceInTree(state.deviceBrowseId)
    return render()
  }
  const toggle = event.target.closest('[data-toggle-group]')
  if (toggle) { state.openGroups[toggle.dataset.toggleGroup] = !state.openGroups[toggle.dataset.toggleGroup]; return render() }
  const pointType = event.target.closest('[data-point-type]')
  if (pointType) { state.pointType = pointType.dataset.pointType; return render() }
  const chatTab = event.target.closest('[data-chat-point-tab]')
  if (chatTab) { state.chatPointTab = chatTab.dataset.chatPointTab; return render() }
  const readPoint = event.target.closest('[data-read-point]')
  if (readPoint) {
    const [deviceId, pointName] = readPoint.dataset.readPoint.split(':')
    const device = deviceById(deviceId)
    const session = activeSession()
    bindSessionDevice(session, deviceId)
    return fillDraft(`${mentionToken(device)}.${pointName}`)
  }
  const runCommand = event.target.closest('[data-run-command]')
  if (runCommand) {
    const [deviceId, commandId] = runCommand.dataset.runCommand.split(':')
    const device = deviceById(deviceId)
    const command = commandsOf(device).find(item => item.id === commandId)
    const session = activeSession()
    bindSessionDevice(session, deviceId)
    return sendDraft(`执行 ${deviceId} 命令 ${command?.name || ''}`.trim())
  }
  const readEvent = event.target.closest('[data-read-event]')
  if (readEvent) {
    const session = activeSession()
    bindSessionDevice(session, readEvent.dataset.readEvent)
    return fillDraft(`查看 ${readEvent.dataset.readEvent} 事件`)
  }
  const sim = event.target.closest('[data-sim]')
  if (sim) { state.simNote = sim.dataset.sim; pushLog(sim.dataset.sim); return render() }
  const section = event.target.closest('[data-ops-section]')
  if (section) { state.opsSection = section.dataset.opsSection; return render() }
  const opsStatus = event.target.closest('[data-ops-status]')
  if (opsStatus) { state.opsStatus = opsStatus.dataset.opsStatus; return render() }
  const confirmBtn = event.target.closest('[data-confirm-alarm]')
  if (confirmBtn) { state.alarmStatus[confirmBtn.dataset.confirmAlarm] = '已确认'; return render() }
  const ruleBtn = event.target.closest('[data-view-rule]')
  if (ruleBtn) { state.ruleId = state.ruleId === ruleBtn.dataset.viewRule ? '' : ruleBtn.dataset.viewRule; return render() }
  const trendBtn = event.target.closest('[data-view-trend]')
  if (trendBtn) { state.trendId = state.trendId === trendBtn.dataset.viewTrend ? '' : trendBtn.dataset.viewTrend; return render() }
  const toDevice = event.target.closest('[data-jump-device]')
  if (toDevice) {
    if (!deviceById(toDevice.dataset.jumpDevice)) return toast('未找到该设备')
    state.deviceBrowseId = toDevice.dataset.jumpDevice
    revealDeviceInTree(state.deviceBrowseId)
    return go('devices')
  }
  const toOps = event.target.closest('[data-jump-ops]')
  if (toOps) {
    if (!deviceById(toOps.dataset.jumpOps)) return toast('未找到该设备')
    state.opsQuery = toOps.dataset.jumpOps
    state.opsSection = 'events'
    state.opsStatus = '全部'
    return go('ops')
  }
  const toChat = event.target.closest('[data-jump-chat]')
  if (toChat) {
    if (!deviceById(toChat.dataset.jumpChat)) return toast('未找到该设备')
    const session = activeSession()
    bindSessionDevice(session, toChat.dataset.jumpChat)
    session.draft = `${mentionToken(deviceById(toChat.dataset.jumpChat))} `
    return go('chat')
  }
})

document.addEventListener('input', event => {
  const session = activeSession()
  if (event.target.id === 'draft') {
    session.draft = event.target.value
    if (event.target.value.endsWith('@') && !state.mentionOpen) {
      state.mentionOpen = true
      render('#draft')
    }
  }
  if (event.target.id === 'ob-device') state.onboard.device = event.target.value
  if (event.target.id === 'ob-link') state.onboard.link = event.target.value
  if (event.target.id === 'ob-doc') state.onboard.doc = event.target.value
  if (event.target.id === 'ob-note') state.onboard.note = event.target.value
  if (event.target.matches('[data-session-query]')) { state.sessionQuery = event.target.value; render('[data-session-query]') }
  if (event.target.matches('[data-mention-query]')) { state.mentionQuery = event.target.value; render('[data-mention-query]') }
  if (event.target.matches('[data-device-query]')) { state.deviceQuery = event.target.value; render('[data-device-query]') }
  if (event.target.matches('[data-point-query]')) { state.pointQuery = event.target.value; render('[data-point-query]') }
  if (event.target.matches('[data-chat-point-query]')) { state.chatPointQuery = event.target.value; render('[data-chat-point-query]') }
  if (event.target.matches('[data-ops-query]')) { state.opsQuery = event.target.value; render('[data-ops-query]') }
})

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && state.mentionOpen) {
    return closeMention('#draft')
  }
  if (event.key === 'Escape' && activeSession().pointPanelOpen) {
    activeSession().pointPanelOpen = false
    return render('#draft')
  }
  if (event.key === 'Enter' && event.target.id === 'draft' && !event.shiftKey) {
    event.preventDefault()
    state.mentionOpen = false
    activeSession().draft = event.target.value
    sendDraft()
  }
})

function tick() {
  DEVICES.forEach(device => {
    if (!state.onboarded.has(device.id) || !state.liveMetrics[device.id]) return
    const live = state.liveMetrics[device.id]
    if (live.tempC != null) {
      const next = Math.round((live.tempC + 0.1) * 10) / 10
      live.tempC = next > 45 ? 41.2 : next
    } else if (live.powerKw != null) {
      live.powerKw = Math.round((live.powerKw + 0.2) * 10) / 10
    } else if (live.outputKw != null) {
      live.outputKw = Math.round((live.outputKw + 0.1) * 10) / 10
    }
  })
  document.querySelectorAll('[data-live]').forEach(node => {
    const [id, key] = node.dataset.live.split(':')
    if (!key || !state.liveMetrics[id] || state.liveMetrics[id][key] == null) return
    node.textContent = state.liveMetrics[id][key]
  })
}

window.addEventListener('hashchange', () => {
  const page = location.hash.replace('#/', '')
  if (NAV.some(item => item.id === page)) state.page = page
  render()
})

const initial = location.hash.replace('#/', '')
if (NAV.some(item => item.id === initial)) state.page = initial
render()
setInterval(tick, 2000)
