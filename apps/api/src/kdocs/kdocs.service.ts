import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { Injectable, Logger } from "@nestjs/common";
import { ENV } from "../config/env";

export interface KdocsExecOpts {
  cliPath?: string;
  token?: string;
  homeDir?: string;
}

const execFileAsync = promisify(execFile);

export interface WpsRecord {
  id: string;
  fields: Record<string, unknown>;
}

export interface AttachmentRef {
  name: string;
  type: string;
  size: number;
  uploadId: string;
}

export interface KdocsAdapter {
  listRecords(pageSize?: number, sheetId?: number): Promise<WpsRecord[]>;
  listAttachments(sheetId?: number): Promise<Record<string, AttachmentRef[]>>;
  createRecord(fields: Record<string, unknown>, sheetId?: number): Promise<any>;
  updateRecord(
    recordId: string,
    fields: Record<string, unknown>,
    sheetId?: number,
  ): Promise<any>;
  deleteRecord(recordId: string, sheetId?: number): Promise<any>;
  attachmentUrl(uploadId: string): Promise<string>;
}

@Injectable()
export class KdocsService implements KdocsAdapter {
  private readonly logger = new Logger(KdocsService.name);
  private chain: Promise<unknown> = Promise.resolve();

  private requireFileId(): string {
    if (!ENV.kdocsFileId) {
      throw new Error("缺少环境变量 KDOCS_FILE_ID，无法读写 WPS 多维表格");
    }
    return ENV.kdocsFileId;
  }

  /** kdocs 存在 429001/429002 限频，所有 CLI 调用串行排队 */
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.chain.then(fn, fn);
    this.chain = next.catch(() => undefined);
    return next;
  }

  private formatCliError(err: unknown): { message: string; retryable: boolean } {
    const combined = [
      String((err as any)?.stderr ?? ""),
      String((err as any)?.stdout ?? ""),
      String((err as any)?.message ?? err ?? ""),
    ].join("\n");
    if (/permissionDenied/i.test(combined)) {
      return {
        message:
          "当前 WPS 授权账号对该多维表格仅有只读权限（permissionDenied），请在文档协作者中为其开通「可编辑」权限，或改用有编辑权限的账号执行 kdocs-cli auth login",
        retryable: false,
      };
    }
    if (/"code"\s*:\s*401|Unauthorized/i.test(combined)) {
      return {
        message:
          "当前 WPS 登录凭证已过期或未授权（401 Unauthorized），请重新执行 kdocs-cli auth login",
        retryable: false,
      };
    }
    if (/Failed due to field|Unknown enum|"code"\s*:\s*400\d*/i.test(combined)) {
      const m = combined.match(/\{[^{}]*"code"\s*:\s*\d+[\s\S]*\}/);
      return {
        message: m ? `WPS 参数拒绝：${m[0].slice(0, 260)}` : combined.slice(0, 260),
        retryable: false,
      };
    }
    return {
      message: (err as Error)?.message ?? String(err),
      retryable: true,
    };
  }

  private async call(
    args: Record<string, unknown>,
    timeout = 120_000,
    service = "dbsheet",
    execOpts?: KdocsExecOpts,
  ): Promise<any> {
    const payload = JSON.stringify(args);
    const cli = execOpts?.cliPath || ENV.kdocsCli;
    const childEnv: NodeJS.ProcessEnv = { ...process.env };
    if (execOpts?.token) {
      childEnv.KINGSOFT_DOCS_TOKEN = execOpts.token;
    }
    if (execOpts?.homeDir) {
      childEnv.HOME = execOpts.homeDir;
      childEnv.USERPROFILE = execOpts.homeDir;
      childEnv.XDG_CONFIG_HOME = path.join(execOpts.homeDir, ".config");
      childEnv.XDG_DATA_HOME = path.join(execOpts.homeDir, ".local", "share");
    }

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      const started = Date.now();
      try {
        const { stdout } = await execFileAsync(
          cli,
          [service, String(args.command), "--args", payload],
          {
            timeout,
            maxBuffer: 64 * 1024 * 1024,
            windowsHide: process.platform === "win32",
            env: childEnv,
          },
        );
        const json = JSON.parse(stdout);
        const errCode = Number(json?.code ?? 0);
        if (errCode === 429001 || errCode === 429002) {
          throw new Error(`WPS 限频(${errCode}): ${json?.msg ?? "rate limit"}`);
        }
        this.logger.log(
          `${String(args.command)} ${Date.now() - started}ms -> ${json?.detail ? "ok" : JSON.stringify(json).slice(0, 120)}`,
        );
        return json;
      } catch (err) {
        const parsed = this.formatCliError(err);
        lastError = new Error(parsed.message);
        if (!parsed.retryable || attempt >= 2) {
          throw lastError;
        }
        const waitMs = 1500 * Math.pow(2, attempt);
        this.logger.warn(
          `${String(args.command)} 第 ${attempt + 1} 次尝试失败，${waitMs}ms 后重试: ${parsed.message}`,
        );
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("kdocs 调用失败");
  }

  /**
   * 通用入口：复用串行队列与 429 退避，供 sheet / drive 等非多维表格服务调用。
   * 支持通过 execOpts 传入独立的 CLI 路径、Token 或 HOME 密钥链目录，避免与主任务表账号冲突。
   */
  async invokeService(
    service: string,
    args: Record<string, unknown>,
    timeout = 120_000,
    execOpts?: KdocsExecOpts,
  ): Promise<any> {
    return this.enqueue(() => this.call(args, timeout, service, execOpts));
  }

  async listRecords(pageSize = 200, sheetId = ENV.kdocsSheet): Promise<WpsRecord[]> {
    const fileId = this.requireFileId();
    const all: WpsRecord[] = [];
    let offset = "";
    for (let page = 0; page < 60; page++) {
      const data = await this.enqueue(() =>
        this.call({
          command: "list-records",
          file_id: fileId,
          sheet_id: sheetId,
          page_size: pageSize,
          offset,
        }),
      );
      const detail = data?.detail ?? {};
      const records: WpsRecord[] = detail.records ?? [];
      all.push(...records);
      offset = detail.offset ?? "";
      if (!offset || records.length === 0) break;
    }
    return all;
  }

  private parseCompoundFields(
    rawFields: Record<string, unknown>,
    contacts?: Record<string, string>,
  ): { fields: Record<string, unknown>; attachments: AttachmentRef[] } {
    const contactCols = new Set([
      "产品负责人",
      "后端负责人",
      "前端负责人",
      "测试人员",
      "用例编写人员",
      "运维负责人",
      "提出人",
    ]);

    const collectContact = (val: unknown) => {
      if (!val || !contacts) return;
      if (Array.isArray(val)) {
        for (const item of val) collectContact(item);
        return;
      }
      if (typeof val === "object") {
        const obj = val as Record<string, unknown>;
        const id = String(obj.id ?? "").trim();
        const name = String(obj.nickName ?? obj.name ?? "").trim();
        if (id && name) contacts[name] = id;
      }
    };

    const textFields: Record<string, unknown> = {};
    let attachments: AttachmentRef[] = [];

    for (const [col, cell] of Object.entries(rawFields)) {
      if (cell && typeof cell === "object" && "text" in cell) {
        const compound = cell as { text?: unknown; value?: unknown };
        textFields[col] = compound.text ?? "";
        if (contactCols.has(col)) {
          collectContact(compound.value);
        } else if (col === "附件" && Array.isArray(compound.value)) {
          attachments = compound.value
            .map((a: any) => ({
              name: String(a?.fileName ?? ""),
              type: String(a?.type ?? ""),
              size: Number(a?.size ?? 0),
              uploadId: String(a?.uploadId ?? ""),
            }))
            .filter((a) => a.uploadId);
        }
      } else {
        textFields[col] = cell;
      }
    }

    return { fields: textFields, attachments };
  }

  /** 单条 compound 拉取，供写回后快速精准回读 */
  async getRecordCompound(
    recordId: string,
    sheetId = ENV.kdocsSheet,
  ): Promise<{
    id: string;
    fields: Record<string, unknown>;
    attachments: AttachmentRef[];
  } | null> {
    const fileId = this.requireFileId();
    const data = await this.enqueue(() =>
      this.call({
        command: "get-record",
        file_id: fileId,
        sheet_id: sheetId,
        record_id: recordId,
        text_value: "compound",
      }),
    );
    const det = data?.detail;
    if (!det?.id) return null;
    const parsed = this.parseCompoundFields(det.fields ?? {});
    return {
      id: String(det.id),
      fields: parsed.fields,
      attachments: parsed.attachments,
    };
  }

  /** 单遍 compound 拉取：同时获取文本字段、附件 uploadId 与负责人 wpsUserId */
  async listRecordsCompound(
    pageSize = 1000,
    sheetId = ENV.kdocsSheet,
  ): Promise<{
    items: Array<{
      wpsRecordId: string;
      fields: Record<string, unknown>;
      attachments: AttachmentRef[];
    }>;
    contacts: Record<string, string>;
  }> {
    const fileId = this.requireFileId();
    const items: Array<{
      wpsRecordId: string;
      fields: Record<string, unknown>;
      attachments: AttachmentRef[];
    }> = [];
    const contacts: Record<string, string> = {};

    let offset = "";
    for (let page = 0; page < 60; page++) {
      const data = await this.enqueue(() =>
        this.call({
          command: "list-records",
          file_id: fileId,
          sheet_id: sheetId,
          page_size: pageSize,
          offset,
          text_value: "compound",
        }),
      );
      const det = data?.detail ?? {};
      const records: Array<{ id: string; fields?: Record<string, unknown> }> = det.records ?? [];
      for (const rec of records) {
        const parsed = this.parseCompoundFields(rec.fields ?? {}, contacts);
        items.push({
          wpsRecordId: rec.id,
          fields: parsed.fields,
          attachments: parsed.attachments,
        });
      }
      offset = det.offset ?? "";
      if (!offset || records.length === 0) break;
    }
    return { items, contacts };
  }

  async updateRecord(
    recordId: string,
    fields: Record<string, unknown>,
    sheetId = ENV.kdocsSheet,
  ) {
    const fileId = this.requireFileId();
    return this.enqueue(() =>
      this.call({
        command: "update-records",
        file_id: fileId,
        sheet_id: sheetId,
        records: [{ id: recordId, fields }],
      }),
    );
  }

  async createRecord(fields: Record<string, unknown>, sheetId = ENV.kdocsSheet) {
    const fileId = this.requireFileId();
    return this.enqueue(() =>
      this.call({
        command: "create-records",
        file_id: fileId,
        sheet_id: sheetId,
        records: [{ fields }],
      }),
    );
  }

  async deleteRecord(recordId: string, sheetId = ENV.kdocsSheet) {
    const fileId = this.requireFileId();
    return this.enqueue(() =>
      this.call({
        command: "delete-records",
        file_id: fileId,
        sheet_id: sheetId,
        records: [recordId],
      }),
    );
  }

  async listAttachments(sheetId = ENV.kdocsSheet): Promise<Record<string, AttachmentRef[]>> {
    const { attachments } = await this.listOriginalMeta(sheetId);
    return attachments;
  }

  /** 拉取原始列结构，一次遍历同时采集附件 uploadId 与人员 wpsUserId */
  async listOriginalMeta(sheetId = ENV.kdocsSheet): Promise<{
    attachments: Record<string, AttachmentRef[]>;
    contacts: Record<string, string>;
  }> {
    const fileId = this.requireFileId();
    const attachments: Record<string, AttachmentRef[]> = {};
    const contacts: Record<string, string> = {};
    const contactCols = [
      "产品负责人",
      "后端负责人",
      "前端负责人",
      "测试人员",
      "用例编写人员",
      "运维负责人",
      "提出人",
    ];

    const collectContact = (val: unknown) => {
      if (!val) return;
      if (Array.isArray(val)) {
        for (const item of val) collectContact(item);
        return;
      }
      if (typeof val === "object") {
        const obj = val as Record<string, unknown>;
        const id = String(obj.id ?? "").trim();
        const name = String(obj.nickName ?? obj.name ?? "").trim();
        if (id && name) contacts[name] = id;
      }
    };

    let offset = "";
    for (let page = 0; page < 60; page++) {
      const data = await this.enqueue(() =>
        this.call({
          command: "list-records",
          file_id: fileId,
          sheet_id: sheetId,
          page_size: 200,
          offset,
          text_value: "original",
        }),
      );
      const det = data?.detail ?? {};
      for (const rec of det.records ?? []) {
        const fields = rec.fields ?? {};
        for (const col of contactCols) collectContact(fields[col]);

        const raw = fields["附件"];
        const arr = Array.isArray(raw) ? raw : [];
        const files = arr
          .map((a: any) => ({
            name: String(a?.fileName ?? ""),
            type: String(a?.type ?? ""),
            size: Number(a?.size ?? 0),
            uploadId: String(a?.uploadId ?? ""),
          }))
          .filter((a) => a.uploadId);
        if (files.length) attachments[rec.id] = files;
      }
      offset = det.offset ?? "";
      if (!offset || !(det.records ?? []).length) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    return { attachments, contacts };
  }

  async listCollaborators(): Promise<Record<string, string>> {
    const fileId = this.requireFileId();
    const data = await this.enqueue(() =>
      this.call(
        {
          command: "list-document-collaborators",
          file_id: fileId,
          limit: 500,
        },
        120_000,
        "drive",
      ),
    );
    const users = Array.isArray(data?.data?.users) ? data.data.users : [];
    const map: Record<string, string> = {};
    for (const u of users) {
      const id = String(u?.user_id ?? "").trim();
      const name = String(u?.nickname ?? "").trim();
      if (id && name) map[name] = id;
    }
    return map;
  }

  async attachmentUrl(uploadId: string): Promise<string> {
    const fileId = this.requireFileId();
    const data = await this.enqueue(() =>
      this.call(
        {
          command: "download-attachment",
          file_id: fileId,
          attachment_id: uploadId,
        },
        120_000,
        "drive",
      ),
    );
    const url = data?.detail?.download_url ?? data?.download_url;
    if (!url) throw new Error("拿不到附件下载地址");
    return url;
  }
}
