import { isDoneStatus, isSuspendedStatus } from "./status";

export function txt(v: unknown): string {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(txt).filter(Boolean).join(",");
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return String(o.name ?? o.nickName ?? o.text ?? o.title ?? "").trim();
  }
  return String(v).trim();
}

export interface ParsedDateResult {
  date: string | null;
  warning?: string;
}

export function parseDateSafe(v: unknown): ParsedDateResult {
  const s = txt(v);
  if (!s || ["-", "—", "/"].includes(s)) return { date: null };
  const normalized = s
    .replace(/[年月]/g, "-")
    .replace(/日/g, "")
    .replace(/[./]/g, "-")
    .split(" ")[0];
  const parts = normalized.split("-").filter(Boolean).map(Number);

  let year: number;
  let month: number;
  let day: number;

  if (parts.length === 3) {
    [year, month, day] = parts;
  } else if (parts.length === 2) {
    year = new Date().getFullYear();
    [month, day] = parts;
  } else {
    return { date: null, warning: `无法解析日期: ${s}` };
  }

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return { date: null, warning: `非法日期值: ${s}` };
  }

  if (year < 2000 || year > 2100) {
    return { date: null, warning: `日期超出合理范围(2000~2100): ${s}` };
  }

  const formatted = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { date: formatted };
}

export function dateOf(v: unknown): string | null {
  return parseDateSafe(v).date;
}

export function splitCompanies(v: unknown): string[] {
  const rawList = Array.isArray(v) ? v.map(txt) : [txt(v)];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    for (const part of item.split(/[,，、]/)) {
      const name = part.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        out.push(name);
      }
    }
  }
  return out;
}

export function splitNames(v: unknown): string[] {
  const rawList = Array.isArray(v) ? v.map(txt) : [txt(v)];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    for (const part of item.split(/[,，、/]/)) {
      const name = part.trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        out.push(name);
      }
    }
  }
  return out;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function computeOverdueDays(
  uatPlan: string | null | undefined,
  status: string,
  now = todayIso(),
): number {
  if (!uatPlan || isDoneStatus(status) || isSuspendedStatus(status)) return 0;
  const diff = Math.round((Date.parse(now) - Date.parse(uatPlan)) / 864e5);
  return diff > 0 ? diff : 0;
}

/** 规范化 JSON 序列化（按 key 排序），用于计算稳定的 raw_hash */
export function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableJson(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
}
