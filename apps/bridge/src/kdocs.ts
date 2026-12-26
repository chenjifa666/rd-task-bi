/**
 * kdocs-cli 适配器：把 CLI 子进程封成 Promise 接口。
 * 浏览器不能直接调 CLI（无进程权限、无 CORS、凭据在系统密钥链），所以必须由这个本地桥代劳。
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

/** 本机代理（127.0.0.1:7897）不可用时 CLI 会一直握手超时，所以子进程一律清空代理变量 */
const CLEAN_ENV = {
  ...process.env,
  HTTP_PROXY: "",
  HTTPS_PROXY: "",
  ALL_PROXY: "",
  http_proxy: "",
  https_proxy: "",
  all_proxy: "",
  NO_PROXY: "*",
};

try {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
} catch {
  /* .env.local 可选；没有就直接读进程环境变量 */
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `缺少环境变量 ${name}：请在项目根目录创建 .env.local（参考 .env.example），或直接设置该变量。`,
    );
  }
  return value;
}

export const CONFIG = {
  cli:
    process.env.KDOCS_CLI ||
    path.join(os.homedir(), ".local", "bin", "kdocs-cli.exe"),
  get fileId(): string {
    return requiredEnv("KDOCS_FILE_ID");
  },
  sheetTasks: Number(process.env.KDOCS_SHEET || 5),
  port: Number(process.env.BRIDGE_PORT || 8788),
};

export interface WpsRecord {
  id: string;
  fields: Record<string, unknown>;
}

export interface RecordsPage {
  records: WpsRecord[];
  offset: string;
  hasMore: boolean;
}

let chain: Promise<unknown> = Promise.resolve();
/** kdocs 有限频（429001/429002），所有调用串行化，避免自己把自己熔断 */
export function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
}

async function call(args: Record<string, unknown>, timeout = 120_000, service = "dbsheet"): Promise<any> {
  const payload = JSON.stringify(args);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const started = Date.now();
      const { stdout } = await run(
        CONFIG.cli,
        [service, args.command as string, "--args", payload],
        { timeout, maxBuffer: 64 * 1024 * 1024, windowsHide: true, env: CLEAN_ENV },
      );
      const json = JSON.parse(stdout);
      console.log(
        `[kdocs] ${args.command} ${Date.now() - started}ms ->`,
        json?.detail ? "ok" : JSON.stringify(json).slice(0, 160),
      );
      return json;
    } catch (e) {
      lastErr = e;
      const msg = String((e as any)?.message ?? e);
      // 只对网络类瞬时错误重试；业务错误（限频/权限/参数）立即抛出，避免 429 越试越糟
      const transient = /TLS handshake timeout|Client\.Timeout|ECONNRESET|socket hang up|connection reset|i\/o timeout/i.test(msg);
      if (!transient) throw e;
      console.warn(`[kdocs] ${args.command} attempt ${attempt + 1} failed: ${msg.slice(0, 160)}`);
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastErr ?? new Error("kdocs 调用失败");
}

export async function listRecords(
  pageSize = 200,
  sheetId = CONFIG.sheetTasks,
): Promise<WpsRecord[]> {
  const all: WpsRecord[] = [];
  let offset = "";
  for (let page = 0; page < 60; page++) {
    const data = await enqueue(() =>
      call({
        command: "list-records",
        file_id: CONFIG.fileId,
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

export async function updateRecord(
  recordId: string,
  fields: Record<string, unknown>,
  sheetId = CONFIG.sheetTasks,
) {
  return enqueue(() =>
    call({
      command: "update-records",
      file_id: CONFIG.fileId,
      sheet_id: sheetId,
      records: [{ id: recordId, fields }],
    }),
  );
}

export async function createRecord(
  fields: Record<string, unknown>,
  sheetId = CONFIG.sheetTasks,
) {
  return enqueue(() =>
    call({
      command: "create-records",
      file_id: CONFIG.fileId,
      sheet_id: sheetId,
      records: [{ fields }],
    }),
  );
}

export async function deleteRecord(recordId: string, sheetId = CONFIG.sheetTasks) {
  return enqueue(() =>
    call({
      command: "delete-records",
      file_id: CONFIG.fileId,
      sheet_id: sheetId,
      records: [recordId],
    }),
  );
}

/** 只取附件列（text_value=original 才会返回 uploadId/size/type 这些结构） */
export async function listAttachments(
  sheetId = CONFIG.sheetTasks,
): Promise<Record<string, AttachmentRef[]>> {
  const out: Record<string, AttachmentRef[]> = {};
  let offset = "";
  for (let page = 0; page < 60; page++) {
    const data = await enqueue(() =>
      call({
        command: "list-records",
        file_id: CONFIG.fileId,
        sheet_id: sheetId,
        page_size: 200,
        offset,
        // 注意：这里不能限定 fields=["附件"]，实测该组合会把附件列过滤成空对象，
        // 必须拉全量字段 + text_value=original 才能拿到 uploadId。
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

export interface AttachmentRef {
  name: string;
  type: string;
  size: number;
  uploadId: string;
}

/** 附件下载地址（有时效，不能长期缓存 URL；但 uploadId 对应的内容是不变的） */
export async function attachmentUrl(uploadId: string): Promise<string> {
  const data = await enqueue(() =>
    call({ command: "download-attachment", file_id: CONFIG.fileId, attachment_id: uploadId },
         120_000, "drive"),
  );
  const url = data?.detail?.download_url ?? data?.download_url;
  if (!url) throw new Error("拿不到附件下载地址");
  return url;
}

/**
 * 全量字段 + text_value=original：只有这种组合下，负责人类单元格才会返回
 * {id, nickName} 结构（默认只给姓名文本，拿不到用户 id）。
 */
export async function listOriginal(): Promise<WpsRecord[]> {
  const all: WpsRecord[] = [];
  let offset = "";
  for (let page = 0; page < 8; page++) {
    const data = await enqueue(() =>
      call({
        command: "list-records",
        file_id: CONFIG.fileId,
        sheet_id: CONFIG.sheetTasks,
        page_size: 200,
        offset,
        text_value: "original",
      }, 60_000),
    );
    const det = data?.detail ?? {};
    all.push(...(det.records ?? []));
    offset = det.offset ?? "";
    if (!offset || !(det.records ?? []).length) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return all;
}
