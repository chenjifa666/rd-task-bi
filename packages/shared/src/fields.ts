/** WPS 多维表格中文列名 → 内部统一字段名 */
export const FIELD = {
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
  releaseActual: "正式发版（生产）",
  releaseKind: "发版",
  ownerProduct: "产品负责人",
  ownerBackend: "后端负责人",
  ownerFrontend: "前端负责人",
  ownerTest: "测试人员",
  reporter: "提出人",
  workload: "产品工作量",
  progressText: "产品进度",
  testResult: "测试结果",
  testResultRemark: "测试结果备注",
  attachments: "附件",
} as const;

export type FieldKey = keyof typeof FIELD;

/** 允许通过写接口直接修改的白名单字段（其余拒绝，防止污染 WPS 表） */
export const WRITABLE_FIELDS = [
  "status",
  "priority",
  "type",
  "module",
  "platform",
  "feature",
  "description",
  "uatPlan",
  "openedAt",
  "sourceText",
] as const;

export const WRITABLE_FIELD_SET = new Set<string>(WRITABLE_FIELDS);

export const DATE_FIELDS = new Set<string>(["uatPlan", "openedAt", "releaseActual"]);

/**
 * 内部值转换为 WPS 多维表格写入格式（已由 apps/bridge 实测验证）：
 * - 日期字段使用 `YYYY/MM/DD` 斜杠字符串
 * - 公司字段使用数组
 */
export function toWpsField(field: string, value: unknown): unknown {
  if (value == null || value === "") return "";
  if (DATE_FIELDS.has(field)) {
    return String(value).slice(0, 10).replace(/-/g, "/");
  }
  if (field === "company" || field === "companyAll") {
    return Array.isArray(value) ? value : [String(value)];
  }
  return value;
}
