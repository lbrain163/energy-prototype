// Vite serves the Vue development build at /, the packaged apps at /html/ and /vue/.
const client = /\/html(?:\/|$)/.test(globalThis.location?.pathname) ? 'html' : 'vue'

export function apiFetch(path, options = {}) {
  return fetch('../api/' + path, {
    ...options,
    headers: {...options.headers, 'X-Demo-Client': client}
  })
}

// Only call for local UI events. The service records all list, detail and write requests.
// Labels come from the action catalog or fixed UI copy, never from a form or record.
export function recordEvent(action, pageId, label, recordId) {
  const body = JSON.stringify({action, pageId, client, label, recordId})
  // This request outlives the page's AbortController. A logging error must not block navigation.
  void apiFetch('events', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body,
    keepalive: true
  }).then(response => {
    if (!response.ok) console.warn('本地操作日志未写入', response.status)
  }).catch(() => console.warn('本地操作日志服务不可用'))
}
