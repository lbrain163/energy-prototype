# Vue 能源项目实施计划

**目标** 在对话与设备之间提供三个能切换、查数、追问的项目。
**范围** 仅改 Vue 原型。本地模拟，保留已有样例和会话。详见[设计](../specs/2026-12-26-energy-projects-design.md)。
**结构** 使用 Vue 3 和现有图标、消息与输入组件，视图使用 src/ontology 下的项目模块。数据与图表、问答共用口径。下列路径相对 frontend-vue。

## 项目数据与问答

- [x] 在 tests/project-data.mjs 使用 Node 断言校验分区合计、趋势合计、功率平衡及跨项目问题，先运行 node --test frontend-vue/tests/project-data.mjs 验证缺少模块。
- [x] 新建 src/ontology/projects.js，导出 projectList、projectSnapshot(project, period)、projectAnswer(project, period, question)。期间使用 day、month、year。每个项目用独立 id。问答只查询当前项目，无可用数据时说明范围。
- [x] 验证三种时间与三项目共九组数据，再提交数据模块及测试。

## 看板和导航

- [x] 新建 tests/projects.mjs，使用 Playwright 进入 #/ontology，等待 [data-go=projects] 并断言首个项目名称。启动 Vite 后运行 node frontend-vue/tests/projects.mjs 验证新入口缺失。
- [x] 修改 src/ontology/Ontology.vue、Icon.vue、TopBar.vue。顺序为 chat、projects、devices、ops。新建 ProjectPanel.vue，根据名称检索，选中后传递 id。
- [x] 在 src/ontology/ProjectDetail.vue 组合分期指标、ProjectScene.vue 和 ProjectAnalysis.vue。建筑原画放在 src/ontology/scenes 下，微电网使用可交互的组网图。设置选中节点，下钻到该节点数据，提供快捷提问。
- [x] 检查窄屏与桌面布局、顶部与目录搜索、三个场景及分期切换。

## 会话集成与验收

- [x] 复用 Chat.vue 和 Composer.vue，通过项目参数匹配 projectAnswer。按 id 保存会话，在右侧显示并支持关闭。既有设备和运维维持原有行为。
- [x] 以医院提问、南岸切换和雅下组网作为浏览器验收路径，核对草稿还原和问答数值。
- [x] 在仓库根执行 npm run build 和 node --test frontend-vue/tests/*.mjs，核对页面截图和 git diff --check，提交本地分支。
