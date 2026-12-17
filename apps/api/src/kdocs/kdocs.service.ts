import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Injectable, Logger } from "@nestjs/common";
import { ENV } from "../config/env";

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

  private async call(
    args: Record<string, unknown>,
    timeout = 120_000,
    service = "dbsheet",
  ): Promise<any> {
    const payload = JSON.stringify(args);
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      const started = Date.now();
      try {
        const { stdout } = await execFileAsync(
          ENV.kdocsCli,
          [service, String(args.command), "--args", payload],
          {
            timeout,
            maxBuffer: 64 * 1024 * 1024,
            windowsHide: process.platform === "win32",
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
        lastError = err;
        const waitMs = 1500 * Math.pow(2, attempt);
        this.logger.warn(
          `${String(args.command)} 第 ${attempt + 1} 次尝试失败，${waitMs}ms 后重试: ${(err as Error)?.message ?? err}`,
        );
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("kdocs 调用失败");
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
    const fileId = this.requireFileId();
    const out: Record<string, AttachmentRef[]> = {};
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
        const raw = (rec.fields ?? {})["附件"];
        const arr = Array.isArray(raw) ? raw : [];
        const files = arr
          .map((a: any) => ({
            name: String(a?.fileName ?? ""),
            type: String(a?.type ?? ""),
            size: Number(a?.size ?? 0),
            uploadId: String(a?.uploadId ?? ""),
          }))
          .filter((a) => a.uploadId);
        if (files.length) out[rec.id] = files;
      }
      offset = det.offset ?? "";
      if (!offset || !(det.records ?? []).length) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    return out;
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
