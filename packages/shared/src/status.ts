export type StatusCategory = "DONE" | "DEV" | "TODO" | "SUSPENDED";

export interface StatusMeta {
  name: string;
  category: StatusCategory;
  sortOrder: number;
  isSuspectedTypo?: boolean;
}

export const KNOWN_STATUSES: readonly StatusMeta[] = [
  { name: "待评审", category: "TODO", sortOrder: 10 },
  { name: "待设计", category: "TODO", sortOrder: 20 },
  { name: "待开发", category: "TODO", sortOrder: 30 },
  { name: "开发中", category: "DEV", sortOrder: 40 },
  { name: "待排查", category: "TODO", sortOrder: 50 },
  { name: "排查中", category: "DEV", sortOrder: 60 },
  { name: "待测试", category: "TODO", sortOrder: 70 },
  { name: "待验证", category: "TODO", sortOrder: 80 },
  { name: "已验证", category: "TODO", sortOrder: 90 },
  { name: "已发布（UAT）", category: "DONE", sortOrder: 100 },
  { name: "已发布（正式）", category: "DONE", sortOrder: 110 },
  { name: "已挂起", category: "SUSPENDED", sortOrder: 120 },
  { name: "生成验证通过", category: "TODO", sortOrder: 95, isSuspectedTypo: true },
];

const STATUS_MAP = new Map(KNOWN_STATUSES.map((s) => [s.name, s]));

export function isDoneStatus(status: string): boolean {
  return status.startsWith("已发布");
}

export function isSuspendedStatus(status: string): boolean {
  return status === "已挂起";
}

export function isDevStatus(status: string): boolean {
  return status === "开发中" || status === "排查中";
}

export function classifyStatus(status: string): {
  category: StatusCategory;
  sortOrder: number;
  warning?: string;
} {
  const hit = STATUS_MAP.get(status);
  if (hit) {
    return {
      category: hit.category,
      sortOrder: hit.sortOrder,
      warning: hit.isSuspectedTypo ? `疑似笔误状态: ${status}` : undefined,
    };
  }
  if (isDoneStatus(status)) return { category: "DONE", sortOrder: 115, warning: `未知状态: ${status}` };
  if (isSuspendedStatus(status)) return { category: "SUSPENDED", sortOrder: 120 };
  if (isDevStatus(status)) return { category: "DEV", sortOrder: 65 };
  return { category: "TODO", sortOrder: 99, warning: `未知状态: ${status}` };
}
