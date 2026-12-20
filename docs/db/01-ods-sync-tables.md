# 01 · ODS 原始同步与锁控制表

> 所属库：`immp_bi` ｜ 对应索引：[index.md](index.md)
> 职责：承接 WPS 多维表格原始 JSON 快照、记录同步运行流水、维护单机/多进程同步租约锁。

---

## 1. `sync_locks`（同步互斥锁表）

Prisma Model：`SyncLock`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `lock_name` | `VARCHAR(64)` | NO | — | PK | 锁名称，当前固定使用 `'wps:sync'` |
| `locked_by` | `VARCHAR(128)` | YES | `NULL` | — | 持锁者标识（如 `MANUAL:<uuid>` / `SCHEDULE:<uuid>`） |
| `locked_at` | `DATETIME(3)` | YES | `NULL` | — | 加锁时间 |
| `expires_at` | `DATETIME(3)` | YES | `NULL` | — | 租约过期时间（默认 10 分钟后过期，防止进程崩溃死锁） |

**设计注意**：不直接使用 MySQL `GET_LOCK` 是因为 Prisma 使用连接池，加锁和释放可能落到不同连接；采用行租约锁可在单事务条件 `UPDATE` 下保证互斥并支持崩溃自愈。

---

## 2. `wps_sync_runs`（同步运行记录表）

Prisma Model：`WpsSyncRun`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 运行批次 ID |
| `trigger` | `ENUM('SCHEDULE','MANUAL','REPROCESS','SNAPSHOT')` | NO | `'SCHEDULE'` | — | 触发方式：定时 / 手动 / ODS 重放 / 本地快照导入 |
| `status` | `ENUM('RUNNING','SUCCESS','FAILED','PARTIAL')` | NO | `'RUNNING'` | — | 本批次执行状态 |
| `started_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | IDX | 开始时间（索引 `wps_sync_runs_started_at_idx`） |
| `finished_at` | `DATETIME(3)` | YES | `NULL` | — | 结束时间 |
| `fetched` | `INT` | NO | `0` | — | 拉取到的原始记录总数 |
| `created` | `INT` | NO | `0` | — | DWD 新增任务数 |
| `updated` | `INT` | NO | `0` | — | DWD 更新任务数 |
| `skipped` | `INT` | NO | `0` | — | DWD 无变化跳过数 |
| `deleted` | `INT` | NO | `0` | — | DWD 标记软删除数 |
| `warnings` | `JSON` | YES | `NULL` | — | 归一化告警（最多保留 100 条，如脏日期、疑似笔误状态） |
| `attempt` | `INT` | NO | `1` | — | 重试次数 |
| `error` | `TEXT` | YES | `NULL` | — | 失败堆栈/错误摘要（截断至 2000 字符） |

---

## 3. `wps_sync_records`（ODS 原始记录表）

Prisma Model：`WpsSyncRecord`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | ODS 内部主键 |
| `sheet_id` | `INT` | NO | — | UQ | WPS Sheet 序号（当前主表为 `5`） |
| `wps_record_id` | `VARCHAR(64)` | NO | — | UQ | WPS 记录 ID，**排序规则为 `utf8mb4_bin`（区分大小写）** |
| `raw_json` | `JSON` | NO | — | — | 原始字段全量 JSON（若含附件则带 `__attachments` 字段） |
| `raw_hash` | `CHAR(64)` | NO | — | IDX | `stableJson(raw_json)` 的 SHA-256，用于增量比对（`wps_sync_records_raw_hash_idx`） |
| `first_seen_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 首次入库时间 |
| `last_seen_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 最近一次同步仍存在的时间 |
| `last_changed_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 最近一次 `raw_hash` 发生变化的时间 |
| `last_sync_run_id` | `INT` | YES | `NULL` | FK | 关联 `wps_sync_runs.id`（`ON DELETE SET NULL`） |
| `is_deleted` | `TINYINT(1)` | NO | `false` | — | 源内消失标记 |
| `deleted_at` | `DATETIME(3)` | YES | `NULL` | — | 源内消失时间 |

**唯一约束**：`UNIQUE(sheet_id, wps_record_id)`（`wps_sync_records_sheet_id_wps_record_id_key`）。

---

## 4. `wps_record_versions`（原始记录版本历史表 · 预留）

Prisma Model：`WpsRecordVersion`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 版本记录主键 |
| `sync_record_id` | `INT` | NO | — | FK / UQ | 关联 `wps_sync_records.id`（`ON DELETE CASCADE`） |
| `raw_json` | `JSON` | NO | — | — | 该版本的完整原始 JSON |
| `raw_hash` | `CHAR(64)` | NO | — | UQ | 版本内容 SHA-256 |
| `fetched_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 抓取时间 |
| `sync_run_id` | `INT` | NO | — | — | 触发本次版本的同步运行 ID |

**唯一约束**：`UNIQUE(sync_record_id, raw_hash)`。
