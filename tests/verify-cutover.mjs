// Compare an untouched v1 backup to a just-upgraded v3 database. Both connections are read only.
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {isDeepStrictEqual} from 'node:util'

const [oldFile, newFile] = process.argv.slice(2)
assert.ok(oldFile && newFile, 'node tests/verify-cutover.mjs <v1 backup> <v3 database>')
const read = (file,sql)=>JSON.parse(execFileSync('sqlite3',['-batch','-bail','-readonly','-json',file,sql],
  {maxBuffer:128*1024*1024,encoding:'utf8'}).trim()||'[]')
const old = sql=>read(oldFile,sql)
const now = sql=>read(newFile,sql)
assert.equal(now('PRAGMA user_version')[0].user_version,3)
assert.equal(now('PRAGMA integrity_check')[0].integrity_check,'ok')
assert.deepEqual(now('PRAGMA foreign_key_check'),[])
const tables=now("SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name")
assert.ok(tables.length>0 && tables.every(t=>t.name.startsWith('oss_')))
assert.deepEqual(now('SELECT table_name AS name FROM v_table_comments ORDER BY table_name'),tables)
assert.deepEqual(now('SELECT table_name, column_name FROM v_column_comments ORDER BY table_name, position'),
  now("SELECT s.name AS table_name, c.name AS column_name FROM sqlite_master s,pragma_table_info(s.name) c WHERE s.type='table' AND s.name GLOB 'oss_*' ORDER BY s.name,c.cid"))
assert.equal(now("SELECT s.name FROM sqlite_master s,pragma_table_info(s.name) t WHERE s.type='table' AND t.name IN ('payload','before_json','after_json')").length,0)
// Avoid escaping the entire legacy document into a second JSON string in the SQLite shell.
const seed=JSON.parse(execFileSync('sqlite3',['-readonly','-batch','-list',oldFile,
  'SELECT payload FROM initial_snapshot WHERE id=1'],{maxBuffer:128*1024*1024,encoding:'utf8'}))
const live=old('SELECT page_id,id,payload FROM records ORDER BY rowid DESC')
const files=new Map(now('SELECT attachment_id,media_type,hex(content) AS data FROM oss_attachments')
  .map(a=>[a.attachment_id,'data:'+a.media_type+';base64,'+Buffer.from(a.data,'hex').toString('base64')]))
const pages=new Map(seed.pages.map(p=>[p.id,p]))
function check(table,fields,items) {
  const headers=now('SELECT * FROM '+table+' ORDER BY seq DESC')
  assert.equal(headers.length,items.length)
  const key=(page,id)=>JSON.stringify([page,String(id)])
  const actual=new Map()
  for(const item of headers) {
    const page=pages.get(item.page_id)
    assert.equal(item.page_name,page.title??page.id)
    assert.equal(item.menu_path,[...(page.path||[]),page.title??page.id].join(' / '))
    assert.equal(item.route,'#/'+item.page_id)
    assert.equal(item.html_url,'/html/'+item.route)
    assert.equal(item.vue_url,'/vue/'+item.route)
    actual.set(key(item.page_id,item.id),{id:item.id_type==='text'?item.id:JSON.parse(item.id)})
  }
  const cells=now('SELECT * FROM '+fields)
  for(const f of cells) {
    const v=f.value_type==='attachment'?files.get(f.attachment_id):f.value_type==='boolean'?Boolean(f.value):f.value
    Object.defineProperty(actual.get(key(f.page_id,f.record_id)),f.field_name,{enumerable:true,value:v})
  }
  for(const [page,row] of items) {
    assert.ok(isDeepStrictEqual(actual.get(key(page,row.id)),row),table+' 字段不一致 '+page)
    actual.delete(key(page,row.id))
  }
  assert.equal(actual.size,0)
  console.log(table,headers.length,'records,',cells.length,'fields identical')
}
check('oss_initial_snapshot','oss_snapshot_fields',Object.entries(seed.records).flatMap(([page,rows])=>rows.map(row=>[page,row])))
check('oss_records','oss_record_fields',live.map(r=>[r.page_id,JSON.parse(r.payload)]))
const oldLogs=old('SELECT created_at,action,page_id,record_id FROM operation_log ORDER BY rowid')
assert.deepEqual(now("SELECT created_at,action,page_id,record_id FROM oss_operation_log WHERE client='legacy' ORDER BY id"),oldLogs)
const views=now('SELECT view_name,record_count FROM v_pages')
assert.equal(views.length,pages.size)
const counts=now(views.map(v=>'SELECT count(*) AS n FROM "'+v.view_name.replaceAll('"','""')+'"').join(' UNION ALL '))
assert.deepEqual(counts.map(x=>x.n),views.map(x=>x.record_count))
console.log(views.length,'page views readable, all record counts match, integrity and legacy history checks passed')
