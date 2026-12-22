# 04 · 扩展多工作表视图域

> 所属库：`immp_bi` ｜ 对应索引：[index.md](index.md)
> 职责：采用「1 张同步运行表 + 1 张工作表目录表 + 9 张独立工作表行表 + 1 张新增工作表兜底表」存储外部 WPS 在线多工作表的只读快照；仅在触发同步时使用独立 WPS 凭证拉取落库，页面展示全量读取 MySQL（只读，不回写 WPS）。

---

## 1. `ext_sheet_sync_runs`（扩展工作表同步运行记录表）

Prisma Model：`ExtSheetSyncRun`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 同步批次 ID |
| `status` | `ENUM('RUNNING','SUCCESS','FAILED','PARTIAL')` | NO | `'RUNNING'` | — | 本次同步执行状态 |
| `actor` | `VARCHAR(64)` | NO | `'manual'` | — | 触发人账号（如 `admin` 或具体用户 `username`） |
| `sheets_count` | `INT` | NO | `0` | — | 成功同步的工作表数量 |
| `error` | `TEXT` | YES | `NULL` | — | 失败摘要（截断至 2000 字符） |
| `started_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | IDX | 开始时间（索引 `ext_sheet_sync_runs_started_at_idx`） |
| `finished_at` | `DATETIME(3)` | YES | `NULL` | — | 完成时间 |

---

## 2. `ext_sheet_menus`（扩展工作表目录表）

Prisma Model：`ExtSheetMenu`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 自增主键 |
| `sheet_id` | `INT` | NO | — | UQ | WPS 工作表 ID |
| `name` | `VARCHAR(128)` | NO | — | — | 工作表动态名称（从 WPS 同步获取，对应左侧子菜单） |
| `table_name` | `VARCHAR(64)` | NO | — | — | 映射落库的目标物理表名（如 `ext_sheet_tab_1`） |
| `sheet_index` | `INT` | NO | — | IDX | WPS 底部标签排序序号（索引 `ext_sheet_menus_sheet_index_idx`） |
| `row_from` | `INT` | NO | `0` | — | 有效区域起始行（0-based） |
| `col_from` | `INT` | NO | `0` | — | 有效区域起始列（0-based） |
| `row_count` | `INT` | NO | — | — | 裁剪尾部空行后的总行数 |
| `col_count` | `INT` | NO | — | — | 裁剪尾部空列后的总列数 |
| `data_row_count` | `INT` | NO | `0` | — | 扣除表头后的数据行数（前端子菜单角标与分页栏展示一致） |
| `synced_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 最近一次从 WPS 同步入库的时间 |
| `updated_at` | `DATETIME(3)` | NO | — | — | 最后更新时间 |

---

## 3. 工作表行表槽位分配机制

同步时按 `ext_sheet_menus` 已绑定关系复用槽位；首次同步的新工作表按顺序分配 `ext_sheet_tab_1` ～ `ext_sheet_tab_9`（对应 Prisma Model `ExtSheetTab1` ～ `ExtSheetTab9`），超出 9 个工作表时自动落入兜底表 `ext_sheet_tab_extra`（`ExtSheetTabExtra`）。

---

## 4. 独立工作表行表字段结构（`ext_sheet_tab_1` ～ `ext_sheet_tab_9` 结构统一）

> 1 行 WPS 工作表内容 = 对应独立表里的 1 条数据库记录；兼顾“直接按表头名读 `named_json` + SQL `LIKE` 检索 `row_text` + 前端 100% 还原合并网格”。

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 自增主键 |
| `row_no` | `INT` | NO | — | UQ | 原表行号（1-based，`1, 2, 3...`） |
| `is_header` | `TINYINT(1)` | NO | `false` | — | 是否为表头行（单行表头前 1 行，双行合并表头前 2 行） |
| `row_title` | `VARCHAR(255)` | NO | `''` | — | 自动抽取的该行主标识，便于直接扫表识别 |
| `row_text` | `TEXT` | NO | — | — | 该行所有非空单元格（含垂直合并展开值）拼接文本，供 SQL `LIKE` 快速搜索 |
| `named_json` | `JSON` | NO | — | — | **按真实表头命名的键值对**（父子表头自动拼为 `父表头.子表头`） |
| `cells_json` | `JSON` | NO | — | — | 该行原始稀疏单元格数组 `[{ r, c, v, p? }]` |
| `merges_json` | `JSON` | NO | — | — | 以该行为左上角起点的合并区域数组 `[{ r, c, rs, cs }]` |
| `synced_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 本次同步入库时间 |

**兜底表 `ext_sheet_tab_extra` 差异**：额外多出 `sheet_id`（`INT`, `IDX`）字段，唯一约束为 `UNIQUE(sheet_id, row_no)`。

---

## 5. 常用查询示例

```sql
-- 1) 查看各子表动态名称与物理表映射关系
SELECT sheet_id, name, table_name, data_row_count, synced_at
FROM ext_sheet_menus
ORDER BY sheet_index ASC;

-- 2) 按关键词查询指定槽位工作表数据
SELECT row_no, row_title, named_json, row_text
FROM ext_sheet_tab_1
WHERE is_header = 0 AND row_text LIKE '%192.168.%';
```
