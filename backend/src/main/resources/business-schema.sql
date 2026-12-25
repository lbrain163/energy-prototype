CREATE TABLE oss_initial_snapshot ( /* 重置时使用的初始业务记录 */
  seq INTEGER PRIMARY KEY /* 初始记录排序序号 */,
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 所属页面标识 */,
  id TEXT NOT NULL /* 页内记录标识 */,
  page_name TEXT NOT NULL /* 初始页面名称 */,
  menu_path TEXT NOT NULL /* 初始菜单路径 */,
  route TEXT NOT NULL /* 初始页面哈希路由 */,
  html_url TEXT NOT NULL /* HTML 版访问地址 */,
  vue_url TEXT NOT NULL /* Vue 版访问地址 */,
  id_type TEXT NOT NULL /* 记录标识的原始数据类型 */,
  UNIQUE(page_id,id)
);
CREATE TABLE oss_records ( /* 当前业务记录及来源页面 */
  seq INTEGER PRIMARY KEY /* 记录排序序号 */,
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 所属页面标识 */,
  id TEXT NOT NULL /* 页内记录标识 */,
  page_name TEXT NOT NULL /* 页面名称 */,
  menu_path TEXT NOT NULL /* 包含当前页的完整菜单路径 */,
  route TEXT NOT NULL /* 页面哈希路由 */,
  html_url TEXT NOT NULL /* HTML 版访问地址 */,
  vue_url TEXT NOT NULL /* Vue 版访问地址 */,
  id_type TEXT NOT NULL /* 记录标识的原始数据类型 */,
  UNIQUE(page_id,id)
);
CREATE INDEX oss_records_page_name ON oss_records(page_name,page_id);
CREATE INDEX oss_records_list ON oss_records(page_id,seq DESC);
CREATE TABLE oss_attachments ( /* 按内容去重的图片附件 */
  attachment_id INTEGER PRIMARY KEY /* 附件标识 */,
  media_type TEXT NOT NULL /* 图片媒体类型 */,
  content BLOB NOT NULL /* 图片二进制内容 */,
  byte_count INTEGER NOT NULL /* 图片字节数 */,
  sha256 TEXT NOT NULL UNIQUE /* 媒体类型与图片内容的 SHA-256 摘要 */
);
CREATE TABLE oss_snapshot_fields ( /* 初始业务记录的字段值 */
  page_id TEXT NOT NULL /* 所属页面标识 */,
  record_id TEXT NOT NULL /* 页内初始记录标识 */,
  position INTEGER NOT NULL /* 字段排列顺序 */,
  field_name TEXT NOT NULL /* 业务字段名称 */,
  value /* 初始字段值 */,
  value_type TEXT NOT NULL /* 初始字段值的数据类型 */,
  attachment_id INTEGER REFERENCES oss_attachments(attachment_id) /* 关联图片附件标识 */,
  PRIMARY KEY(page_id,record_id,field_name),
  FOREIGN KEY(page_id,record_id) REFERENCES oss_initial_snapshot(page_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE oss_record_fields ( /* 当前业务记录的字段值 */
  page_id TEXT NOT NULL /* 所属页面标识 */,
  record_id TEXT NOT NULL /* 页内业务记录标识 */,
  position INTEGER NOT NULL /* 字段排列顺序 */,
  field_name TEXT NOT NULL /* 业务字段名称 */,
  value /* 当前字段值 */,
  value_type TEXT NOT NULL /* 当前字段值的数据类型 */,
  attachment_id INTEGER REFERENCES oss_attachments(attachment_id) /* 关联图片附件标识 */,
  PRIMARY KEY(page_id,record_id,field_name),
  FOREIGN KEY(page_id,record_id) REFERENCES oss_records(page_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE INDEX oss_fields_lookup ON oss_record_fields(page_id,field_name,value);
CREATE INDEX oss_current_images ON oss_record_fields(attachment_id) WHERE attachment_id IS NOT NULL;
CREATE INDEX oss_initial_images ON oss_snapshot_fields(attachment_id) WHERE attachment_id IS NOT NULL;
CREATE TABLE oss_record_columns ( /* 业务字段与页面查询视图列的映射 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  field_name TEXT NOT NULL /* 原始业务字段名称 */,
  column_name TEXT NOT NULL COLLATE NOCASE /* 对应的视图列名 */,
  position INTEGER NOT NULL /* 视图列显示顺序 */,
  PRIMARY KEY(page_id,field_name),
  UNIQUE(page_id,column_name)
);
CREATE TABLE oss_operation_log ( /* 平台访问与业务操作日志 */
  id INTEGER PRIMARY KEY /* 日志标识 */,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f','now')) /* 操作时间，采用协调世界时 */,
  client TEXT NOT NULL /* 操作来源客户端 */,
  action TEXT NOT NULL /* 操作类型 */,
  page_id TEXT /* 操作页面标识 */,
  page_name TEXT /* 操作时的页面名称 */,
  menu_path TEXT /* 操作时的菜单路径 */,
  route TEXT /* 操作时的页面哈希路由 */,
  record_id TEXT /* 关联业务记录标识 */,
  label TEXT /* 操作说明 */,
  result_count INTEGER /* 操作涉及的记录数 */
);
CREATE INDEX oss_log_page ON oss_operation_log(page_id,id DESC);
CREATE INDEX oss_log_action ON oss_operation_log(action,id DESC);
CREATE INDEX oss_log_record ON oss_operation_log(page_id,record_id,id DESC);
CREATE TABLE oss_operation_changes ( /* 业务操作前后的逐字段变更明细 */
  log_id INTEGER NOT NULL REFERENCES oss_operation_log(id) ON DELETE CASCADE /* 关联操作日志标识 */,
  field_name TEXT NOT NULL /* 变更字段名称 */,
  old_value /* 变更前的字段值 */,
  new_value /* 变更后的字段值 */,
  old_type TEXT /* 变更前的数据类型 */,
  new_type TEXT /* 变更后的数据类型 */,
  PRIMARY KEY(log_id,field_name)
) WITHOUT ROWID;
CREATE VIEW v_pages AS
  SELECT p.page_id,p.page_name,p.menu_path,p.route,p.html_url,p.vue_url,
         'v_' || p.page_id AS view_name,
         (SELECT count(*) FROM oss_records r WHERE r.page_id=p.page_id) AS record_count,
         (SELECT count(*) FROM oss_initial_snapshot s WHERE s.page_id=p.page_id) AS initial_count
  FROM oss_pages p;
CREATE VIEW v_operation_log AS
  SELECT id, datetime(created_at,'localtime') AS local_time,client,action,
         page_id,page_name,menu_path,route,record_id,label,result_count
  FROM oss_operation_log ORDER BY id DESC;
CREATE VIEW v_record_changes AS
  SELECT l.id,l.local_time,l.client,l.action,l.page_id,l.page_name,l.menu_path,l.record_id,
         c.field_name,c.old_value,c.new_value,c.old_type,c.new_type
  FROM v_operation_log l JOIN oss_operation_changes c ON c.log_id=l.id ORDER BY l.id DESC;
