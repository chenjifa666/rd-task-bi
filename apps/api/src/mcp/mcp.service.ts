import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { WRITABLE_FIELDS } from "@immp/shared";
import type { AuthUser } from "../common/auth.decorators";
import { TasksService } from "../tasks/tasks.service";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const MCP_PROTOCOL_VERSION = "2025-03-26";

@Injectable()
export class McpService {
  constructor(
    @Inject(TasksService) private readonly tasksService: TasksService,
  ) {}

  getToolsList() {
    return [
      {
        name: "get_meta",
        description:
          "获取当前登录用户的 WPS 绑定信息（姓名、默认岗位、WPS ID）以及系统有效字典（公司、模块、状态、类型、优先级、人员列表）。新建任务前应先调用以对齐枚举。",
        inputSchema: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      },
      {
        name: "search_tasks",
        description:
          "查询本地 MySQL 任务台账（支持按公司、模块、状态、处理人、关键词或 mineOnly=true 仅查本人任务），用于查重与确认任务编号。",
        inputSchema: {
          type: "object",
          properties: {
            q: { type: "string", description: "功能名称/描述/模块关键词" },
            company: { type: "string", description: "公司名称，需匹配 get_meta 返回" },
            module: { type: "string", description: "功能模块名称" },
            status: { type: "string", description: "状态名称，多个可用逗号分隔" },
            owner: { type: "string", description: "处理人姓名" },
            mineOnly: {
              type: "boolean",
              description: "为 true 时自动按当前用户绑定的 wpsOwnerName 筛选本人任务",
            },
            overdue: { type: "boolean", description: "仅看逾期任务" },
            page: { type: "number", description: "页码，默认 1" },
            size: { type: "number", description: "每页条数，默认 20，最大 100" },
          },
          additionalProperties: false,
        },
      },
      {
        name: "get_task",
        description: "按记录 ID（如 UH 或 #UH）查询单条任务详情与变更历史。",
        inputSchema: {
          type: "object",
          properties: {
            id: { type: "string", description: "WPS 记录 ID（如 UH 或 #UH）" },
          },
          required: ["id"],
          additionalProperties: false,
        },
      },
      {
        name: "create_task",
        description:
          "创建产研任务并同步写入 WPS 总表。未显式传负责人时，自动按当前 API Key 绑定用户的 WPS 处理人与默认岗位归属到本人名下。默认 confirm=false 仅返回 dry-run 预览与相似任务查重，用户确认后再传 confirm=true 真正写入。",
        inputSchema: {
          type: "object",
          properties: {
            company: { type: "string", description: "所属公司（必填，需与 get_meta 一致）" },
            feature: { type: "string", description: "功能名称（必填）" },
            module: { type: "string", description: "功能模块" },
            description: { type: "string", description: "功能/业务描述" },
            status: { type: "string", description: "初始状态，默认 待评审" },
            type: { type: "string", description: "任务类型，如 需求 / 迭代 / BUG" },
            priority: { type: "string", description: "优先级：P0 / P1 / P2 / P3" },
            uatPlan: { type: "string", description: "计划发布 UAT 日期（YYYY-MM-DD）" },
            ownerProduct: { type: "string", description: "产品负责人姓名（可选，未传任意负责人时自动归属本人）" },
            ownerBackend: { type: "string", description: "后端负责人姓名（可选）" },
            ownerFrontend: { type: "string", description: "前端负责人姓名（可选）" },
            ownerTest: { type: "string", description: "测试人员姓名（可选）" },
            confirm: {
              type: "boolean",
              description: "默认 false（仅预览+查重）；确认无误后传 true 写入 WPS",
            },
          },
          required: ["company", "feature"],
          additionalProperties: false,
        },
      },
      {
        name: "update_task",
        description:
          "修改已有任务的状态、进度、描述或计划 UAT 并写回 WPS。默认 confirm=false 返回 diff 预览，确认后传 confirm=true 真正写入。",
        inputSchema: {
          type: "object",
          properties: {
            id: { type: "string", description: "WPS 记录 ID（如 UH 或 #UH）" },
            fields: {
              type: "object",
              description: `允许修改的字段：${WRITABLE_FIELDS.join(", ")}`,
              additionalProperties: true,
            },
            confirm: {
              type: "boolean",
              description: "默认 false（dry-run 预览 diff）；确认后传 true 写入 WPS",
            },
            rev: { type: "number", description: "乐观锁版本号（可选，从 get_task 获取）" },
          },
          required: ["id", "fields"],
          additionalProperties: false,
        },
      },
    ];
  }

  private assertAuthenticated(user?: AuthUser): AuthUser {
    if (!user || user.id <= 0) {
      throw new UnauthorizedException(
        "访问 /mcp 必须提供有效的个人 API Key（Authorization: Bearer immp_k_...）",
      );
    }
    return user;
  }

  private normalizeId(rawId: unknown): string {
    return String(rawId ?? "").trim().replace(/^#/, "");
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
    user: AuthUser,
  ): Promise<unknown> {
    switch (name) {
      case "get_meta": {
        const meta = await this.tasksService.meta(user);
        const mePerson = user.wpsOwnerName
          ? meta.people.find((p) => p.name === user.wpsOwnerName)
          : undefined;
        return {
          currentUser: {
            username: user.username,
            displayName: user.displayName,
            wpsOwnerName: user.wpsOwnerName,
            wpsUserId: mePerson?.wpsUserId ?? null,
            defaultOwnerRole: user.defaultOwnerRole,
          },
          ...meta,
        };
      }

      case "search_tasks": {
        const mineOnly = Boolean(args.mineOnly);
        if (mineOnly && !user.wpsOwnerName) {
          throw new Error(
            "当前账号尚未绑定 WPS 处理人，无法使用 mineOnly=true，请先在 BI 个人信息页绑定",
          );
        }
        const size = Math.min(Math.max(Number(args.size) || 20, 1), 100);
        return this.tasksService.query(
          {
            q: args.q,
            company: args.company,
            module: args.module,
            status: args.status,
            owner: mineOnly ? user.wpsOwnerName : args.owner,
            overdue: args.overdue,
            page: args.page ?? 1,
            size,
          },
          user,
        );
      }

      case "get_task": {
        const id = this.normalizeId(args.id);
        if (!id) throw new Error("缺少任务记录 ID");
        const [task, history] = await Promise.all([
          this.tasksService.getById(id, user),
          this.tasksService.getHistory(id, user),
        ]);
        return { task, history: history.items.slice(0, 20) };
      }

      case "create_task": {
        const confirm = args.confirm === true;
        return this.tasksService.createTask({ ...args, confirm }, user);
      }

      case "update_task": {
        const id = this.normalizeId(args.id);
        if (!id) throw new Error("缺少任务记录 ID");
        const confirm = args.confirm === true;
        return this.tasksService.patchTask(
          id,
          { fields: args.fields, confirm, rev: args.rev },
          user,
        );
      }

      default:
        throw new Error(`未知工具：${name}`);
    }
  }

  async handleRpc(
    rawBody: unknown,
    user?: AuthUser,
  ): Promise<{ status: number; payload: unknown | null }> {
    const authed = this.assertAuthenticated(user);
    const req = (rawBody ?? {}) as JsonRpcRequest;
    const id = req.id ?? null;
    const method = req.method;

    if (!method || typeof method !== "string") {
      return {
        status: 400,
        payload: {
          jsonrpc: "2.0",
          id,
          error: { code: -32600, message: "Invalid JSON-RPC request" },
        },
      };
    }

    if (method === "notifications/initialized" || method.startsWith("notifications/")) {
      return { status: 202, payload: null };
    }

    try {
      let result: unknown;
      if (method === "initialize") {
        result = {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "rd-task-bi-mcp", version: "0.1.0" },
        };
      } else if (method === "ping") {
        result = {};
      } else if (method === "tools/list") {
        result = { tools: this.getToolsList() };
      } else if (method === "tools/call") {
        const params = (req.params ?? {}) as {
          name?: string;
          arguments?: Record<string, unknown>;
        };
        if (!params.name) {
          return {
            status: 200,
            payload: {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "Missing tool name" },
            },
          };
        }
        try {
          const toolResult = await this.callTool(
            params.name,
            params.arguments ?? {},
            authed,
          );
          result = {
            content: [
              { type: "text", text: JSON.stringify(toolResult, null, 2) },
            ],
            isError: false,
          };
        } catch (err) {
          result = {
            content: [
              {
                type: "text",
                text: (err as Error)?.message ?? String(err),
              },
            ],
            isError: true,
          };
        }
      } else {
        return {
          status: 200,
          payload: {
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Method not found: ${method}` },
          },
        };
      }

      return {
        status: 200,
        payload: { jsonrpc: "2.0", id, result },
      };
    } catch (err) {
      return {
        status: 200,
        payload: {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32603,
            message: (err as Error)?.message ?? "Internal error",
          },
        },
      };
    }
  }
}
