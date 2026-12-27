const clean = value => value.toLowerCase().replace(/[\s，。！、：？,.!?:]/g, '')
const summary = /^(?:请|帮我|简要|一下|这份|该|这篇|这个|这些|所选|当前|资料|知识库|文档|文件|附件|原文|的|概括|总结|摘要|主要内容|简述|讲了什么|介绍|有哪些内容)+$/

// 本地原文检索。设备编号按完整标识匹配，中文采用相邻双字匹配。
function termsOf(question) {
  const simple = question.toLowerCase().replace(/请问|请帮我|告诉我|根据|这些|这个|这份|文档|资料|知识库|哪些|多少|什么|怎么|一下|是否|如何|为何|能否|有关|相关|内容|可以|怎样|需要|的|是|有|了|吗|呢/g, ' ')
  const terms = new Set()
  for (const word of simple.match(/[a-z0-9]+(?:-[a-z0-9]+)*|[\u3400-\u9fff]+/g) || []) {
    if (/^[a-z0-9]/.test(word)) terms.add(word)
    else for (let i=0; i<word.length-1; i++) terms.add(word.slice(i,i+2))
  }
  return [...terms].slice(0,48)
}

function excerpt(text, terms, limit = 240) {
  if (text.length <= limit) return text
  const lower = text.toLowerCase()
  const position = Math.min(...terms.map(t => lower.indexOf(t)).filter(i => i>=0))
  const start = Number.isFinite(position) ? Math.max(position-60,0) : 0
  return (start ? '…' : '') + text.slice(start,start+limit) + (start+limit < text.length ? '…' : '')
}

export function askKnowledge(question, docs) {
  const candidates = docs.filter(doc => doc.searchable && doc.text)
  const terms = termsOf(question.slice(0,1024))
  const query = clean(question)
  const codes = terms.filter(term => /[a-z]/.test(term) && /\d/.test(term))
    .map(code => new RegExp('(?:^|[^a-z0-9-])' + code + '(?![a-z0-9-])', 'i'))
  const ranked = []
  for (const doc of candidates) {
    const title = clean(doc.name)
    if (codes.some(pattern => !pattern.test(doc.name) && !pattern.test(doc.text))) continue
    const content = clean(doc.text)
    const named = title.length && query.includes(title)
    let score = named ? 50 : 0
    let hits = 0
    for (const term of terms) {
      if (title.includes(term)) { score += 3; hits++ }
      else if (content.includes(term)) { score++; hits++ }
    }
    if (named || hits >= Math.max(1, Math.ceil(terms.length / 3))) ranked.push({doc, score})
  }
  ranked.sort((a,b) => b.score-a.score)
  let sources = ranked.filter(item => item.score >= ranked[0].score * .65).slice(0,2).map(item => item.doc)
  if (!sources.length && summary.test(query) && /概括|总结|摘要|主要内容|简述|讲了什么|介绍|有哪些内容/.test(query)) sources = candidates.slice(0,2)
  const followups = candidates.filter(doc => !sources.includes(doc)).slice(0,2).map(doc => '查看' + doc.name)
  if (!sources.length) {
    const text = !docs.length ? '当前范围暂无资料，请先上传文件或切换知识库。'
      : !candidates.length ? '当前文件仅保存原件，没有可检索文本。可下载原件，或上传 TXT、Markdown、CSV、JSON 文本后提问。'
      : '在所选资料中未找到对应原文。请换用设备编码、项目名称或业务关键词检索。'
    return {text, sources, followups}
  }
  const text = sources.map((doc,i) => {
    // 引用序号不能挤占 Markdown 块的行首，较短的笔记应保留完整表格和代码围栏。
    const structured = /\.(md|markdown)$/i.test(doc.filename || doc.name) ||
      /^\s*(?:#{1,6} |[-*+] |\d+\. |>|\||```|~~~)/.test(doc.text)
    const part = excerpt(doc.text,terms,structured ? 2400 : 240)
    return structured ? part+'\n\n来源 ['+(i+1)+']' : '['+(i+1)+'] '+part
  }).join('\n\n')
  return {text, sources, followups}
}
