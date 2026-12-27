import MarkdownIt from 'markdown-it'
import { h } from 'vue'

// 知识库原文、个人记忆等均可进入回答。只渲染解析后的结构与文本，不插入 HTML 或加载远程图片。
const markdown = new MarkdownIt({html:false, linkify:false})
markdown.validateLink = url => /^https?:\/\//i.test(url)
const segmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh', {granularity:'grapheme'})

function attributes(token) {
  if (token.tag==='a') return {href:token.attrGet('href'),target:'_blank',rel:'noopener noreferrer'}
  if (token.tag==='ol') return {start:token.attrGet('start')}
  if (token.tag==='td' || token.tag==='th') {
    const align = token.attrGet('style')?.match(/^text-align:(right|center|left)$/)?.[1]
    if (align) return {style:{textAlign:align}}
  }
}

// 模拟服务一次返回全文。只解析一次，按可见字符的位置逐步渲染，避免半截语法闪现或表格重新排版。
export function prepareReply(source) {
  let length = 0
  const root = []
  const stack = [root]
  function textNode(content) {
    const start = length
    const characters = segmenter ? Array.from(segmenter.segment(content),part=>part.segment) : Array.from(content)
    length += characters.length
    return {start,end:length,characters,content}
  }
  function parse(tokens) {
    for (const token of tokens) {
      if (token.hidden) continue
      const children = stack.at(-1)
      if (token.type==='inline') parse(token.children)
      else if (token.nesting===1) {
        const node = {tag:token.tag,props:attributes(token),start:length,children:[]}
        children.push(node)
        stack.push(node.children)
      } else if (token.nesting===-1) stack.pop()
      else if (token.type==='softbreak' || token.type==='hardbreak' || token.type==='hr') {
        children.push({tag:token.type==='hr' ? 'hr' : 'br',start:length++,children:[]})
      } else if (['code_inline','code_block','fence'].includes(token.type)) {
        const code = {tag:'code',start:length,children:[textNode(token.content)]}
        children.push(token.type==='code_inline' ? code : {tag:'pre',start:code.start,children:[code]})
      } else if (token.content) children.push(textNode(token.content))
    }
  }
  const tokens = markdown.parse(source,{})
  if (tokens.length===3 && tokens[1].type==='inline' &&
      tokens[1].children.every(t=>['text','softbreak','hardbreak'].includes(t.type))) {
    root.push(textNode(source))
  } else parse(tokens)

  function render(nodes,limit,active) {
    const result = []
    for (const node of nodes) {
      if (node.start>=limit) break
      if (!node.tag) {
        result.push(limit>=node.end ? node.content : node.characters.slice(0,limit-node.start).join(''))
        if (active && limit<=node.end) result.push(h('span',{class:'typing','aria-hidden':true}))
      } else {
        const element = h(node.tag,node.props,render(node.children,limit,active))
        result.push(node.tag==='table' ? h('div',{class:'table-scroll'},[element]) : element)
      }
    }
    return result
  }
  return {length,render:(limit=Infinity,active=false)=>render(root,limit,active)}
}
