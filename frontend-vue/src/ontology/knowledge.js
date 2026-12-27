import { reactive } from 'vue'
import { categories, samples } from './knowledgeSample.js'
export { categories }
export { askKnowledge } from './knowledgeSearch.js'

const storageKey = 'energy.demo.knowledge.v1'
const today = () => {
  const date = new Date()
  return [date.getFullYear(), ...[date.getMonth()+1, date.getDate()].map(v => String(v).padStart(2, '0'))].join('-')
}
const categoryExists = id => categories.some(c => c.id === id)
export const knowledge = reactive({ docs:samples.map(doc => ({...doc})), ready:false, error:'', activity:[] })

// 浏览器本地统计只保存引用计数和日期汇总，不保存对话内容。
let counts = {}
try {
  const saved = JSON.parse(globalThis.window?.localStorage?.getItem(storageKey) || '{}')
  if (Array.isArray(saved.activity)) {
    knowledge.activity = saved.activity.filter(row => typeof row?.date === 'string' &&
      (row.category === 'all' || categoryExists(row.category)) &&
      Number.isSafeInteger(row.refs) && Number.isSafeInteger(row.chats))
  }
  if (saved.counts) {
    counts = Object.fromEntries(Object.entries(saved.counts).filter(([,v]) => Number.isSafeInteger(v) && v > 0))
    for (const doc of knowledge.docs) doc.refs += counts[doc.id] || 0
  }
} catch {
  knowledge.error = '未能读取本地引用统计，本次从示例数据开始。'
}
function saveCounts() {
  try {
    globalThis.window?.localStorage?.setItem(storageKey, JSON.stringify({counts, activity:knowledge.activity}))
  } catch {
    knowledge.error = '浏览器无法保存引用统计，新增次数仅在本次访问有效。'
  }
}

export function recordKnowledge(docIds, isChat = true, categoryId = 'all') {
  const date = today()
  function row(category) {
    const found = knowledge.activity.find(item => item.date === date && item.category === category)
    if (found) return found
    knowledge.activity.push({date, category, refs:0, chats:0})
    return knowledge.activity.at(-1)
  }
  let first
  for (const id of new Set(docIds)) {
    const doc = knowledge.docs.find(item => item.id === id)
    if (!doc) continue
    first ??= doc.category
    counts[id] = (counts[id] || 0) + 1
    doc.refs++
    row(doc.category).refs++
  }
  // 一次问答可引用多个分类的文件，问答次数只归属首个来源。
  if (isChat) row(first || (categoryExists(categoryId) ? categoryId : 'all')).chats++
  saveCounts()
}

let opening
function database() {
  if (!globalThis.indexedDB) throw new Error('当前浏览器不支持本地文件存储。')
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(storageKey, 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('files', {keyPath:'id'})
      store.createIndex('byName', ['category', 'filename'], {unique:true})
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); opening = null }
      resolve(db)
    }
  })
}

// 写入成功以整个事务提交为准，再更新用户能看到的目录。
async function access(mode, operation) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', mode)
    const request = operation(tx.objectStore('files'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error || request.error)
  })
}

let loading
export function initKnowledge() {
  return loading ??= access('readonly', store => store.getAll()).then(rows => {
    const uploaded = rows.map(({file, ...doc}) => ({...doc, refs:counts[doc.id] || 0}))
    uploaded.sort((a,b) => b.created - a.created)
    knowledge.docs.unshift(...uploaded)
  }).catch(() => {
    knowledge.error = '浏览器本地文件库不可用，仅展示示例资料。请检查站点存储权限。'
    opening = null
    loading = null
  }).finally(() => { knowledge.ready = true })
}

export async function uploadDocument(file, categoryId) {
  if (!categoryExists(categoryId)) throw new Error('请选择目标知识库分类。')
  if (!file?.name?.trim() || !file.size) throw new Error('请上传有内容的文件。')
  await initKnowledge()
  const duplicate = '该分类已存在同名文件，请重命名后再上传。'
  if (knowledge.docs.some(doc => doc.category === categoryId && doc.filename === file.name)) throw new Error(duplicate)
  let text = ''
  let truncated = false
  if (/\.(txt|md|markdown|csv|json|log|tsv|yaml|yml)$/i.test(file.name) || file.type === 'text/plain') {
    try {
      const limit = 1024 * 1024
      truncated = file.size > limit
      text = await file.slice(0, limit).text()
      if (!text.trim() || text.includes('\0')) text = ''
    } catch {
      throw new Error('无法读取文件，请检查原文件是否可用。')
    }
  }
  const doc = {
    id:'attachment-' + (crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2)), name:file.name, filename:file.name, size:file.size,
    updated:today(), created:Date.now(), category:categoryId, refs:0, uploaded:true,
    text, searchable:!!text, truncated
  }
  try {
    await access('readwrite', store => store.add({...doc,file}))
  } catch (error) {
    if (error.name === 'ConstraintError') throw new Error(duplicate)
    if (error.name === 'QuotaExceededError') throw new Error('浏览器存储空间不足，请清理后重试。')
    throw new Error('文件保存失败，请检查浏览器存储权限和可用空间。')
  }
  knowledge.docs.unshift(doc)
  return knowledge.docs[0]
}

export async function removeDocument(id) {
  const doc = knowledge.docs.find(item => item.id === id)
  if (!doc?.uploaded || doc.sample) throw new Error('只能移除自己上传的文件。')
  try {
    await access('readwrite', store => store.delete(id))
  } catch {
    throw new Error('文件移除失败，浏览器内的原文件已保留。')
  }
  const index = knowledge.docs.indexOf(doc)
  if (index !== -1) knowledge.docs.splice(index,1)
  delete counts[id]
  saveCounts()
}

export async function downloadDocument(doc) {
  try {
    const file = doc.uploaded && !doc.sample ? (await access('readonly', store => store.get(doc.id)))?.file
      : new Blob([doc.text], {type:'text/plain;charset=utf-8'})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = doc.filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  } catch {
    throw new Error('下载失败，请检查文件是否仍保存在此浏览器中。')
  }
}
