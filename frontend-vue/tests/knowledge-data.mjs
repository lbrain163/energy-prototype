import assert from 'node:assert/strict'
import test from 'node:test'
import { documents } from '../src/ontology/catalog.js'
import {
  askKnowledge, categories, knowledge, recordKnowledge, removeDocument, uploadDocument
} from '../src/ontology/knowledge.js'

const {docs} = knowledge
const ask = (question, scope=docs) => askKnowledge(question, scope)

test('本体分类与附件有真实文本，原有对话资料编号和名称保持不变', () => {
  assert.deepEqual(docs.slice(0,documents.length).map(({id,name,text})=>({id,name,text})),documents)
  assert.equal(categories.length,6)
  assert.ok(docs.length >= 30)
  assert.equal(new Set(docs.map(d=>d.id)).size,docs.length)
  for (const c of categories) {
    assert.ok(c.entity && docs.filter(doc => doc.category===c.id).length >= 4)
  }
  for (const doc of docs) {
    assert.equal(doc.size,Buffer.byteLength(doc.text))
    assert.equal(doc.refs,doc.baseRefs)
    assert.ok(doc.searchable && doc.filename)
    assert.equal(ask('查看' + doc.name).sources[0]?.id,doc.id)
  }
})

test('知识问答命中原文并尊重指定范围，不自行记入用量', () => {
  const sop = docs[0]
  const answer = ask('储能柜过温如何处置？')
  assert.equal(answer.sources[0].id,sop.id)
  assert.ok(answer.text.includes(sop.text))
  assert.match(ask('武汉基地水电气计量日报').text,/170,546.*3,795.*5,792/)
  assert.match(ask('分时电价有哪些时段').text,/18:00/)
  assert.match(ask('雅下微电网功率平衡').text,/562/)
  assert.match(ask('概括这份资料的主要内容',[sop]).text,/40℃/)
  assert.deepEqual(ask('武汉基地用电量',[sop]).sources,[])
  assert.deepEqual(ask('储能柜 ESS-0 告警').sources,[])
  assert.deepEqual(ask('帮我总结最新春节天气预测').sources,[])
  assert.match(ask('电价峰谷时段是什么？').text,/18:00/)
  assert.deepEqual(ask('查询 ESS-999 的储能柜说明').sources,[])
  assert.deepEqual(ask('北京今天的天气如何？').sources,[])
  assert.equal(knowledge.activity.length,0)
  assert.equal(sop.refs,sop.baseRefs)
})

test('仅文本文件可参与检索，长文本返回相关位置的原文', () => {
  const text = '前言。'.repeat(600) + '年计量核对码为 WHT-997。'
  const file = {name:'现场记录.md',searchable:true,text}
  const record = ask('核对码是什么？',[file])
  assert.match(record.text,/WHT-997/)
  assert.equal(record.sources[0],file)
  assert.match(ask('概括这份资料的主要内容',[{name:'附件.pdf',searchable:false,text:''}]).text,/原件/)
  assert.deepEqual(ask('有什么内容？',[]).sources,[])
})

test('仅允许移除用户上传的文件，空文件和未知分类给出解释', async () => {
  await assert.rejects(removeDocument('sop'), /自己上传/)
  await assert.rejects(uploadDocument({name:'清单.csv',size:0},'ops'), /有内容/)
  await assert.rejects(uploadDocument({name:'清单.csv',size:1},'missing'), /分类/)
})

test('跨分类多引用去重，问答计一次，纯引用与未命中的会话按类别累计', () => {
  const [a,b] = docs
  recordKnowledge([a.id,a.id,b.id])
  recordKnowledge([a.id],false)
  recordKnowledge([],true,'device')
  assert.equal(a.refs, a.baseRefs+2)
  assert.equal(b.refs, b.baseRefs+1)
  const stats = knowledge.activity.map(({category,chats,refs})=>({category,chats,refs}))
  assert.deepEqual(stats,[{category:'ops',chats:1,refs:2},{category:'device',chats:1,refs:1}])
})
