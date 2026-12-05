/**
 * 本地桥（Bridge）：浏览器 ⇄ kdocs-cli。
 * 不做鉴权（只监听 127.0.0.1），不连数据库，数据在内存 + data/snapshot.json。
 */
import Fastify from "fastify";
import cors from "@fastify/cors";
import fs from "node:fs";
import path from "node:path";
import {
  CONFIG, attachmentUrl, createRecord, listAttachments, listRecords, updateRecord,
} from "./kdocs";
import { DATA_DIR, FIELD, dateOf, isDone, isSuspended, mapRecord, store, txt, type Task } from "./store";

const app = Fastify({ logger: false });
await app.register(cors, { origin: true });

/** 允许通过接口修改的字段（其余一律拒绝，避免弄脏 WPS 表） */
const WRITABLE = new Set([
  "status", "priority", "type", "module", "platform",
  "feature", "description", "uatPlan", "openedAt", "sourceText",
]);

const DATE_FIELDS = new Set(["uatPlan", "openedAt", "releaseActual"]);

/** 内部值 → WPS 单元格值 */
function toWps(field: string, value: unknown): unknown {
  if (value == null || value === "") return "";
  if (DATE_FIELDS.has(field)) {
    const d = String(value).slice(0, 10).replace(/-/g, "/");
    return d;
  }
  if (field === "company") return Array.isArray(value) ? value : [String(value)];
  return value;
}

function diffOf(before: Task, patch: Record<string, unknown>) {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const [k, v] of Object.entries(patch)) {
    const cur = (before as any)[k];
    if (String(cur ?? "") !== String(v ?? "")) diff[k] = { from: cur ?? "", to: v ?? "" };
  }
  return diff;
}

/* ---------------- 只读 ---------------- */
app.get("/api/health", async () => ({
  ok: true,
  tasks: store.tasks.length,
  lastSyncAt: store.lastSyncAt,
  syncing: store.syncing,
}));

app.get("/api/meta", async () => store.meta());
app.get("/api/stats/overview", async () => ({ ...store.stats(), lastSyncAt: store.lastSyncAt }));
app.get("/api/stats/people", async () => store.people());
app.get("/api/stats/uat-dates", async () => store.uatDateCounts());

app.get("/api/tasks", async (req: any) => {
  const q = req.query ?? {};
  return store.query({
    q: q.q,
    company: q.company,
    status: typeof q.status === "string" ? q.status.split(",").filter(Boolean) : undefined,
    owner: q.owner,
    module: q.module,
    type: q.type,
    priority: q.priority,
    overdue: q.overdue === "true" || q.overdue === true,
    uatDates: typeof q.uatDates === "string" ? q.uatDates.split(",").filter(Boolean) : undefined,
    uatFrom: q.uatFrom,
    uatTo: q.uatTo,
    page: Number(q.page) || 1,
    size: Number(q.size) || 50,
    sort: q.sort,
    order: q.order === "desc" ? "desc" : "asc",
  });
});

app.get("/api/tasks/:id", async (req: any, reply) => {
  const t = store.get(req.params.id);
  if (!t) return reply.code(404).send({ error: "记录不存在" });
  return t;
});

/* ---------------- 同步 ---------------- */
app.post("/api/sync", async (_req, reply) => {
  if (store.syncing) return reply.code(409).send({ error: "同步进行中，请稍候" });
  store.syncing = true;
  store.syncError = null;
  const started = Date.now();
  try {
    const records = await listRecords();
    store.replaceAll(records);
    // 附件元数据（uploadId/type/size）需要单独一趟，失败不影响主数据
    try {
      const att = await listAttachments();
      store.applyAttachments(att);
    } catch (e: any) {
      console.warn("[sync] 附件元数据拉取失败：", e?.message ?? e);
    }
    return {
      ok: true,
      fetched: records.length,
      seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
      lastSyncAt: store.lastSyncAt,
    };
  } catch (e: any) {
    store.syncError = String(e?.message ?? e);
    return reply.code(502).send({ error: "同步失败：" + store.syncError });
  } finally {
    store.syncing = false;
  }
});

/* ---------------- 附件（磁盘缓存，uploadId 内容不可变） ---------------- */
const ATT_DIR = path.join(DATA_DIR, "att-cache");
const inflight = new Map<string, Promise<Buffer>>();

function mimeOf(id: string) {
  for (const t of store.tasks) {
    const a = t.attachments.find((x) => x.uploadId === id);
    if (a && a.type.startsWith("image/")) return a.type;
  }
  return "image/png";
}

async function fetchAttachment(id: string): Promise<Buffer> {
  const cached = path.join(ATT_DIR, id);
  if (fs.existsSync(cached)) return fs.readFileSync(cached);
  if (inflight.has(id)) return inflight.get(id)!;
  const job = (async () => {
    const url = await attachmentUrl(id);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`附件下载失败 HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(ATT_DIR, { recursive: true });
    fs.writeFileSync(cached, buf);
    return buf;
  })().finally(() => inflight.delete(id));
  inflight.set(id, job);
  return job;
}

app.get("/api/att/:id", async (req: any, reply) => {
  const id = String(req.params.id);
  try {
    const buf = await fetchAttachment(id);
    return reply
      .header("content-type", mimeOf(id))
      .header("cache-control", "public, max-age=31536000, immutable")
      .send(buf);
  } catch (e: any) {
    return reply.code(404).send({ error: String(e?.message ?? e) });
  }
});

app.get("/api/sync/status", async () => ({
  syncing: store.syncing,
  lastSyncAt: store.lastSyncAt,
  count: store.tasks.length,
  error: store.syncError,
}));

/* ---------------- 写（直接落到 WPS，再回写本地缓存） ---------------- */
app.patch("/api/tasks/:id", async (req: any, reply) => {
  const before = store.get(req.params.id);
  if (!before) return reply.code(404).send({ error: "记录不存在" });

  const body = (req.body ?? {}) as { fields?: Record<string, unknown>; confirm?: boolean };
  const patch = body.fields ?? {};
  const bad = Object.keys(patch).filter((k) => !WRITABLE.has(k));
  if (bad.length) return reply.code(400).send({ error: `不可修改的字段：${bad.join(", ")}` });
  if (!Object.keys(patch).length) return reply.code(400).send({ error: "没有要修改的字段" });

  const diff = diffOf(before, patch);
  if (!Object.keys(diff).length) return { changed: false, task: before, diff };
  if (!body.confirm) return { dryRun: true, diff, needConfirm: true };

  const wpsFields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) wpsFields[FIELD[k] ?? k] = toWps(k, v);

  try {
    await updateRecord(before.id, wpsFields);
  } catch (e: any) {
    return reply.code(502).send({ error: "写入 WPS 失败：" + String(e?.message ?? e) });
  }

  // 回读校验：以 WPS 返回的为准
  const fresh = (await listRecords()).find((r) => r.id === before.id);
  const task = fresh ? mapRecord(fresh) : { ...before, ...patch } as Task;
  store.upsert(task);
  return { changed: true, diff, task };
});

app.post("/api/tasks", async (req: any, reply) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const company = txt(b.company);
  const feature = txt(b.feature);
  if (!company || !feature) return reply.code(400).send({ error: "company 与 feature 必填" });

  const fields: Record<string, unknown> = {
    [FIELD.companyAll]: [company],
    [FIELD.feature]: feature,
    [FIELD.status]: txt(b.status) || "待评审",
    [FIELD.type]: txt(b.type) || "需求",
    [FIELD.priority]: txt(b.priority) || "P2",
  };
  if (txt(b.module)) fields[FIELD.module] = txt(b.module);
  if (txt(b.description)) fields[FIELD.description] = txt(b.description);
  if (txt(b.uatPlan)) fields[FIELD.uatPlan] = toWps("uatPlan", b.uatPlan);

  try {
    const res = await createRecord(fields);
    const all = await listRecords();
    store.replaceAll(all);
    const created = all[all.length - 1];
    return { created: true, id: created?.id ?? null, record: created, raw: res };
  } catch (e: any) {
    return reply.code(502).send({ error: "新建失败（可能是字段类型不匹配）：" + String(e?.message ?? e) });
  }
});

/** 软删除：把状态改成「已挂起」。真删（delete-records）暂不开放，避免误删生产数据 */
app.delete("/api/tasks/:id", async (req: any, reply) => {
  const t = store.get(req.params.id);
  if (!t) return reply.code(404).send({ error: "记录不存在" });
  if (isSuspended(t.status)) return { changed: false, task: t, note: "已经是挂起状态" };
  try {
    await updateRecord(t.id, { [FIELD.status]: "已挂起" });
    const task = { ...t, status: "已挂起" };
    store.upsert(task);
    return { changed: true, task };
  } catch (e: any) {
    return reply.code(502).send({ error: "挂起失败：" + String(e?.message ?? e) });
  }
});

/* ---------------- 启动 ---------------- */
store.load();
await app.listen({ port: CONFIG.port, host: "127.0.0.1" });
console.log(`[bridge] http://127.0.0.1:${CONFIG.port}  (快照 ${store.tasks.length} 条)`);

if (!store.tasks.length) {
  console.log("[bridge] 无快照，后台开始首次同步…");
  listRecords()
    .then((r) => {
      store.replaceAll(r);
      console.log(`[bridge] 首次同步完成 ${r.length} 条`);
    })
    .catch((e) => console.error("[bridge] 首次同步失败", e));
}
