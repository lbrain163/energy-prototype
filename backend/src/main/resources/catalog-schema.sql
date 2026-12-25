CREATE TABLE oss_menus ( /* 平台菜单树 */
  node_no INTEGER PRIMARY KEY /* 菜单节点序号 */,
  parent_no INTEGER REFERENCES oss_menus(node_no) /* 父节点序号，根节点为空 */,
  menu_id TEXT UNIQUE /* 平台菜单标识 */,
  title TEXT /* 菜单显示标题 */,
  name TEXT /* 备用菜单名称 */,
  icon TEXT /* 菜单图标标识 */,
  has_children_list INTEGER NOT NULL CHECK(has_children_list IN (0,1)) /* 是否声明子菜单列表 */
);
CREATE INDEX oss_menus_parent ON oss_menus(parent_no,node_no);

CREATE TABLE oss_pages ( /* 业务页面目录及双版本访问地址 */
  page_id TEXT PRIMARY KEY NOT NULL /* 页面标识 */,
  page_name TEXT NOT NULL /* 页面名称 */,
  menu_path TEXT NOT NULL /* 包含当前页的完整菜单路径 */,
  route TEXT NOT NULL /* 页面哈希路由 */,
  html_url TEXT NOT NULL /* HTML 版访问地址 */,
  vue_url TEXT NOT NULL /* Vue 版访问地址 */,
  position INTEGER NOT NULL UNIQUE /* 页面在目录中的顺序 */,
  has_title INTEGER NOT NULL /* 原始页面是否提供标题 */,
  kind TEXT /* 页面类型 */,
  source TEXT /* 页面定义来源 */,
  collapsed INTEGER /* 收起时显示的筛选项数，零表示全部显示 */,
  sample_count INTEGER /* 页面样本数量 */,
  response_count INTEGER /* 接口响应记录数 */
);
CREATE INDEX oss_pages_name ON oss_pages(page_name);

CREATE TABLE oss_page_sections ( /* 页面已声明的配置列表，包含空列表 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  section_name TEXT NOT NULL /* 配置列表名称 */,
  PRIMARY KEY(page_id,section_name)
) WITHOUT ROWID;
CREATE TABLE oss_page_columns ( /* 页面表格列配置 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 列显示顺序 */,
  column_name TEXT /* 列标题 */,
  width INTEGER /* 列宽，单位为像素 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_page_filters ( /* 页面查询筛选项 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 筛选项显示顺序 */,
  field_key TEXT /* 关联字段名 */,
  label TEXT /* 筛选项名称 */,
  control_type TEXT /* 筛选控件类型 */,
  placeholder TEXT /* 输入提示文字 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_page_path_segments ( /* 页面所属的各级菜单 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 菜单层级顺序 */,
  menu_name TEXT NOT NULL /* 上级菜单名称 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_page_actions ( /* 页面级操作按钮 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 按钮显示顺序 */,
  action_name TEXT NOT NULL /* 操作名称 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_page_row_actions ( /* 单条业务记录的操作按钮 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 按钮显示顺序 */,
  action_name TEXT NOT NULL /* 行操作名称 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_page_form_fields ( /* 页面表单字段 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 表单字段顺序 */,
  field_name TEXT NOT NULL /* 表单字段名称 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_page_tabs ( /* 页面选项卡 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 选项卡显示顺序 */,
  tab_name TEXT NOT NULL /* 选项卡名称 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_page_headings ( /* 页面分区标题 */
  page_id TEXT NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 标题显示顺序 */,
  heading TEXT NOT NULL /* 分区标题文字 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;

CREATE TABLE oss_dictionaries ( /* 业务字典目录 */
  dict_name TEXT PRIMARY KEY NOT NULL /* 字典名称 */,
  position INTEGER NOT NULL UNIQUE /* 字典排列顺序 */
);
CREATE TABLE oss_dictionary_items ( /* 业务字典可选项 */
  dict_name TEXT NOT NULL REFERENCES oss_dictionaries(dict_name) /* 字典名称 */,
  position INTEGER NOT NULL /* 选项显示顺序 */,
  label TEXT NOT NULL /* 选项文字 */,
  PRIMARY KEY(dict_name,position)
) WITHOUT ROWID;

CREATE TABLE oss_catalog_info ( /* 页面目录的可选元数据 */
  id INTEGER PRIMARY KEY CHECK(id=1) /* 目录配置标识，固定为一 */,
  has_samples INTEGER NOT NULL CHECK(has_samples IN (0,1)) /* 是否包含接口响应样本 */
);
CREATE TABLE oss_sample_pages ( /* 含接口响应样本的页面 */
  page_id TEXT PRIMARY KEY NOT NULL REFERENCES oss_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL UNIQUE /* 样本页面排列顺序 */
);
CREATE TABLE oss_sample_fields ( /* 接口响应样本声明的字段 */
  page_id TEXT NOT NULL REFERENCES oss_sample_pages(page_id) /* 页面标识 */,
  position INTEGER NOT NULL /* 响应字段顺序 */,
  field_name TEXT NOT NULL /* 响应字段名称 */,
  PRIMARY KEY(page_id,position)
) WITHOUT ROWID;
CREATE TABLE oss_sample_rows ( /* 接口响应样本行 */
  page_id TEXT NOT NULL REFERENCES oss_sample_pages(page_id) /* 页面标识 */,
  row_no INTEGER NOT NULL /* 页内样本行号 */,
  PRIMARY KEY(page_id,row_no)
) WITHOUT ROWID;
CREATE TABLE oss_sample_values ( /* 接口响应样本的逐字段原始值 */
  page_id TEXT NOT NULL /* 页面标识 */,
  row_no INTEGER NOT NULL /* 页内样本行号 */,
  position INTEGER NOT NULL /* 字段在样本行中的顺序 */,
  field_name TEXT NOT NULL /* 响应字段名称 */,
  value /* 样本字段值 */,
  value_type TEXT NOT NULL /* 样本字段值的数据类型 */,
  PRIMARY KEY(page_id,row_no,position),
  FOREIGN KEY(page_id,row_no) REFERENCES oss_sample_rows(page_id,row_no)
) WITHOUT ROWID;
