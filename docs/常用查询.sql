-- 选择 demo.sqlite，可在 Navicat 分段执行。所有语句只读。新版库应返回 3。
PRAGMA user_version;

-- SQLite 原生不支持 COMMENT ON。中文注释内嵌在建表语句中，可用以下只读视图查询。
SELECT table_name, table_comment, column_count
FROM v_table_comments ORDER BY table_name;

SELECT table_name, table_comment, position, column_name, column_type, column_comment
FROM v_column_comments WHERE table_name = 'oss_records' ORDER BY position;

-- 查看含中文注释的原始建表语句。
SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'oss_records';

-- 按名称找页面，menu_path 用于区分同名页面，view_name 是可直接浏览的视图。
SELECT page_id, page_name, menu_path, view_name, record_count, initial_count,
       'http://127.0.0.1:8080' || html_url AS html_link,
       'http://127.0.0.1:8080' || vue_url AS vue_link
FROM v_pages
WHERE page_name LIKE '%项目管理%'
ORDER BY menu_path;

-- 点位监测和路灯项目管理可直接按中文列查询。
SELECT id, 点位名称, 通信状态, 运行状态, 业务类型
FROM v_p4 WHERE 通信状态 = '在线' LIMIT 20;

SELECT id, 项目名称, 省份, 地市, 所属客户 FROM v_p20
WHERE 项目名称 LIKE '%节能%' ORDER BY 省份, 地市, 项目名称;

-- 最近的访问、查询、详情、写入、重置和割接。local_time 已转换成本机时间。
SELECT local_time, client, action, menu_path, route, record_id, label, result_count
FROM v_operation_log ORDER BY id DESC LIMIT 50;

-- 核查字段变化，首次演示且未增删改时，此处应为空。
SELECT local_time, client, action, menu_path, record_id, field_name, old_value, new_value
FROM v_record_changes WHERE page_id = 'p20' ORDER BY id DESC, field_name LIMIT 100;

-- 获取一条业务记录的全部字段。
SELECT r.page_name, r.menu_path, r.route, r.id, f.field_name, f.value, f.value_type, f.attachment_id
FROM oss_records r JOIN oss_record_fields f ON f.page_id = r.page_id AND f.record_id = r.id
WHERE r.page_id = 'p20' AND r.id = '1' ORDER BY f.position;

-- 直接看原始快照中的项目名称。
SELECT s.id, s.page_name, s.menu_path, f.value AS 项目名称
FROM oss_initial_snapshot s JOIN oss_snapshot_fields f ON s.page_id = f.page_id AND s.id = f.record_id
WHERE s.page_id = 'p20' AND f.field_name = '项目名称' ORDER BY s.seq DESC LIMIT 20;

-- 比较当前值与初始值，包括新增、删除、字段变化和显式空值。
WITH keys AS (
    SELECT page_id,record_id,field_name FROM oss_snapshot_fields WHERE page_id='p20'
    UNION
    SELECT page_id,record_id,field_name FROM oss_record_fields WHERE page_id='p20'
)
SELECT k.page_id,k.record_id,k.field_name,
       s.value AS 初始值,r.value AS 当前值,s.attachment_id AS 初始附件,r.attachment_id AS 当前附件
FROM keys k
LEFT JOIN oss_snapshot_fields s USING(page_id,record_id,field_name)
LEFT JOIN oss_record_fields r USING(page_id,record_id,field_name)
WHERE r.value IS NOT s.value OR r.value_type IS NOT s.value_type OR r.attachment_id IS NOT s.attachment_id
ORDER BY k.record_id, k.field_name;

-- 页面的表格列、查询条件和值字典。
SELECT position,column_name,width FROM oss_page_columns WHERE page_id='p20' ORDER BY position;
SELECT position,label,field_key,control_type,placeholder FROM oss_page_filters WHERE page_id='p20' ORDER BY position;
SELECT dict_name,label FROM oss_dictionary_items WHERE dict_name='所属客户' ORDER BY position;
