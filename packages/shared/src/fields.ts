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
  productStart: "产品开始时间",
  productEnd: "产品结束时间",
  productRemark: "产品备注",
  backendWorkload: "后端工作量",
  backendStart: "后端开始时间",
  backendEnd: "后端结束时间",
  backendProgress: "后端进度",
  backendRemark: "后端备注",
  frontendWorkload: "前端工作量",
  frontendStart: "前端开始时间",
  frontendEnd: "前端结束时间",
  frontendProgress: "前端进度",
  frontendRemark: "前端备注",
  testCaseOwner: "用例编写人员",
  testCaseWorkload: "用例编写工作量",
  testCaseDoneAt: "用例完成时间",
  testRound1DoneAt: "测试结束时间",
  testRound1Progress: "首轮测试进度",
  testRegressDoneAt: "回归测试完成时间",
  testRegressProgress: "回归测试进度",
  dataCleanOwner: "数据清洗负责人",
  dataCleanStart: "清洗开始时间",
  dataCleanEnd: "清洗完成时间",
  dataCleanRemark: "清洗人备注",
  productDoc: "产品文档",
  techDoc: "技术方案",
  caseBugLink: "用例/BUG",
  testResult: "测试结果",
  testResultRemark: "测试备注",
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
  "ownerProduct",
  "workload",
  "productStart",
  "productEnd",
  "progressText",
  "productRemark",
  "ownerBackend",
  "backendWorkload",
  "backendStart",
  "backendEnd",
  "backendProgress",
  "backendRemark",
  "ownerFrontend",
  "frontendWorkload",
  "frontendStart",
  "frontendEnd",
  "frontendProgress",
  "frontendRemark",
] as const;

export const WRITABLE_FIELD_SET = new Set<string>(WRITABLE_FIELDS);

export const SINGLE_CONTACT_FIELDS = new Set<string>(["ownerProduct"]);
export const MULTI_CONTACT_FIELDS = new Set<string>([
  "ownerBackend",
  "ownerFrontend",
  "ownerTest",
]);
export const CONTACT_FIELDS = new Set<string>([
  ...SINGLE_CONTACT_FIELDS,
  ...MULTI_CONTACT_FIELDS,
]);

export const DATE_FIELDS = new Set<string>([
  "uatPlan",
  "openedAt",
  "releaseActual",
  "productStart",
  "productEnd",
  "backendStart",
  "backendEnd",
  "frontendStart",
  "frontendEnd",
  "testCaseDoneAt",
  "testRound1DoneAt",
  "testRegressDoneAt",
  "dataCleanStart",
  "dataCleanEnd",
]);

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
