# 04 · 完整系统技术方案（Vue3 + TS 全栈）

> ⚠️ **本文有 3 处选型已被 [00-环境可行性核对](<00-环境可行性核对.md>) 修订**（2026-12-02 实测后）：
> ① 数据库 **PostgreSQL → MySQL 8.0**（本机无 Docker/WSL，PG 未安装，MySQL 已在运行）
> ② **暂不上 Redis / BullMQ**（Windows 无原生 Redis；同步并发=1，用 MySQL `GET_LOCK` + 定时器即可）
> ③ 部署 **Docker Compose → systemd 优先**（本机与未知服务器都不保证有 Docker）
> 2026-12-17 复评再次确认 ①：**不切回 PostgreSQL**，原 PG 论证逐条复核见 [04 §7.1.9](<04-后端数据库化可行性评估.md>)；本文以下涉及 PG 的表格、SQL 与部署片段均为历史方案，实施以 04 §7.1 为准。
> 其余内容（架构分层、数据模型、API、同步子系统、AI 层、权限、迁移、工期）**仍然有效**。
>
> 目标：把现在这个 Python + 原生 JS 的单机 MVP，做成**团队可用的正式系统**。
> 前提：数据源是 WPS 多维表格（已接通，924 条 × 50 字段），不接禅道。
> 日期：2026-12-02 ｜ 状态：方案待确认，确认后即可搭骨架

---

## 0 结论摘要

| 层 | 选型 | 一句话理由 |
|---|---|---|
| 前端 | **Vue 3.5 + TypeScript + Vite 6 + Pinia + Element Plus** | 你们前端栈一致；Element Plus 表格/表单生态最全，中文文档完善 |
| 服务端状态 | **TanStack Query (Vue)** | 缓存/失效/重试不用手写，列表筛选不闪烁 |
| 后端 | **NestJS 11 + Fastify 适配器 + TypeScript** | 模块化 + 守卫（RBAC）+ 队列 + Swagger 开箱；比裸 Express 更适合"完整系统" |
| 校验/共享类型 | **zod + nestjs-zod**（monorepo 共享包） | 前后端同一份 schema，接口契约不会漂 |
| ORM | **Prisma 6** | 类型安全 + 迁移脚本 + Json 字段支持，改表可追溯 |
| 数据库 | **MySQL 8.0**（原方案 PostgreSQL 16） | 2026-12-17 复评确认：已装、够用、中文全文内置 ngram、Prisma 零改造；原 PG 论证见 04 §7.1.9 |
| 缓存/队列 | **Redis 7 + BullMQ 5** | 同步任务要退避重试（kdocs 有 429 熔断），队列是刚需 |
| WPS 集成 | **kdocs-cli 适配器 → 后续可换官方 OpenAPI** | 现在 CLI 已授权可用；封一层 adapter，换实现不碰业务 |
| AI 层 | **MCP（TS SDK）+ 内置助手，共用一套工具函数** | 同一份护栏，网页和外部 Agent 走同一入口 |
| 部署 | **systemd 优先（nginx + api + worker + MySQL 8）** | 原 Docker Compose + PG 方案按 00 号环境核对修订；备份 = mysqldump |
| 单仓结构 | **pnpm workspace + Turborepo** | 前后端共享 `packages/shared`，类型即契约 |

**规模预估**：单人 **26 人日 / 5~6 周**；两人并行 **3 周**。

---

## 1 范围与角色

### 1.1 谁用、干什么

| 角色 | 核心诉求 | 关键功能 |
|---|---|---|
| 产品/PM | 看清全部、催得动 | 全量台账、按人/公司/版本视图、逾期预警、写回 WPS |
| 开发 | 只看自己的、快速改状态 | 我的任务、状态流转、备注 |
| 测试 | 验证队列 | 待验证列表、测试结果回填 |
| 管理层 | 吞吐与风险 | 仪表盘、周报、版本燃尽 |
| AI（MCP 客户端） | 一句话办事 | 建/改/关/查，带预览与审计 |
| 外部系统 | 同步 | Webhook / 定时抓取 / API Key |

### 1.2 明确不做（这一期）

- 不做工时填报（WPS 里只有"工作量"，不是工时）
- 不做代码仓库集成
- 不做 OA/审批流（挂起/关闭用状态表达）
- 不做移动 App（响应式 Web 够用）

---

## 2 总体架构

```
                    ┌───────────────────────────────┐
   浏览器 ──────────►│  nginx  (静态 + /api 反代同源)  │
   (Vue3 SPA)       └───────────┬───────────────────┘
                                │
                     ┌──────────▼──────────┐
                     │  NestJS API (Fastify)│  ← JWT / RBAC / 行级公司过滤
                     └──┬────────┬─────────┘
                        │        │
              ┌─────────▼──┐  ┌──▼─────────────┐
              │   MySQL 8   │  │ Redis + BullMQ  │
              └────────────┘  └──┬─────────────┘
                                 │
                     ┌───────────▼────────────┐
                     │  Sync Worker (NestJS)  │  ← 每 10 分钟 / 手动触发
                     └───────────┬────────────┘
                                 │ spawn
                     ┌───────────▼────────────┐
                     │ kdocs-cli 适配器        │──► WPS 多维表格（924 条）
                     └────────────────────────┘

                     ┌────────────────────────┐
   Claude/Codex ────►│ MCP Server（同一套工具） │──► 复用 API 内部服务层
                     └────────────────────────┘
```

**关键点**：业务规则只在 `apps/api/src/modules/tasks` 一处实现；HTTP、MCP、Worker 三处都调它。
这和现在 Python 版把规则收在 `store.py` 是同一个思路，只是换成分层更清晰的 TS。

---

## 3 技术选型明细

### 3.1 前端

| 需求 | 选型 | 版本 | 为什么不是别的 |
|---|---|---|---|
| 框架 | Vue 3 | 3.5.x | 你指定；组合式 API + `<script setup>` |
| 语言 | TypeScript | 5.6+ | 严格模式 `strict: true`，禁止 `any` 泛滥 |
| 构建 | Vite | 6.x | 冷启动秒级；比 Webpack 快一个量级 |
| 路由 | Vue Router | 4.x | 筛选条件放 query，链接可分享 |
| 状态 | Pinia | 2.x | 只放会话/字典/筛选，不放服务端数据 |
| 服务端状态 | @tanstack/vue-query | 5.x | 缓存、失效、分页保活，避免手写 loading |
| UI 库 | **Element Plus** | 2.9.x | 企业后台组件最全；`el-table` 够用；备选 Naive UI（更快但生态小） |
| 大表格 | vxe-table（可选） | 4.x | 超过 500 行/页或要 Excel 式编辑时再上 |
| 图表 | ECharts | 5.5.x | 版本燃尽、按人吞吐、公司分布 |
| 日期 | dayjs | 1.11 | 体积小，中文 locale |
| 工具 | VueUse | 12.x | useDebounce / useLocalStorage 等省代码 |
| 样式 | UnoCSS（或 SCSS + BEM） | — | 原子类 + 少量组件样式，避免写一堆 CSS |
| 图标 | @element-plus/icons-vue | — | 与 UI 库同源 |
| 测试 | Vitest + Playwright | — | 组件单测 + 关键流程 E2E |

**为什么不用 Nuxt**：这是内部后台，不需要 SSR/SEO；SPA + 独立 API 部署更简单，也更适合内网。

### 3.2 后端

| 需求 | 选型 | 为什么 |
|---|---|---|
| 框架 | **NestJS 11**（`FastifyAdapter`） | 模块化、DI、守卫/拦截器齐全；Swagger 自动生成；比 Express 裸写更容易长期维护 |
| 运行时 | Node 20 LTS（或 22） | LTS 稳定；BullMQ/Prisma 支持最好 |
| 语言 | TypeScript 5.6（`strict`） | 与前端共享类型 |
| ORM | **Prisma 6** | 迁移文件可 review；类型由 schema 生成；`Json` 字段映射 JSONB |
| 校验 | **zod** + `nestjs-zod` | 一份 schema 同时用于请求校验、Swagger、前端表单 |
| 鉴权 | `@nestjs/jwt` + 自研 Guard | 访问令牌 15 分钟 + 刷新令牌 30 天（httpOnly Cookie） |
| 权限 | 自研 RBAC + 行级过滤器 | 见 §9；不引 CASL，规则简单，自己写更透明 |
| 队列 | **BullMQ** | 可重复任务、退避重试、失败归档 —— kdocs 限频必须要 |
| 日志 | **pino**（`nestjs-pino`） | JSON 结构化，便于检索；带 traceId |
| 文档 | `@nestjs/swagger` | `/docs` 直接可调试 |
| 测试 | Vitest + Supertest | 服务层单测 + 接口集成测试 |

**为什么不用 Fastify 裸写 / Express**：这个系统会有 10+ 模块、RBAC、队列、定时任务。裸框架会把"目录约定 + 依赖注入 + 守卫"这些重复实现一遍，NestJS 已经帮你做了。

### 3.3 数据库：原方案 PostgreSQL 论证（已修订，以 04 §7.1 为准）

> ⚠️ 原文选 PG，2026-12-02 已被 00 号环境核对修订为 MySQL 8，2026-12-17 复评再次确认不切回。下表保留为历史论证，不再作为选型依据；逐条复核见 [04 §7.1.9](<04-后端数据库化可行性评估.md>)。

| 维度 | PostgreSQL 16 | MySQL 8 | SQLite |
|---|---|---|---|
| 并发写 | 强（MVCC） | 强 | 单写者，多进程会锁（你现在踩过） |
| JSONB | ✅ 原生 + 可索引 | JSON（较弱） | JSON1（够用） |
| 模糊搜索 | `pg_trgm` GIN，百万行 LIKE 也快 | 全表扫或全文索引配置麻烦 | 慢 |
| 行级权限 | 可做 RLS（可选） | 无 | 无 |
| 迁移/生态 | Prisma 一等公民 | 也行 | 只适合开发/单机 |
| 运维 | Docker 一行 | 也行 | 无需运维 |

**原方案结论（历史）**：用 Postgres。本地开发也用 Docker 里的 Postgres（
`docker compose up db`），**不要**开发用 SQLite、生产用 Postgres —— 类型和 SQL 方言差异会让你在联调时踩坑。

**现行结论**：开发、生产都用 MySQL 8（不切 PG，也不用 SQLite），同样避免方言漂移，且本机 MySQL 已运行、Prisma schema 无需改类型映射。逐条复核见 04 §7.1.9。

保留 SQLite 的唯一场景：离线演示 / 单机只读镜像（当前 Python MVP 就是这个定位）。

### 3.4 缓存与队列

Redis 不是"为了架构好看"，是三个具体需求：

1. **同步任务重试**：kdocs 返回 `429001/429002` 时必须退避；BullMQ 的 backoff + 失败队列直接解决。
2. **会话/限流**：刷新令牌、接口限流计数。
3. **列表缓存**（可选）：`/stats/overview` 缓存 30 秒，避免首页每次都聚合。

### 3.5 WPS 集成层（最需要小心的一块）

现状：kdocs **没有**对外的"HTTP API Key"式直连，我们现在是通过官方 CLI 二进制（`kdocs-cli`）读写的。
这带来三个工程约束，必须在设计里处理：

| 约束 | 影响 | 对策 |
|---|---|---|
| CLI 是子进程，单次调用 1~2s | 不能放在请求链路里 | 同步只走 Worker；接口读本地库 |
| 全量 924 条要 5 次分页、6~8s | 频繁同步会浪费 | 10 分钟一次 + 手动触发；后续用增量 |
| 授权存在**操作系统密钥链**（Windows 凭据管理器） | 部署到 Linux 服务器要重新授权 | 见下方三种方案 |
| 无公网回调（webhook 要公网 URL） | 拿不到实时变更 | 轮询；后续可开内网穿透 |

**部署到服务器的三种方案（需要你选）**：

| 方案 | 做法 | 优点 | 缺点 |
|---|---|---|---|
| A. 同步 Worker 跑在 Windows 机器 | 一台常开的 Windows/你的电脑跑 worker，写同一个 Postgres | 复用现有登录态，零改造 | 依赖那台机器开机 |
| B. Linux 上重装 kdocs-cli 并授权 | `kdocs-cli auth set-token` 导入 token（或扫码一次） | 全栈容器化 | 密钥链在容器里要额外处理（secret service 或挂载） |
| C. 申请 WPS 开放平台应用凭据 | 用 `app_id/app_secret` 走 OAuth | 最正规，长期最稳 | 要走申请流程，时间不可控 |

**建议**：先 A 跑起来，同时启动 C 的申请。适配器接口设计成两种实现可切换：

```ts
// packages/kdocs-adapter/src/index.ts
export interface KdocsAdapter {
  listRecords(sheetId: number, opts: { pageSize: number; offset?: string }): Promise<RecordsPage>;
  createRecord(sheetId: number, fields: Record<string, unknown>): Promise<{ id: string }>;
  updateRecord(sheetId: number, recordId: string, fields: Record<string, unknown>): Promise<void>;
  getSchema(sheetId: number): Promise<SheetSchema>;
}
// CliAdapter（现在） / OpenApiAdapter（将来）——业务层只认接口
```

---

## 4 仓库结构（monorepo）

```
immp/
├─ apps/
│  ├─ web/                  # Vue3 + Vite
│  │  ├─ src/
│  │  │  ├─ api/            # 由 openapi 生成的类型化 client
│  │  │  ├─ components/     # TaskTable / TaskDrawer / StatusTag / SyncBanner
│  │  │  ├─ views/          # TaskList / Board / Gantt / People / Sync / Admin
│  │  │  ├─ stores/         # session / meta / filters
│  │  │  └─ router/
│  └─ api/                  # NestJS
│     ├─ src/
│     │  ├─ modules/
│     │  │  ├─ auth/  users/  tasks/  sync/  stats/  ai/  audit/
│     │  ├─ common/         # guards / filters / interceptors / prisma
│     │  └─ main.ts
│     └─ prisma/schema.prisma
├─ apps/worker/             # BullMQ 消费者（也可并入 api）
├─ packages/
│  ├─ shared/               # zod schema + 枚举 + 状态机（前后端共用）
│  ├─ kdocs-adapter/        # CLI / OpenAPI 两种实现
│  └─ mcp/                  # MCP server（复用 shared + 调 api）
├─ docker/
│  ├─ docker-compose.yml
│  └─ nginx.conf
└─ package.json             # pnpm workspaces + turbo
```

**为什么共享包这么重要**：现在 Python 版里"状态机/字段白名单"只在一处；换成 TS 全栈后，前端下拉框、后端校验、MCP 工具描述如果各写一份，三个月后必然不一致。放进 `packages/shared`，三处引用同一份。

---

## 5 数据模型

### 5.1 ER 概览

```
users ──< user_roles >── roles ──< role_permissions >── permissions
  │
  └──< user_companies >── companies ──< modules ──< tasks
                                                      │
   releases ──────────────────────────────────────────┤
                                                      ├──< attachments
                                                      ├──< task_history
                                                      └──< sync_conflicts

sync_runs（每次同步一条）     api_keys（MCP/脚本用）
```

### 5.2 核心表（Prisma 片段）

```prisma
model Task {
  id            Int      @id @default(autoincrement())
  wpsRecordId   String?  @unique @map("wps_record_id")
  source        TaskSource @default(WPS)      // WPS | LOCAL
  companyId     Int?     @map("company_id")
  moduleId      Int?     @map("module_id")

  feature       String
  description   String   @default("")
  sourceText    String   @default("") @map("source_text")
  platform      String   @default("")
  status        String                        // 12 个真实状态
  type          String   @default("迭代")
  priority      String   @default("P2")

  ownerProductId  Int?   @map("owner_product_id")
  ownerBackendId  Int?   @map("owner_backend_id")
  ownerFrontendId Int?   @map("owner_frontend_id")
  ownerTestId     Int?   @map("owner_test_id")

  openedAt      DateTime? @map("opened_at")
  uatPlan       DateTime? @map("uat_plan")
  releaseActual DateTime? @map("release_actual")
  releaseKind   String   @default("")          // 常规发布 / 紧急发布

  workload      String   @default("")
  progressText  String   @default("")
  testResult    String   @default("")

  raw           Json?                          // 原始 50 字段全量，兜底
  rev           Int      @default(1)
  syncState     SyncState @default(SYNCED)     // SYNCED | LOCAL_DIRTY | CONFLICT | GONE
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  deletedAt     DateTime?

  histories     TaskHistory[]
  @@index([companyId, status])
  @@index([ownerProductId, status])
  @@index([status, uatPlan])
}
```

**设计要点**

1. **`raw Json` 必须留**：WPS 有 50 个字段，我们只归一化 20 个。剩下 30 个（各角色进度、开始结束时间、用例/BUG 链接）全部进 JSONB，详情页可以展开看全，不用为每个字段改表。
2. **`wpsRecordId` 是同步主键**，`(companyId, openedAt, feature)` 只在"没同步过"的本地草稿里用于去重。
3. **`syncState`** 是解决"本地改 vs 远端改"的核心状态位（见 §7.3）。
4. **`deletedAt` 软删除**，同步发现源内消失时置位，永不物理删（可追溯）。

### 5.3 索引与搜索

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_task_feature_trgm ON tasks USING gin (feature gin_trgm_ops);
CREATE INDEX idx_task_desc_trgm    ON tasks USING gin (description gin_trgm_ops);
```

924 条用不到，但你要长到 5 万条时，`LIKE '%关键词%'` 没这个索引会从 6ms 变成 800ms。

> ⚠️ 上述 `pg_trgm` 索引是原 PG 方案写法。MySQL 8 下用 `FULLTEXT(feature, description) WITH PARSER ngram`（默认 2 字符分词，中文 2 字词也能索引）；当前 1,080 行先用 `LIKE`。见 04 §7.1.3 / §7.1.7。

---

## 6 API 设计

### 6.1 约定

- 前缀 `/api/v1`，JSON，`snake_case` 出参（或 camelCase —— **定一个，别混**；建议 camelCase，与 TS 一致）
- 统一错误体：`{ code, message, details?, traceId }`
- 列表统一：`{ items, total, page, size, hasNext }`
- 写操作默认 **dry-run**：`?dryRun=true` 或缺省返回 `{ diff }`，带 `?confirm=true` 才落库
- 每个响应头带 `x-trace-id`，日志可对

### 6.2 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/meta` | 公司/模块/用户/状态/类型/优先级字典（带缓存） |
| GET | `/tasks` | 筛选 + 分页 + 排序；参数 `company,status,owner,module,q,overdue,page,size,sort,order` |
| GET | `/tasks/:id` | 详情（含 raw、历史、冲突） |
| POST | `/tasks` | 新建：`writeThrough=true` 时先写 WPS 再落库 |
| PATCH | `/tasks/:id` | 修改（默认 dry-run 返回 diff） |
| POST | `/tasks/:id/close` | 关闭（→ 已挂起，带 reason） |
| POST | `/tasks/:id/reopen` | 重开 |
| GET | `/stats/overview` | 首页 KPI |
| GET | `/stats/people` | 按人（逾期/在研/交付率） |
| GET | `/stats/company` | 按公司 |
| GET | `/stats/release` | 按版本（UAT/正式发版） |
| POST | `/sync/run` | 手动触发同步（返回 jobId） |
| GET | `/sync/runs` | 同步历史（含耗时、条数、错误） |
| GET | `/sync/conflicts` | 待处理冲突 |
| POST | `/sync/conflicts/:id/resolve` | 解决冲突（keepLocal / keepRemote） |
| POST | `/ai/plan` | 自然语言 → 计划（不落库） |
| POST | `/ai/execute` | 执行计划（需 confirm） |
| GET | `/audit` | 审计流水（可按 taskId/actor/时间筛） |
| POST | `/auth/login` `/auth/refresh` `/auth/logout` | 会话 |
| GET/POST | `/admin/users` `/admin/roles` | 管理 |

OpenAPI 由 Nest 自动生成，前端用 `openapi-typescript` 生成 client —— **前端不手写接口类型**。

---

## 7 同步子系统（决定成败）

### 7.1 任务流

```
cron(每10分钟) / 手动
   └─► BullMQ repeatable job "sync:wps"
         └─► KdocsAdapter.listRecords(分页循环)
               └─► 逐条 upsert + 差异计算
                     ├─ 新记录 → insert
                     ├─ 有变化 → update + 写 task_history(actor=system:sync)
                     ├─ 无变化 → skip
                     └─ 源内消失 → deletedAt + syncState=GONE
         └─► 写 sync_runs（耗时/条数/错误）
```

并发度固定 **1**（WPS 限频），失败退避 `30s → 2m → 10m`，连续 3 次失败发告警。

### 7.2 为什么是全量拉而不是增量

- 表格 924 条，5 次分页 6 秒，成本可接受
- WPS 侧没有可靠的"最后修改时间 > X"过滤（`list-records` 支持 filter，但字段是 Date 类型，无法按 mtime）
- 全量拉 + 本地 diff 最不容易漏

**扩容阈值**：超过 8000 条（约 40 页、1 分钟）再改成"按 `记录日期` 分片拉取"。

### 7.3 冲突策略（写回上线后的关键）

| 情况 | 处理 |
|---|---|
| 只有远端变 | 直接覆盖本地（正常同步） |
| 只有本地变（`LOCAL_DIRTY`，AI 或界面刚改） | 先写 WPS，成功后再同步；失败保持 dirty 并重试 |
| 两边都变 | **不自动合并**。进 `sync_conflicts`，界面黄色标记，人工选 keepLocal / keepRemote |
| 本地写 WPS 成功但本地二次同步失败 | 以 WPS 为准（它就是主库），本地以 `wpsRecordId` 重拉覆盖 |

**原则：不做自动字段级合并**。自动合并看起来聪明，出问题时最难解释。宁可让人点一下。

### 7.4 写回（AI 建/改/关落地）

```
POST /tasks {writeThrough:true}
  → 校验（zod + 状态机）
  → 生成 plan（含字段映射：Contact→用户ID、Date→时间戳、SingleSelect→选项值）
  → 调 adapter.createRecord
  → 拿到 wpsRecordId → 本地 insert（syncState=SYNCED）
  → 返回 { task, wpsRecordId }
```

字段类型映射表必须建一份（现在 Python 版还没做，这是 W2 的重点）：

| 我们的字段 | WPS 字段类型 | 写入值形态 |
|---|---|---|
| 公司 | MultipleSelect | `["示例公司A"]`（选项值，不是 ID） |
| 状态/类型/优先级/模块/发版 | SingleSelect | 选项字符串 |
| 产品/后端/前端/测试负责人 | Contact | `[{ id: "用户ID", name: "姓名", type: "user" }]` |
| 记录日期/计划UAT/正式发版 | Date | 毫秒时间戳 |
| 附件 | Attachment | 需先上传换 token（本期先不做） |

---

## 8 AI 层

### 8.1 一套工具，三个入口

```
packages/shared/tools.ts   ← 定义 name / zod schema / 描述
        │
        ├─ apps/api  /ai/execute   （网页内置助手）
        ├─ packages/mcp          （Claude / Codex / DSH）
        └─ apps/api  /tools/:name  （脚本、企微机器人）
```

工具清单（在现有 6 个基础上加 2 个）：

| 工具 | 写？ | 说明 |
|---|---|---|
| `search_tasks` | 否 | 关键词/公司/状态/人/逾期，返回精简 |
| `get_task` | 否 | 单条全量（含 raw） |
| `create_task` | 是 | 默认 dry-run，`confirm` 后写 WPS |
| `update_task` | 是 | 同上，返回 diff |
| `close_task` | 是 | 批量 ≤50，需 reason |
| `stats` | 否 | overview / people / company |
| `sync_now` | 是 | 触发同步（限流 1 次/分钟） |
| `resolve_conflict` | 是 | 需要人工确认后调用 |

### 8.2 护栏（沿用并加强）

| 护栏 | 实现位置 |
|---|---|
| dry-run 默认 | tools 层统一 wrap |
| 幂等键 | `task_history.idem_key` UNIQUE |
| 审计 | `task_history` + `ai_actions` |
| 字段白名单 | `packages/shared/writable-fields.ts` |
| 状态机 | `packages/shared/state-machine.ts`（前端也用它渲染可选状态） |
| 批量/频次 | Redis 计数 + BullMQ 限流 |
| 人工确认 | 写操作返回 `planId`，必须二次 `execute` |

### 8.3 内置助手的技术选择

- 服务端调用 LLM（OpenAI 兼容 / 通义 / 文心 / 本地 vLLM），密钥放服务端，**不下发前端**
- 用 **function calling** 让模型调工具，不解析自然语言正则
  - 现在 Python 版的 `plan()` 是规则版，够用但有天花板；换 function calling 后"把那批都关掉"这类指代能正确消解
- 流式返回（SSE），前端逐字显示

---

## 9 权限模型

### 9.1 角色

| 角色 | 读 | 写 | 管理 |
|---|---|---|---|
| `admin` | 全部 | 全部 | 用户/角色/同步配置 |
| `pm` | 全部（或授权公司） | 全部 | 无 |
| `dev` | 本人相关 + 所属公司 | 本人任务的状态/备注 | 无 |
| `viewer` | 全部只读 | 无 | 无 |
| `ai_service` | 全部 | 白名单工具 | 无 |

### 9.2 行级：按公司

`user_companies` 决定可见范围；**在 repository 层统一拼 `WHERE company_id IN (...)`**，不允许各 controller 自己判断 —— 这是最容易漏权限的地方。

```ts
// tasks.repository.ts
private scope(user: AuthUser) {
  return user.role === 'admin' || user.role === 'pm'
    ? {}
    : { companyId: { in: user.companyIds } };
}
```

### 9.3 API Key（给 MCP / 脚本）

`api_keys` 存 `sha256(key)`，绑定一个服务用户 + 角色。MCP 用 `Authorization: Bearer <key>`。
轮换策略：90 天过期，`last_used_at` 可查。

---

## 10 前端架构

### 10.1 路由

```
/login
/                → 重定向 /tasks
/tasks           → 清单（筛选进 query string）
/tasks/:id       → 详情（可分享链接）
/board           → 看板（按状态）
/gantt           → 甘特（按计划UAT）
/people          → 按人负荷
/sync            → 同步历史 + 冲突处理
/admin/users     → 用户与权限
```

### 10.2 数据流

```
View ──► useQuery(['tasks', filters]) ──► generated client ──► /api/v1/tasks
             │ 缓存 key 带筛选条件，切回来不闪烁
             └─ staleTime 30s；同步完成后 queryClient.invalidateQueries(['tasks'])
```

### 10.3 表格性能

- 服务端分页默认 50/页，最大 500
- 行高固定 + `el-table` 的 `row-key`
- 超过 200 行/页时启用 `vxe-table` 虚拟滚动
- 单元格文本 `line-clamp-1`，`title` 提示全文；不渲染富文本

### 10.4 与现有原型的延续

现在这份原型的**设计语言（深色控制台、状态色、逾期琥珀色、负荷条）可以直接搬**，因为已经验证过可读性。差别只是从原生 JS 换成 Vue 组件。

---

## 11 非功能

| 项 | 目标 | 做法 |
|---|---|---|
| 列表 P95 | < 100ms @ 5 万条 | 索引 + 服务端分页 + 只查需要的列 |
| 首页加载 | < 1.5s | 路由懒加载 + 字典预取 + gzip/brotli |
| 同步耗时 | < 15s / 1000 条 | 队列 + 并发 1 + 分页 200 |
| 可用性 | 单机 99% | PM2/Docker restart + 健康检查 |
| 备份 | 每日 | `mysqldump --single-transaction --default-character-set=utf8mb4` + 保留 30 天；恢复演练每月一次（原 `pg_dump` 已按 04 §7.1 修订） |
| 日志 | 结构化可检索 | pino JSON + traceId + 按天轮转 |
| 审计 | 全量 | `task_history` 永不删；导出能力 |
| 安全 | 内网 + 鉴权 | httpOnly Cookie、CSP、输入校验 zod、Prisma 参数化 |

---

## 12 部署

> ⚠️ 本节 Docker Compose / PostgreSQL / Redis 细节为原方案历史内容；实际按 00 号修订的 systemd 优先 + MySQL 8 执行，数据库基线见 04 §7.1.7。

### 12.1 标准（内网 Linux）

```yaml
# docker/docker-compose.yml（节选）
services:
  db:      { image: postgres:16-alpine, volumes: [pgdata:/var/lib/postgresql/data] }
  redis:   { image: redis:7-alpine }
  api:     { build: ../apps/api, depends_on: [db, redis], env_file: .env }
  worker:  { build: ../apps/worker, depends_on: [db, redis] }
  web:     { build: ../apps/web, ports: ["8080:80"] }   # nginx 托管静态 + 反代 /api
```

### 12.2 如果你的服务器是 Windows

- Docker Desktop 可用 → 同上
- 不可用 → `nssm` 把 `node dist/main.js` 注册成服务；Postgres 用官方安装包
- **同步 Worker 的 kdocs 授权在 Windows 上最省事**（就是现在这套）

### 12.3 环境变量

```
DATABASE_URL=mysql://...
REDIS_URL=redis://...
JWT_SECRET=...
SESSION_COOKIE_DOMAIN=
KDOCS_CLI_PATH=C:\Users\Admin\.local\bin\kdocs-cli.exe
KDOCS_FILE_ID=<你的 file_id>
SYNC_INTERVAL_MINUTES=10
SYNC_ENABLED=true
LLM_BASE_URL= / LLM_API_KEY= / LLM_MODEL=
MCP_API_KEY_HASH_PEPPER=...
```

---

## 13 从当前 MVP 迁移

| 现有资产 | 处理 |
|---|---|
| `app/wps.py` 的字段映射 | **直接翻译**成 TS（表已跑通 924 条，是资产不是包袱） |
| 状态机 / 状态 12 值 | 搬进 `packages/shared/state-machine.ts` |
| 6 个 AI 工具的契约 | 搬进 `packages/shared/tools.ts`（对外行为不变） |
| 6 道护栏 | 逻辑照搬，实现落 Nest 拦截器 + Prisma 事务 |
| SQLite 数据 | 写一次性脚本：`sqlite3 → JSON → prisma db seed`（924 条，秒级） |
| 前端原型 | 作为 UI 验收基准（截图对比）；配色/布局复用 |
| Python 服务 | 迁移完成后停用；保留 `tools/` 作为数据核对工具 |

**迁移风险**：状态机在 Python 里只有 3 个状态，TS 版要 12 个 —— 先把共享包里状态机写对 + 单测覆盖所有允许/禁止边，再搬。

---

## 14 分期与工时

| 阶段 | 交付 | 人日 | 验收 |
|---|---|---|---|
| **P0** 骨架 | monorepo、登录、Prisma schema、只读列表/详情/筛选 | 5 | 924 条秒开，能用账号登录 |
| **P1** 同步服务化 | Worker + BullMQ + 同步历史 + 冲突表 | 4 | 拔掉 Python 版也能持续同步 |
| **P2** 写回 + AI | WPS 写回、6+2 工具、MCP、内置助手 | 6 | 说一句话在 WPS 里真的多一行 |
| **P3** 权限 + 视图 | RBAC、公司级过滤、看板/甘特/按人、需求池 | 6 | 开发只能看到自己的 |
| **P4** 运营 | 企微日报、版本燃尽、附件、性能压测 | 5 | 团队日常不再开 Excel |
| | **合计** | **26** | 单人 5~6 周；两人 3 周 |

---

## 15 风险登记

| # | 风险 | 影响 | 对策 |
|---|---|---|---|
| R1 | kdocs 授权在服务器上不可用 | 同步停摆 | 方案 A（Windows worker）保底；同时申请 OpenAPI 凭据 |
| R2 | 同事在 WPS 里同时改同一行 | 写回覆盖 | `syncState=LOCAL_DIRTY` + 冲突表 + 人工确认 |
| R3 | WPS 表结构漂移（加列/改名） | 同步静默丢字段 | 启动校验 schema 快照；列缺失即告警停同步 |
| R4 | 状态枚举继续增加 | 状态机报错 | 状态从 DB distinct 读，常量只定顺序（现有做法） |
| R5 | 写回把表格弄脏 | 信任崩塌 | 写回前 dry-run + 只允许白名单字段 + 可回滚（存 before） |
| R6 | 单人维护 | 停摆 | 一键部署 + 健康检查 + 日志规范；不引入需要专职运维的组件 |

---

## 16 需要你拍板的 4 件事

1. **数据库**：复评结论 MySQL 8（见 04 §7.1）；如公司已有统一 PG 标准或 DBA，再按切换触发条件评估。
2. **UI 库**：Element Plus（推荐，生态全）还是 Naive UI（更轻更现代）？
3. **部署**：内网 Linux 服务器，还是先用一台 Windows 机器（决定同步 worker 方案）？
4. **同步凭据**：先用 kdocs-cli（现在能用），还是同步启动 WPS 开放平台应用申请？

这 4 个确认后，我按 §14 的 P0 直接开工：**仓库骨架 + 登录 + 924 条只读列表**，一天内给你可跑的东西。