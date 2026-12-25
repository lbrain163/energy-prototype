import { apiFetch, recordEvent } from './events.js'

const art = '../shared/art/'
const escapeText = text => String(text ?? '').replace(/[&<>"']/g, c =>
  ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))
const svg = paths => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`
const accountIcon = svg('<circle cx="12" cy="6" r="6"/><path d="M0 23v-3a12 7 0 0 1 24 0v3z"/>')
const lockIcon = svg('<path fill-rule="evenodd" d="M4 10V8a8 8 0 0 1 16 0v2h2q2 0 2 2v9q0 2-2 2H2q-2 0-2-2v-9q0-2 2-2zm3 0h10V8A5 5 0 0 0 7 8zm4 7v3h2v-3a2.5 2.5 0 1 0-2 0"/>')
const codeIcon = svg('<path d="M1 4 12 0l11 4v8q0 7-11 12Q1 19 1 12Z"/><path d="m6 11 4 4 8-8" fill="none" stroke="white" stroke-width="2.5"/>')
const star = svg('<path stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" d="m12 2 3.3 6.5 7.2 1.1-5.2 5 1.2 7.2-6.5-3.4-6.5 3.4 1.2-7.2-5.2-5 7.2-1.1z"/>')
const search = svg('<g stroke="currentColor" fill="none" stroke-width="2.5"><circle cx="10" cy="10" r="8"/><path d="m16 16 6 6"/></g>')
const readLocal = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
const saveLocal = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Private browsing may disable storage. */ }
}

// These are fixed, read-only display fields. Login only changes the local route.
function login(root, navigate) {
  root.innerHTML = `<div class="portal-card">
    <button class="portal-switch" type="button" data-action="switch">
      <span>点击此处扫码登录</span><img src="../shared/qr.png" alt="">
    </button>
    <img class="portal-logo" src="../shared/logo.svg" alt="中国铁塔">
    <div class="portal-app-name">铁塔能源管家平台</div>
    <div class="portal-fields">
      <label>${accountIcon}<input readonly autocomplete="off" aria-label="账号" value="demo"></label>
      <label>${lockIcon}<input readonly autocomplete="off" aria-label="演示密码" value="********"></label>
      <label>${codeIcon}<input readonly autocomplete="off" aria-label="演示验证码" value="2026"></label>
      <button type="button" class="portal-code" data-action="code" title="刷新演示码">2026</button>
      <div class="portal-options">
        <label><input type="checkbox">记住账号</label>
        <button type="button" data-action="help">忘记密码?</button>
      </div>
    </div>
    <div class="portal-scan" hidden>
      <div class="portal-pattern" aria-label="模拟二维码"><span>演示</span></div>
      <span>模拟扫码体验，无需使用手机</span>
    </div>
    <div class="portal-warning" role="status">仅供演示，无需输入真实账号或密码</div>
    <button class="portal-submit" type="button" data-action="enter">登 录</button>
  </div>
  <div class="portal-copyright">Copyright 2021 京ICP备14039488号 中国铁塔股份有限公司 ALL Rights Reserved</div>`
  const find = selector => root.querySelector(selector)
  const check = find('input[type=checkbox]')
  const rememberKey = 'energy-demo.remember'
  check.checked = readLocal(rememberKey, false) === true
  check.onchange = () => saveLocal(rememberKey, check.checked)
  const fields = find('.portal-fields')
  const scan = find('.portal-scan')
  const info = find('.portal-warning')
  const tip = info.textContent
  const toggle = () => {
    fields.hidden = !fields.hidden
    scan.hidden = !fields.hidden
    info.textContent = tip
    find('.portal-switch span').textContent = fields.hidden ? '点击此处账号登录' : '点击此处扫码登录'
    find('.portal-submit').textContent = fields.hidden ? '模拟扫码登录' : '登 录'
  }
  root.onclick = event => {
    const action = event.target.closest('button')?.dataset.action
    if (action === 'enter') navigate('panorama')
    if (action === 'switch') toggle()
    if (action === 'help') {
      info.textContent = info.textContent === tip ? '演示账号 demo 无需密码，直接点击登录即可' : tip
    }
    if (action === 'code') {
      const code = find('.portal-code')
      code.textContent = String((Number(code.textContent) + 1379) % 10000).padStart(4, '0')
      find('[aria-label="演示验证码"]').value = code.textContent
    }
  }
  root.onkeydown = event => {
    if (event.key === 'Escape' && fields.hidden) toggle()
    if (event.key === 'Enter' && event.target.matches('input[readonly]')) navigate('panorama')
  }
}

const tabs = ['业务模块', '行业应用', '项目管理']
const topics = ['备电管理', '油机发电', '光伏发电', '能耗管理', '换电管理', '汽车充电', '低速充电', '路灯节能', '照明节能', '路灯节能']
const sectors = ['通信', '金融', '医疗', '教育', '公安', '石化', '政府', '通用']

function businessCards(items, page) {
  const offset = page * 6
  const cards = items.slice(offset, offset + 6).map((item, index) => {
    const id = offset + index
    const notes = item.notes.trim()
    return `<button type="button" class="portal-business" data-route="${topics[id]}" aria-label="${escapeText(item.title)}">
      <img class="portal-photo" alt="" src="${art}biz${id}.png">
      <span class="portal-caption">
        <img alt="" src="${art}${escapeText(item.icon)}.png">
        <strong>${escapeText(item.title)}</strong>
      </span>
      ${notes !== '•' ? `<span class="portal-notes">${escapeText(notes)}</span>` : ''}
    </button>`
  })
  return `<div class="portal-business-grid">${cards.join('')}</div>
    <button type="button" class="portal-arrow portal-left" data-step="-1" aria-label="上一页"></button>
    <button type="button" class="portal-arrow portal-right" data-step="1" aria-label="下一页"></button>`
}

function industryCards() {
  return `<div class="portal-industry-grid">${sectors.map((label, i) => `
    <button type="button" class="portal-industry" data-sector="${i}">
      <img alt="" src="${art}ind${2 * i}.png">
      <span><img alt="" src="${art}ind${2 * i + 1}.png"><strong>${label}行业</strong></span>
    </button>`).join('')}</div>`
}

const featured = [
  ['综合能源演示项目集', ''],
  ['东城智慧园区备电项目', '备电管理'],
  ['南湖园区分布式光伏项目', '光伏发电'],
  ['滨江医院综合能耗项目', '能耗管理'],
  ['临港物流园汽车充电项目', '汽车充电'],
  ['北城道路照明改造项目', '路灯节能'],
  ['新区便民换电项目', '换电管理'],
  ['西郊应急发电项目', '油机发电'],
  ['新城社区低速充电项目', '低速充电'],
  ['新区学校照明节能项目', '照明节能']
]

function navigation(root, navigate, signal) {
  root.innerHTML = `
    <div class="portal-heading"><strong>铁塔能源管家平台</strong></div>
    <button type="button" class="portal-back" data-route="panorama">返回</button>
    <div class="portal-tabs">${tabs.map((label, i) =>
      `<button type="button" data-tab="${i}" aria-pressed="${i === 0}">${label}</button>`).join('')}
    </div>
    <div class="portal-find" hidden>
      <input type="search" autocomplete="off" placeholder="请输入项目或项目集名称" aria-label="搜索项目">
      <button type="button" data-action="search" aria-label="搜索">${search}</button>
      <button type="button" data-action="favorites" aria-pressed="false" title="只看收藏" aria-label="只看收藏">${star}</button>
    </div>
    <div class="portal-content"></div>
    <button type="button" class="portal-console" data-route="p1"><img src="${art}consoleIcon.png" alt="">控制台</button>
    <button type="button" class="portal-helper" data-route="workbench" title="工作台" aria-label="工作台">
      <video src="${art}mascot.webm" muted autoplay loop playsinline aria-hidden="true"></video>
    </button>
    <div class="portal-preview" role="dialog" aria-modal="true" aria-label="行业大屏预览" hidden></div>`

  const find = selector => root.querySelector(selector)
  const content = find('.portal-content')
  const preview = find('.portal-preview')
  const toolbar = find('.portal-find')
  const input = find('input')
  const starsKey = 'energy-demo.favorite-projects'
  const saved = readLocal(starsKey, [])
  const favorites = new Set(Array.isArray(saved) ? saved : [])
  let tab = 0, page = 0, favoritesOnly = false, inGroup = false
  let items = null
  let returnFocus = null
  let projects = featured
  let requestId = 0
  async function loadProjects() {
    const version = ++requestId
    try {
      const rows = []
      let pageNumber = 1
      while (true) {
        const response = await apiFetch('records/p20?size=100&page=' + pageNumber++, { signal, cache:'no-store' })
        if (!response.ok) throw new Error('projects')
        const result = await response.json()
        if (signal.aborted || version !== requestId) return
        rows.push(...result.items)
        if (rows.length >= result.total || !result.items.length) break
      }
      const destinations = new Map([['备电','备电管理'],['光伏','光伏发电'],['能耗','能耗管理'],['汽车充电','汽车充电'],['换电','换电管理'],['低速充电','低速充电'],['油机发电','油机发电']])
      projects = featured.concat(rows.filter(row=>row.项目名称).map(row=>[
        String(row.项目名称), destinations.get(row.业务类型) || '路灯节能', 'p20/' + row.id,
        /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(row.效果图) ? row.效果图 : ''
      ]))
      if (tab === 2) projectGrid()
    } catch {
      if (!signal.aborted && tab === 2 && version === requestId) {
        content.innerHTML = '<div class="portal-message">项目加载失败　<button type="button" data-action="reload-projects">重试</button></div>'
      }
    }
  }

  function projectGrid() {
    const query = input.value.trim().toLowerCase()
    const cards = projects.map(([name, topic, key = name, photo], index) => {
      if (inGroup && !index || favoritesOnly && !favorites.has(key)) return ''
      if (query && !name.toLowerCase().includes(query)) return ''
      const liked = favorites.has(key)
      const cover = index === 0 ? 'project-icons.png' : index === 5 ? 'project-warm.svg' : 'project-cool.svg'
      return `<div class="portal-project">
        <button type="button" class="portal-project-open" ${topic ? `data-route="${topic}"` : 'data-action="group"'}>
          <img loading="lazy" class="portal-photo" src="${photo || art+cover}" alt="">
          <strong>${escapeText(name)}</strong><span>${topic || '项目集'}</span>
        </button>
        <button type="button" class="portal-like" data-like="${index}" aria-pressed="${liked}" aria-label="${liked?'取消收藏':'收藏'}${escapeText(name)}" title="${liked?'取消收藏':'收藏'}">${star}</button>
      </div>`
    }).join('')
    const crumb = inGroup ? `<button type="button" class="portal-group" data-action="group">‹ 全部项目　/　${projects[0][0]}</button>` : ''
    content.innerHTML = crumb + (cards
      ? `<div class="portal-scroll"><div class="portal-project-grid">${cards}</div></div>`
      : `<div class="portal-message">${query?'没有找到匹配的项目':'暂无收藏的项目'}</div>`)
  }

  function draw() {
    root.querySelectorAll('[data-tab]').forEach((button, i) => button.setAttribute('aria-pressed', String(tab === i)))
    toolbar.hidden = tab !== 2
    if (tab === 2) return projectGrid()
    if (tab === 1) content.innerHTML = industryCards()
    else if (!items) content.innerHTML = '<div class="portal-message">正在加载业务模块…</div>'
    else if (!items.length) content.innerHTML = '<div class="portal-message">业务模块加载失败　<button type="button" data-action="retry">重试</button></div>'
    else content.innerHTML = businessCards(items, page)
  }

  async function loadBusiness() {
    items = null
    draw()
    try {
      const response = await fetch(art + 'business.json', { signal })
      if (!response.ok) throw new Error('business')
      items = await response.json()
    } catch {
      items = []
    }
    if (!signal.aborted && tab === 0) draw()
  }

  function closePreview() {
    preview.hidden = true
    preview.replaceChildren()
    returnFocus?.focus()
    returnFocus = null
  }

  function changePage(step) {
    if (!items?.length) return
    const pages = Math.ceil(items.length / 6)
    page = (page + step + pages) % pages
    draw()
  }

  root.onclick = event => {
    const button = event.target.closest('button')
    if (event.target === preview) return closePreview()
    if (!button) return
    const data = button.dataset
    if (data.route) return navigate(data.route)
    if (data.tab != null) {
      tab = Number(data.tab)
      draw()
      if (tab === 2) loadProjects()
    }
    if (data.step) changePage(Number(data.step))
    if (data.sector != null) {
      const i = Number(data.sector)
      returnFocus = button
      preview.innerHTML = `<div>
        <strong>${sectors[i]}行业</strong>
        <button type="button" data-action="close" aria-label="关闭预览">×</button>
        <img src="${art}ind${2 * i}.png" alt="${sectors[i]}行业大屏">
        <button type="button" data-route="panorama">进入全景展示</button>
      </div>`
      preview.hidden = false
      recordEvent('detail','nav','行业大屏预览')
      preview.querySelector('button').focus()
    }
    if (data.action === 'close') closePreview()
    if (data.action === 'retry') loadBusiness()
    if (data.action === 'reload-projects') loadProjects()
    if (data.action === 'search') {
      projectGrid()
      input.focus()
    }
    if (data.action === 'favorites') {
      favoritesOnly = !favoritesOnly
      button.setAttribute('aria-pressed', String(favoritesOnly))
      projectGrid()
    }
    if (data.action === 'group') {
      inGroup = !inGroup
      if (inGroup) recordEvent('detail','nav','查看项目集')
      input.value = ''
      favoritesOnly = false
      find('[data-action="favorites"]').setAttribute('aria-pressed', 'false')
      projectGrid()
    }
    if (data.like != null) {
      const name = projects[data.like][2] || projects[data.like][0]
      if (favorites.has(name)) favorites.delete(name)
      else favorites.add(name)
      saveLocal(starsKey, [...favorites])
      const key = projects[data.like][2]
      recordEvent('favorite', 'nav', favorites.has(name) ? '收藏项目' : '取消收藏项目', key?.startsWith('p20/') ? key.slice(4) : undefined)
      const scroll = find('.portal-scroll').scrollTop
      projectGrid()
      const list = find('.portal-scroll')
      if (list) list.scrollTop = scroll
      find(`[data-like="${data.like}"]`)?.focus({ preventScroll: true })
    }
  }
  input.oninput = projectGrid
  root.onkeydown = event => {
    if (!preview.hidden && event.key === 'Escape') closePreview()
    if (tab === 0 && ['ArrowLeft','ArrowRight'].includes(event.key)) {
      changePage(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }
  loadBusiness()
}

export function mountPortal(el, { navigate, id }) {
  const isLogin = id === 'login'
  recordEvent('visit',isLogin ? 'login' : 'nav')
  const host = document.createElement('div')
  host.className = `portal-root ${isLogin ? 'portal-login' : 'portal-nav'}`
  const stage = document.createElement('div')
  stage.className = 'portal-stage'
  host.append(stage)
  el.replaceChildren(host)

  const controller = new AbortController()
  if (isLogin) login(stage, navigate)
  else navigation(stage, navigate, controller.signal)

  const resize = () => {
    const x = host.clientWidth / 1920 || 1
    const y = host.clientHeight / 1080 || 1
    const scale = isLogin ? x : Math.min(x, y)
    stage.style.transform = `scale(${scale})`
    if (!isLogin) {
      stage.style.left = Math.max(0, Math.floor((host.clientWidth - 1920 * scale) / 2)) + 'px'
      stage.style.top = Math.max(0, Math.floor((host.clientHeight - 1080 * scale) / 2)) + 'px'
    }
    stage.style.setProperty('--portal-unit', `${Math.min(1.7, 1 / x)}px`)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  return () => {
    controller.abort()
    observer.disconnect()
    host.remove()
  }
}
