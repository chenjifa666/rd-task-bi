# 03 · 用户与权限表

> 所属库：`immp_bi` ｜ 对应索引：[index.md](index.md)
> 职责：存储系统登录账号、管理员与普通成员两级权限、WPS 处理人及默认岗位绑定信息。

---

## 1. `users`（系统用户表）

Prisma Model：`User`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 自增主键 |
| `username` | `VARCHAR(64)` | NO | — | UQ | 登录账号（唯一，写入审计 `task_changes.actor`） |
| `display_name` | `VARCHAR(64)` | NO | — | — | 显示姓名（顶栏头像旁展示） |
| `password_hash` | `VARCHAR(255)` | NO | — | — | `scrypt` 加盐密码哈希（格式 `saltHex:hashHex`） |
| `role` | `ENUM('ADMIN','PM','DEV','VIEWER')` | NO | `'DEV'` | — | 账号权限；当前简化为两级：`ADMIN`（管理员）与 `DEV`（普通成员） |
| `wps_owner_name` | `VARCHAR(64)` | YES | `NULL` | — | 绑定的 WPS 处理人姓名（对应 `people.name`），登录后自动选中其任务 |
| `wps_account` | `VARCHAR(128)` | YES | `NULL` | — | 选填：WPS 登录账号/邮箱/手机号备注 |
| `default_owner_role` | `ENUM('PRODUCT','BACKEND','FRONTEND','TEST')` | YES | `NULL` | — | 新建任务时默认写入的 WPS 负责人列（为空时前端按历史任务最多岗位自动推断） |
| `is_active` | `TINYINT(1)` | NO | `true` | — | 启停开关（`false` 时拒绝登录与 JWT 验证） |
| `created_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 创建时间 |
| `updated_at` | `DATETIME(3)` | NO | — | — | 最后更新时间 |

**业务约束（应用层保证）**：
- 管理员不可删除或停用当前登录的自己；
- 系统至少保留一个启用的 `ADMIN` 账号；
- 初始化管理员通过脚本 `SEED_ADMIN_PASSWORD='<密码>' pnpm -C apps/api db:seed-admin` 执行，源码中不硬编码密码。

---

## 2. `user_companies`（用户可见公司关联表 · 预留）

Prisma Model：`UserCompany`

| 列名 | 类型 | 可空 | 键 | 说明 |
|---|---|---|---|---|
| `user_id` | `INT` | NO | PK / FK | 关联 `users.id`（`ON DELETE CASCADE`） |
| `company_id` | `INT` | NO | PK / FK | 关联 `companies.id`（`ON DELETE CASCADE`） |

**当前策略**：按简化多用户方案，暂不通过界面分配公司隔离；当用户未关联任何 `user_companies` 记录时，`TasksService.scopeWhere` 与 `StatsService.scopeWhere` 返回全量公司范围。

---

## 3. `api_keys`（用户专属 MCP / API 凭证表）

Prisma Model：`ApiKey`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 自增主键 |
| `user_id` | `INT` | NO | — | FK / IDX | 关联 `users.id`（`ON DELETE CASCADE`） |
| `name` | `VARCHAR(64)` | NO | — | — | Key 备注名称（如 `Cursor-主力机`） |
| `key_prefix` | `VARCHAR(24)` | NO | — | — | 脱敏展示前缀（如 `immp_k_ab12cd`） |
| `key_hash` | `CHAR(64)` | NO | — | UQ | 原文 Key 的 SHA-256 十六进制哈希（库内不存明文） |
| `last_used_at` | `DATETIME(3)` | YES | `NULL` | — | 最近一次通过 MCP / API 使用的时间 |
| `expires_at` | `DATETIME(3)` | YES | `NULL` | — | 过期时间（可选，`NULL` 表示长期有效） |
| `revoked_at` | `DATETIME(3)` | YES | `NULL` | IDX | 吊销时间（非空即失效；联合索引 `api_keys_user_id_revoked_at_idx`） |
| `created_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 创建时间 |

---

## 4. `user_view_configs`（用户页面筛选配置表）

Prisma Model：`UserViewConfig`

| 列名 | 类型 | 可空 | 默认值 | 键 | 说明 |
|---|---|---|---|---|---|
| `id` | `INT` | NO | `AUTO_INCREMENT` | PK | 自增主键 |
| `user_id` | `INT` | NO | — | FK / UQ | 关联 `users.id`（`ON DELETE CASCADE`） |
| `page_key` | `VARCHAR(64)` | NO | — | UQ | 页面标识（当前为 `tasks`，联合唯一键 `user_view_configs_user_id_page_key_key`） |
| `config_json` | `JSON` | NO | — | — | 用户在该页面记忆的筛选条件、列模式、分页条数与功能模块自定义排序配置 |
| `created_at` | `DATETIME(3)` | NO | `CURRENT_TIMESTAMP(3)` | — | 创建时间 |
| `updated_at` | `DATETIME(3)` | NO | — | — | 最后更新时间 |
