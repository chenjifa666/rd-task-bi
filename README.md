# 产研任务BI

把 WPS 多维表格《产研任务跟进表》（WPS 多维表格）（929 条 × 50 字段）做成**团队可用的任务管理系统**：
秒开、可按人/公司/版本统计、AI 可直接建改关、数据仍回写 WPS。

## 当前状态

| 阶段 | 内容 | 状态 |
|---|---|---|
| 立项 | 技术方案 + 环境可行性核对 | ✅ 见 `docs/` |
| **P0'** | **无库直连 WPS：Vue3 前端 + 本地桥 + 增删改查** | ✅ **已跑通（929 条真实数据）** |
| P0 | 仓骨架 + 登录 + 只读台账（正式后端） | 待定，取决于是否触发上库阈值 |
| P1+ | 同步服务化 / 写回 / AI 工具 / 权限 | 待做 |

## 现在就能用（无数据库版）

```bash
pnpm install
cp .env.example .env.local   # 填入 KDOCS_FILE_ID
pnpm dev            # bridge :8788 + web :5180
```

浏览器打开 <http://127.0.0.1:5180>

- 数据来自 WPS 多维表格（929 条 × 50 字段），本地只存一份 JSON 快照
- 列表/筛选/排序/统计走内存（<10ms）；改/增/挂起**直接写回 WPS**
- 详见 [docs/02-方案-无库直连WPS.md](<docs/02-方案-无库直连WPS.md>)（含六个天花板与上库阈值）

![预览](<docs/preview-light.png>)

## 技术栈（当前实现）

- 前端：Vue 3.5 + TypeScript + Vite 8 + Element Plus
- 本地桥：Fastify 5 + tsx（仅监听 `127.0.0.1`）
- 数据：**无数据库**，内存索引 + `data/snapshot.json` 快照 + `data/att-cache/` 附件缓存
- 数据源：WPS 多维表格，经 `kdocs-cli` 子进程

规划中的正式后端（NestJS + Prisma + MySQL、登录与权限）见 [docs/01-技术方案-Vue3-TS全栈.md](<docs/01-技术方案-Vue3-TS全栈.md>)，当前未实现。

## 文档

- [docs/00-环境可行性核对.md](<docs/00-环境可行性核对.md>) —— 这台 Windows + Linux 服务器能不能跑、缺什么、怎么验
- [docs/01-技术方案-Vue3-TS全栈.md](<docs/01-技术方案-Vue3-TS全栈.md>) —— 完整技术方案（含 3 处已被修订的选型说明）
- [docs/02-方案-无库直连WPS.md](<docs/02-方案-无库直连WPS.md>) —— 当前形态：无库直连 WPS 的架构、实测延迟、六个天花板、上库阈值
- [docs/03-WPS填报约定.md](<docs/03-WPS填报约定.md>) —— 小维被 @ 填报任务时的统一入口、字段规则与回报格式
- [docs/04-后端数据库化可行性评估.md](<docs/04-后端数据库化可行性评估.md>) —— 上数据库/正式 API 前的可行性、数据模型、迁移路径与风险评估

## 配置

`KDOCS_FILE_ID` 是唯一必填项，放在项目根目录的 `.env.local`（已被 `.gitignore` 忽略）：

```bash
cp .env.example .env.local
# 编辑 .env.local，填入 KDOCS_FILE_ID
```

其余可选项（`kdocs-cli` 路径、sheet 序号、端口、数据目录）见 `.env.example`。
需要本机 `kdocs-cli` 已登录，凭据保存在操作系统密钥链，不进入仓库。

## 数据说明

- `data/` 存放本地快照与附件缓存，**包含真实业务数据，已由 `.gitignore` 排除**
- 首次启动没有快照时，桥会自动从 WPS 全量拉取一次
- 未配置 `KDOCS_FILE_ID` 时列表仍可用已有快照，但同步 / 新建 / 写回会报错
- 内网 Nexus 源请配置在用户级 `~/.npmrc`，仓库内不写死 registry
