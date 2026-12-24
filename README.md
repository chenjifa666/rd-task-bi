# 产研任务 BI

将 WPS 多维表格《产研任务跟进表》升级为**团队协同与 AI 联动全栈任务工作台**：  
本地 MySQL 8 毫秒级筛选统计、多用户账号与 WPS 处理人绑定、写回前 `dry-run` 预览 `diff`、支持 `/mcp` 让 AI 助手直接创建并归属个人 WPS 任务。

---

## 核心功能

| 模块 | 当前能力 |
|---|---|
| **BI 工作台（Web）** | 左侧按公司 / 处理人快速聚焦，顶部统计摘要实时联动；独立筛选区 + 表头状态漏斗多选、计划 UAT 多选、仅看逾期高亮、标准 12 列 / 全量 13 列切换 |
| **双向协同写回** | 新建、编辑、挂起均写回 WPS 多维表格；支持写入前 `dry-run` 预览 `diff`、乐观锁 `rev` 防覆盖、字段级操作审计（`task_changes`）与附件本地缓存 |
| **多用户与身份绑定** | 独立登录页（JWT + `httpOnly` Cookie），管理员（`ADMIN`）与普通成员（`DEV`）两级权限；个人中心绑定 `WPS 处理人` 与 `默认岗位`，同步时自动采集 `people.wps_user_id`，新建任务自动按真实 WPS Contact 归属本人 |
| **MCP + Skill 联动** | 基于个人 `API Key`（`api_keys` 表仅存 SHA-256 哈希）提供 `POST /mcp`（Streamable HTTP JSON-RPC 2.0），支持 AI 查重、预览后创建或更新本人 WPS 任务 |
| **多工作表只读视图** | 左侧可折叠子菜单只读展示外部 WPS 多工作表：使用独立 WPS 凭证同步落库至 MySQL（`ext_sheet_sync_runs` + `ext_sheet_menus` + 独立工作表行表），界面读取本地库毫秒响应，支持合并单元格、列宽自适应与页内查找 |

---

## 技术栈与仓库结构

```text
rd-task-bi/
├─ apps/
│  ├─ web/        # Vue 3.5 + TypeScript + Vite 8 + Element Plus（默认 :5180，代理 /api 与 /mcp → :8789）
│  ├─ api/        # NestJS 11 + Fastify 5 + Prisma 6 + MySQL 8（默认 :8789，Swagger: /docs，MCP: /mcp）
│  └─ bridge/     # 早期无库直连 WPS 本地桥（Fastify 5 + tsx，默认 :8788，保留作兼容对照）
├─ packages/
│  └─ shared/     # 共享字段映射、日期/姓名工具与 Zod 校验 Schema
└─ docs/          # 技术评估、UI 规范、数据库字典、团队 Skill 与每日待办
```

---

## 本地开发快速启动

### 1. 环境前置
* **Node.js** `>= 20.12`、**pnpm** `11.x`
* **MySQL 8.0**（本地或远程建好空库，如 `immp_bi`）
* **WPS CLI（`kdocs-cli`）**：已在运行后端的机器上执行过 `kdocs-cli auth login` 完成授权（Windows 默认 `~/.local/bin/kdocs-cli.exe`，Linux 可配 `KDOCS_CLI`）

### 2. 安装依赖与配置环境变量

```bash
pnpm install
cp .env.example .env.local
```

编辑根目录 `.env.local`（已被 `.gitignore` 忽略），至少确认以下配置：

```dotenv
DATABASE_URL="mysql://root:你的密码@127.0.0.1:3306/immp_bi"
KDOCS_FILE_ID="你的 WPS 多维表格 file_id"
AUTH_REQUIRED=true
JWT_SECRET="请替换为随机强密钥"
SYNC_ENABLED=false
```

### 3. 构建共享包、迁移数据库并初始化管理员

```bash
pnpm run build:shared
pnpm -C apps/api exec prisma migrate deploy
pnpm -C apps/api prisma:generate
```

初始化系统管理员账号（源码不硬编码密码，需通过环境变量传入）：

* **Windows PowerShell**：
  ```powershell
  $env:SEED_ADMIN_PASSWORD="你的初始密码"; pnpm -C apps/api db:seed-admin
  ```
* **Linux / macOS**：
  ```bash
  SEED_ADMIN_PASSWORD='你的初始密码' pnpm -C apps/api db:seed-admin
  ```

### 4. 启动前后端

分别在两个终端运行：

```bash
# 终端 1：启动正式后端（:8789）
pnpm run dev:api

# 终端 2：启动前端（:5180，已默认代理 /api 与 /mcp 到 127.0.0.1:8789）
pnpm run dev:web
```

* 浏览器访问：<http://127.0.0.1:5180>
* 接口文档（Swagger）：<http://127.0.0.1:8789/docs>
* 登录后如数据库尚无任务，点击顶栏 **「同步 WPS」** 即可全量拉取任务、附件元数据与成员 `wps_user_id`。

### 其他常用命令

```bash
pnpm run build        # 依次构建 shared、web、api
pnpm run build:api    # 构建 shared 与 api
pnpm run start:api    # 生产启动后端（node apps/api/dist/main.js）
pnpm test             # 运行后端 vitest 单元测试
pnpm dev              # 启动旧版无库桥（:8788）+ 前端（:5180）
```

---

## MCP 接入与团队 Skill 使用

1. **绑定个人身份并生成 Key**：
   * 登录 BI 工作台 → 点击右上角头像进入 **「个人信息」**；
   * 选择你的 **WPS 处理人** 与 **新建任务默认岗位** 并保存（确认已匹配 `WPS ID`）；
   * 在下方 **「我的 MCP 接入凭证」** 输入备注名称并点击 **「生成我的 MCP Key」**，复制页面生成的配置 JSON（明文仅展示一次）。
2. **配置到 AI 编辑器（Cursor / Claude Code / Antigravity）**：

```json
{
  "mcpServers": {
    "rd-task-bi": {
      "url": "http://你的服务器地址/mcp",
      "headers": {
        "Authorization": "Bearer immp_k_你的个人Key"
      }
    }
  }
}
```

3. **配合团队 Skill**：
   * 团队规范见 [docs/skills/rd-task-wps/SKILL.md](docs/skills/rd-task-wps/SKILL.md)；
   * 当前 `/mcp` 提供 5 个工具：`get_meta`、`search_tasks`、`get_task`、`create_task`、`update_task`（写操作默认 `confirm=false` 返回查重与 `diff` 预览，用户确认后传 `confirm=true` 才写入 WPS）。

---

## 核心环境变量说明

完整示例见 [.env.example](.env.example)：

| 变量 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `DATABASE_URL` | 是 | — | MySQL 8 连接串 |
| `KDOCS_FILE_ID` | 是 | — | WPS 多维表格 `file_id` |
| `KDOCS_SHEET` | 否 | `5` | 主任务表 `sheet_id` |
| `KDOCS_CLI` | 否 | 自动探测 | `kdocs-cli` 可执行文件路径 |
| `PORT` | 否 | `8789` | 后端监听端口 |
| `HOST` | 否 | `0.0.0.0` | 后端监听地址（配合 Nginx 建议设为 `127.0.0.1`） |
| `AUTH_REQUIRED` | 建议 `true` | `false` | 是否开启登录鉴权（生产环境务必设为 `true`；`/mcp` 始终强制校验有效 Key） |
| `JWT_SECRET` | 生产必填 | 开发默认值 | JWT 签名密钥 |
| `SYNC_ENABLED` | 否 | `false` | 是否开启定时同步（默认 `SYNC_CRON="0 */30 9-20 * * 1-5"`，工作日 09:00~20:30 每 30 分钟） |
| `DATA_DIR` | 否 | `./data` | 附件缓存等本地数据目录 |
| `EXT_SHEET_URL` | 否 | 空 | 扩展多工作表的 WPS 在线表格地址（只读，选填） |
| `EXT_SHEET_TITLE` | 否 | `多工作表只读视图` | 左侧菜单与页面展示标题 |
| `EXT_SHEET_SUBTITLE` | 否 | 自动文案 | 页面副标题说明 |
| `EXT_SHEET_KDOCS_TOKEN` | 否 | 空 | 扩展表专用 WPS Token（通过 `KINGSOFT_DOCS_TOKEN` 隔离传入，不冲突主任务表） |
| `EXT_SHEET_KDOCS_HOME` | 否 | 空 | 扩展表专用密钥链/HOME 目录（Linux 多账号隔离用） |
| `EXT_SHEET_KDOCS_CLI` | 否 | 回落 `KDOCS_CLI` | 扩展表专用 `kdocs-cli` 可执行路径（可选） |
| `API_URL` | 否 | `http://127.0.0.1:8789` | Vite 开发代理目标地址（可配在根 `.env.local`） |

---

## 相关文档

* **UI 规范**：[docs/specs/01-UI视觉与交互规范.md](docs/specs/01-UI视觉与交互规范.md)
* **数据库表结构索引**：[docs/db/index.md](docs/db/index.md)（分域：`01-ods-sync-tables.md`、`02-dwd-task-tables.md`、`03-auth-user-tables.md`、`04-ext-sheet-tables.md`）
* **团队 MCP Skill**：[docs/skills/rd-task-wps/SKILL.md](docs/skills/rd-task-wps/SKILL.md)
* **待办与交接记录**：[docs/todo/](docs/todo/)
* **立项与评估资料**：[docs/00-环境可行性核对.md](docs/00-环境可行性核对.md)、[docs/01-技术方案-Vue3-TS全栈.md](docs/01-技术方案-Vue3-TS全栈.md)、[docs/02-方案-无库直连WPS.md](docs/02-方案-无库直连WPS.md)、[docs/03-WPS填报约定.md](docs/03-WPS填报约定.md)、[docs/04-后端数据库化可行性评估.md](docs/04-后端数据库化可行性评估.md)

---

## 数据与安全约定

* `.env`、`.env.*`（`.env.example` 除外）、`data/*` 与构建产物 `dist/` 均已在 `.gitignore` 中排除，绝不提交敏感凭据或真实业务快照。
* 仓库内不写死私有 npm registry，内网镜像源请配置在用户级 `~/.npmrc`。
