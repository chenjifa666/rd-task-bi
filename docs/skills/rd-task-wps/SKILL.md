---
name: rd-task-wps
description: 将本地 Git 开发改动通过 rd-task-bi MCP 自动整理、查重并同步创建或更新到本人对应的 WPS 产研任务。当用户要求"记录到 WPS"、"创建 WPS 任务"、"同步我的任务进度"时调用。
---

# 产研任务 BI · MCP 联动规范

## 前置准备（每人仅需配置一次）

1. 登录产研任务 BI 网页 → 右上角进入「个人信息」。
2. 绑定自己的「WPS 处理人」与「新建任务默认岗位」，确认页面显示已匹配 `WPS ID`。
3. 在下方「我的 MCP 接入凭证」点击「生成我的 MCP Key」，复制页面生成的 `mcpServers` 配置写入本地 AI 编辑器（Cursor / Claude Code / Antigravity）。

## 标准执行步骤

1. **采集当前代码改动**：
   - 执行 `git status`、`git diff --stat`、`git log -n 5 --oneline`，提炼简洁准确的「功能名称」与「功能描述」。
2. **拉取本人绑定与有效字典**：
   - 调用 MCP 工具 `get_meta`，确认 `currentUser.wpsOwnerName`、`defaultOwnerRole` 与 `companies`、`modules`、`statuses`、`priorities` 真实枚举（**严禁编造不在枚举中的公司或状态**）。
3. **查重与状态判断**：
   - 调用 MCP 工具 `search_tasks`（可传 `mineOnly: true` 或关键功能词），检查是否已经存在对应任务：
     - **若已存在**：优先走 `update_task`（先传 `confirm: false` 预览 `diff`）；
     - **若为新任务**：走 `create_task`（先传 `confirm: false` 预览拟写入字段与相似任务查重）。
4. **用户确认后再写入**：
   - 向用户展示干跑预览（公司、模块、功能、状态、负责人与提出人归属、疑似重复项）。
   - 经用户确认后，再以 `confirm: true` 调用 `create_task` 或 `update_task` 写回 WPS，并输出返回的 WPS 记录编号（如 `#UH`）及 BI 页面链接。
