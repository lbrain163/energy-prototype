import { preferences } from './preferences.js'

// 个人记忆只用于首页的本地检索，不作为设备指令或知识库原文。
export function recall(question) {
  const active = preferences.memoryEnabled ? preferences.memories.filter(item=>item.enabled) : []
  if (/你记得|记住了什么|我的记忆|会话记忆|我的偏好/.test(question)) {
    return {text:!preferences.memoryEnabled ? '会话记忆已关闭。' : active.length ?
      active.map(item=>item.title+' · '+item.text).join('\n') : '暂时没有启用的记忆。'}
  }
  const words = question.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*|[\u3400-\u9fff]+/g) || []
  const terms = new Set(words.flatMap(word=>/[a-z0-9]/.test(word) ? [word] :
    Array.from({length:word.length-1},(_,i)=>word.slice(i,i+2))).filter(t=>t.length>=2))
  const scored = active.map(item=>{
    const content = (item.title+' '+item.text).toLowerCase()
    let score = question.includes(item.title) ? 8 : 0
    for (const term of terms) {
      if (content.includes(term)) score += term.length>=4 || item.title.includes(term) ? 3 : 1
    }
    return {item,score}
  })
  return {items:scored.filter(row=>row.score>=3).sort((a,b)=>b.score-a.score).slice(0,2).map(row=>row.item)}
}
