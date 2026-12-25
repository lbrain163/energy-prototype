const find = selector => document.querySelector(selector)
const dialog = find('dialog')
const reset = find('#reset')
const retry = find('#retry')
let timer, busy = false
function notify(message) {
  clearTimeout(timer)
  find('#notice').textContent = message
  timer = setTimeout(() => {find('#notice').textContent = ''}, 3800)
}
async function request(endpoint, method = 'GET') {
  const res = await fetch('./api/' + endpoint, { method, headers:{'X-Demo-Client':'hub'}, cache:'no-store', signal:AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error('演示服务请求失败')
  return res.json()
}
async function refresh() {
  if (busy) return
  retry.hidden = true
  let online = false
  try {
    const { counts, total, operations, logCount } = await request('stats')
    find('#pages').textContent = Object.keys(counts).filter(id=>id.startsWith('p')).length.toLocaleString('zh-CN')
    find('#total').textContent = total.toLocaleString('zh-CN')
    find('#operations').textContent = operations.toLocaleString('zh-CN')
    find('#logCount').textContent = logCount?.toLocaleString('zh-CN') ?? '—'
    online = true
  } catch {
    document.querySelectorAll('dd,#logCount').forEach(el => el.textContent = '—')
  }
  find('.status').dataset.state = online ? 'online' : 'offline'
  find('#connection').textContent = online ? '演示服务已连接' : '演示服务未连接'
  retry.hidden = online
  reset.disabled = !online
}
reset.onclick = () => dialog.showModal()
find('.cancel').onclick = () => dialog.close()
find('.confirm').onclick = async () => {
  dialog.close()
  busy = true
  reset.disabled = true
  try {
    const result = await request('reset', 'POST')
    notify(result.ok ? '两个版本已恢复初始样本，操作日志已保留' : '重置失败，请稍后重试')
  } catch {
    notify('未能确认重置结果，请检查演示服务')
  } finally {
    busy = false
    refresh()
  }
}
retry.onclick = refresh
window.addEventListener('pageshow', refresh)
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
