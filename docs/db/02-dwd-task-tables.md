# 02 · DWD 任务业务明细与维度表

> 所属库：`immp_bi` ｜ 对应索引：[index.md](index.md)
> 职责：由 ODS 归一化生成的业务查询层，支持高频列表筛选、统计聚合、多对多关联与字段级变更审计。

---

## 1. `tasks`（任务主表）

Prisma Model：`Task`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 内部主键（不直接暴露给前端 URL） |
| `wps_record_id` | `VARCHAR(64)` | NO | — | UQ | 对外展示/路由 ID，**`utf8mb4_bin` 区分大小写** |
| `sync_record_id` | `INT` | YES | `NULL` | UQ / FK | 关联 `wps_sync_records.id`（`ON DELETE SET NULL`），详情页 join 取 `raw_json` |
| `feature` | `VARCHAR(500)` | NO | — | — | 功能名称（空值兜底 `(未命名 <id>)`） |
| `description` | `TEXT` | NO | — | — | 业务/功能描述 |
| `source_text` | `TEXT` | NO | — | — | 原始/反馈需求 |
| `status_id` | `INT` | NO | — | FK / IDX | 关联 `task_statuses.id`（`ON DELETE RESTRICT`） |
| `status_display` | `VARCHAR(32)` | NO | — | — | 状态展示名冗余（加速列表与筛选） |
| `module_id` | `INT` | YES | `NULL` | FK | 关联 `modules.id`（`ON DELETE SET NULL`） |
| `module_display` | `VARCHAR(64)` | NO | `''` | — | 模块展示名冗余 |
| `type` | `VARCHAR(32)` | NO | `'迭代'` | — | 类型（迭代 / 需求 / BUG 等） |
| `priority` | `VARCHAR(16)` | NO | `'P2'` | — | 优先级（`P0` / `P1` / `P2` / `P3`） |
| `platform` | `VARCHAR(128)` | NO | `''` | — | 平台（船东端 / 代理平台等） |
| `company_display` | `VARCHAR(64)` | NO | `''` | IDX | 主公司展示名（数组第 1 项） |
| `company_all_display` | `VARCHAR(255)` | NO | `''` | — | 全量公司逗号拼接展示 |
| `owner_product_display` | `VARCHAR(255)` | NO | `''` | — | 产品负责人展示名 |
| `owner_backend_display` | `VARCHAR(255)` | NO | `''` | — | 后端负责人展示名 |
| `owner_frontend_display` | `VARCHAR(255)` | NO | `''` | — | 前端负责人展示名 |
| `owner_test_display` | `VARCHAR(255)` | NO | `''` | — | 测试人员展示名 |
| `opened_at` | `DATE` | YES | `NULL` | — | 记录日期（仅存有效日期 `2000~2100`） |
| `uat_plan` | `DATE` | YES | `NULL` | IDX | 计划发布 UAT 日期 |
| `release_actual` | `DATE` | YES | `NULL` | — | 正式发版（生产）日期 |
| `release_kind` | `VARCHAR(32)` | NO | `''` | — | 发版类型（常规发布 / 紧急发布） |
| `workload` | `TEXT` | NO | — | — | 产品工作量 |
| `progress_text` | `VARCHAR(255)` | NO | `''` | — | 产品进度 |
| `test_result` | `VARCHAR(64)` | NO | `''` | — | 测试结果 |
| `test_result_remark` | `TEXT` | NO | — | — | 测试结果备注 |
| `sync_state` | `ENUM('SYNCED','LOCAL_DIRTY','CONFLICT','GONE')` | NO | `'SYNCED'` | — | 同步状态位 |
| `rev` | `INT` | NO | `1` | — | 乐观锁版本号（每次更新自增 1） |
| `created_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 创建时间 |
| `updated_at` | `DATETIME(3)` | NO | — | — | 最后更新时间 |
| `deleted_at` | `DATETIME(3)` | YES | `NULL` | IDX | 软删除时间 |

**索引**：`(status_id, uat_plan)`、`(company_display, status_id)`、`(uat_plan)`、`(deleted_at)`。

---

## 2. 维度字典表

### `companies`（公司维度表）· `Company`
| 列名 | 类型 | 键 | 说明 |
|---|---|---|---|
| `id` | `INT` | PK | 自增主键 |
| `name` | `VARCHAR(64)` | UQ | 公司名称 |

### `modules`（模块维度表）· `Module`
| 列名 | 类型 | 键 | 说明 |
|---|---|---|---|
| `id` | `INT` | PK | 自增主键 |
| `name` | `VARCHAR(64)` | UQ | 功能模块名称 |

### `people`（人员维度表）· `Person`
| 列名 | 类型 | 键 | 说明 |
|---|---|---|---|
| `id` | `INT` | PK | 自增主键 |
| `name` | `VARCHAR(64)` | UQ | 人员姓名（WPS 显示名） |
| `wps_user_id` | `VARCHAR(64)` | — | **WPS 通讯录用户 ID**（同步时由 `text_value=original` 自动采集，写回 Contact 列必填） |

### `task_statuses`（任务状态字典表）· `TaskStatus`
| 列名 | 类型 | 默认值 | 键 | 说明 |
|---|---|---|---|---|
| `id` | `INT` | — | PK | 自增主键 |
| `name` | `VARCHAR(32)` | — | UQ | 状态名称（如 `待开发`、`开发中`、`已发布（正式）`） |
| `category` | `ENUM('DONE','DEV','TODO','SUSPENDED')` | `'TODO'` | — | 大类归类（用于统计与逾期判定） |
| `sort_order` | `INT` | `0` | — | 状态展示排序号 |

---

## 3. 关联与审计表

### `task_companies`（任务-公司多对多）· `TaskCompany`
| 列名 | 类型 | 默认值 | 键 | 说明 |
|---|---|---|---|---|
| `task_id` | `INT` | — | PK / FK | 关联 `tasks.id`（`ON DELETE CASCADE`） |
| `company_id` | `INT` | — | PK / FK / IDX | 关联 `companies.id`（`ON DELETE CASCADE`） |
| `is_primary` | `TINYINT(1)` | `false` | — | 是否主公司（数组第 1 项） |

### `task_owners`（任务-人员-角色多对多）· `TaskOwner`
| 列名 | 类型 | 键 | 说明 |
|---|---|---|---|
| `task_id` | `INT` | PK / FK | 关联 `tasks.id`（`ON DELETE CASCADE`） |
| `person_id` | `INT` | PK / FK / IDX | 关联 `people.id`（`ON DELETE CASCADE`） |
| `role` | `ENUM('PRODUCT','BACKEND','FRONTEND','TEST')` | PK | 负责岗位 |

### `task_changes`（字段级变更审计表）· `TaskChange`
| 列名 | 类型 | 默认值 | 键 | 说明 |
|---|---|---|---|---|
| `id` | `INT` | `AUTO_INCREMENT` | PK | 自增主键 |
| `task_id` | `INT` | — | FK / IDX | 关联 `tasks.id`（`ON DELETE CASCADE`） |
| `field` | `VARCHAR(64)` | — | — | 变更字段名 |
| `before` | `JSON` | `NULL` | — | 变更前值 |
| `after` | `JSON` | `NULL` | — | 变更后值 |
| `actor` | `VARCHAR(64)` | `'system:sync'` | — | 操作人（如 `system:sync`、`admin` 或具体用户 `username`） |
| `source` | `VARCHAR(32)` | `'sync'` | — | 来源（`sync` / `snapshot` / `reprocess` / `writeback`） |
| `created_at` | `DATETIME(3)` | `CURRENT_TIMESTAMP(3)` | IDX | 变更时间（索引 `task_changes_task_id_created_at_idx`） |

### `attachments`（附件元数据表）· `Attachment`
| 列名 | 类型 | 默认值 | 键 | 说明 |
|---|---|---|---|---|
| `id` | `INT` | `AUTO_INCREMENT` | PK | 自增主键 |
| `task_id` | `INT` | — | FK / UQ | 关联 `tasks.id`（`ON DELETE CASCADE`） |
| `upload_id` | `VARCHAR(64)` | — | UQ / IDX | WPS 附件唯一标识，**排序规则为 `utf8mb4_bin`（区分大小写）** |
| `name` | `VARCHAR(255)` | — | — | 文件名 |
| `mime` | `VARCHAR(64)` | `''` | — | MIME 类型 |
| `size` | `INT` | `0` | — | 文件大小（字节） |
| `cache_path` | `VARCHAR(255)` | `''` | — | 预留缓存路径（当前统一按 `DATA_DIR/att-cache/<uploadId>` 存储） |
| `created_at` | `DATETIME(3)` | `CURRENT_TIMESTAMP(3)` | — | 创建时间 |

**唯一约束**：`UNIQUE(task_id, upload_id)`。
