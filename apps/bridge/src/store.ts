/** 本地缓存 + 查询。没有数据库：一个 JSON 快照文件 + 内存索引。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { WpsRecord } from "./kdocs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || path.resolve(here, "../../../data");
const SNAPSHOT = path.join(DATA_DIR, "snapshot.json");

/** WPS 中文列名 → 内部字段 */
export const FIELD: Record<string, string> = {
  feature: "功能",
  description: "功能描述",
  sourceText: "原始/反馈需求",
  status: "状态",
  type: "类型",
  priority: "优先级",
  companyAll: "公司",
  module: "模块",
  platform: "平台",
  openedAt: "记录日期",
  uatPlan: "计划发布UAT",
  planStart: "产品开始时间",
  planEnd: "产品结束时间",
  releaseActual: "正式发版（生产）",
  releaseKind: "发版",
  ownerProduct: "产品负责人",
  ownerBackend: "后端负责人",
  ownerFrontend: "前端负责人",
  ownerTest: "测试人员",
  workload: "产品工作量",
  progressText: "产品进度",
  testResult: "测试结果",
  testResultRemark: "测试结果备注",
};

export interface Attachment {
  name: string;
  type: string;
  size: number;
  uploadId: string;
}

export interface Task {
  id: string;
  company: string;
  companyAll: string;
  module: string;
  feature: string;
  description: string;
  sourceText: string;
  status: string;
  type: string;
  priority: string;
  platform: string;
  ownerProduct: string;
  ownerBackend: string;
  ownerFrontend: string;
  ownerTest: string;
  openedAt: string | null;
  uatPlan: string | null;
  planStart: string | null;
  planEnd: string | null;
  releaseActual: string | null;
  releaseKind: string;
  workload: string;
  progressText: string;
  testResult: string;
  testResultRemark: string;
  attachments: Attachment[];
  raw: Record<string, unknown>;
}

export const txt = (v: unknown): string => {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(txt).filter(Boolean).join(",");
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return String(o.name ?? o.text ?? o.title ?? "");
  }
  return String(v).trim();
};

export const dateOf = (v: unknown): string | null => {
  const s = txt(v);
  if (!s || ["-", "—", "/"].includes(s)) return null;
  const m = s.replace(/[年月]/g, "-").replace(/日/g, "").replace(/[./]/g, "-").split(" ")[0];
  const p = m.split("-").filter(Boolean).map(Number);
  if (p.length === 3) return `${p[0]}-${String(p[1]).padStart(2, "0")}-${String(p[2]).padStart(2, "0")}`;
  if (p.length === 2) {
    const y = new Date().getFullYear();
    return `${y}-${String(p[0]).padStart(2, "0")}-${String(p[1]).padStart(2, "0")}`;
  }
  return null;
};

export function mapRecord(rec: WpsRecord): Task {
  const f = rec.fields ?? {};
  const companyAll = txt(f[FIELD.companyAll]);
  return {
    id: rec.id,
    company: companyAll.split(",")[0]?.trim() ?? "",
    companyAll,
    module: txt(f[FIELD.module]),
    feature: txt(f[FIELD.feature]) || `(未命名 ${rec.id})`,
    description: txt(f[FIELD.description]),
    sourceText: txt(f[FIELD.sourceText]),
    status: txt(f[FIELD.status]) || "待评审",
    type: txt(f[FIELD.type]) || "迭代",
    priority: txt(f[FIELD.priority]).replace(/\s/g, "").toUpperCase() || "P2",
    platform: txt(f[FIELD.platform]),
    ownerProduct: txt(f[FIELD.ownerProduct]),
    ownerBackend: txt(f[FIELD.ownerBackend]),
    ownerFrontend: txt(f[FIELD.ownerFrontend]),
    ownerTest: txt(f[FIELD.ownerTest]),
    openedAt: dateOf(f[FIELD.openedAt]),
    uatPlan: dateOf(f[FIELD.uatPlan]),
    planStart: dateOf(f[FIELD.planStart]),
    planEnd: dateOf(f[FIELD.planEnd]),
    releaseActual: dateOf(f[FIELD.releaseActual]),
    releaseKind: txt(f[FIELD.releaseKind]),
    workload: txt(f[FIELD.workload]),
    progressText: txt(f[FIELD.progressText]),
    testResult: txt(f[FIELD.testResult]),
    testResultRemark: txt(f[FIELD.testResultRemark]),
    attachments: [],
    raw: f as Record<string, unknown>,
  };
}

export const today = () => new Date().toISOString().slice(0, 10);

export function isDone(s: string) {
  return s.startsWith("已发布");
}
export function isSuspended(s: string) {
  return s === "已挂起";
}
export function overdueDays(t: Task, now = today()): number {
  if (!t.uatPlan || isDone(t.status) || isSuspended(t.status)) return 0;
  const d = Math.round((Date.parse(now) - Date.parse(t.uatPlan)) / 864e5);
  return d > 0 ? d : 0;
}

const SORTABLE = new Set(["uatPlan", "openedAt", "priority", "status", "id", "company"]);

export interface QueryParams {
  q?: string;
  company?: string;
  status?: string | string[];
  owner?: string;
  module?: string;
  type?: string;
  priority?: string;
  overdue?: boolean;
  uatDates?: string[];
  uatFrom?: string;
  uatTo?: string;
  page?: number;
  size?: number;
  sort?: string;
  order?: "asc" | "desc";
}

class TaskStore {
  tasks: Task[] = [];
  lastSyncAt: string | null = null;
  syncing = false;
  syncError: string | null = null;

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(SNAPSHOT, "utf8"));
      this.tasks = (raw.tasks ?? []).map((task: Task) => ({
        ...task,
        planStart: task.planStart ?? dateOf(task.raw?.[FIELD.planStart]),
        planEnd: task.planEnd ?? dateOf(task.raw?.[FIELD.planEnd]),
        testResultRemark: task.testResultRemark ?? txt(task.raw?.[FIELD.testResultRemark]),
      }));
      this.lastSyncAt = raw.lastSyncAt ?? null;
      console.log(`[store] 载入快照 ${this.tasks.length} 条 @ ${this.lastSyncAt}`);
    } catch {
      console.log("[store] 无快照，等待首次同步");
    }
  }

  save() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      SNAPSHOT,
      JSON.stringify({ lastSyncAt: this.lastSyncAt, count: this.tasks.length, tasks: this.tasks }),
    );
  }

  replaceAll(records: WpsRecord[]) {
    this.tasks = records.map(mapRecord);
    this.lastSyncAt = new Date().toISOString();
    this.save();
  }

  /** 附件元数据单独一趟拉取后合并（主表接口默认只给文件名，不给 uploadId） */
  applyAttachments(map: Record<string, Attachment[]>) {
    for (const t of this.tasks) {
      t.attachments = map[t.id] ?? [];
    }
    this.save();
  }

  get(id: string) {
    return this.tasks.find((t) => t.id === id);
  }

  upsert(task: Task) {
    const i = this.tasks.findIndex((t) => t.id === task.id);
    if (i >= 0) this.tasks[i] = task;
    else this.tasks.unshift(task);
    this.save();
  }

  query(p: QueryParams) {
    const kw = (p.q ?? "").trim().toLowerCase();
    const statusSet = new Set(
      (Array.isArray(p.status) ? p.status : String(p.status ?? "").split(","))
        .map((s) => s.trim())
        .filter(Boolean),
    );
    let rows = this.tasks.filter((t) => {
      if (p.company && t.company !== p.company) return false;
      if (statusSet.size && !statusSet.has(t.status)) return false;
      if (p.module && t.module !== p.module) return false;
      if (p.type && t.type !== p.type) return false;
      if (p.priority && t.priority !== p.priority) return false;
      if (p.owner && ![t.ownerProduct, t.ownerBackend, t.ownerFrontend, t.ownerTest].includes(p.owner))
        return false;
      if (p.overdue && overdueDays(t) <= 0) return false;
      if (p.uatDates?.length) {
        if (!t.uatPlan || !p.uatDates.includes(t.uatPlan)) return false;
      }
      if (p.uatFrom) {
        if (!t.uatPlan || t.uatPlan < p.uatFrom) return false;
      }
      if (p.uatTo) {
        if (!t.uatPlan || t.uatPlan > p.uatTo) return false;
      }
      if (kw) {
        const hay = `${t.feature} ${t.description} ${t.company} ${t.ownerProduct} ${t.module}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    const sort = SORTABLE.has(p.sort ?? "") ? p.sort! : "uatPlan";
    const dir = p.order === "desc" ? -1 : 1;
    const val = (t: Task) => (t as any)[sort] ?? "";
    rows = rows.sort((a, b) => {
      const av = val(a), bv = val(b);
      if (av === bv) return 0;
      if (av === "" || av == null) return 1; // 空值永远排最后
      if (bv === "" || bv == null) return -1;
      return (av > bv ? 1 : -1) * dir;
    });

    const total = rows.length;
    const size = Math.min(Math.max(Number(p.size) || 50, 1), 500);
    const page = Math.max(Number(p.page) || 1, 1);
    const items = rows.slice((page - 1) * size, page * size).map((t) => ({ ...t, overdueDays: overdueDays(t) }));
    return { total, page, size, items, fetchedAt: this.lastSyncAt };
  }

  stats() {
    const byStatus: Record<string, number> = {};
    let overdue = 0, dev = 0, todo = 0, done = 0, week = 0;
    const now = Date.now();
    for (const t of this.tasks) {
      byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
      if (isDone(t.status)) done++;
      else if (isSuspended(t.status)) { /* 挂起不计 */ }
      else if (t.status === "开发中" || t.status === "排查中") dev++;
      else todo++;
      if (overdueDays(t) > 0) overdue++;
      if (t.releaseActual) {
        const d = Date.parse(t.releaseActual);
        if (d >= now - 864e5 && d <= now + 6 * 864e5) week++;
      }
    }
    return { total: this.tasks.length, byStatus, overdue, dev, todo, done, week };
  }

  uatDateCounts() {
    const counts = new Map<string, number>();
    for (const t of this.tasks) {
      if (t.uatPlan) counts.set(t.uatPlan, (counts.get(t.uatPlan) ?? 0) + 1);
    }
    const items = [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));
    return { items, total: this.tasks.filter((t) => t.uatPlan).length };
  }

  people() {
    const map = new Map<string, any>();
    for (const t of this.tasks) {
      if (!t.ownerProduct) continue;
      const k = t.ownerProduct;
      const row = map.get(k) ?? { owner: k, total: 0, todo: 0, dev: 0, done: 0, late: 0 };
      row.total++;
      if (isDone(t.status)) row.done++;
      else if (t.status === "开发中" || t.status === "排查中") row.dev++;
      else if (!isSuspended(t.status)) row.todo++;
      if (overdueDays(t) > 0) row.late++;
      map.set(k, row);
    }
    const items = [...map.values()].sort((a, b) => b.late - a.late || b.total - a.total);
    return { items, people: items.length };
  }

  meta() {
    const uniq = (fn: (t: Task) => string) =>
      [...new Set(this.tasks.map(fn).filter(Boolean))].sort();
    const count = (fn: (t: Task) => string) => {
      const m: Record<string, number> = {};
      for (const t of this.tasks) {
        const k = fn(t);
        if (k) m[k] = (m[k] ?? 0) + 1;
      }
      return m;
    };

    // 人员按角色聚合：一条记录某列里可能用逗号塞了两个人（脏数据），拆开分别计数
    const roles = [
      ["product", "ownerProduct"],
      ["backend", "ownerBackend"],
      ["frontend", "ownerFrontend"],
      ["test", "ownerTest"],
    ] as const;
    const people = new Map<string, Record<string, number>>();
    for (const t of this.tasks) {
      for (const [role, field] of roles) {
        const raw = (t as any)[field] as string;
        if (!raw) continue;
        for (const name of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
          const row = people.get(name) ?? { product: 0, backend: 0, frontend: 0, test: 0, total: 0 };
          row[role] += 1;
          row.total += 1;
          people.set(name, row);
        }
      }
    }
    const peopleList = [...people.entries()]
      .map(([name, r]) => ({ name, ...r }))
      .sort((a, b) => b.total - a.total);

    return {
      companies: uniq((t) => t.company),
      modules: uniq((t) => t.module),
      owners: [...new Set(this.tasks.flatMap((t) => [t.ownerProduct, t.ownerBackend, t.ownerFrontend, t.ownerTest]).filter(Boolean))].sort(),
      statuses: uniq((t) => t.status),
      types: uniq((t) => t.type),
      priorities: ["P0", "P1", "P2", "P3"].filter((p) => this.tasks.some((t) => t.priority === p)),
      counts: {
        companies: count((t) => t.company),
        statuses: count((t) => t.status),
        owners: count((t) => t.ownerProduct),
      },
      people: peopleList,
    };
  }
}

export const store = new TaskStore();
