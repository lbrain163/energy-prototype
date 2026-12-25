# 铁塔能源管家平台 · SQLite 数据字典

数据库 v3 共有 26 张业务表、128 个字段。表名使用 `oss_` 前缀。Navicat 可打开 `v_table_comments` 查看表说明，打开 `v_column_comments` 查询字段说明。

需要查业务数据时，先在 `v_pages` 找到菜单对应的页面视图。例如 `v_p20` 展示路灯项目管理。附 [查询示例](常用查询.sql)。

下表的“动态”表示没有固定的列类型，数据按原始 SQLite 值存放。业务字段值另有类型标识。组合主键按编号排列。主键及外键以建表定义为准。

| 表名 | 用途 | 字段数 |
|---|---|---:|
| [`oss_attachments`](#oss_attachments) | 按内容去重的图片附件 | 5 |
| [`oss_catalog_info`](#oss_catalog_info) | 页面目录的可选元数据 | 2 |
| [`oss_dictionaries`](#oss_dictionaries) | 业务字典目录 | 2 |
| [`oss_dictionary_items`](#oss_dictionary_items) | 业务字典可选项 | 3 |
| [`oss_initial_snapshot`](#oss_initial_snapshot) | 重置时使用的初始业务记录 | 9 |
| [`oss_menus`](#oss_menus) | 平台菜单树 | 7 |
| [`oss_operation_changes`](#oss_operation_changes) | 业务操作前后的逐字段变更明细 | 6 |
| [`oss_operation_log`](#oss_operation_log) | 平台访问与业务操作日志 | 11 |
| [`oss_page_actions`](#oss_page_actions) | 页面级操作按钮 | 3 |
| [`oss_page_columns`](#oss_page_columns) | 页面表格列配置 | 4 |
| [`oss_page_filters`](#oss_page_filters) | 页面查询筛选项 | 6 |
| [`oss_page_form_fields`](#oss_page_form_fields) | 页面表单字段 | 3 |
| [`oss_page_headings`](#oss_page_headings) | 页面分区标题 | 3 |
| [`oss_page_path_segments`](#oss_page_path_segments) | 页面所属的各级菜单 | 3 |
| [`oss_page_row_actions`](#oss_page_row_actions) | 单条业务记录的操作按钮 | 3 |
| [`oss_page_sections`](#oss_page_sections) | 页面已声明的配置列表，包含空列表 | 2 |
| [`oss_page_tabs`](#oss_page_tabs) | 页面选项卡 | 3 |
| [`oss_pages`](#oss_pages) | 业务页面目录及双版本访问地址 | 13 |
| [`oss_record_columns`](#oss_record_columns) | 业务字段与页面查询视图列的映射 | 4 |
| [`oss_record_fields`](#oss_record_fields) | 当前业务记录的字段值 | 7 |
| [`oss_records`](#oss_records) | 当前业务记录及来源页面 | 9 |
| [`oss_sample_fields`](#oss_sample_fields) | 接口响应样本声明的字段 | 3 |
| [`oss_sample_pages`](#oss_sample_pages) | 含接口响应样本的页面 | 2 |
| [`oss_sample_rows`](#oss_sample_rows) | 接口响应样本行 | 2 |
| [`oss_sample_values`](#oss_sample_values) | 接口响应样本的逐字段原始值 | 6 |
| [`oss_snapshot_fields`](#oss_snapshot_fields) | 初始业务记录的字段值 | 7 |

## oss_attachments

按内容去重的图片附件

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `attachment_id` | INTEGER | 主键 1 | 附件标识 |
| `media_type` | TEXT | 非空 | 图片媒体类型 |
| `content` | BLOB | 非空 | 图片二进制内容 |
| `byte_count` | INTEGER | 非空 | 图片字节数 |
| `sha256` | TEXT | 非空 | 媒体类型与图片内容的 SHA-256 摘要 |

## oss_catalog_info

页面目录的可选元数据

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `id` | INTEGER | 主键 1 | 目录配置标识，固定为一 |
| `has_samples` | INTEGER | 非空 | 是否包含接口响应样本 |

## oss_dictionaries

业务字典目录

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `dict_name` | TEXT | 主键 1，非空 | 字典名称 |
| `position` | INTEGER | 非空 | 字典排列顺序 |

## oss_dictionary_items

业务字典可选项

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `dict_name` | TEXT | 主键 1，非空，关联 `oss_dictionaries.dict_name` | 字典名称 |
| `position` | INTEGER | 主键 2，非空 | 选项显示顺序 |
| `label` | TEXT | 非空 | 选项文字 |

## oss_initial_snapshot

重置时使用的初始业务记录

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `seq` | INTEGER | 主键 1 | 初始记录排序序号 |
| `page_id` | TEXT | 非空，关联 `oss_pages.page_id` | 所属页面标识 |
| `id` | TEXT | 非空 | 页内记录标识 |
| `page_name` | TEXT | 非空 | 初始页面名称 |
| `menu_path` | TEXT | 非空 | 初始菜单路径 |
| `route` | TEXT | 非空 | 初始页面哈希路由 |
| `html_url` | TEXT | 非空 | HTML 版访问地址 |
| `vue_url` | TEXT | 非空 | Vue 版访问地址 |
| `id_type` | TEXT | 非空 | 记录标识的原始数据类型 |

## oss_menus

平台菜单树

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `node_no` | INTEGER | 主键 1 | 菜单节点序号 |
| `parent_no` | INTEGER | 关联 `oss_menus.node_no` | 父节点序号，根节点为空 |
| `menu_id` | TEXT | — | 平台菜单标识 |
| `title` | TEXT | — | 菜单显示标题 |
| `name` | TEXT | — | 备用菜单名称 |
| `icon` | TEXT | — | 菜单图标标识 |
| `has_children_list` | INTEGER | 非空 | 是否声明子菜单列表 |

## oss_operation_changes

业务操作前后的逐字段变更明细

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `log_id` | INTEGER | 主键 1，非空，关联 `oss_operation_log.id` | 关联操作日志标识 |
| `field_name` | TEXT | 主键 2，非空 | 变更字段名称 |
| `old_value` | 动态 | — | 变更前的字段值 |
| `new_value` | 动态 | — | 变更后的字段值 |
| `old_type` | TEXT | — | 变更前的数据类型 |
| `new_type` | TEXT | — | 变更后的数据类型 |

## oss_operation_log

平台访问与业务操作日志

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `id` | INTEGER | 主键 1 | 日志标识 |
| `created_at` | TEXT | 非空，默认 `strftime('%Y-%m-%d %H:%M:%f','now')` | 操作时间，采用协调世界时 |
| `client` | TEXT | 非空 | 操作来源客户端 |
| `action` | TEXT | 非空 | 操作类型 |
| `page_id` | TEXT | — | 操作页面标识 |
| `page_name` | TEXT | — | 操作时的页面名称 |
| `menu_path` | TEXT | — | 操作时的菜单路径 |
| `route` | TEXT | — | 操作时的页面哈希路由 |
| `record_id` | TEXT | — | 关联业务记录标识 |
| `label` | TEXT | — | 操作说明 |
| `result_count` | INTEGER | — | 操作涉及的记录数 |

## oss_page_actions

页面级操作按钮

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 按钮显示顺序 |
| `action_name` | TEXT | 非空 | 操作名称 |

## oss_page_columns

页面表格列配置

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 列显示顺序 |
| `column_name` | TEXT | — | 列标题 |
| `width` | INTEGER | — | 列宽，单位为像素 |

## oss_page_filters

页面查询筛选项

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 筛选项显示顺序 |
| `field_key` | TEXT | — | 关联字段名 |
| `label` | TEXT | — | 筛选项名称 |
| `control_type` | TEXT | — | 筛选控件类型 |
| `placeholder` | TEXT | — | 输入提示文字 |

## oss_page_form_fields

页面表单字段

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 表单字段顺序 |
| `field_name` | TEXT | 非空 | 表单字段名称 |

## oss_page_headings

页面分区标题

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 标题显示顺序 |
| `heading` | TEXT | 非空 | 分区标题文字 |

## oss_page_path_segments

页面所属的各级菜单

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 菜单层级顺序 |
| `menu_name` | TEXT | 非空 | 上级菜单名称 |

## oss_page_row_actions

单条业务记录的操作按钮

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 按钮显示顺序 |
| `action_name` | TEXT | 非空 | 行操作名称 |

## oss_page_sections

页面已声明的配置列表，包含空列表

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `section_name` | TEXT | 主键 2，非空 | 配置列表名称 |

## oss_page_tabs

页面选项卡

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 选项卡显示顺序 |
| `tab_name` | TEXT | 非空 | 选项卡名称 |

## oss_pages

业务页面目录及双版本访问地址

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空 | 页面标识 |
| `page_name` | TEXT | 非空 | 页面名称 |
| `menu_path` | TEXT | 非空 | 包含当前页的完整菜单路径 |
| `route` | TEXT | 非空 | 页面哈希路由 |
| `html_url` | TEXT | 非空 | HTML 版访问地址 |
| `vue_url` | TEXT | 非空 | Vue 版访问地址 |
| `position` | INTEGER | 非空 | 页面在目录中的顺序 |
| `has_title` | INTEGER | 非空 | 原始页面是否提供标题 |
| `kind` | TEXT | — | 页面类型 |
| `source` | TEXT | — | 页面定义来源 |
| `collapsed` | INTEGER | — | 收起时显示的筛选项数，零表示全部显示 |
| `sample_count` | INTEGER | — | 页面样本数量 |
| `response_count` | INTEGER | — | 接口响应记录数 |

## oss_record_columns

业务字段与页面查询视图列的映射

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `field_name` | TEXT | 主键 2，非空 | 原始业务字段名称 |
| `column_name` | TEXT | 非空 | 对应的视图列名 |
| `position` | INTEGER | 非空 | 视图列显示顺序 |

## oss_record_fields

当前业务记录的字段值

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_records.page_id` | 所属页面标识 |
| `record_id` | TEXT | 主键 2，非空，关联 `oss_records.id` | 页内业务记录标识 |
| `position` | INTEGER | 非空 | 字段排列顺序 |
| `field_name` | TEXT | 主键 3，非空 | 业务字段名称 |
| `value` | 动态 | — | 当前字段值 |
| `value_type` | TEXT | 非空 | 当前字段值的数据类型 |
| `attachment_id` | INTEGER | 关联 `oss_attachments.attachment_id` | 关联图片附件标识 |

## oss_records

当前业务记录及来源页面

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `seq` | INTEGER | 主键 1 | 记录排序序号 |
| `page_id` | TEXT | 非空，关联 `oss_pages.page_id` | 所属页面标识 |
| `id` | TEXT | 非空 | 页内记录标识 |
| `page_name` | TEXT | 非空 | 页面名称 |
| `menu_path` | TEXT | 非空 | 包含当前页的完整菜单路径 |
| `route` | TEXT | 非空 | 页面哈希路由 |
| `html_url` | TEXT | 非空 | HTML 版访问地址 |
| `vue_url` | TEXT | 非空 | Vue 版访问地址 |
| `id_type` | TEXT | 非空 | 记录标识的原始数据类型 |

## oss_sample_fields

接口响应样本声明的字段

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_sample_pages.page_id` | 页面标识 |
| `position` | INTEGER | 主键 2，非空 | 响应字段顺序 |
| `field_name` | TEXT | 非空 | 响应字段名称 |

## oss_sample_pages

含接口响应样本的页面

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_pages.page_id` | 页面标识 |
| `position` | INTEGER | 非空 | 样本页面排列顺序 |

## oss_sample_rows

接口响应样本行

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_sample_pages.page_id` | 页面标识 |
| `row_no` | INTEGER | 主键 2，非空 | 页内样本行号 |

## oss_sample_values

接口响应样本的逐字段原始值

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_sample_rows.page_id` | 页面标识 |
| `row_no` | INTEGER | 主键 2，非空，关联 `oss_sample_rows.row_no` | 页内样本行号 |
| `position` | INTEGER | 主键 3，非空 | 字段在样本行中的顺序 |
| `field_name` | TEXT | 非空 | 响应字段名称 |
| `value` | 动态 | — | 样本字段值 |
| `value_type` | TEXT | 非空 | 样本字段值的数据类型 |

## oss_snapshot_fields

初始业务记录的字段值

| 字段 | 类型 | 约束或关联 | 说明 |
|---|---|---|---|
| `page_id` | TEXT | 主键 1，非空，关联 `oss_initial_snapshot.page_id` | 所属页面标识 |
| `record_id` | TEXT | 主键 2，非空，关联 `oss_initial_snapshot.id` | 页内初始记录标识 |
| `position` | INTEGER | 非空 | 字段排列顺序 |
| `field_name` | TEXT | 主键 3，非空 | 业务字段名称 |
| `value` | 动态 | — | 初始字段值 |
| `value_type` | TEXT | 非空 | 初始字段值的数据类型 |
| `attachment_id` | INTEGER | 关联 `oss_attachments.attachment_id` | 关联图片附件标识 |
