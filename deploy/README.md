# 能源业务演示服务器

部署脚本从本项目 GitHub 仓库取回 main，只接受已核对的完整提交号。使用同一 Docker 网络中的 HTTPS 网关提供 `/energy/`。Java 容器不发布宿主端口，两个版本共用独立的 SQLite 库。请只在可信网关和服务所在的网络使用。

## 首次准备

1. Linux 主机准备 Git、Bash、Docker Compose v2、flock、curl 及镜像 `node:22-alpine`、`maven:3.9.9-eclipse-temurin-17`、`eclipse-temurin:17-jre-jammy`。用部署用户创建权限 700 的 `/opt/energy-prototype`。目录也可用 ROOT 指定。
2. 如需启用「对话模式」，在服务器 `$ROOT/secrets/ontology.properties` 中设置 `ontology.base`、`ontology.username`、`ontology.password`，文件权限 600。仅使用演示账号，地址填可信 HTTPS 根地址或同机受控 Docker 服务地址。未配置时工作台和独立本体演示仍可用。对话会将问题交给配置的本体平台。后端仅转发平台状态、设备诊断与知识问答。本地开发可使用同格式的 `.run/ontology.properties`。如使用自签名证书，先通过可信渠道核对，再把对应证书导入本地 `.run/ontology-trust.jks`。启动脚本只为当前 Java 进程使用这个信任库。
3. 网关准备真实站点的 HTTPS 证书和精确的 server_name。通过 htpasswd 交互生成独立演示密码文件，放在网关的 `/tls/energy.htpasswd`，确保仅网关用户可读。应用内登录、角色选择均为界面演示。所有获准访问的人都能修改和重置共享演示数据。
4. 参考 [http 配置](nginx-http.conf) 和 [站点路由](nginx-location.conf) 配置 Nginx。需在 http 段设 Docker DNS 解析器 `resolver 127.0.0.11 valid=5s ipv6=off;`，并定义 source 和 writes 限速区。路由只匹配 `/energy/`，保留同站点其他业务。先备份，执行 nginx -t 通过后再平滑加载。

## 发布与回退

在服务器端使用已审阅的脚本，传入本次发布的 GitHub main 提交号。将下方两个参数替换为实际值。

```sh
export EDGE_NETWORK='<网关的 Docker 网络名>'
./deploy/publish.sh '<40 位提交号>'
```

脚本在临时目录构建并执行 Java 测试。版本目录只包含运行文件，SQLite 保存在 `$ROOT/data/demo.sqlite`。新容器健康检查失败时尝试重启前一版。手动回退时在服务器设置 ROOT、EDGE_NETWORK、APP_UID、APP_GID、REVISION 和 RELEASE（指向留存版本）后运行 `docker compose -f "$RELEASE/compose.yaml" up -d --wait`，核对后更新 current 链接。升级数据库前先做 SQLite 一致性备份，代码回退不会回退数据。

## 外网验证

无凭据请求首页和接口应返回 401。将演示地址（包含 `/energy/`）、独立网关账号和口令放入 BASE_URL、DEMO_USER、DEMO_PASSWORD 环境变量，在有 Chrome 和 npm 依赖的开发机运行 `node tests/deployed.mjs`。私有证书可通过可信渠道核对后用 DEMO_TLS_SPKI 指定公钥摘要。脚本检查双版本、业务列表、全景、本体入口及对话连接。页面访问会记审计日志。

## Vue 本体平台集成

`#/ontology` 的设置中提供「问答模式」。默认启用集成问答，手动选择的模式保存在当前浏览器。集成模式从平台获取智能体、会话和知识库资料。知识库看板叠加示例文件和历史统计，示例文件保留在前端。模型列表统一为 `deepseek-flash`，通过 @ 单独选择业务智能体。项目、设备、运维、工作台的指标仍来自原型，提问时附带关联的演示数据。平台错误会直接显示。

在本体平台完成数据库迁移并为后端设置随机的 `ENERGY_OPEN_API_KEY`。在上述私有配置中设置 `ontology.base` 为本体平台服务根地址，将 `ontology.open-api-key` 设为同一服务密钥，重新启动应用。密钥只由后端使用。旧版的登录配置仅供原有诊断和问答代理使用。

网关按本目录配置转发，保留 Basic 访问控制，仅透传 EnergyOpenClient 身份 Cookie，禁用响应缓冲。后端根据浏览器身份访问同一客户端的历史和文件。清除该 Cookie 后无法恢复旧身份。多人共用同一浏览器配置时会共享历史，正式上线前应绑定个人账号。不要将服务容器直接暴露在公网。

知识库支持按空间检索、引用资料摘要、下载可见原件、上传和删除自己的暂存文件。单个文件上限 5 MiB，暂存文件不会自动进入公共检索。在对话中添加的本地文本只会把前 1200 字随问题发送给智能体。

开发环境可在启动 Vite 后运行 `node frontend-vue/tests/open-integration.mjs`。此测试拦截同源 API 来验证模式隔离、流式回答、历史续聊、知识库操作和连接失败。
