# 数据库表定义与查询索引（`immp_bi`）

> **单一事实来源**：基于 [schema.prisma](../../apps/api/prisma/schema.prisma) 与 `apps/api/prisma/migrations/` 整理。
> 凡涉及数据库表结构确认、字段含义、关联关系、SQL 编写、Prisma 查询或字段变更，**优先从本索引定位对应表文档**。

---

## 1. 数据库基线与硬性约定

| 项 | 约定 | 说明 |
|---|---|---|
| 数据库名 | `immp_bi` | MySQL（开发机 8.0.45 / 生产服务器 5.7.44），引擎 `InnoDB` |
| 字符集 / 排序 | `utf8mb4` / `utf8mb4_unicode_ci` | 支持中文与 emoji；禁止使用 MySQL 8 专属 `utf8mb4_0900_ai_ci` 或 CTE/窗口函数以兼容 5.7 |
| **大小写敏感列** | **`utf8mb4_bin`** | `wps_sync_records.wps_record_id`、`tasks.wps_record_id`、`attachments.upload_id` 必须保持 `utf8mb4_bin`（WPS ID 区分大小写，如 `V` 与 `v`） |
| 命名规范 | 全小写 `snake_case` | 兼容 Windows（`lower_case_table_names=1`）与 Linux（`=0`） |
| 主键与时间 | `INT` 自增；UTC 时间戳 / `DATE` | 业务日期列（`opened_at` / `uat_plan` / `release_actual`）存 `DATE`；同步层拦截 `2000~2100` 以外的脏日期 |
| 软删除策略 | `deleted_at` / `is_deleted` | 业务与同步记录**不做物理删**，WPS 源内删除或接口挂起均走软删除标记 |

---

## 2. 全量表索引（共 16 张表）

### 2.1 ODS 原始同步与锁控制层（[01-ods-sync-tables.md](01-ods-sync-tables.md)）

| 表名 | Prisma Model | 职责一句话 | 核心键 / 索引 |
|---|---|---|---|
| `sync_locks` | `SyncLock` | 基于租约的同步互斥锁（防并发触发 429 熔断） | `PK(lock_name)` |
| `wps_sync_runs` | `WpsSyncRun` | 每次定时/手动/快照/重放同步的执行日志与告警 | `IDX(started_at)` |
| `wps_sync_records` | `WpsSyncRecord` | ODS 原始层：保留每条 WPS 记录完整 JSON 与内容哈希 | `UQ(sheet_id, wps_record_id)`、`IDX(raw_hash)` |
| `wps_record_versions` | `WpsRecordVersion` | 可选版本历史表：记录每次 `raw_hash` 变化的原始快照 | `UQ(sync_record_id, raw_hash)` |

### 2.2 DWD 任务业务明细与维度层（[02-dwd-task-tables.md](02-dwd-task-tables.md)）

| 表名 | Prisma Model | 职责一句话 | 核心键 / 索引 |
|---|---|---|---|
| `tasks` | `Task` | 任务主表（当前态 + 展示反范式字段 + 乐观锁 `rev`） | `UQ(wps_record_id)`、`UQ(sync_record_id)`、`IDX(status_id, uat_plan)`、`IDX(company_display, status_id)`、`IDX(uat_plan)`、`IDX(deleted_at)` |
| `companies` | `Company` | 公司维度字典 | `UQ(name)` |
| `modules` | `Module` | 功能模块维度字典 | `UQ(name)` |
| `people` | `Person` | 人员维度字典（含自动采集的 WPS 用户 ID `wps_user_id`） | `UQ(name)` |
| `task_statuses` | `TaskStatus` | 任务状态字典与状态大类归类（`DONE`/`DEV`/`TODO`/`SUSPENDED`） | `UQ(name)` |
| `task_companies` | `TaskCompany` | 任务 ↔ 公司多对多关系（标注主公司 `is_primary`） | `PK(task_id, company_id)`、`IDX(company_id)` |
| `task_owners` | `TaskOwner` | 任务 ↔ 人员 ↔ 角色多对多关系 | `PK(task_id, person_id, role)`、`IDX(person_id, role)` |
| `task_changes` | `TaskChange` | 字段级审计流水（记录 `before`/`after`/`actor`/`source`） | `IDX(task_id, created_at)` |
| `attachments` | `Attachment` | 任务附件元数据（文件内容存磁盘 `DATA_DIR/att-cache/`） | `UQ(task_id, upload_id)`、`IDX(upload_id)` |

### 2.3 用户与权限层（[03-auth-user-tables.md](03-auth-user-tables.md)）

| 表名 | Prisma Model | 职责一句话 | 核心键 / 索引 |
|---|---|---|---|
| `users` | `User` | 登录账号、管理员标志、WPS 处理人绑定与默认岗位 | `UQ(username)` |
| `user_companies` | `UserCompany` | 预留用户 ↔ 可见公司多对多绑定 | `PK(user_id, company_id)` |
| `api_keys` | `ApiKey` | 用户专属 MCP / API 接入 Key（仅存 SHA-256 哈希） | `UQ(key_hash)`、`IDX(user_id, revoked_at)` |
| `user_view_configs` | `UserViewConfig` | 用户级页面筛选条件、列模式与排序记忆配置 | `UQ(user_id, page_key)` |

### 2.4 扩展多工作表视图域（[04-ext-sheet-tables.md](04-ext-sheet-tables.md)）

| 表名 | Prisma Model | 职责一句话 | 核心键 / 索引 |
|---|---|---|---|
| `ext_sheet_sync_runs` | `ExtSheetSyncRun` | 扩展工作表同步运行流水与错误信息 | `IDX(started_at)` |
| `ext_sheet_menus` | `ExtSheetMenu` | 动态子菜单目录、物理槽位表名映射与同步时间 | `UQ(sheet_id)`、`IDX(sheet_index)` |
| `ext_sheet_tab_1` ~ `ext_sheet_tab_9` | `ExtSheetTab1` ~ `ExtSheetTab9` | 各工作表独立行表（含 `row_title` / `row_text` / `named_json` / 原样网格） | `UQ(row_no)` |
| `ext_sheet_tab_extra` | `ExtSheetTabExtra` | 超出 9 个工作表时的通用兜底行表 | `UQ(sheet_id, row_no)`、`IDX(sheet_id)` |

---

## 3. 表关系总览

```text
wps_sync_runs (1) ──< wps_sync_records (N) ──< wps_record_versions (N)
                              │ (1:1)
                              ▼
task_statuses (1) ──< tasks >── (0..1) modules
                        │
                        ├──< task_companies >── companies ──< user_companies >── users ──< api_keys
                                                        └──< user_view_configs
                        ├──< task_owners    >── people
                        ├──< task_changes
                        └──< attachments

ext_sheet_sync_runs ｜ ext_sheet_menus ──> ext_sheet_tab_{1..9 | extra}
```

---

## 4. 全局枚举速查

| 枚举名 | 枚举值 | 使用位置 |
|---|---|---|
| `SyncTrigger` | `SCHEDULE` \| `MANUAL` \| `REPROCESS` \| `SNAPSHOT` | `wps_sync_runs.trigger` |
| `SyncStatus` | `RUNNING` \| `SUCCESS` \| `FAILED` \| `PARTIAL` | `wps_sync_runs.status` |
| `SyncState` | `SYNCED` \| `LOCAL_DIRTY` \| `CONFLICT` \| `GONE` | `tasks.sync_state` |
| `StatusCategory` | `DONE` \| `DEV` \| `TODO` \| `SUSPENDED` | `task_statuses.category` |
| `OwnerRole` | `PRODUCT` \| `BACKEND` \| `FRONTEND` \| `TEST` | `task_owners.role`、`users.default_owner_role` |
| `UserRole` | `ADMIN` \| `PM` \| `DEV` \| `VIEWER` | `users.role`（当前系统实际使用 `ADMIN` 与 `DEV` 两级） |

---

## 5. 高频查询与排障 SQL 速查

```sql
-- 1) 查询某人（按多对多负责人表）未完成且未挂起任务
SELECT t.wps_record_id, t.company_display, t.feature, t.status_display, t.uat_plan
FROM tasks t
JOIN task_owners o ON o.task_id = t.id
JOIN people p ON p.id = o.person_id
JOIN task_statuses s ON s.id = t.status_id
WHERE t.deleted_at IS NULL
  AND p.name = '陈纪法'
  AND s.category NOT IN ('DONE', 'SUSPENDED')
ORDER BY (t.uat_plan IS NULL) ASC, t.uat_plan ASC;

-- 2) 检查已采集 WPS User ID 的人员清单
SELECT id, name, wps_user_id FROM people ORDER BY (wps_user_id IS NULL) ASC, id ASC;

-- 3) 查看最近 10 次 WPS 同步运行状态与告警
SELECT id, `trigger`, status, fetched, created, updated, skipped, deleted, started_at, finished_at, error
FROM wps_sync_runs
ORDER BY id DESC LIMIT 10;

-- 4) 查看某条任务的变更历史（区分同步与人工改写）
SELECT c.id, c.field, c.before, c.after, c.actor, c.source, c.created_at
FROM task_changes c
JOIN tasks t ON t.id = c.task_id
WHERE t.wps_record_id = 'V'
ORDER BY c.id DESC;
```
