import { describe, expect, it } from "vitest";
import {
  classifyStatus,
  computeOverdueDays,
  CONTACT_FIELDS,
  parseDateSafe,
  splitCompanies,
  splitNames,
  stableJson,
  TasksViewConfigSchema,
  toWpsField,
  WRITABLE_FIELD_SET,
} from "@immp/shared";

describe("@immp/shared normalization & rules", () => {
  it("clamps out-of-range dates like 2206-09-30 safely", () => {
    const res = parseDateSafe("2206-09-30");
    expect(res.date).toBeNull();
    expect(res.warning).toContain("2000~2100");
  });

  it("parses slash and Chinese dates into YYYY-MM-DD", () => {
    expect(parseDateSafe("2026/12/5").date).toBe("2026-12-05");
    expect(parseDateSafe("2026年12月25日").date).toBe("2026-12-25");
    expect(parseDateSafe("—").date).toBeNull();
  });

  it("splits multi-company and multi-owner cells with deduplication", () => {
    expect(splitCompanies(["公司A", "公司B,公司A"])).toEqual(["公司A", "公司B"]);
    expect(splitNames("张三，李四、张三/王五")).toEqual(["张三", "李四", "王五"]);
  });

  it("classifies statuses including suspected typo", () => {
    expect(classifyStatus("已发布（正式）").category).toBe("DONE");
    expect(classifyStatus("开发中").category).toBe("DEV");
    expect(classifyStatus("已挂起").category).toBe("SUSPENDED");
    const typo = classifyStatus("生成验证通过");
    expect(typo.category).toBe("TODO");
    expect(typo.warning).toContain("疑似笔误");
  });

  it("formats WPS writeback fields as verified YYYY/MM/DD and arrays", () => {
    expect(toWpsField("uatPlan", "2026-12-25")).toBe("2026/12/25");
    expect(toWpsField("productStart", "2026-12-20")).toBe("2026/12/20");
    expect(toWpsField("backendEnd", "2026-12-28")).toBe("2026/12/28");
    expect(toWpsField("frontendStart", "")).toBe("");
    expect(toWpsField("company", "示例公司")).toEqual(["示例公司"]);
    expect(WRITABLE_FIELD_SET.has("backendProgress")).toBe(true);
    expect(WRITABLE_FIELD_SET.has("ownerBackend")).toBe(true);
    expect(CONTACT_FIELDS.has("ownerProduct")).toBe(true);
  });

  it("produces deterministic stableJson regardless of key order", () => {
    expect(stableJson({ b: 2, a: { y: 1, x: 0 } })).toBe(
      stableJson({ a: { x: 0, y: 1 }, b: 2 }),
    );
  });

  it("computes overdueDays only for active tasks past uatPlan", () => {
    expect(computeOverdueDays("2026-12-10", "开发中", "2026-12-17")).toBe(7);
    expect(computeOverdueDays("2026-12-10", "已发布（正式）", "2026-12-17")).toBe(0);
    expect(computeOverdueDays("2026-12-10", "已挂起", "2026-12-17")).toBe(0);
  });

  it("coerces null/empty UAT filter dates in TasksViewConfigSchema", () => {
    const cleared = TasksViewConfigSchema.safeParse({
      uatMode: "all",
      uatFrom: null,
      uatTo: null,
    });
    expect(cleared.success).toBe(true);
    if (cleared.success) {
      expect(cleared.data.uatFrom).toBe("");
      expect(cleared.data.uatTo).toBe("");
    }
    const partial = TasksViewConfigSchema.safeParse({
      uatMode: "custom",
      uatFrom: null,
      uatTo: "2027-01-01",
    });
    expect(partial.success).toBe(true);
    if (partial.success) {
      expect(partial.data.uatFrom).toBe("");
      expect(partial.data.uatTo).toBe("2027-01-01");
    }
    expect(
      TasksViewConfigSchema.safeParse({ uatMode: "custom", uatFrom: "bad-date" }).success,
    ).toBe(false);
    const ordered = TasksViewConfigSchema.safeParse({
      roleCardOrder: ["backend", "frontend", "product"],
    });
    expect(ordered.success).toBe(true);
    if (ordered.success) {
      expect(ordered.data.roleCardOrder).toEqual(["backend", "frontend", "product"]);
    }
    expect(
      TasksViewConfigSchema.safeParse({ roleCardOrder: ["unknown"] }).success,
    ).toBe(false);
  });
});
