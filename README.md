# energy-prototype · 铁塔能源管家平台

能源业务演示入口包含 HTML、Vue 两套工作台，使用同一服务实例中的 SQLite 样本库。仅使用演示数据。请勿输入真实凭据、客户资料或生产数据。

从 GitHub 获取源码后，使用 JDK 8、Maven 和 Node.js 22 运行 `./scripts/build.sh`，再启动本地服务。Linux 服务器使用 [Docker 部署说明](deploy/README.md)。公网入口须配置 HTTPS 与独立身份验证。工作台的「Ontology 智能平台」使用内置样本，「对话模式」可选择对接本体服务，问题会发送至该服务。

## 快速开始

使用离线发布包或完成源码构建后，保留目录结构。macOS 上双击 **启动演示.command**，也可以在根目录执行以下命令。

```sh
./scripts/start.sh
```

启动脚本需要 Bash、curl 和 JDK 8。发布包已含 JAR、Vue 构建产物、字体图标、图表库、地图和演示样本。运行不需要 npm、Maven、外部地图或测试环境。首次启动一般需要几秒钟。

| 入口 | HTML | Vue 3 |
|---|---|---|
| [本地评审首页](http://127.0.0.1:8080/) | [登录演示](http://127.0.0.1:8080/html/) | [登录演示](http://127.0.0.1:8080/vue/) |
| 业务展示 | [全景](http://127.0.0.1:8080/html/#/panorama) · [平台导航](http://127.0.0.1:8080/html/#/nav) | [全景](http://127.0.0.1:8080/vue/#/panorama) · [平台导航](http://127.0.0.1:8080/vue/#/nav) |
| 工作台 | [首页](http://127.0.0.1:8080/html/#/p1) · [点位监测](http://127.0.0.1:8080/html/#/p4) | [首页](http://127.0.0.1:8080/vue/#/p1) · [点位监测](http://127.0.0.1:8080/vue/#/p4) |
| 路灯管理 | [项目管理](http://127.0.0.1:8080/html/#/p20) | [项目管理](http://127.0.0.1:8080/vue/#/p20) |

登录页预置只读演示账号，直接点“登录”。扫码、验证码、找回密码均为演示交互。评审首页是本地新增的版本切换及数据恢复入口。



## 五分钟走查

1. 在全景页切换监测告警、汽车充电和路灯节能，查看地图和统计面板。通过平台导航进入行业预览或控制台。
2. 在工作台搜索“点位监测”，展开查询条件，组合筛选后重置。打开点位详情、AI 健康度分析并切换列表视图。
3. 在 HTML 版“路灯管理 / 资源管理 / 项目管理”点新增，填写“评审测试项目”后保存。Vue 版进入同一路径，查询后修改名称并保存。回到 HTML 重新查询，核对更新结果。两个标签页之间通过重新查询或刷新同步。
4. 进入平台导航的“项目管理”，按修改后的名称搜索，点击星标，再点“只看收藏”。业务数据来自共享库，收藏偏好留在当前浏览器。
5. 停止后重新启动服务，确认修改保留。结束演示后如需恢复，使用评审首页的“重置数据”并确认。**重置会还原两个版本的业务记录，保留操作日志及历史字段值**。已打开的页面需要重新查询。浏览器收藏与记住账号偏好独立保留。

```sh
./scripts/stop.sh
./scripts/start.sh
# 仅在需要直接恢复初始样本时执行，无二次确认
./scripts/reset.sh
```

## 直接查库

用 Navicat 打开 `database/demo.sqlite`。若割接前已连接，请重新连接并刷新表、视图列表。先看 `v_pages` 按菜单路径定位页面，再打开其中的 `view_name`。例如 `v_p20` 按项目名称、省份、所属客户等原始列展示路灯项目。查看最近操作可打开 `v_operation_log`，查看修改前后值可打开 `v_record_changes`。

数据库 v3 的业务表均以 `oss_` 开头，例如 `oss_records` 和 `oss_operation_log`。原有视图名称保持不变。SQLite 原生不支持 `COMMENT ON`，因此建表语句中内嵌了中文注释。可直接打开只读视图 `v_table_comments` 查看表说明，打开 `v_column_comments` 查看各列说明。

首次启动新版服务会在旧库同级的 `backups/` 下保存升级前的副本，再通过事务升级。v1 和 v2 库均可以直接升级到 v3。运行 `PRAGMA user_version;` 应返回 `3`。详见 [中文数据字典](docs/SQLite数据字典.md)、[SQLite 查询示例](docs/常用查询.sql)、[数据结构](docs/接口与数据.md) 和 [割接验收记录](reports/SQLite割接.md)。

运行 `node scripts/schema-doc.mjs` 可从当前库重新导出中文数据字典，仅查询表结构及注释。

## 覆盖范围与验收

当前账号观察到 28 个一级入口、260 个工作台页面（含首页）及 1 个空分组。两版按同一目录实现。工作台页面中，首页单独还原，167 页读取到界面字段，80 页仅获得部分控件，12 页未获得可靠内容。后两类采用模拟布局。控制、消息、审批及部分复杂操作由本地弹窗、样本状态变更或提示模拟。部分报表和大屏使用固定样本。已验证的范围以报告为准。

- [功能路径、按钮与逐页检查](reports/routes.md) · [原始菜单树](reference/menus.json)
- 核心流程与专题截图可通过 `npm test` 和 `npm run test:topics` 在本地生成。
- [修复记录及尚未验证的内容](reports/验收说明.md) · [数据、接口和扩展方式](docs/接口与数据.md)

## 开发、构建与测试

运行时使用 JDK 8、Spring Boot 2.7.18、Spring JDBC 和 SQLite JDBC。开发环境使用 Maven 3.8.4、Node 22 和 npm 10。根目录安装前端依赖。重新构建需要本地依赖缓存或网络。Java 使用文件系统托管前端，保留 JAR 之外的静态目录。

```sh
# 完整构建前先停掉当前运行的同一份 JAR
./scripts/stop.sh
./scripts/build.sh
./scripts/start.sh

# 可选，在另一个终端启动 Vue 热更新，浏览器访问 http://localhost:5173/
npm run dev
```

```sh
# 需要 Chrome 和根目录 npm 依赖，三项测试均用临时数据库
npm run test:all
# 或分项执行
npm test
npm run test:routes
npm run test:topics
npm run test:migration
mvn -f backend/pom.xml test
```

仓库仅包含脱敏后的结构化样本与必要素材。Playwright 在本机对照两版页面。如果本机有 `reference/*.png`，还会对照相应参考图。视觉差异超出目标会在报告中单列。更换操作系统、字体或浏览器可能改变数值。

## 运维

- 默认绑定 `127.0.0.1:8080`，本地接口没有用户鉴权，请勿对外发布。日志位于 `.run/energy-8080.log`。连通性可查看 [健康检查](http://127.0.0.1:8080/api/health)。
- 端口冲突时用 `PORT=8090 ./scripts/start.sh`，停止和重置也带同一端口。脚本找不到 JDK 时，设置 `JAVA_HOME` 为 JDK 8 的 Home 目录。若解压丢失执行权限，执行 `chmod +x scripts/*.sh 启动演示.command`。
- 本地数据在 `database/demo.sqlite`。备份可停服后复制该文件。另开一套干净演示可用 `PORT=8091 DB_FILE=database/second.sqlite ./scripts/start.sh`。请勿让两个实例同时操作同一库。
- 重新整理样本后执行 `npm run catalog`，用新的 DB_FILE 验证。已有数据库按自身快照恢复，重启及重置均保留该库最初的样本版本。

## 离线包

运行 `node scripts/release.mjs` 可用当前构建产物、源代码、参考资料和报告重新生成 `energy-review.zip`。脚本在独立临时目录从样本初始化干净的 SQLite 库，排除运行日志、当前工作数据库和开发依赖。重新打包会替换根目录的同名压缩包。

在开发机安装前端测试依赖后可运行 `node tests/release.mjs` 验证本项目生成的压缩包。该测试需要 Chrome、SQLite 命令行以及 macOS 的 ditto 或 Linux 的 unzip。脚本会解压到临时目录，使用独立端口启动解压版并检查双版本入口、专题图表、列表、恢复和数据库完整性。
