import { z } from "zod";
import { WRITABLE_FIELDS } from "./fields";

export const TaskQuerySchema = z.object({
  q: z.string().optional(),
  company: z.string().optional(),
  status: z.string().optional(),
  owner: z.string().optional(),
  module: z.string().optional(),
  type: z.string().optional(),
  priority: z.string().optional(),
  overdue: z.union([z.boolean(), z.string()]).optional(),
  uatDates: z.string().optional(),
  uatFrom: z.string().optional(),
  uatTo: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(500).default(50),
  sort: z.enum(["uatPlan", "openedAt", "priority", "status", "id", "company"]).default("uatPlan"),
  order: z.enum(["asc", "desc"]).default("asc"),
});

export type TaskQueryDto = z.infer<typeof TaskQuerySchema>;

const writableEnum = z.enum(WRITABLE_FIELDS);

export const PatchTaskBodySchema = z.object({
  fields: z.record(writableEnum, z.unknown()).refine(
    (obj) => Object.keys(obj).length > 0,
    "没有要修改的字段",
  ),
  confirm: z.boolean().optional(),
  rev: z.number().int().positive().optional(),
});

export type PatchTaskBodyDto = z.infer<typeof PatchTaskBodySchema>;

export const OwnerRoleSchema = z.enum(["PRODUCT", "BACKEND", "FRONTEND", "TEST"]);
export type OwnerRoleDto = z.infer<typeof OwnerRoleSchema>;

export const CreateTaskBodySchema = z.object({
  company: z.string().trim().min(1, "company 必填"),
  feature: z.string().trim().min(1, "feature 必填"),
  status: z.string().trim().optional(),
  type: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  module: z.string().trim().optional(),
  description: z.string().optional(),
  uatPlan: z.string().optional(),
  openedAt: z.string().optional(),
  ownerProduct: z.string().trim().optional(),
  ownerBackend: z.string().trim().optional(),
  ownerFrontend: z.string().trim().optional(),
  ownerTest: z.string().trim().optional(),
  reporter: z.string().trim().optional(),
  confirm: z.boolean().optional(),
});

export type CreateTaskBodyDto = z.infer<typeof CreateTaskBodySchema>;

export const LoginBodySchema = z.object({
  username: z.string().trim().min(1, "用户名不能为空"),
  password: z.string().min(1, "密码不能为空"),
});

export type LoginBodyDto = z.infer<typeof LoginBodySchema>;

export const UpdateProfileBodySchema = z.object({
  displayName: z.string().trim().min(1, "显示名称不能为空").max(64).optional(),
  wpsOwnerName: z.string().trim().max(64).nullable().optional(),
  wpsAccount: z.string().trim().max(128).nullable().optional(),
  defaultOwnerRole: OwnerRoleSchema.nullable().optional(),
});

export type UpdateProfileBodyDto = z.infer<typeof UpdateProfileBodySchema>;

export const ChangePasswordBodySchema = z.object({
  oldPassword: z.string().min(1, "请输入当前密码"),
  newPassword: z.string().min(6, "新密码长度不能少于 6 位").max(128),
});

export type ChangePasswordBodyDto = z.infer<typeof ChangePasswordBodySchema>;

export const AdminCreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "账号至少 2 位")
    .max(64)
    .regex(/^[a-zA-Z0-9._@+-]+$/, "账号仅支持字母、数字及 @ . _ - +"),
  displayName: z.string().trim().min(1, "姓名不能为空").max(64),
  password: z.string().min(6, "初始密码至少 6 位").max(128),
  isAdmin: z.boolean().default(false),
  wpsOwnerName: z.string().trim().max(64).nullable().optional(),
  wpsAccount: z.string().trim().max(128).nullable().optional(),
  defaultOwnerRole: OwnerRoleSchema.nullable().optional(),
});

export type AdminCreateUserDto = z.infer<typeof AdminCreateUserSchema>;

export const AdminUpdateUserSchema = z.object({
  displayName: z.string().trim().min(1, "姓名不能为空").max(64).optional(),
  isAdmin: z.boolean().optional(),
  isActive: z.boolean().optional(),
  wpsOwnerName: z.string().trim().max(64).nullable().optional(),
  wpsAccount: z.string().trim().max(128).nullable().optional(),
  defaultOwnerRole: OwnerRoleSchema.nullable().optional(),
});

export type AdminUpdateUserDto = z.infer<typeof AdminUpdateUserSchema>;

export const AdminResetPasswordSchema = z.object({
  newPassword: z.string().min(6, "新密码长度不能少于 6 位").max(128),
});

export type AdminResetPasswordDto = z.infer<typeof AdminResetPasswordSchema>;

export const CreateApiKeySchema = z.object({
  name: z.string().trim().min(1, "Key 名称不能为空").max(64),
});

export type CreateApiKeyDto = z.infer<typeof CreateApiKeySchema>;

export const EMPTY_SORT_VALUE = "__EMPTY__";

export const CUSTOM_SORT_COL_KEYS = ["module", "testResult", "status"] as const;
export const CustomSortColKeySchema = z.enum(CUSTOM_SORT_COL_KEYS);
export type CustomSortColKey = z.infer<typeof CustomSortColKeySchema>;

export const TASK_TABLE_COL_KEYS = [
  "id",
  "company",
  "module",
  "feature",
  "description",
  "owner",
  "testResult",
  "testResultRemark",
  "sourceText",
  "attachments",
  "status",
  "openedAt",
  "uatPlan",
  "releaseKind",
  "type",
  "priority",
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
  "ownerTest",
  "testCaseOwner",
  "testCaseWorkload",
  "testCaseDoneAt",
  "testRound1DoneAt",
  "testRound1Progress",
  "testRegressDoneAt",
  "testRegressProgress",
  "dataCleanOwner",
  "dataCleanStart",
  "dataCleanEnd",
  "dataCleanRemark",
  "platform",
  "releaseActual",
  "reporter",
  "productDoc",
  "techDoc",
  "caseBugLink",
] as const;
export const TaskTableColKeySchema = z.enum(TASK_TABLE_COL_KEYS);
export type TaskTableColKey = z.infer<typeof TaskTableColKeySchema>;

export const TaskTableColPrefSchema = z.object({
  key: TaskTableColKeySchema,
  visible: z.boolean(),
});
export type TaskTableColPref = z.infer<typeof TaskTableColPrefSchema>;

export const ROLE_CARD_KEYS = ["product", "backend", "frontend"] as const;
export const RoleCardKeySchema = z.enum(ROLE_CARD_KEYS);
export type RoleCardKey = z.infer<typeof RoleCardKeySchema>;

export const VIEW_CONFIG_PAGE_KEYS = ["tasks"] as const;
export const ViewConfigPageKeySchema = z.enum(VIEW_CONFIG_PAGE_KEYS);

const isoDateOrEmpty = z.preprocess(
  (v) => (v == null ? "" : String(v)),
  z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "日期格式须为 YYYY-MM-DD"),
);

export const TasksViewConfigSchema = z.object({
  company: z.string().trim().max(64).default(""),
  owner: z.string().trim().max(64).optional(),
  status: z.array(z.string().trim().max(64)).max(50).optional(),
  overdue: z.boolean().default(false),
  uatMode: z.enum(["week", "custom", "all"]).default("week"),
  uatFrom: isoDateOrEmpty.default(""),
  uatTo: isoDateOrEmpty.default(""),
  colMode: z.enum(["standard", "full"]).default("standard"),
  tableColumns: z.array(TaskTableColPrefSchema).max(80).optional(),
  roleCardOrder: z.array(RoleCardKeySchema).max(3).optional(),
  size: z.number().int().min(10).max(500).default(50),
  sort: z.enum(["uatPlan", "module", "testResult", "status"]).default("uatPlan"),
  moduleOrder: z.array(z.string().trim().max(64)).max(100).default([]),
  testResultOrder: z.array(z.string().trim().max(64)).max(100).default([]),
  statusOrder: z.array(z.string().trim().max(64)).max(100).default([]),
  activeCustomSorts: z.array(CustomSortColKeySchema).max(3).optional(),
});

export type TasksViewConfig = z.infer<typeof TasksViewConfigSchema>;
