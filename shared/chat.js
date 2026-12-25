const PROXY = '../api/ontology/proxy'

const ICONS = {
  plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  send: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h10M8.5 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  back: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  spark: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2l1.9 5.1L17 9l-5.1 1.9L10 16l-1.9-5.1L3 9l5.1-1.9z" fill="currentColor"/></svg>',
  agent: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3.2" y="6" width="13.6" height="10" rx="3" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M10 3v3M7 10.5h.01M13 10.5h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  clock: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M10 6.2v4.2l2.6 1.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"/></svg>',
  user: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="7" r="3.2" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M4 17c.6-3 3-4.6 6-4.6s5.4 1.6 6 4.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"/></svg>',
  task: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="3.4" width="12" height="13.2" rx="2.4" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M7 8h6M7 11.6h4.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const rich = value => esc(value)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\n/g, '<br>')

const EXPERTS = [
  { key: 'diagnose', name: '设备健康诊断', desc: '本体 + 告警知识研判设备故障', color: '#7C5CFC' },
  { key: 'qa', name: '知识库问答', desc: '制度 · 手册 · 项目报告 RAG', color: '#5B8FF9' },
  { key: 'platform', name: '平台运行体检', desc: '核心服务与本体资产状态', color: '#3ECF8E' },
  { key: 'graph', name: '本体图谱关联', desc: '点位—设备—项目—客户链路', color: '#FF9F59' }
]

const ROLES = [
  { key: 'normal', name: '普通用户', tag: '管理员角色 · 缺少光伏项目账单权限', perms: { bill: false, write: true, system: false } },
  { key: 'admin', name: '管理员', tag: '光伏项目账单管理员', perms: { bill: true, write: true, system: false } },
  { key: 'readonly', name: '只读', tag: '统计专员 · 仅支持查看数据', perms: { bill: true, write: false, system: false } },
  { key: 'system', name: '系统管理员', tag: '全权限用户', perms: { bill: true, write: true, system: true } }
]

const BIZ = [
  { key: 'all', name: '全部业务', tag: '跨业务域', devices: ['油机 DG003', '光伏 PV008', '储能 ESS-02'], asks: null },
  { key: 'lamp', name: '路灯', tag: '路灯 / 单灯控制器', devices: ['路灯 LD012', '路灯 LD045'], asks: ['诊断路灯 LD012 离线告警', '路灯单灯控制器批量掉线如何处置'] },
  { key: 'backup', name: '备电', tag: '油机 / 保电', devices: ['油机 DG003'], asks: ['诊断油机 DG003 输出功率偏低', '备电保障期间油机切换失败如何处置'] },
  { key: 'pv', name: '光伏', tag: '逆变器 / 组件', devices: ['光伏 PV008'], asks: ['诊断光伏 PV008 发电量偏低', '光伏项目本月账单与结算情况'] },
  { key: 'ess', name: '储能', tag: '电池簇 / PCS', devices: ['储能 ESS-02'], asks: ['诊断储能 ESS-02 过温告警', '储能电池簇告警如何处置？'] }
]

const TASKS = [
  { name: '每日设备健康巡检', time: '每天 08:00', on: true },
  { name: '运营周报生成', time: '每周一 09:00', on: true },
  { name: '知识库增量抽取', time: '每月 1 日 02:00', on: false }
]

const LINKS = [
  ['点位监测', 'p4'], ['项目管理', 'p20'], ['告警统计', 'p210'], ['设备台账', 'p5']
]

const SUGGESTIONS = [
  '诊断油机 DG003 输出功率偏低',
  '储能电站电池簇告警如何处置？',
  '看一下平台核心服务的健康状态',
  '光伏项目本月账单与结算情况'
]

async function call(path, body) {
  const url = `${PROXY}?path=${encodeURIComponent(path)}`
  const init = body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }
  let res
  try {
    res = await fetch(url, init)
  } catch {
    throw new Error('演示服务连接失败，请稍后重试')
  }
  const result = await res.json().catch(() => null)
  if (!res.ok || result?.code !== 0) throw new Error(result?.message || '本体平台服务暂不可用')
  return result.data
}

export function openChat({ navigate } = {}) {
  document.querySelector('.oc-root')?.remove()

  const root = document.createElement('div')
  root.className = 'oc-root'
  root.innerHTML = `
    <aside class="oc-side">
      <div class="oc-brand">
        <span class="oc-logo">${ICONS.spark}</span>
        <div><strong>Ontology 智能平台</strong><small>ENERGY · AGENT · 对话模式</small></div>
      </div>
      <button class="oc-new" data-new>${ICONS.plus}<span>新建任务</span></button>
      <section class="oc-sec">
        <h4>业务<em>先选业务域</em></h4>
        <div class="oc-biz" data-biz>
          ${BIZ.map((b, i) => `<button class="oc-biz-chip ${i === 0 ? 'active' : ''}" data-biz-key="${b.key}">${esc(b.name)}</button>`).join('')}
        </div>
      </section>
      <section class="oc-sec">
        <h4>专家<em>${EXPERTS.length}</em></h4>
        <div class="oc-list" data-experts>
          ${EXPERTS.map(ex => `<button class="oc-expert" data-expert="${ex.key}">
            <i style="--c:${ex.color}">${ICONS.agent}</i>
            <span><strong>${esc(ex.name)}</strong><small>${esc(ex.desc)}</small></span>
          </button>`).join('')}
        </div>
      </section>
      <section class="oc-sec">
        <h4>定时任务<em>${TASKS.filter(t => t.on).length} 启用</em></h4>
        <div class="oc-list" data-tasks>
          ${TASKS.map((t, i) => `<div class="oc-task">
            <span><strong>${esc(t.name)}</strong><small>${ICONS.clock}${esc(t.time)}</small></span>
            <button class="oc-switch ${t.on ? 'on' : ''}" data-task="${i}" aria-label="启停 ${esc(t.name)}"><i></i></button>
          </div>`).join('')}
        </div>
        <p class="oc-note">定时任务为本地演示配置，执行记录以平台调度为准。</p>
      </section>
      <div class="oc-side-foot">
        <div class="oc-status" data-status><i class="wait"></i>正在连接本体平台…</div>
        <div class="oc-user">${ICONS.user}<span>演示操作员</span></div>
      </div>
    </aside>
    <main class="oc-main">
      <header class="oc-top">
        <div class="oc-title"><strong data-title>新任务</strong><span class="oc-chip biz" data-biz-chip>全部业务</span><span class="oc-chip" data-mode>自由对话</span></div>
        <div class="oc-actions">
          <span class="oc-conn" data-conn><i></i>连接中</span>
          <button class="oc-ghost" data-clear>清空对话</button>
          <button class="oc-ghost primary" data-exit>${ICONS.back}返回工作台</button>
        </div>
      </header>
      <div class="oc-thread" data-thread></div>
      <form class="oc-composer" data-form>
        <textarea data-input rows="2" maxlength="1000" placeholder="描述要完成的任务，或直接向专家提问，例如：诊断油机 DG003"></textarea>
        <div class="oc-bar">
          <span class="oc-hint">Enter 发送 · Shift + Enter 换行 · 问题会发送至本体平台并保存，请勿输入敏感信息</span>
          <button class="oc-send" type="submit">${ICONS.send}发送</button>
        </div>
      </form>
    </main>`
  document.body.append(root)
  document.body.classList.add('oc-lock')

  const $ = sel => root.querySelector(sel)
  const thread = $('[data-thread]')
  const input = $('[data-input]')
  const title = $('[data-title]')
  const modeChip = $('[data-mode]')
  const conn = $('[data-conn]')
  const status = $('[data-status]')
  const bizChip = $('[data-biz-chip]')
  let expert = ''
  // 页面不展示角色，数据权限由登录账号决定；原型默认按「普通用户」账号执行
  const role = ROLES[0]
  let biz = BIZ[0]
  let busy = false

  const scroll = () => { thread.scrollTop = thread.scrollHeight }
  const bubble = (role, html, cls = '') => {
    const node = document.createElement('div')
    node.className = `oc-msg ${role} ${cls}`
    node.innerHTML = role === 'user'
      ? `<div class="oc-bubble">${html}</div>`
      : `<i class="oc-avatar">${ICONS.spark}</i><div class="oc-bubble">${html}</div>`
    thread.append(node)
    scroll()
    return node
  }
  const notice = (text, kind = '') => {
    const node = document.createElement('div')
    node.className = `oc-notice ${kind}`
    node.innerHTML = text
    thread.append(node)
    scroll()
    return node
  }

  function welcome() {
    thread.innerHTML = `<div class="oc-welcome">
      <i>${ICONS.spark}</i>
      <h2>能源运营智能助手</h2>
      <p>以本体为基座、Agent 为入口，贯通「点位—设备—项目—客户」知识资产。<br>直接提问，或从左侧选择专家开始一项任务；对话内容按账号数据权限过滤。</p>
      <div class="oc-sugs">${(biz.asks || SUGGESTIONS).map(s => `<button data-ask="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div class="oc-links"><span>关联工作台页面</span>${LINKS.map(([name, id]) => `<button data-link="${id}">${esc(name)}</button>`).join('')}</div>
    </div>`
  }

  const setMode = (label) => { modeChip.textContent = label }
  function greetExpert(meta) {
    thread.innerHTML = ''
    const asks = expert === 'diagnose'
      ? biz.devices.map(d => `诊断${d}`)
      : expert === 'platform'
        ? ['平台服务健康状态', '本体资产规模']
        : (biz.asks || ['储能电站电池簇告警如何处置？', '光伏站点并网验收需要哪些资料？'])
    bubble('bot', `<div class="oc-answer"><div class="oc-answer-head"><span class="oc-badge">${esc(meta.name)}</span><small>${esc(biz.name)} · ${esc(biz.tag)}</small></div>
      <p class="oc-lead">${esc(meta.desc)}。当前业务域为「${esc(biz.name)}」，直接描述你的问题即可，我会调用平台对应能力完成这次任务。</p>
      <div class="oc-follow"><span>可以这样问</span>${asks.map(q => `<button data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>`)
  }
  function setBiz(key) {
    const next = BIZ.find(b => b.key === key)
    if (!next || next.key === biz.key) return
    biz = next
    bizChip.textContent = biz.name
    root.querySelectorAll('.oc-biz-chip').forEach(n => n.classList.toggle('active', n.dataset.bizKey === key))
    const meta = EXPERTS.find(x => x.key === expert)
    if (meta) greetExpert(meta)
    else { thread.innerHTML = ''; welcome() }
    notice(`业务域已切换为 <strong>${esc(biz.name)}</strong>（${esc(biz.tag)}），专家入口与示例问题已按该业务更新。`)
  }
  // 数据权限拦截：命中受限域时不调用平台接口，直接给出权限说明
  function guard(text) {
    const p = role.perms
    if (/光伏/.test(text) && /(账单|电费|结算|收益|费用|账单明细)/.test(text) && !p.bill) {
      return { need: '光伏项目账单数据' }
    }
    if (/(生成|派发|创建|新建|修改|删除|下发|提交|工单)/.test(text) && /(工单|任务|账单|记录|规则|配置)/.test(text) && !p.write) {
      return { need: '业务写入（工单 / 数据变更）' }
    }
    if (/(配置|设置|权限|角色|模型|账号)/.test(text) && /(修改|调整|变更|授权|开通|重置)/.test(text) && !p.system) {
      return { need: '平台配置与权限管理' }
    }
    return null
  }
  function denied(text, block) {
    bubble('user', esc(text))
    bubble('bot', `<div class="oc-answer warn">
      <div class="oc-answer-head"><span class="oc-badge warn">数据权限拦截</span><small>未调用平台接口</small></div>
      <p class="oc-lead">该问题涉及「<strong>${esc(block.need)}</strong>」，当前账号没有对应数据权限，已按数据权限规则拦截。</p>
      <p class="oc-tip">如需查看或操作该部分数据，请联系管理员为当前账号开通相应数据权限后重试。</p>
      <div class="oc-follow"><span>换个问法</span><button data-ask="看一下平台核心服务的健康状态">查看平台状态</button><button data-ask="诊断油机 DG003">设备诊断</button></div>
    </div>`)
  }
  function reset() {
    expert = ''
    root.querySelectorAll('.oc-expert').forEach(n => n.classList.remove('active'))
    title.textContent = '新任务'
    setMode('自由对话')
    welcome()
  }

  async function connect() {
    try {
      const health = await call('/api/health')
      const label = health?.status === 'UP' ? 'Agent 服务正常' : 'Agent 服务异常'
      conn.innerHTML = `<i class="${health?.status === 'UP' ? 'ok' : 'bad'}"></i>${label}`
      status.innerHTML = `<i class="${health?.status === 'UP' ? 'ok' : 'bad'}"></i>${label} · ${esc(health?.version || 'v1.0.0')}`
    } catch (e) {
      conn.innerHTML = '<i class="bad"></i>平台未连接'
      status.innerHTML = `<i class="bad"></i>${esc(e.message)}`
      notice(`无法连接本体平台：${esc(e.message)}。`, 'warn')
    }
  }

  function renderDiagnosis(data, question) {
    const actions = (data.actions || []).map(a => `<li>${esc(a)}</li>`).join('')
    const info = (data.info || []).map(i => `<span><em>${esc(i.label)}</em><b>${esc(i.value)}</b></span>`).join('')
    const steps = (data.steps || []).map((s, i) => `<li>
        <i>${i + 1}</i>
        <div><strong>${esc(s.title)}</strong><small>${esc(s.subtitle || '')}</small><p>${esc(s.summary || '')}</p>
        ${(s.metrics || []).length ? `<div class="oc-metrics">${s.metrics.map(m => `<span><b>${esc(m.value)}</b>${esc(m.unit || '')}<em>${esc(m.label)}</em></span>`).join('')}</div>` : ''}
        </div></li>`).join('')
    const html = `
      <div class="oc-answer">
        <div class="oc-answer-head"><span class="oc-badge">设备健康诊断</span><small>${esc(data.generatedAt || '')}</small></div>
        <p class="oc-lead">${esc(data.summary || data.notice || '')}</p>
        <div class="oc-verdict"><strong>${esc(data.verdict || '已完成分析')}</strong></div>
        ${info ? `<div class="oc-info">${info}</div>` : ''}
        ${actions ? `<h5>处置建议</h5><ol class="oc-actions">${actions}</ol>` : ''}
        ${steps ? `<details class="oc-steps" open><summary>推理链路 · ${(data.steps || []).length} 步</summary><ol>${steps}</ol></details>` : ''}
        <div class="oc-source">来源：${esc(data.source || '平台智能应用')} · ${esc(data.evidenceSummary || '')} · 业务域：${esc(biz.name)}</div>
        <div class="oc-follow"><span>继续查看</span>${LINKS.slice(0, 3).map(([name, id]) => `<button data-link="${id}">${esc(name)}</button>`).join('')}</div>
      </div>`
    const node = bubble('bot', html)
    node.dataset.question = question
  }

  function renderHealth(data) {
    const labels = { status: '服务状态', service: '服务标识', version: '版本', time: '采集时间' }
    const rows = Object.entries(data || {})
      .filter(([k]) => labels[k])
      .map(([k, v]) => `<span><em>${labels[k]}</em><b>${esc(v)}</b></span>`).join('')
    bubble('bot', `<div class="oc-answer">
      <div class="oc-answer-head"><span class="oc-badge green">平台运行体检</span><small>${esc(data?.time || '')}</small></div>
      <p class="oc-lead">本体平台核心服务当前状态为 <strong>${esc(data?.status || '未知')}</strong>，服务标识 ${esc(data?.service || '')}，版本 ${esc(data?.version || '')}。</p>
      <div class="oc-info">${rows}</div>
      <div class="oc-source">来源：平台接口 /api/health（由演示服务转发）</div>
      <div class="oc-follow"><span>继续查看</span><button data-link="p4">点位监测</button><button data-link="p210">告警统计</button></div>
    </div>`)
  }

  async function askDiagnosis(text) {
    const match = text.match(/(油机|储能|光伏|备电|换电|充电桩|充电|电池|灯)[^\s，,。？?]*(\s+[A-Za-z]{1,4}[- ]?\d{1,4})?/)
    const device = (match ? match[0] : text).trim()
    bubble('user', esc(text))
    bubble('bot', `<div class="oc-loading"><i></i><span>正在调用平台智能应用 <code>/api/apps/alarm-judge</code>，设备：${esc(device)}</span></div>`)
    try {
      const data = await call('/api/apps/alarm-judge', { device })
      thread.lastElementChild.remove()
      if (data?.matched === false) {
        bubble('bot', `<div class="oc-answer"><p class="oc-lead">平台未匹配到设备「${esc(device)}」。可尝试带编号的设备，例如 <code>油机 DG003</code>。</p></div>`)
      } else renderDiagnosis(data || {}, text)
    } catch (e) {
      thread.lastElementChild.remove()
      bubble('bot', `<div class="oc-answer"><p class="oc-lead">诊断调用失败：${esc(e.message)}</p></div>`, 'error')
    }
  }

  async function askQA(text) {
    bubble('user', esc(text))
    const loading = bubble('bot', `<div class="oc-loading"><i></i><span>正在检索知识库并生成回答 <code>/api/qa/ask</code></span></div>`)
    try {
      const { answer } = await call('/api/qa/ask', { question: text })
      loading.remove()
      bubble('bot', `<div class="oc-answer"><div class="oc-answer-head"><span class="oc-badge">知识库问答</span><small>RAG · TopK 5</small></div><p class="oc-lead">${rich(answer)}</p><div class="oc-source">来源：平台接口 /api/qa/ask</div></div>`)
    } catch (e) {
      loading.remove()
      bubble('bot', `<div class="oc-answer warn"><p class="oc-lead">问答调用失败：${esc(e.message)}</p></div>`)
    }
  }

  async function askPlatform(text) {
    bubble('user', esc(text))
    const loading = bubble('bot', `<div class="oc-loading"><i></i><span>正在读取平台状态 <code>/api/health</code></span></div>`)
    try {
      const health = await call('/api/health')
      loading.remove()
      renderHealth(health)
    } catch (e) {
      loading.remove()
      bubble('bot', `<div class="oc-answer warn"><p class="oc-lead">读取平台状态失败：${esc(e.message)}</p></div>`)
    }
  }

  async function send(text) {
    const value = String(text || '').trim()
    if (!value || busy) return
    if (!thread.querySelector('.oc-msg') && !thread.querySelector('.oc-notice')) thread.innerHTML = ''
    busy = true
    input.value = ''
    const block = guard(value)
    if (block) {
      denied(value, block)
      busy = false
      input.focus()
      return
    }
    const diagnose = expert === 'diagnose' || (expert !== 'qa' && (/诊断|研判|处置|故障|健康度/.test(value) || /(油机|储能|光伏|备电|换电|充电|电池)\s*[A-Za-z]{1,4}[- ]?\d{1,4}/.test(value)))
    const platformAsk = expert === 'platform' || (expert !== 'qa' && /健康|服务|状态|平台/.test(value) && !/诊断|处置|故障/.test(value))
    try {
      if (diagnose) await askDiagnosis(value)
      else if (platformAsk) await askPlatform(value)
      else await askQA(value)
    } finally {
      busy = false
      input.focus()
    }
  }

  root.addEventListener('click', async e => {
    const bizBtn = e.target.closest('[data-biz-key]')
    if (bizBtn) { setBiz(bizBtn.dataset.bizKey); return }
    const tk = e.target.closest('[data-task]')
    if (tk) {
      tk.classList.toggle('on')
      const on = tk.classList.contains('on')
      status.innerHTML = `<i class="ok"></i>定时任务「${esc(TASKS[+tk.dataset.task].name)}」已${on ? '启用' : '停用'}（本地演示）`
      return
    }
    const ex = e.target.closest('[data-expert]')
    if (ex) {
      expert = ex.dataset.expert
      root.querySelectorAll('.oc-expert').forEach(n => n.classList.toggle('active', n === ex))
      const meta = EXPERTS.find(x => x.key === expert)
      title.textContent = meta.name
      setMode('专家模式')
      greetExpert(meta)
      return
    }
    const ask = e.target.closest('[data-ask]')
    if (ask) return send(ask.dataset.ask)
    const link = e.target.closest('[data-link]')
    if (link) {
      close()
      if (typeof navigate === 'function') navigate(link.dataset.link)
      return
    }
    if (e.target.closest('[data-new]')) { reset(); input.focus(); return }
    if (e.target.closest('[data-clear]')) { reset(); return }
    if (e.target.closest('[data-exit]')) { close(); return }
  })

  const form = $('[data-form]')
  form.addEventListener('submit', e => { e.preventDefault(); send(input.value) })
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value) }
  })

  function close() {
    document.removeEventListener('keydown', onKey)
    root.remove()
    document.body.classList.remove('oc-lock')
  }
  const onKey = e => { if (e.key === 'Escape' && !busy) close() }
  document.addEventListener('keydown', onKey)

  welcome()
  input.focus()
  connect()
  return close
}
