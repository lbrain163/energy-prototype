// Generate the reference from the installed schema, without reading any business values.
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const file=process.argv[2]||'database/demo.sqlite'
function read(sql) {
  return JSON.parse(execFileSync('sqlite3',['-batch','-readonly','-json',file,sql],{encoding:'utf8'}))
}
const tables=read('SELECT * FROM v_table_comments ORDER BY table_name')
const columns=read(`SELECT c.*, p.pk, p."notnull" AS required, p.dflt_value AS dflt,
    fk."table" AS parent, fk."to" AS parentColumn
  FROM v_column_comments c JOIN pragma_table_info(c.table_name) p ON p.name=c.column_name
  LEFT JOIN pragma_foreign_key_list(c.table_name) fk ON fk."from"=c.column_name
  ORDER BY c.table_name, c.position`)
const code=name=>'`'+name+'`'
const lines=['# 铁塔能源管家平台 · SQLite 数据字典','',
  '数据库 v3 共有 '+tables.length+' 张业务表、'+columns.length+' 个字段。表名使用 '+code('oss_')+' 前缀。Navicat 可打开 '+code('v_table_comments')+' 查看表说明，打开 '+code('v_column_comments')+' 查询字段说明。','',
  '需要查业务数据时，先在 '+code('v_pages')+' 找到菜单对应的页面视图。例如 '+code('v_p20')+' 展示路灯项目管理。附 [查询示例](常用查询.sql)。','',
  '下表的“动态”表示没有固定的列类型，数据按原始 SQLite 值存放。业务字段值另有类型标识。组合主键按编号排列。主键及外键以建表定义为准。','',
  '| 表名 | 用途 | 字段数 |','|---|---|---:|',
  ...tables.map(t=>'| ['+code(t.table_name)+'](#'+t.table_name+') | '+t.table_comment+' | '+t.column_count+' |'),'']
for (const t of tables) {
  const cols=columns.filter(f=>f.table_name===t.table_name)
  if (cols.length!==t.column_count)throw Error(t.table_name+' 字段数量不符')
  lines.push('## '+t.table_name,'',t.table_comment,'','| 字段 | 类型 | 约束或关联 | 说明 |','|---|---|---|---|')
  for (const c of cols) {
    const notes=[]
    if (c.pk)notes.push('主键 '+c.pk)
    if (c.required)notes.push('非空')
    if (c.parent)notes.push('关联 '+code(c.parent+'.'+c.parentColumn))
    if (c.dflt!=null)notes.push('默认 '+code(c.dflt))
    lines.push('| '+[code(c.column_name),c.column_type,notes.join('，')||'—',c.column_comment].join(' | ')+' |')
  }
  lines.push('')
}
writeFileSync('docs/SQLite数据字典.md',lines.join('\n'))
console.log(tables.length+' 张表，'+columns.length+' 条字段注释')
