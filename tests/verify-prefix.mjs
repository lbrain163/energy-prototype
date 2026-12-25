// Read-only reconciliation of a v2 backup and its v3 upgrade. No Java service required.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {realpathSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const args = process.argv.slice(2)
assert.equal(args.length, 2, 'node tests/verify-prefix.mjs <v2 backup> <v3 database>')
const [oldFile, newFile] = args.map(file => realpathSync(file))
assert.notEqual(oldFile, newFile, '请分别指定 v2 备份与 v3 数据库')
const ident = name => '"' + name.replaceAll('"', '""') + '"'
const literal = text => "'" + text.replaceAll("'", "''") + "'"

function read(file, query) {
  const input = 'PRAGMA query_only=ON; PRAGMA temp_store=MEMORY;\n' + query + ';\n'
  const output = execFileSync('sqlite3', ['-batch', '-bail', '-readonly', '-init', '/dev/null', '-json', file],
    {input, encoding:'utf8', maxBuffer:8*1024*1024})
  return JSON.parse(output.trim() || '[]')
}
const old = sql => read(oldFile, sql)
const now = sql => read(newFile, sql)
for (const [get, version] of [[old, 2], [now, 3]]) {
  assert.deepEqual(get('PRAGMA user_version'), [{user_version:version}])
  assert.deepEqual(get('PRAGMA integrity_check'), [{integrity_check:'ok'}], 'v' + version + ' 完整性检查')
  assert.deepEqual(get('PRAGMA foreign_key_check'), [], 'v' + version + ' 外键检查')
}

const tablesSql = "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name"
const tables = old(tablesSql).map(t => t.name)
assert.equal(tables.length, 26)
assert.deepEqual(now(tablesSql).map(t => t.name), tables.map(name => 'oss_' + name))
const columnsSql = `SELECT s.name AS table_name, c.cid+1 AS position, c.name AS column_name,
    COALESCE(NULLIF(c.type,''),'动态') AS column_type, c.pk, c."notnull", c.dflt_value
  FROM sqlite_schema s, pragma_table_info(s.name) c
  WHERE s.type='table' AND s.name NOT GLOB 'sqlite_*' ORDER BY s.name,c.cid`
const columns = old(columnsSql)
const renamed = columns.map(c => ({...c, table_name:'oss_' + c.table_name}))
assert.deepEqual(now(columnsSql), renamed, '列、类型、主键或约束有变化')
const tableNotes = now('SELECT table_name,table_comment,column_count FROM v_table_comments ORDER BY table_name')
assert.deepEqual(tableNotes.map(t => t.table_name), tables.map(name => 'oss_' + name))
const comments = new Map()
for (const row of tableNotes) {
  const name = row.table_name
  assert.ok(typeof row.table_comment === 'string' && row.table_comment.trim(), name + ' 缺少表说明')
  assert.equal(row.column_count, renamed.filter(c => c.table_name === name).length, name + ' 列数不一致')
  comments.set(name, row.table_comment)
}
const columnNotes = now(`SELECT table_name,table_comment,position,column_name,column_type,column_comment
  FROM v_column_comments ORDER BY table_name,position`)
assert.equal(columnNotes.length, renamed.length, '字段说明总数不一致')
for (const [i, row] of columnNotes.entries()) {
  const {table_name, position, column_name, column_type} = renamed[i]
  const {column_comment, ...meta} = row
  assert.deepEqual(meta, {table_name, position, column_name, column_type, table_comment:comments.get(table_name)})
  assert.ok(typeof column_comment === 'string' && column_comment.trim(), table_name + '.' + column_name + ' 缺少字段说明')
}

// Keep all comparisons in SQLite. BLOBs and 64-bit integers never pass through JSON.
// Equal primary keys plus equal row counts rule out both missing and additional rows.
const lastId = '(SELECT COALESCE(max(id),0) FROM legacy.operation_log)'
const checks = tables.map(name => {
  const fields = columns.filter(c => c.table_name === name)
  const keys = fields.filter(c => c.pk).map(c => ident(c.column_name))
  assert.ok(keys.length, name + ' 无主键')
  const join = keys.map(k => `n.${k}=o.${k}`).join(' AND ')
  const differs = fields.map(c => {
    const k = ident(c.column_name)
    return `typeof(n.${k})<>typeof(o.${k}) OR n.${k} COLLATE BINARY IS NOT o.${k}`
  }).join(' OR ')
  const src = 'legacy.' + ident(name)
  const dst = 'main.' + ident('oss_' + name)
  const filter = name === 'operation_log' ? ' WHERE id<=' + lastId
    : name === 'operation_changes' ? ' WHERE log_id<=' + lastId : ''
  return `SELECT ${literal(name)} AS name,
    (SELECT count(*) FROM ${src}) AS old_count,
    (SELECT count(*) FROM ${dst}${filter}) AS new_count,
    (SELECT count(*) FROM ${src} o LEFT JOIN ${dst} n ON ${join}
      WHERE n.${keys[0]} IS NULL OR ${differs}) AS unequal`
})
const legacyUri = pathToFileURL(oldFile).href + '?mode=ro'
const compare = sql => now(`ATTACH DATABASE ${literal(legacyUri)} AS legacy;\n${sql}`)
const result = compare(checks.join('\nUNION ALL\n'))
assert.equal(result.length, tables.length)
for (const row of result) {
  assert.equal(row.new_count, row.old_count, row.name + ' 行数变化')
  assert.equal(row.unequal, 0, row.name + ' 存在缺失记录、存储类型变化或字段值变化')
}
const [extra] = compare(`WITH appended AS (SELECT id,action FROM main.oss_operation_log WHERE id>${lastId})
  SELECT count(*) AS total,count(*) FILTER (WHERE action='migrate') AS migrations,
    (SELECT action FROM appended ORDER BY id LIMIT 1) AS first_action FROM appended`)
assert.equal(extra.first_action, 'migrate', '升级后的首条新增日志应为 migrate')
assert.equal(extra.migrations, 1, '升级后应恰好新增一条 migrate 日志')
const viewsSql = "SELECT name FROM sqlite_schema WHERE type='view' AND name GLOB 'v_*' ORDER BY name"
const views = old(viewsSql).map(v => v.name)
assert.equal(views.length, 264)
const currentViews = new Set(now(viewsSql).map(v => v.name))
for (const name of [...views, 'v_table_comments', 'v_column_comments']) {
  assert.ok(currentViews.has(name), '缺少视图 ' + name)
}
const counts = now(views.map(name => `SELECT count(*) AS n FROM ${ident(name)}`).join('\nUNION ALL\n'))
assert.equal(counts.length, views.length)
const rows = result.reduce((sum, row) => sum + row.old_count, 0)
const history = result.find(row => row.name === 'operation_log').old_count
console.log(`SQLite v2 → v3 对账通过，${tables.length} 张表共 ${rows} 行一致，含 ${history} 条历史日志。`)
console.log(`新增 1 条迁移日志及 ${extra.total - 1} 条后续日志，${views.length} 个旧视图可读。`)
console.log(`表说明和 ${renamed.length} 条字段说明齐全，版本、完整性和外键检查通过。`)
