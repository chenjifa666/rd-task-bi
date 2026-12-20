# 产研任务 BI · 项目工程规则

## 技术栈基线
- **前端（`apps/web`）**：Vue 3.5（`<script setup lang="ts">`）+ TypeScript + Vite 8 + Element Plus
- **本地桥 / 后端（`apps/api`）**：Fastify 5 + tsx（无数据库直连 WPS 多维表格，写回前先 `dry-run` 预览 `diff`）

## 前端视觉与交互唯一基调
- 所有涉及 `apps/web` 的界面改动、新增组件、弹窗、抽屉与样式调整，**必须严格遵循**：
  - 视觉规范文档：[docs/specs/01-UI视觉与交互规范.md](docs/specs/01-UI视觉与交互规范.md)
  - 视觉参考原型：[docs/UI/plan-1-feishu-arco-bi.html](docs/UI/plan-1-feishu-arco-bi.html)
  - 样式约束规则：[.agents/rules/ui-style.md](.agents/rules/ui-style.md)
- **禁止**回退到旧版暖纸色（`#f6f5f2` / `#1c1b19`）或 Element Plus 默认天蓝光晕与未定义规范的新配色方案。

## 开发与校验约定
- **每次修改前端代码后，默认无需执行 `vue-tsc --noEmit` 与 `vite build`**，仅在用户明确要求类型检查或生产打包时执行。

## 会话启动与待办检查约定
- **每次开启新会话或接收新开发任务前，必须先读取 `docs/todo/` 目录**，查看前一天或最近日期的待办文件（`docs/todo/YYYY-MM-DD.md`），确认是否有未完成（`- [ ]`）的任务并优先同步给用户或衔接推进。
- 当天未完成的任务需按 `YYYY-MM-DD.md` 登记在 `docs/todo/` 下，方便跨天交接。

## 数据库表与查询约定
- **涉及任何数据库表结构确认、字段含义、关联关系、索引、SQL 编写或 Prisma 查询修改时，优先查阅 [docs/db/index.md](docs/db/index.md) 及其分域表定义文档**（`01-ods-sync-tables.md`、`02-dwd-task-tables.md`、`03-auth-user-tables.md`）。
- 若修改了 `apps/api/prisma/schema.prisma` 或新增数据库迁移脚本，**必须同步更新 `docs/db/` 下对应的表定义文档与 `index.md` 索引**，保证文档与真实表结构一致。
