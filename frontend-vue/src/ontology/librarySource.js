import { computed, reactive } from 'vue'
import * as local from './knowledge.js'
import { libraryExamples } from './knowledgeSample.js'
import { integrated,platform,upload,remove,download } from './openPlatform.js'

// 示例的引用增量独立于模拟模式，刷新平台目录时保留。按知识空间主题分组，未知空间轮流分配。
const topics = { ops:'运营', device:'设备', ontology:'政策' }
const examples = reactive(libraryExamples.map((doc,index)=>({
  ...doc,
  get category() {
    const {spaces} = platform
    const match = spaces.find(space=>space.name.includes(topics[doc.category]))
    return (match || spaces[index % spaces.length])?.id
  }
})))
export const categories=computed(()=>integrated.value ? platform.spaces : local.categories)
export const knowledge=computed(()=>{
  if (!integrated.value) return local.knowledge
  if (!platform.spaces.length) return platform
  return {...platform,docs:[...platform.docs,...examples]}
})
export const uploadDocument=(...args)=>(integrated.value ? upload : local.uploadDocument)(...args)
export async function removeDocument(id) {
  if (!integrated.value) return local.removeDocument(id)
  const doc = platform.docs.find(item=>item.id===id)
  if (!doc?.uploaded || doc.canDelete===false) throw new Error('只能移除自己上传的文件。')
  return remove(id)
}
export const downloadDocument=doc=>doc.remote ? download(doc) : local.downloadDocument(doc)
