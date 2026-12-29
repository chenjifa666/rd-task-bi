import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  computeOverdueDays,
  CONTACT_FIELDS,
  CreateTaskBodySchema,
  dateOf,
  EMPTY_SORT_VALUE,
  FIELD,
  isSuspendedStatus,
  MULTI_CONTACT_FIELDS,
  PatchTaskBodySchema,
  SINGLE_CONTACT_FIELDS,
  splitNames,
  todayIso,
  toWpsField,
  txt,
  WRITABLE_FIELD_SET,
} from "@immp/shared";
import type { AuthUser } from "../common/auth.decorators";
import { KdocsService } from "../kdocs/kdocs.service";
import { PrismaService } from "../prisma/prisma.service";
import { SyncService } from "../sync/sync.service";

function fmtDate(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

const SORTABLE = new Set([
  "uatPlan",
  "openedAt",
  "priority",
  "status",
  "id",
  "company",
  "module",
  "owner",
  "testResult",
  "releaseKind",
  "type",
]);

@Injectable()
export class TasksService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(KdocsService) private readonly kdocs: KdocsService,
    @Inject(SyncService) private readonly syncService: SyncService,
  ) {}

  private scopeWhere(user?: AuthUser): Prisma.TaskWhereInput {
    if (!user || user.role === "ADMIN" || user.role === "PM") return {};
    if (!user.companyIds.length) return {};
    return {
      companies: { some: { companyId: { in: user.companyIds } } },
    };
  }

  private toDto(
    t:
      | Prisma.TaskGetPayload<{
          include: { attachments: true; syncRecord: { select: { rawJson: true } } };
        }>
      | Prisma.TaskGetPayload<{ include: { attachments: true } }>,
    raw?: Record<string, unknown>,
  ) {
    const uatPlan = fmtDate(t.uatPlan);
    const rawJson = (
      raw ??
      ("syncRecord" in t ? (t.syncRecord?.rawJson as Record<string, unknown> | null) : null) ??
      {}
    ) as Record<string, unknown>;
    const rawStr = (col: string) => txt(rawJson[col]);
    const rawDate = (col: string) => dateOf(rawJson[col]);
    return {
      id: t.wpsRecordId,
      company: t.companyDisplay,
      companyAll: t.companyAllDisplay,
      module: t.moduleDisplay,
      feature: t.feature,
      description: t.description,
      sourceText: t.sourceText,
      status: t.statusDisplay,
      type: t.type,
      priority: t.priority,
      platform: t.platform,
      ownerProduct: t.ownerProductDisplay,
      ownerBackend: t.ownerBackendDisplay,
      ownerFrontend: t.ownerFrontendDisplay,
      ownerTest: t.ownerTestDisplay,
      openedAt: fmtDate(t.openedAt),
      uatPlan,
      releaseActual: fmtDate(t.releaseActual),
      releaseKind: t.releaseKind,
      workload: t.workload || rawStr(FIELD.workload),
      progressText: t.progressText || rawStr(FIELD.progressText),
      productStart: rawDate(FIELD.productStart),
      productEnd: rawDate(FIELD.productEnd),
      productRemark: rawStr(FIELD.productRemark),
      backendWorkload: rawStr(FIELD.backendWorkload),
      backendStart: rawDate(FIELD.backendStart),
      backendEnd: rawDate(FIELD.backendEnd),
      backendProgress: rawStr(FIELD.backendProgress),
      backendRemark: rawStr(FIELD.backendRemark),
      frontendWorkload: rawStr(FIELD.frontendWorkload),
      frontendStart: rawDate(FIELD.frontendStart),
      frontendEnd: rawDate(FIELD.frontendEnd),
      frontendProgress: rawStr(FIELD.frontendProgress),
      frontendRemark: rawStr(FIELD.frontendRemark),
      testCaseOwner: rawStr(FIELD.testCaseOwner),
      testCaseWorkload: rawStr(FIELD.testCaseWorkload),
      testCaseDoneAt: rawDate(FIELD.testCaseDoneAt),
      testRound1DoneAt: rawDate(FIELD.testRound1DoneAt) ?? rawDate("首轮测试完成时间"),
      testRound1Progress: rawStr(FIELD.testRound1Progress),
      testRegressDoneAt: rawDate(FIELD.testRegressDoneAt),
      testRegressProgress: rawStr(FIELD.testRegressProgress),
      dataCleanOwner: rawStr(FIELD.dataCleanOwner),
      dataCleanStart: rawDate(FIELD.dataCleanStart),
      dataCleanEnd: rawDate(FIELD.dataCleanEnd),
      dataCleanRemark: rawStr(FIELD.dataCleanRemark),
      reporter: rawStr(FIELD.reporter),
      productDoc: rawStr(FIELD.productDoc),
      techDoc: rawStr(FIELD.techDoc),
      caseBugLink: rawStr(FIELD.caseBugLink) || rawStr("用例"),
      testResult: t.testResult,
      testResultRemark: t.testResultRemark || rawStr(FIELD.testResultRemark) || rawStr("测试结果备注"),
      attachments: (t.attachments ?? []).map((a) => ({
        name: a.name,
        type: a.mime,
        size: a.size,
        uploadId: a.uploadId,
      })),
      overdueDays: computeOverdueDays(uatPlan, t.statusDisplay),
      rev: t.rev,
      ...(raw !== undefined ? { raw } : {}),
    };
  }

  async health() {
    const [tasks, lastSuccess, syncing] = await Promise.all([
      this.prisma.task.count({ where: { deletedAt: null } }),
      this.prisma.wpsSyncRun.findFirst({
        where: { status: "SUCCESS" },
        orderBy: { id: "desc" },
      }),
      this.syncService.isSyncing(),
    ]);
    return {
      ok: true,
      tasks,
      lastSyncAt: lastSuccess?.finishedAt?.toISOString() ?? null,
      syncing,
    };
  }

  async meta(user?: AuthUser) {
    const rows = await this.prisma.task.findMany({
      where: { deletedAt: null, ...this.scopeWhere(user) },
      select: {
        companyDisplay: true,
        moduleDisplay: true,
        statusDisplay: true,
        type: true,
        priority: true,
        testResult: true,
        releaseKind: true,
        ownerProductDisplay: true,
        ownerBackendDisplay: true,
        ownerFrontendDisplay: true,
        ownerTestDisplay: true,
      },
    });

    const uniq = (vals: string[]) =>
      [...new Set(vals.filter(Boolean))].sort();
    const countBy = (vals: string[]) => {
      const m: Record<string, number> = {};
      for (const v of vals) {
        if (v) m[v] = (m[v] ?? 0) + 1;
      }
      return m;
    };

    const roles = [
      ["product", "ownerProductDisplay"],
      ["backend", "ownerBackendDisplay"],
      ["frontend", "ownerFrontendDisplay"],
      ["test", "ownerTestDisplay"],
    ] as const;

    const peopleMap = new Map<
      string,
      { product: number; backend: number; frontend: number; test: number; total: number }
    >();
    for (const r of rows) {
      for (const [role, field] of roles) {
        const raw = r[field];
        if (!raw) continue;
        for (const name of raw
          .split(/[,，、/]/)
          .map((s) => s.trim())
          .filter(Boolean)) {
          const item = peopleMap.get(name) ?? {
            product: 0,
            backend: 0,
            frontend: 0,
            test: 0,
            total: 0,
          };
          item[role] += 1;
          item.total += 1;
          peopleMap.set(name, item);
        }
      }
    }

    const dbPeople = await this.prisma.person.findMany({
      select: { name: true, wpsUserId: true },
    });
    const wpsUserIdMap = new Map(dbPeople.map((p) => [p.name, p.wpsUserId]));

    const people = [...peopleMap.entries()]
      .map(([name, counts]) => ({
        name,
        ...counts,
        wpsUserId: wpsUserIdMap.get(name) ?? null,
      }))
      .sort((a, b) => b.total - a.total);

    return {
      companies: uniq(rows.map((r) => r.companyDisplay)),
      modules: uniq(rows.map((r) => r.moduleDisplay)),
      owners: uniq(
        rows.flatMap((r) => [
          r.ownerProductDisplay,
          r.ownerBackendDisplay,
          r.ownerFrontendDisplay,
          r.ownerTestDisplay,
        ]),
      ),
      statuses: uniq(rows.map((r) => r.statusDisplay)),
      types: uniq(rows.map((r) => r.type)),
      testResults: uniq(rows.map((r) => r.testResult)),
      releaseKinds: uniq(rows.map((r) => r.releaseKind)),
      priorities: ["P0", "P1", "P2", "P3"].filter((p) =>
        rows.some((r) => r.priority === p),
      ),
      counts: {
        companies: countBy(rows.map((r) => r.companyDisplay)),
        modules: countBy(rows.map((r) => r.moduleDisplay || EMPTY_SORT_VALUE)),
        statuses: countBy(rows.map((r) => r.statusDisplay)),
        owners: countBy(rows.map((r) => r.ownerProductDisplay)),
        testResults: countBy(rows.map((r) => r.testResult || EMPTY_SORT_VALUE)),
        releaseKinds: countBy(rows.map((r) => r.releaseKind)),
        types: countBy(rows.map((r) => r.type)),
        priorities: countBy(rows.map((r) => r.priority)),
      },
      people,
    };
  }

  async query(q: Record<string, unknown>, user?: AuthUser) {
    const statusList =
      typeof q.status === "string"
        ? q.status
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const uatDates =
      typeof q.uatDates === "string"
        ? q.uatDates
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const kw = typeof q.q === "string" ? q.q.trim() : "";

    const where: Prisma.TaskWhereInput = {
      deletedAt: null,
      ...this.scopeWhere(user),
    };

    if (typeof q.company === "string" && q.company) {
      where.companyDisplay = q.company;
    }
    if (statusList.length) {
      where.statusDisplay = { in: statusList };
    }
    if (typeof q.module === "string" && q.module) {
      where.moduleDisplay = q.module;
    }
    if (typeof q.type === "string" && q.type) {
      where.type = q.type;
    }
    if (typeof q.priority === "string" && q.priority) {
      where.priority = q.priority;
    }
    if (typeof q.owner === "string" && q.owner) {
      const owner = q.owner;
      where.OR = [
        { ownerProductDisplay: owner },
        { ownerBackendDisplay: owner },
        { ownerFrontendDisplay: owner },
        { ownerTestDisplay: owner },
        { owners: { some: { person: { name: owner } } } },
      ];
    }

    const andFilters: Prisma.TaskWhereInput[] = [];
    const isOverdue = q.overdue === "true" || q.overdue === true;
    if (isOverdue) {
      const todayDate = new Date(`${todayIso()}T00:00:00.000Z`);
      andFilters.push({
        uatPlan: { lt: todayDate },
        status: { category: { notIn: ["DONE", "SUSPENDED"] } },
      });
    }

    if (uatDates.length) {
      andFilters.push({
        uatPlan: {
          in: uatDates.map((d) => new Date(`${d.slice(0, 10)}T00:00:00.000Z`)),
        },
      });
    }
    if (typeof q.uatFrom === "string" && q.uatFrom) {
      andFilters.push({
        uatPlan: { gte: new Date(`${q.uatFrom.slice(0, 10)}T00:00:00.000Z`) },
      });
    }
    if (typeof q.uatTo === "string" && q.uatTo) {
      andFilters.push({
        uatPlan: { lte: new Date(`${q.uatTo.slice(0, 10)}T00:00:00.000Z`) },
      });
    }
    if (kw) {
      andFilters.push({
        OR: [
          { feature: { contains: kw } },
          { description: { contains: kw } },
          { companyDisplay: { contains: kw } },
          { ownerProductDisplay: { contains: kw } },
          { moduleDisplay: { contains: kw } },
        ],
      });
    }
    if (andFilters.length) {
      where.AND = andFilters;
    }

    const sortKey = SORTABLE.has(String(q.sort ?? ""))
      ? String(q.sort)
      : "uatPlan";
    const dir = q.order === "desc" ? -1 : 1;

    // 查询轻量排序键以严格保证空值排最后（与旧桥 100% 一致）
    const candidates = await this.prisma.task.findMany({
      where,
      select: {
        id: true,
        wpsRecordId: true,
        uatPlan: true,
        openedAt: true,
        priority: true,
        statusDisplay: true,
        companyDisplay: true,
        moduleDisplay: true,
        ownerProductDisplay: true,
        testResult: true,
        releaseKind: true,
        type: true,
      },
    });

    const sortValByKey = (row: (typeof candidates)[number], key: string): string => {
      switch (key) {
        case "uatPlan":
          return fmtDate(row.uatPlan) ?? "";
        case "openedAt":
          return fmtDate(row.openedAt) ?? "";
        case "priority":
          return row.priority ?? "";
        case "status":
          return row.statusDisplay ?? "";
        case "id":
          return row.wpsRecordId ?? "";
        case "company":
          return row.companyDisplay ?? "";
        case "module":
          return row.moduleDisplay ?? "";
        case "owner":
          return row.ownerProductDisplay ?? "";
        case "testResult":
          return row.testResult ?? "";
        case "releaseKind":
          return row.releaseKind ?? "";
        case "type":
          return row.type ?? "";
        default:
          return fmtDate(row.uatPlan) ?? "";
      }
    };

    const customRules: Array<{ key: string; rankMap: Map<string, number> }> = [];
    if (typeof q.sortRules === "string" && q.sortRules.trim().startsWith("[")) {
      try {
        const parsed = JSON.parse(q.sortRules.trim());
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (!item || typeof item !== "object") continue;
            const key = String((item as { key?: unknown }).key ?? "");
            const rawOrder = (item as { order?: unknown }).order;
            if (!SORTABLE.has(key) || !Array.isArray(rawOrder)) continue;
            const list = rawOrder.map((v) => String(v).trim()).filter(Boolean);
            if (list.length) {
              customRules.push({
                key,
                rankMap: new Map(list.map((v, idx) => [v, idx])),
              });
            }
          }
        }
      } catch {
        /* 忽略格式异常的 sortRules */
      }
    }

    if (!customRules.length && typeof q.sortOrder === "string" && q.sortOrder.trim()) {
      const raw = q.sortOrder.trim();
      let customOrder: string[] = [];
      if (raw.startsWith("[")) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            customOrder = parsed.map((v) => String(v).trim()).filter(Boolean);
          }
        } catch {
          customOrder = [];
        }
      } else {
        customOrder = raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
      if (customOrder.length) {
        customRules.push({
          key: sortKey,
          rankMap: new Map(customOrder.map((v, idx) => [v, idx])),
        });
      }
    }

    const cmpAsciiNullLast = (av: string, bv: string, direction: number): number => {
      if (av === bv) return 0;
      if (av === "") return 1;
      if (bv === "") return -1;
      return av.localeCompare(bv, "zh-CN") * direction;
    };

    candidates.sort((a, b) => {
      if (customRules.length) {
        for (const rule of customRules) {
          const av = sortValByKey(a, rule.key);
          const bv = sortValByKey(b, rule.key);
          if (av === bv) continue;
          const ra = rule.rankMap.get(av === "" ? EMPTY_SORT_VALUE : av);
          const rb = rule.rankMap.get(bv === "" ? EMPTY_SORT_VALUE : bv);
          if (ra !== undefined && rb !== undefined) {
            if (ra !== rb) return ra - rb;
            continue;
          }
          if (ra !== undefined) return -1;
          if (rb !== undefined) return 1;
          if (av === "") return 1;
          if (bv === "") return -1;
          return av.localeCompare(bv, "zh-CN");
        }
      } else {
        const av = sortValByKey(a, sortKey);
        const bv = sortValByKey(b, sortKey);
        const primary = cmpAsciiNullLast(av, bv, dir);
        if (primary !== 0) return primary;
      }

      const ua = fmtDate(a.uatPlan) ?? "";
      const ub = fmtDate(b.uatPlan) ?? "";
      if (ua !== ub) {
        if (ua === "") return 1;
        if (ub === "") return -1;
        return ua > ub ? 1 : -1;
      }
      const oa = fmtDate(a.openedAt) ?? "";
      const ob = fmtDate(b.openedAt) ?? "";
      if (oa !== ob) {
        if (oa === "") return 1;
        if (ob === "") return -1;
        return oa > ob ? 1 : -1;
      }
      if (a.companyDisplay !== b.companyDisplay) {
        return a.companyDisplay.localeCompare(b.companyDisplay, "zh-CN");
      }
      return a.id - b.id;
    });

    const total = candidates.length;
    const size = Math.min(Math.max(Number(q.size) || 50, 1), 500);
    const page = Math.max(Number(q.page) || 1, 1);
    const slice = candidates.slice((page - 1) * size, page * size);
    const pageIds = slice.map((c) => c.id);

    const rows = pageIds.length
      ? await this.prisma.task.findMany({
          where: { id: { in: pageIds } },
          include: {
            attachments: true,
            syncRecord: { select: { rawJson: true } },
          },
        })
      : [];
    const rowById = new Map(rows.map((r) => [r.id, r]));
    const items = pageIds
      .map((id) => rowById.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((r) => this.toDto(r));

    const lastSuccess = await this.prisma.wpsSyncRun.findFirst({
      where: { status: "SUCCESS" },
      orderBy: { id: "desc" },
      select: { finishedAt: true },
    });

    return {
      total,
      page,
      size,
      hasNext: page * size < total,
      items,
      fetchedAt: lastSuccess?.finishedAt?.toISOString() ?? null,
    };
  }

  async getById(wpsRecordId: string, user?: AuthUser) {
    const task = await this.prisma.task.findFirst({
      where: {
        wpsRecordId,
        deletedAt: null,
        ...this.scopeWhere(user),
      },
      include: {
        attachments: true,
        syncRecord: { select: { rawJson: true } },
      },
    });
    if (!task) throw new NotFoundException("记录不存在");
    const raw = (task.syncRecord?.rawJson ?? {}) as Record<string, unknown>;
    return this.toDto(task, raw);
  }

  async getHistory(wpsRecordId: string, user?: AuthUser) {
    const task = await this.prisma.task.findFirst({
      where: { wpsRecordId, ...this.scopeWhere(user) },
      select: { id: true, wpsRecordId: true, feature: true },
    });
    if (!task) throw new NotFoundException("记录不存在");
    const items = await this.prisma.taskChange.findMany({
      where: { taskId: task.id },
      orderBy: { id: "desc" },
      take: 200,
    });
    return { taskId: task.wpsRecordId, feature: task.feature, items };
  }

  async patchTask(
    wpsRecordId: string,
    rawBody: unknown,
    user?: AuthUser,
  ) {
    const beforeTask = await this.prisma.task.findFirst({
      where: { wpsRecordId, deletedAt: null, ...this.scopeWhere(user) },
      include: {
        attachments: true,
        syncRecord: { select: { rawJson: true } },
      },
    });
    if (!beforeTask) throw new NotFoundException("记录不存在");

    const parsed = PatchTaskBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      const bodyObj = (rawBody ?? {}) as Record<string, unknown>;
      const fieldsObj = (bodyObj.fields ?? {}) as Record<string, unknown>;
      const bad = Object.keys(fieldsObj).filter((k) => !WRITABLE_FIELD_SET.has(k));
      if (bad.length) {
        throw new BadRequestException(`不可修改的字段：${bad.join(", ")}`);
      }
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; ") || "参数校验失败",
      );
    }

    const { fields: patch, confirm, rev } = parsed.data;
    const beforeDto = this.toDto(beforeTask);
    const diff: Record<string, { from: unknown; to: unknown }> = {};
    const normalizePatchVal = (k: string, val: unknown): string => {
      if (CONTACT_FIELDS.has(k)) {
        const names = splitNames(String(val ?? ""));
        return SINGLE_CONTACT_FIELDS.has(k) ? (names[0] ?? "") : names.join(",");
      }
      return String(val ?? "");
    };

    for (const [k, v] of Object.entries(patch)) {
      const curNorm = normalizePatchVal(k, (beforeDto as Record<string, unknown>)[k]);
      const nextNorm = normalizePatchVal(k, v);
      if (curNorm !== nextNorm) {
        diff[k] = { from: curNorm, to: nextNorm };
      }
    }

    if (!Object.keys(diff).length) {
      return { changed: false, task: beforeDto, diff };
    }
    if (!confirm) {
      return { dryRun: true, diff, needConfirm: true };
    }
    if (rev !== undefined && rev !== beforeTask.rev) {
      throw new ConflictException(
        `数据已被他人修改（当前版本 ${beforeTask.rev}，提交版本 ${rev}），请刷新后重试`,
      );
    }

    const wpsFields: Record<string, unknown> = {};
    const localDisplayFields: Record<string, unknown> = {};
    for (const [k, change] of Object.entries(diff)) {
      const col = (FIELD as Record<string, string>)[k] ?? k;
      const val = change.to;
      if (CONTACT_FIELDS.has(k)) {
        const names = splitNames(String(val ?? ""));
        if (!names.length) {
          wpsFields[col] = MULTI_CONTACT_FIELDS.has(k) ? [] : null;
          localDisplayFields[col] = "";
          continue;
        }
        const resolved = await this.resolveWpsContacts(names.join(","));
        const resolvedSet = new Set(resolved.map((c) => c.nickName));
        const missing = names.filter((n) => !resolvedSet.has(n));
        if (missing.length) {
          throw new BadRequestException(
            `${col}「${missing.join("、")}」暂无 WPS ID 映射，无法写入 WPS 联系人列`,
          );
        }
        wpsFields[col] = SINGLE_CONTACT_FIELDS.has(k) ? resolved[0] : resolved;
        localDisplayFields[col] = SINGLE_CONTACT_FIELDS.has(k)
          ? resolved[0].nickName
          : resolved.map((c) => c.nickName).join(",");
      } else {
        const formatted = toWpsField(k, val);
        wpsFields[col] = formatted;
        localDisplayFields[col] = formatted;
      }
    }

    try {
      await this.kdocs.updateRecord(beforeTask.wpsRecordId, wpsFields);
    } catch (err) {
      throw new BadGatewayException(
        `写入 WPS 失败：${(err as Error)?.message ?? err}`,
      );
    }

    const actor = user?.username || "api:anonymous";
    const source = user?.authType === "api_key" ? "mcp" : "writeback";

    // 回读 WPS 保持严格一致；若回读失败则按 patch 更新本地库
    try {
      const fresh = await this.kdocs.getRecordCompound(beforeTask.wpsRecordId);
      if (fresh) {
        await this.syncService.upsertSingleFromWps(
          { id: fresh.id, fields: fresh.fields },
          fresh.attachments,
          actor,
          source,
        );
        const updated = await this.getById(beforeTask.wpsRecordId, user);
        return { changed: true, diff, task: updated };
      }
    } catch {
      /* fallback below */
    }

    const mergedRaw = {
      ...((beforeTask.syncRecord?.rawJson ?? {}) as Record<string, unknown>),
      ...localDisplayFields,
    };
    await this.syncService.upsertSingleFromWps(
      { id: beforeTask.wpsRecordId, fields: mergedRaw },
      undefined,
      actor,
      source,
    );
    const updated = await this.getById(beforeTask.wpsRecordId, user);
    return { changed: true, diff, task: updated };
  }

  private async resolveWpsContacts(rawNames?: string) {
    const names = splitNames(rawNames ?? "");
    if (!names.length) return [];
    const rows = await this.prisma.person.findMany({
      where: { name: { in: names } },
      select: { name: true, wpsUserId: true },
    });
    const idByName = new Map(rows.map((r) => [r.name, r.wpsUserId]));
    return names
      .map((name) => {
        const wpsUserId = idByName.get(name);
        return wpsUserId ? { id: wpsUserId, nickName: name } : null;
      })
      .filter((x): x is { id: string; nickName: string } => Boolean(x));
  }

  private async resolveDefaultOwnerRole(
    user?: AuthUser,
  ): Promise<"PRODUCT" | "BACKEND" | "FRONTEND" | "TEST"> {
    if (user?.defaultOwnerRole) return user.defaultOwnerRole;
    if (user?.wpsOwnerName) {
      const grouped = await this.prisma.taskOwner.groupBy({
        by: ["role"],
        where: { person: { name: user.wpsOwnerName } },
        _count: { role: true },
        orderBy: { _count: { role: "desc" } },
      });
      if (grouped[0]?.role) return grouped[0].role;
    }
    return "PRODUCT";
  }

  async createTask(rawBody: unknown, user?: AuthUser) {
    const parsed = CreateTaskBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((i) => i.message).join("; "),
      );
    }
    const b = parsed.data;
    const status = txt(b.status) || "待评审";
    const type = txt(b.type) || "需求";
    const priority = txt(b.priority) || "P2";
    const openedAt = txt(b.openedAt) || todayIso();

    let ownerProduct = txt(b.ownerProduct);
    let ownerBackend = txt(b.ownerBackend);
    let ownerFrontend = txt(b.ownerFrontend);
    let ownerTest = txt(b.ownerTest);

    const hasExplicitOwner = Boolean(
      ownerProduct || ownerBackend || ownerFrontend || ownerTest,
    );
    if (!hasExplicitOwner && user?.wpsOwnerName) {
      const role = await this.resolveDefaultOwnerRole(user);
      if (role === "PRODUCT") ownerProduct = user.wpsOwnerName;
      else if (role === "BACKEND") ownerBackend = user.wpsOwnerName;
      else if (role === "FRONTEND") ownerFrontend = user.wpsOwnerName;
      else if (role === "TEST") ownerTest = user.wpsOwnerName;
    }

    const reporter =
      txt(b.reporter) ||
      user?.wpsOwnerName ||
      (user && user.id > 0 ? user.displayName : "");

    const fields: Record<string, unknown> = {
      [FIELD.companyAll]: [b.company],
      [FIELD.feature]: b.feature,
      [FIELD.status]: status,
      [FIELD.type]: type,
      [FIELD.priority]: priority,
      [FIELD.openedAt]: toWpsField("openedAt", openedAt),
    };
    if (txt(b.module)) fields[FIELD.module] = txt(b.module);
    if (txt(b.description)) fields[FIELD.description] = txt(b.description);
    if (txt(b.uatPlan)) fields[FIELD.uatPlan] = toWpsField("uatPlan", b.uatPlan);
    if (reporter) fields[FIELD.reporter] = reporter;

    const warnings: string[] = [];
    if (!hasExplicitOwner && user && user.id > 0 && !user.wpsOwnerName) {
      warnings.push("当前账号尚未绑定 WPS 处理人，新建任务未自动指派负责人，请在个人中心绑定");
    }

    const assignContact = async (
      rawName: string | undefined,
      fieldName: string,
      multi: boolean,
    ) => {
      if (!txt(rawName)) return;
      const contacts = await this.resolveWpsContacts(rawName);
      if (!contacts.length) {
        warnings.push(`${fieldName}「${rawName}」暂无 WPS ID 映射，暂未写入 WPS Contact 列`);
        return;
      }
      fields[fieldName] = multi ? contacts : contacts[0];
    };

    await assignContact(ownerProduct, FIELD.ownerProduct, false);
    await assignContact(ownerBackend, FIELD.ownerBackend, true);
    await assignContact(ownerFrontend, FIELD.ownerFrontend, true);
    await assignContact(ownerTest, FIELD.ownerTest, true);

    if (b.confirm === false) {
      const featureWords = b.feature
        .split(/[\s,，、/【】\[\]>-]+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 2)
        .slice(0, 4);
      const duplicates = await this.prisma.task.findMany({
        where: {
          deletedAt: null,
          companyDisplay: b.company,
          ...(featureWords.length
            ? {
                OR: featureWords.map((w) => ({
                  feature: { contains: w },
                })),
              }
            : { feature: { contains: b.feature } }),
        },
        select: {
          wpsRecordId: true,
          companyDisplay: true,
          moduleDisplay: true,
          feature: true,
          statusDisplay: true,
          ownerProductDisplay: true,
          ownerBackendDisplay: true,
          ownerFrontendDisplay: true,
          ownerTestDisplay: true,
        },
        orderBy: { id: "desc" },
        take: 5,
      });

      return {
        dryRun: true,
        needConfirm: true,
        planned: {
          company: b.company,
          module: txt(b.module),
          feature: b.feature,
          description: txt(b.description),
          status,
          type,
          priority,
          uatPlan: txt(b.uatPlan),
          openedAt,
          reporter,
          ownerProduct,
          ownerBackend,
          ownerFrontend,
          ownerTest,
        },
        duplicates: duplicates.map((d) => ({
          id: d.wpsRecordId,
          company: d.companyDisplay,
          module: d.moduleDisplay,
          feature: d.feature,
          status: d.statusDisplay,
          owners: [
            d.ownerProductDisplay,
            d.ownerBackendDisplay,
            d.ownerFrontendDisplay,
            d.ownerTestDisplay,
          ]
            .filter(Boolean)
            .join(" / "),
        })),
        warnings,
      };
    }

    let res: any;
    try {
      res = await this.kdocs.createRecord(fields);
    } catch (err) {
      throw new BadGatewayException(
        `新建失败（可能是字段类型不匹配）：${(err as Error)?.message ?? err}`,
      );
    }

    const directRec = res?.detail?.records?.[0];
    let createdWps: { id: string; fields: Record<string, unknown> } | undefined;
    if (directRec?.id && directRec?.fields) {
      createdWps = { id: String(directRec.id), fields: directRec.fields };
    } else {
      const createdIdFromRes: string | undefined = directRec?.id ?? res?.detail?.id;
      const all = await this.kdocs.listRecords();
      createdWps =
        (createdIdFromRes ? all.find((r) => r.id === createdIdFromRes) : undefined) ??
        all[all.length - 1];
    }

    const actor = user?.username || "api:anonymous";
    const source = user?.authType === "api_key" ? "mcp" : "writeback";
    let recordDto: any = null;
    if (createdWps) {
      await this.syncService.upsertSingleFromWps(createdWps, [], actor, source);
      recordDto = await this.getById(createdWps.id, user);
    }

    return {
      created: true,
      id: createdWps?.id ?? null,
      record: recordDto,
      warnings,
      raw: res,
    };
  }

  async suspendTask(wpsRecordId: string, user?: AuthUser) {
    const task = await this.prisma.task.findFirst({
      where: { wpsRecordId, deletedAt: null, ...this.scopeWhere(user) },
      include: {
        attachments: true,
        syncRecord: { select: { rawJson: true } },
      },
    });
    if (!task) throw new NotFoundException("记录不存在");
    if (isSuspendedStatus(task.statusDisplay)) {
      return {
        changed: false,
        task: this.toDto(task),
        note: "已经是挂起状态",
      };
    }

    try {
      await this.kdocs.updateRecord(task.wpsRecordId, {
        [FIELD.status]: "已挂起",
      });
    } catch (err) {
      throw new BadGatewayException(
        `挂起失败：${(err as Error)?.message ?? err}`,
      );
    }

    const actor = user?.username || "api:anonymous";
    const source = user?.authType === "api_key" ? "mcp" : "writeback";
    const mergedRaw = {
      ...((task.syncRecord?.rawJson ?? {}) as Record<string, unknown>),
      [FIELD.status]: "已挂起",
    };
    await this.syncService.upsertSingleFromWps(
      { id: task.wpsRecordId, fields: mergedRaw },
      undefined,
      actor,
      source,
    );
    const updated = await this.getById(task.wpsRecordId, user);
    return { changed: true, task: updated };
  }
}
