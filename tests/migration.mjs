// Run with node tests/migration.mjs after building the JAR. Never opens the working database.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('../', import.meta.url))
const catalog = join(cwd, 'backend/src/test/resources/sample.json')
const source = JSON.parse(readFileSync(catalog, 'utf8'))
const initial = source.records.sample
// Distinguish the embedded snapshot from the seed file on disk during reset.
initial[0].code = '001'
const created = {id:'5', name:`O'Brien "测试"`, enabled:true, '备注"值':"单引号'与换行\n"}
const edited = {...initial[1], count:2.75, enabled:false, note:null}
const live = [created, initial[0], edited, initial[3]]
const legacy = [
  ['2025-01-02 03:04:05', 'create', null, created],
  ['2025-01-02 03:04:06', 'update', initial[1], edited],
  ['2025-01-02 03:04:07', 'delete', initial[2], null]
]

const server = createServer()
await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
const port = server.address().port
await new Promise(resolve => server.close(resolve))
const tmp = mkdtempSync(join(tmpdir(), 'energy-migration-'))
const db = join(tmp, '测试 v1.sqlite')
const env = {...process.env, PORT:String(port), DB_FILE:db, CATALOG_FILE:catalog}
let started = false
function service(command) {
  execFileSync('./scripts/' + command + '.sh', {cwd, env, stdio:'inherit'})
  started = command === 'start'
}

function installLegacy() {
  const payload = obj => obj === null ? 'NULL' : "'" + JSON.stringify(obj).replaceAll("'", "''") + "'"
  // The original schema did not set user_version. Its lists were ordered by rowid DESC.
  const input = `
    BEGIN;
    CREATE TABLE initial_snapshot (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);
    CREATE TABLE records (page_id TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(page_id,id));
    CREATE TABLE operation_log (created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, action TEXT NOT NULL,
      page_id TEXT NOT NULL, record_id TEXT NOT NULL, before_json TEXT, after_json TEXT);
    INSERT INTO initial_snapshot VALUES (1, ${payload(source)});
    ${[...live].reverse().map(row => `INSERT INTO records VALUES ('sample','${row.id}',${payload(row)});`).join('\n')}
    ${legacy.map(([time,action,before,after]) => `INSERT INTO operation_log VALUES
      ('${time}','${action}','sample','${(after || before).id}',${payload(before)},${payload(after)});`).join('\n')}
    COMMIT;`
  execFileSync('sqlite3', ['-batch', '-bail', db], {input})
}

function sql(query) {
  const result = execFileSync('sqlite3', ['-readonly', '-json', db, query], {encoding:'utf8'})
  return JSON.parse(result.trim() || '[]')
}

async function api(path, method = 'GET', body) {
  const response = await fetch(`http://127.0.0.1:${port}/api/${path}`, {
    method, headers:{'Content-Type':'application/json', 'X-Demo-Client':'html', Connection:'close'},
    body:JSON.stringify(body), signal:AbortSignal.timeout(10000), redirect:'error'
  })
  const text = await response.text()
  assert.equal(response.status, 200, `${method} ${path}: ${text}`)
  return JSON.parse(text)
}

function verifyHistory() {
  assert.deepEqual(sql('PRAGMA user_version'), [{user_version:3}])
  assert.deepEqual(sql('PRAGMA foreign_key_check'), [])
  assert.deepEqual(sql("SELECT count(*) AS n FROM oss_operation_log WHERE action='migrate'"), [{n:1}])
  assert.deepEqual(sql(`SELECT created_at, action, page_id, record_id FROM oss_operation_log
    WHERE client='legacy' ORDER BY id`), legacy.map(([created_at,action,before,after]) =>
    ({created_at, action, page_id:'sample', record_id:(after || before).id})))
  // Missing fields and explicit JSON nulls both store SQL NULL, but their type tags differ.
  assert.deepEqual(sql(`SELECT action, field_name, old_value, new_value, old_type, new_type
    FROM oss_operation_log l JOIN oss_operation_changes c ON l.id=c.log_id
    WHERE client='legacy' AND field_name IN ('name','count','note')
    ORDER BY l.id,field_name`).map(row => Object.values(row)), [
    ['create','name',null,created.name,null,'text'],
    ['update','count',2,2.75,'integer','decimal'],
    ['update','note',null,null,null,'null'],
    ['delete','count',30,null,'integer',null],
    ['delete','name',initial[2].name,null,'text',null]
  ])
}

try {
  installLegacy()
  service('start')
  verifyHistory()
  const [table] = sql("SELECT table_comment, column_count FROM v_table_comments WHERE table_name='oss_records'")
  assert.match(table.table_comment, /[\u4e00-\u9fff]/)
  const fields = sql("SELECT column_name, column_comment FROM v_column_comments WHERE table_name='oss_records' ORDER BY position")
  assert.equal(fields.length, table.column_count)
  assert.deepEqual(fields.map(f=>f.column_name), sql('PRAGMA table_info(oss_records)').map(f=>f.name))
  for (const field of fields) assert.match(field.column_comment, /[\u4e00-\u9fff]/)
  assert.deepEqual(sql(`SELECT page_name,name,"备注""值" AS note FROM v_sample WHERE id='5'`),
    [{page_name:'示例', name:created.name, note:created['备注"值']}])
  assert.deepEqual(sql(`SELECT record_id,value,value_type FROM oss_record_fields
    WHERE page_id='sample' AND field_name='enabled' ORDER BY record_id`), [
    {record_id:'2', value:0, value_type:'boolean'}, {record_id:'5', value:1, value_type:'boolean'}
  ])
  assert.deepEqual(sql(`SELECT s.id, f.value, f.value_type FROM oss_initial_snapshot s JOIN oss_snapshot_fields f
    ON s.page_id=f.page_id AND s.id=f.record_id WHERE s.page_id='sample' AND f.field_name='code'`),
    [{id:'1', value:'001', value_type:'text'}])
  assert.deepEqual((await api('records/sample')).items, live)
  assert.deepEqual(await api('records/sample/2'), edited)
  assert.deepEqual(sql(`SELECT client, page_id, result_count FROM oss_operation_log WHERE action='query'`),
    [{client:'html', page_id:'sample', result_count:live.length}])
  assert.equal((await api('stats')).operations, 3)
  const changed = {...edited, count:0}
  assert.deepEqual(await api('records/sample/2', 'PUT', {count:0}), changed)

  service('stop')
  service('start')
  verifyHistory()
  assert.deepEqual((await api('records/sample')).items, [created, initial[0], changed, initial[3]])
  assert.equal((await api('stats')).operations, 4)
  const history = sql('SELECT * FROM oss_operation_log ORDER BY id')
  await api('reset', 'POST')
  assert.deepEqual((await api('records/sample')).items, initial)
  assert.equal((await api('stats')).operations, 0)
  verifyHistory()
  assert.deepEqual(sql('SELECT * FROM oss_operation_log ORDER BY id LIMIT ' + history.length), history)
  assert.deepEqual(sql("SELECT count(*) AS n FROM oss_operation_log WHERE action='reset'"), [{n:1}])
  await api('records/sample', 'POST', created)
  assert.deepEqual(await api('records/sample/5'), created)
  assert.equal((await api('stats')).operations, 1)
  console.log('SQLite v1 → v3 迁移、字段类型、日志、重启、重置及操作计数均通过。')
} finally {
  if (started) service('stop')
  rmSync(tmp, {recursive:true, force:true})
}
