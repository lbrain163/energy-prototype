import { computed } from 'vue'
import * as local from './knowledge.js'
import { integrated,platform,upload,remove,download } from './openPlatform.js'

// 模拟资料保留在 IndexedDB。平台文件只从同源代理读取，两个目录的 ID 互不混用。
export const categories=computed(()=>integrated.value ? platform.spaces : local.categories)
export const knowledge=computed(()=>integrated.value ? platform : local.knowledge)
export const uploadDocument=(...args)=>(integrated.value ? upload : local.uploadDocument)(...args)
export const removeDocument=id=>integrated.value ? remove(id) : local.removeDocument(id)
export const downloadDocument=doc=>doc.remote ? download(doc) : local.downloadDocument(doc)
