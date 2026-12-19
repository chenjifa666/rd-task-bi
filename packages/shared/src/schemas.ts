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

export const CreateTaskBodySchema = z.object({
  company: z.string().trim().min(1, "company 必填"),
  feature: z.string().trim().min(1, "feature 必填"),
  status: z.string().trim().optional(),
  type: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  module: z.string().trim().optional(),
  description: z.string().optional(),
  uatPlan: z.string().optional(),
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
});

export type UpdateProfileBodyDto = z.infer<typeof UpdateProfileBodySchema>;

export const ChangePasswordBodySchema = z.object({
  oldPassword: z.string().min(1, "请输入当前密码"),
  newPassword: z.string().min(6, "新密码长度不能少于 6 位").max(128),
});

export type ChangePasswordBodyDto = z.infer<typeof ChangePasswordBodySchema>;
