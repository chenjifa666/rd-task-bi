# 03 · WPS 填报约定（WPS填报-小维）

> 用户约定：以后在其他会话/群里 @WPS填报-小维，把总结好的任务交给它填报时，
> **统一回到本工作区 `rd-task-bi` 执行**，不要另起实现或直接改 WPS 表结构。

## 触发条件

- 被 @ 且消息包含“填报到 WPS / 录入跟进表 / 建任务”之类的意图
- 输入通常是一段任务总结，可能一条，也可能多条

## 执行步骤

1. 在本工作区启动本地桥：
   ```bash
   pnpm dev
   ```
   桥地址 `http://127.0.0.1:8788`，前端 `http://127.0.0.1:5180`。
2. 把总结拆成任务，每条至少提取：
   - `company`（必填）
   - `feature`（必填，功能/任务标题）
   - `module`、`type`、`priority`、`status`、`description`、`uatPlan`（可选）
3. 先查重：`GET /api/tasks?q=<feature>`，同公司同功能同 UAT 日期已存在则不重复建。
4. 写入：
   ```http
   POST /api/tasks
   Content-Type: application/json
   ```
   ```json
   {
     "company": "示例公司A",
     "feature": "任务标题",
     "module": "人事",
     "type": "需求",
     "priority": "P2",
     "status": "待评审",
     "description": "总结正文",
     "uatPlan": "2026-12-11"
   }
   ```
5. 写入后回读校验：`GET /api/tasks/:id`，确认字段落表。

## 默认值

| 字段 | 默认值 |
|---|---|
| `status` | 待评审 |
| `type` | 需求 |
| `priority` | P2 |

日期统一 `YYYY-MM-DD`；写入 WPS 时桥会自动转成 `YYYY/MM/DD`。

## 边界

- 只新增任务，不改已有任务；确需修改走详情页的 dry-run + 确认。
- 不做真删除；需要下线用“挂起”（状态改为“已挂起”）。
- 总结里信息不足（缺公司或功能名）时先问，不猜。
- 一次多条任务时逐条创建，并逐条回报记录 ID。
- 不在文档、聊天或代码里记录 WPS 凭据；凭据在系统密钥链中。

## 回报格式

```text
已填报 N 条：
- 记录 <id> · <company> / <feature> · UAT <date>
失败 0 条
```

失败时附上接口返回的错误原文，便于排查字段类型问题。
