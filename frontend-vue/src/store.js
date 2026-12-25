import {defineStore} from 'pinia'
import {computed, ref, shallowRef} from 'vue'
import {apiFetch} from '../../shared/events.js'

export async function request(path, method='GET', data) {
  const res = await apiFetch(path, {
    method,
    headers: data === undefined ? {} : {'Content-Type':'application/json'},
    body: data === undefined ? undefined : JSON.stringify(data)
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.message || '请求失败')
  return result
}

export const useWorkbench = defineStore('workbench', () => {
  const catalog = shallowRef(null), active = ref(''), open = ref([])
  const tabs = ref(['p1']), mini = ref(false), message = ref('')
  const pages = computed(() => Object.fromEntries((catalog.value?.pages || []).map(p => [p.id, p])))
  const page = computed(() => pages.value[active.value])
  const parents = computed(() => {
    const map = {}
    function visit(items, ancestors) {
      for (const item of items) {
        map[item.id] = ancestors
        if (item.children?.length) visit(item.children, [...ancestors,item.id])
      }
    }
    visit(catalog.value?.menus || [], [])
    return map
  })

  let timer
  function flash(text) {
    clearTimeout(timer)
    message.value = text
    timer = setTimeout(() => {message.value = ''}, 2400)
  }
  function toggle(id) {
    const expanded = open.value.includes(id)
    mini.value = false
    open.value = [...parents.value[id], ...expanded ? [] : [id]]
  }
  function activate(id) {
    active.value = id
    if (id === 'login') tabs.value = ['p1']
    if (!page.value) return
    if (!tabs.value.includes(id)) tabs.value.push(id)
    open.value = parents.value[id] || []
  }
  return {catalog,active,open,tabs,mini,flash,message,pages,page,toggle,activate}
})
