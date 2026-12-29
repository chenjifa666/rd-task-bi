import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ConflictException, Inject, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import type { OwnerRole, Prisma, SyncTrigger } from "@prisma/client";
import {
  classifyStatus,
  FIELD,
  parseDateSafe,
  splitCompanies,
  splitNames,
  stableJson,
  txt,
} from "@immp/shared";
import { ENV } from "../config/env";
import { AttachmentRef, KdocsService, WpsRecord } from "../kdocs/kdocs.service";
import { PrismaService } from "../prisma/prisma.service";

const LOCK_NAME = "wps:sync";

export interface SyncResult {
  ok: boolean;
  runId: number;
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  deleted: number;
  seconds: number;
  lastSyncAt: string;
  warnings: string[];
}

interface SnapshotTask {
  id: string;
  attachments?: AttachmentRef[];
  raw?: Record<string, unknown>;
}

function toDateObj(ymd: string | null): Date | null {
  if (!ymd) return null;
  return new Date(`${ymd}T00:00:00.000Z`);
}

function fmtDate(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(KdocsService) private readonly kdocs: KdocsService,
  ) {}

  @Cron(ENV.syncCron, { timeZone: "Asia/Shanghai" })
  async scheduledSync() {
    if (!ENV.syncEnabled) return;
    this.logger.log("触发定时增量同步...");
    try {
      await this.runLiveSync("SCHEDULE", true);
    } catch (err) {
      this.logger.error(`定时同步失败: ${(err as Error)?.message ?? err}`);
    }
  }

  async isSyncing(): Promise<boolean> {
    const lock = await this.prisma.syncLock.findUnique({
      where: { lockName: LOCK_NAME },
    });
    if (lock?.lockedBy && lock.expiresAt && lock.expiresAt > new Date()) {
      return true;
    }
    const running = await this.prisma.wpsSyncRun.findFirst({
      where: { status: "RUNNING" },
      orderBy: { id: "desc" },
    });
    if (!running) return false;
    // 超过 15 分钟未结束视为僵死 run
    return Date.now() - running.startedAt.getTime() < 15 * 60_000;
  }

  private async acquireLock(holder: string): Promise<boolean> {
    await this.prisma.$executeRaw`
      INSERT IGNORE INTO sync_locks (lock_name, locked_by, locked_at, expires_at)
      VALUES (${LOCK_NAME}, NULL, NULL, NULL)
    `;
    const affected = await this.prisma.$executeRaw`
      UPDATE sync_locks
      SET locked_by = ${holder},
          locked_at = NOW(),
          expires_at = DATE_ADD(NOW(), INTERVAL 10 MINUTE)
      WHERE lock_name = ${LOCK_NAME}
        AND (locked_by IS NULL OR expires_at < NOW())
    `;
    return Number(affected) > 0;
  }

  private async releaseLock(holder: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE sync_locks
      SET locked_by = NULL, locked_at = NULL, expires_at = NULL
      WHERE lock_name = ${LOCK_NAME} AND locked_by = ${holder}
    `;
  }

  async startLiveSyncAsync(): Promise<{ runId: number; status: string }> {
    const holder = `async:${crypto.randomUUID()}`;
    const ok = await this.acquireLock(holder);
    if (!ok) {
      const cur = await this.prisma.wpsSyncRun.findFirst({
        where: { status: "RUNNING" },
        orderBy: { id: "desc" },
      });
      throw new ConflictException({
        message: "同步进行中，请稍候",
        runId: cur?.id ?? null,
      });
    }
    const run = await this.prisma.wpsSyncRun.create({
      data: { trigger: "MANUAL", status: "RUNNING" },
    });
    void this.executeLiveSync(run.id, holder).catch((e) => {
      this.logger.error(`异步同步异常: ${(e as Error)?.message ?? e}`);
    });
    return { runId: run.id, status: "RUNNING" };
  }

  async runLiveSync(
    trigger: SyncTrigger = "MANUAL",
    skipIfLocked = false,
  ): Promise<SyncResult> {
    const holder = `${trigger}:${crypto.randomUUID()}`;
    const ok = await this.acquireLock(holder);
    if (!ok) {
      if (skipIfLocked) {
        return {
          ok: true,
          runId: 0,
          fetched: 0,
          created: 0,
          updated: 0,
          skipped: 0,
          deleted: 0,
          seconds: 0,
          lastSyncAt: new Date().toISOString(),
          warnings: ["已有同步任务运行中，本轮跳过"],
        };
      }
      throw new ConflictException("同步进行中，请稍候");
    }

    const run = await this.prisma.wpsSyncRun.create({
      data: { trigger, status: "RUNNING" },
    });
    return this.executeLiveSync(run.id, holder);
  }

  private async executeLiveSync(
    runId: number,
    holder: string,
  ): Promise<SyncResult> {
    const started = Date.now();
    try {
      const { items, contacts: contactMap } = await this.kdocs.listRecordsCompound(
        1000,
        ENV.kdocsSheet,
      );

      const missingUserIdCount = await this.prisma.person.count({
        where: { wpsUserId: null },
      });
      if (missingUserIdCount > 0) {
        try {
          const collabMap = await this.kdocs.listCollaborators();
          for (const [name, userId] of Object.entries(collabMap)) {
            if (!contactMap[name]) contactMap[name] = userId;
          }
        } catch (e) {
          this.logger.warn(`文档协作者列表拉取失败（非致命）: ${(e as Error)?.message ?? e}`);
        }
      }

      const res = await this.ingestOdsAndNormalize(runId, items, {
        markMissingAsDeleted: false,
        onlyChangedToDwd: true,
        actor: "system:sync",
        source: "sync",
      });

      if (Object.keys(contactMap).length) {
        const existingPeople = await this.prisma.person.findMany({
          select: { name: true, wpsUserId: true },
        });
        const existingUserIdByName = new Map(
          existingPeople.map((p) => [p.name, p.wpsUserId]),
        );
        for (const [name, wpsUserId] of Object.entries(contactMap)) {
          if (existingUserIdByName.get(name) === wpsUserId) continue;
          await this.prisma.person.upsert({
            where: { name },
            create: { name, wpsUserId },
            update: { wpsUserId },
          });
        }
      }
      const seconds = Number(((Date.now() - started) / 1000).toFixed(1));
      const finishedAt = new Date();
      await this.prisma.wpsSyncRun.update({
        where: { id: runId },
        data: {
          status: "SUCCESS",
          finishedAt,
          fetched: items.length,
          created: res.created,
          updated: res.updated,
          skipped: res.skipped,
          deleted: res.deleted,
          warnings: res.warnings.slice(0, 100),
        },
      });
      return {
        ok: true,
        runId,
        fetched: items.length,
        created: res.created,
        updated: res.updated,
        skipped: res.skipped,
        deleted: res.deleted,
        seconds,
        lastSyncAt: finishedAt.toISOString(),
        warnings: res.warnings,
      };
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err);
      await this.prisma.wpsSyncRun.update({
        where: { id: runId },
        data: {
          status: "FAILED",
          finishedAt: new Date(),
          error: msg.slice(0, 2000),
        },
      });
      throw err;
    } finally {
      await this.releaseLock(holder);
    }
  }

  async importSnapshot(
    snapshotPath = path.join(ENV.dataDir, "snapshot.json"),
  ): Promise<SyncResult> {
    if (!fs.existsSync(snapshotPath)) {
      throw new Error(`找不到快照文件: ${snapshotPath}`);
    }
    const holder = `SNAPSHOT:${crypto.randomUUID()}`;
    const ok = await this.acquireLock(holder);
    if (!ok) throw new ConflictException("同步进行中，请稍候");

    const started = Date.now();
    const run = await this.prisma.wpsSyncRun.create({
      data: { trigger: "SNAPSHOT", status: "RUNNING" },
    });

    try {
      const parsed = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as {
        tasks?: SnapshotTask[];
      };
      const tasks = parsed.tasks ?? [];
      const items = tasks.map((t) => ({
        wpsRecordId: String(t.id),
        fields: (t.raw ?? {}) as Record<string, unknown>,
        attachments: Array.isArray(t.attachments) ? t.attachments : [],
      }));

      const res = await this.ingestOdsAndNormalize(run.id, items, {
        markMissingAsDeleted: true,
        actor: "system:snapshot",
        source: "snapshot",
      });
      const finishedAt = new Date();
      await this.prisma.wpsSyncRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCESS",
          finishedAt,
          fetched: items.length,
          created: res.created,
          updated: res.updated,
          skipped: res.skipped,
          deleted: res.deleted,
          warnings: res.warnings.slice(0, 100),
        },
      });
      return {
        ok: true,
        runId: run.id,
        fetched: items.length,
        created: res.created,
        updated: res.updated,
        skipped: res.skipped,
        deleted: res.deleted,
        seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
        lastSyncAt: finishedAt.toISOString(),
        warnings: res.warnings,
      };
    } catch (err) {
      await this.prisma.wpsSyncRun.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          finishedAt: new Date(),
          error: ((err as Error)?.message ?? String(err)).slice(0, 2000),
        },
      });
      throw err;
    } finally {
      await this.releaseLock(holder);
    }
  }

  async reprocessFromOds(): Promise<SyncResult> {
    const holder = `REPROCESS:${crypto.randomUUID()}`;
    const ok = await this.acquireLock(holder);
    if (!ok) throw new ConflictException("同步进行中，请稍候");

    const started = Date.now();
    const run = await this.prisma.wpsSyncRun.create({
      data: { trigger: "REPROCESS", status: "RUNNING" },
    });

    try {
      const odsRows = await this.prisma.wpsSyncRecord.findMany({
        where: { sheetId: ENV.kdocsSheet },
        orderBy: { id: "asc" },
      });
      const res = await this.normalizeRecords(odsRows, {
        actor: "system:reprocess",
        source: "reprocess",
      });
      const finishedAt = new Date();
      await this.prisma.wpsSyncRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCESS",
          finishedAt,
          fetched: odsRows.length,
          created: res.created,
          updated: res.updated,
          skipped: res.skipped,
          deleted: res.deleted,
          warnings: res.warnings.slice(0, 100),
        },
      });
      return {
        ok: true,
        runId: run.id,
        fetched: odsRows.length,
        created: res.created,
        updated: res.updated,
        skipped: res.skipped,
        deleted: res.deleted,
        seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
        lastSyncAt: finishedAt.toISOString(),
        warnings: res.warnings,
      };
    } catch (err) {
      await this.prisma.wpsSyncRun.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          finishedAt: new Date(),
          error: ((err as Error)?.message ?? String(err)).slice(0, 2000),
        },
      });
      throw err;
    } finally {
      await this.releaseLock(holder);
    }
  }

  /** 将单条或多条写入 ODS 并归一化（供写回接口局部刷新复用） */
  async upsertSingleFromWps(
    record: WpsRecord,
    attachments?: AttachmentRef[],
    actor = "system:writeback",
    source = "writeback",
  ) {
    const existingOds = await this.prisma.wpsSyncRecord.findUnique({
      where: {
        sheetId_wpsRecordId: {
          sheetId: ENV.kdocsSheet,
          wpsRecordId: record.id,
        },
      },
    });
    const existingPayload = (existingOds?.rawJson ?? {}) as Record<string, unknown>;
    const atts =
      attachments ??
      (Array.isArray(existingPayload.__attachments)
        ? (existingPayload.__attachments as AttachmentRef[])
        : []);

    const storedPayload = {
      ...record.fields,
      ...(atts.length ? { __attachments: atts } : {}),
    };
    const rawHash = crypto
      .createHash("sha256")
      .update(stableJson(storedPayload))
      .digest("hex");

    const ods = await this.prisma.wpsSyncRecord.upsert({
      where: {
        sheetId_wpsRecordId: {
          sheetId: ENV.kdocsSheet,
          wpsRecordId: record.id,
        },
      },
      create: {
        sheetId: ENV.kdocsSheet,
        wpsRecordId: record.id,
        rawJson: storedPayload as Prisma.InputJsonValue,
        rawHash,
        isDeleted: false,
      },
      update: {
        rawJson: storedPayload as Prisma.InputJsonValue,
        rawHash,
        lastSeenAt: new Date(),
        ...(existingOds?.rawHash !== rawHash ? { lastChangedAt: new Date() } : {}),
        isDeleted: false,
        deletedAt: null,
      },
    });

    await this.normalizeRecords([ods], { actor, source });
  }

  private async ingestOdsAndNormalize(
    runId: number,
    items: Array<{
      wpsRecordId: string;
      fields: Record<string, unknown>;
      attachments: AttachmentRef[];
    }>,
    opts: {
      markMissingAsDeleted: boolean;
      onlyChangedToDwd?: boolean;
      actor: string;
      source: string;
    },
  ) {
    const now = new Date();
    const existingOds = await this.prisma.wpsSyncRecord.findMany({
      where: { sheetId: ENV.kdocsSheet },
      select: { id: true, wpsRecordId: true, rawHash: true, isDeleted: true },
    });
    const existingMap = new Map(existingOds.map((r) => [r.wpsRecordId, r]));
    const seenIds = new Set<string>();
    const changedOdsIds: number[] = [];
    const unchangedOdsIds: number[] = [];

    for (const item of items) {
      seenIds.add(item.wpsRecordId);
      const payload = {
        ...item.fields,
        ...(item.attachments.length ? { __attachments: item.attachments } : {}),
      };
      const rawHash = crypto
        .createHash("sha256")
        .update(stableJson(payload))
        .digest("hex");

      const prev = existingMap.get(item.wpsRecordId);
      if (!prev) {
        const created = await this.prisma.wpsSyncRecord.create({
          data: {
            sheetId: ENV.kdocsSheet,
            wpsRecordId: item.wpsRecordId,
            rawJson: payload as Prisma.InputJsonValue,
            rawHash,
            firstSeenAt: now,
            lastSeenAt: now,
            lastChangedAt: now,
            lastSyncRunId: runId,
            isDeleted: false,
          },
          select: { id: true },
        });
        changedOdsIds.push(created.id);
      } else if (prev.rawHash !== rawHash || prev.isDeleted) {
        await this.prisma.wpsSyncRecord.update({
          where: { id: prev.id },
          data: {
            rawJson: payload as Prisma.InputJsonValue,
            rawHash,
            lastSeenAt: now,
            lastChangedAt: now,
            lastSyncRunId: runId,
            isDeleted: false,
            deletedAt: null,
          },
        });
        changedOdsIds.push(prev.id);
      } else {
        unchangedOdsIds.push(prev.id);
      }
    }

    for (let i = 0; i < unchangedOdsIds.length; i += 500) {
      const chunk = unchangedOdsIds.slice(i, i + 500);
      await this.prisma.wpsSyncRecord.updateMany({
        where: { id: { in: chunk } },
        data: { lastSeenAt: now, lastSyncRunId: runId },
      });
    }

    if (opts.markMissingAsDeleted) {
      const missingIds = existingOds
        .filter((r) => !seenIds.has(r.wpsRecordId) && !r.isDeleted)
        .map((r) => r.id);
      if (missingIds.length) {
        await this.prisma.wpsSyncRecord.updateMany({
          where: { id: { in: missingIds } },
          data: { isDeleted: true, deletedAt: now, lastSyncRunId: runId },
        });
        changedOdsIds.push(...missingIds);
      }
    }

    if (opts.onlyChangedToDwd) {
      if (!changedOdsIds.length) {
        return {
          created: 0,
          updated: 0,
          skipped: items.length,
          deleted: 0,
          warnings: [] as string[],
        };
      }
      const changedOdsRows = await this.prisma.wpsSyncRecord.findMany({
        where: { id: { in: changedOdsIds } },
        orderBy: { id: "asc" },
      });
      const res = await this.normalizeRecords(changedOdsRows, {
        actor: opts.actor,
        source: opts.source,
      });
      return {
        ...res,
        skipped: unchangedOdsIds.length + res.skipped,
      };
    }

    const odsRows = await this.prisma.wpsSyncRecord.findMany({
      where: { sheetId: ENV.kdocsSheet },
      orderBy: { id: "asc" },
    });
    return this.normalizeRecords(odsRows, {
      actor: opts.actor,
      source: opts.source,
    });
  }

  private async normalizeRecords(
    odsRows: Array<{
      id: number;
      wpsRecordId: string;
      rawJson: Prisma.JsonValue;
      isDeleted: boolean;
      deletedAt: Date | null;
    }>,
    ctx: { actor: string; source: string },
  ) {
    const warnings: string[] = [];
    const warnSet = new Set<string>();
    const addWarn = (w: string) => {
      if (!warnSet.has(w)) {
        warnSet.add(w);
        warnings.push(w);
      }
    };

    // 预加载维度字典到内存 Map
    const companyMap = new Map(
      (await this.prisma.company.findMany()).map((c) => [c.name, c.id]),
    );
    const moduleMap = new Map(
      (await this.prisma.module.findMany()).map((m) => [m.name, m.id]),
    );
    const personMap = new Map(
      (await this.prisma.person.findMany()).map((p) => [p.name, p.id]),
    );
    const statusMap = new Map(
      (await this.prisma.taskStatus.findMany()).map((s) => [s.name, s.id]),
    );

    const ensureCompany = async (name: string) => {
      const hit = companyMap.get(name);
      if (hit) return hit;
      const created = await this.prisma.company.upsert({
        where: { name },
        create: { name },
        update: {},
      });
      companyMap.set(name, created.id);
      return created.id;
    };

    const ensureModule = async (name: string) => {
      if (!name) return null;
      const hit = moduleMap.get(name);
      if (hit) return hit;
      const created = await this.prisma.module.upsert({
        where: { name },
        create: { name },
        update: {},
      });
      moduleMap.set(name, created.id);
      return created.id;
    };

    const ensurePerson = async (name: string) => {
      const hit = personMap.get(name);
      if (hit) return hit;
      const created = await this.prisma.person.upsert({
        where: { name },
        create: { name },
        update: {},
      });
      personMap.set(name, created.id);
      return created.id;
    };

    const ensureStatus = async (name: string) => {
      const hit = statusMap.get(name);
      const cls = classifyStatus(name);
      if (cls.warning) addWarn(cls.warning);
      if (hit) return hit;
      const created = await this.prisma.taskStatus.upsert({
        where: { name },
        create: { name, category: cls.category, sortOrder: cls.sortOrder },
        update: { category: cls.category, sortOrder: cls.sortOrder },
      });
      statusMap.set(name, created.id);
      return created.id;
    };

    let created = 0;
    let updated = 0;
    let skipped = 0;
    let deleted = 0;

    const existingTasks = await this.prisma.task.findMany({
      where: {
        wpsRecordId: { in: odsRows.map((r) => r.wpsRecordId) },
      },
    });
    const existingTaskMap = new Map(existingTasks.map((t) => [t.wpsRecordId, t]));

    for (const row of odsRows) {
      const f = ((row.rawJson ?? {}) as Record<string, unknown>) || {};
      const existing = existingTaskMap.get(row.wpsRecordId);

      if (row.isDeleted) {
        if (existing && !existing.deletedAt) {
          await this.prisma.task.update({
            where: { id: existing.id },
            data: {
              deletedAt: row.deletedAt ?? new Date(),
              syncState: "GONE",
            },
          });
          deleted++;
        } else {
          skipped++;
        }
        continue;
      }

      const companies = splitCompanies(f[FIELD.companyAll]);
      const companyDisplay = companies[0] ?? "";
      const companyAllDisplay = companies.join(",").slice(0, 255);
      const moduleDisplay = txt(f[FIELD.module]).slice(0, 64);
      const statusDisplay = (txt(f[FIELD.status]) || "待评审").slice(0, 32);
      const feature = (txt(f[FIELD.feature]) || `(未命名 ${row.wpsRecordId})`).slice(
        0,
        500,
      );
      const description = txt(f[FIELD.description]);
      const sourceText = txt(f[FIELD.sourceText]);
      const type = (txt(f[FIELD.type]) || "迭代").slice(0, 32);
      const priority = (
        txt(f[FIELD.priority]).replace(/\s/g, "").toUpperCase() || "P2"
      ).slice(0, 16);
      const platform = txt(f[FIELD.platform]).slice(0, 128);

      const ownerProductDisplay = txt(f[FIELD.ownerProduct]).slice(0, 255);
      const ownerBackendDisplay = txt(f[FIELD.ownerBackend]).slice(0, 255);
      const ownerFrontendDisplay = txt(f[FIELD.ownerFrontend]).slice(0, 255);
      const ownerTestDisplay = txt(f[FIELD.ownerTest]).slice(0, 255);

      const openedParsed = parseDateSafe(f[FIELD.openedAt]);
      if (openedParsed.warning) addWarn(`[${row.wpsRecordId}] 记录日期: ${openedParsed.warning}`);
      const uatParsed = parseDateSafe(f[FIELD.uatPlan]);
      if (uatParsed.warning) addWarn(`[${row.wpsRecordId}] 计划UAT: ${uatParsed.warning}`);
      const releaseParsed = parseDateSafe(f[FIELD.releaseActual]);
      if (releaseParsed.warning) addWarn(`[${row.wpsRecordId}] 正式发版: ${releaseParsed.warning}`);

      const releaseKind = txt(f[FIELD.releaseKind]).slice(0, 32);
      const workload = txt(f[FIELD.workload]);
      const progressText = txt(f[FIELD.progressText]).slice(0, 255);
      const testResult = txt(f[FIELD.testResult]).slice(0, 64);
      const testResultRemark = txt(f[FIELD.testResultRemark] ?? f["测试结果备注"]);

      const statusId = await ensureStatus(statusDisplay);
      const moduleId = await ensureModule(moduleDisplay);

      const companyIds: Array<{ companyId: number; isPrimary: boolean }> = [];
      for (let i = 0; i < companies.length; i++) {
        companyIds.push({
          companyId: await ensureCompany(companies[i]),
          isPrimary: i === 0,
        });
      }

      const ownerPairs: Array<{ personId: number; role: OwnerRole }> = [];
      const roleSources: Array<[OwnerRole, string]> = [
        ["PRODUCT", ownerProductDisplay],
        ["BACKEND", ownerBackendDisplay],
        ["FRONTEND", ownerFrontendDisplay],
        ["TEST", ownerTestDisplay],
      ];
      for (const [role, rawNames] of roleSources) {
        for (const name of splitNames(rawNames)) {
          ownerPairs.push({ personId: await ensurePerson(name), role });
        }
      }

      const atts = Array.isArray(f.__attachments)
        ? (f.__attachments as AttachmentRef[])
        : [];

      const taskData = {
        wpsRecordId: row.wpsRecordId,
        syncRecordId: row.id,
        feature,
        description,
        sourceText,
        statusId,
        statusDisplay,
        moduleId,
        moduleDisplay,
        type,
        priority,
        platform,
        companyDisplay,
        companyAllDisplay,
        ownerProductDisplay,
        ownerBackendDisplay,
        ownerFrontendDisplay,
        ownerTestDisplay,
        openedAt: toDateObj(openedParsed.date),
        uatPlan: toDateObj(uatParsed.date),
        releaseActual: toDateObj(releaseParsed.date),
        releaseKind,
        workload,
        progressText,
        testResult,
        testResultRemark,
        syncState: "SYNCED" as const,
        deletedAt: null,
      };

      if (!existing) {
        const createdTask = await this.prisma.task.create({ data: taskData });
        if (companyIds.length) {
          await this.prisma.taskCompany.createMany({
            data: companyIds.map((c) => ({ taskId: createdTask.id, ...c })),
            skipDuplicates: true,
          });
        }
        if (ownerPairs.length) {
          await this.prisma.taskOwner.createMany({
            data: ownerPairs.map((o) => ({ taskId: createdTask.id, ...o })),
            skipDuplicates: true,
          });
        }
        if (atts.length) {
          await this.prisma.attachment.createMany({
            data: atts.map((a) => ({
              taskId: createdTask.id,
              uploadId: String(a.uploadId).slice(0, 64),
              name: String(a.name || "attachment").slice(0, 255),
              mime: String(a.type || "").slice(0, 64),
              size: Number(a.size || 0),
            })),
            skipDuplicates: true,
          });
        }
        created++;
        continue;
      }

      // 计算字段级差异用于审计与判断是否需要更新
      const diffs = this.diffTask(existing, {
        ...taskData,
        openedAtStr: openedParsed.date,
        uatPlanStr: uatParsed.date,
        releaseActualStr: releaseParsed.date,
      });

      const hasChanged = diffs.length > 0 || existing.deletedAt !== null;
      if (hasChanged) {
        await this.prisma.$transaction(async (tx) => {
          await tx.task.update({
            where: { id: existing.id },
            data: {
              ...taskData,
              rev: { increment: 1 },
            },
          });
          await tx.taskCompany.deleteMany({ where: { taskId: existing.id } });
          if (companyIds.length) {
            await tx.taskCompany.createMany({
              data: companyIds.map((c) => ({ taskId: existing.id, ...c })),
              skipDuplicates: true,
            });
          }
          await tx.taskOwner.deleteMany({ where: { taskId: existing.id } });
          if (ownerPairs.length) {
            await tx.taskOwner.createMany({
              data: ownerPairs.map((o) => ({ taskId: existing.id, ...o })),
              skipDuplicates: true,
            });
          }
          if (atts.length) {
            await tx.attachment.deleteMany({ where: { taskId: existing.id } });
            await tx.attachment.createMany({
              data: atts.map((a) => ({
                taskId: existing.id,
                uploadId: String(a.uploadId).slice(0, 64),
                name: String(a.name || "attachment").slice(0, 255),
                mime: String(a.type || "").slice(0, 64),
                size: Number(a.size || 0),
              })),
              skipDuplicates: true,
            });
          }
          if (diffs.length) {
            await tx.taskChange.createMany({
              data: diffs.map((d) => ({
                taskId: existing.id,
                field: d.field,
                before: d.before as Prisma.InputJsonValue,
                after: d.after as Prisma.InputJsonValue,
                actor: ctx.actor,
                source: ctx.source,
              })),
            });
          }
        });
        updated++;
      } else {
        // 如果附件列表初次从无到有，补齐附件元数据
        if (atts.length) {
          const existingAttCount = await this.prisma.attachment.count({
            where: { taskId: existing.id },
          });
          if (existingAttCount === 0) {
            await this.prisma.attachment.createMany({
              data: atts.map((a) => ({
                taskId: existing.id,
                uploadId: String(a.uploadId).slice(0, 64),
                name: String(a.name || "attachment").slice(0, 255),
                mime: String(a.type || "").slice(0, 64),
                size: Number(a.size || 0),
              })),
              skipDuplicates: true,
            });
          }
        }
        skipped++;
      }
    }

    return { created, updated, skipped, deleted, warnings };
  }

  private diffTask(
    existing: {
      feature: string;
      description: string;
      sourceText: string;
      statusDisplay: string;
      moduleDisplay: string;
      type: string;
      priority: string;
      platform: string;
      companyAllDisplay: string;
      ownerProductDisplay: string;
      ownerBackendDisplay: string;
      ownerFrontendDisplay: string;
      ownerTestDisplay: string;
      openedAt: Date | null;
      uatPlan: Date | null;
      releaseActual: Date | null;
      releaseKind: string;
      workload: string;
      progressText: string;
      testResult: string;
      testResultRemark: string;
    },
    next: {
      feature: string;
      description: string;
      sourceText: string;
      statusDisplay: string;
      moduleDisplay: string;
      type: string;
      priority: string;
      platform: string;
      companyAllDisplay: string;
      ownerProductDisplay: string;
      ownerBackendDisplay: string;
      ownerFrontendDisplay: string;
      ownerTestDisplay: string;
      openedAtStr: string | null;
      uatPlanStr: string | null;
      releaseActualStr: string | null;
      releaseKind: string;
      workload: string;
      progressText: string;
      testResult: string;
      testResultRemark: string;
    },
  ) {
    const pairs: Array<[string, unknown, unknown]> = [
      ["feature", existing.feature, next.feature],
      ["description", existing.description, next.description],
      ["sourceText", existing.sourceText, next.sourceText],
      ["status", existing.statusDisplay, next.statusDisplay],
      ["module", existing.moduleDisplay, next.moduleDisplay],
      ["type", existing.type, next.type],
      ["priority", existing.priority, next.priority],
      ["platform", existing.platform, next.platform],
      ["companyAll", existing.companyAllDisplay, next.companyAllDisplay],
      ["ownerProduct", existing.ownerProductDisplay, next.ownerProductDisplay],
      ["ownerBackend", existing.ownerBackendDisplay, next.ownerBackendDisplay],
      ["ownerFrontend", existing.ownerFrontendDisplay, next.ownerFrontendDisplay],
      ["ownerTest", existing.ownerTestDisplay, next.ownerTestDisplay],
      ["openedAt", fmtDate(existing.openedAt), next.openedAtStr],
      ["uatPlan", fmtDate(existing.uatPlan), next.uatPlanStr],
      ["releaseActual", fmtDate(existing.releaseActual), next.releaseActualStr],
      ["releaseKind", existing.releaseKind, next.releaseKind],
      ["workload", existing.workload, next.workload],
      ["progressText", existing.progressText, next.progressText],
      ["testResult", existing.testResult, next.testResult],
      ["testResultRemark", existing.testResultRemark, next.testResultRemark],
    ];
    return pairs
      .filter(([, a, b]) => (a ?? "") !== (b ?? ""))
      .map(([field, before, after]) => ({ field, before, after }));
  }

  async getStatus() {
    const [syncing, count, lastSuccess, lastRun] = await Promise.all([
      this.isSyncing(),
      this.prisma.task.count({ where: { deletedAt: null } }),
      this.prisma.wpsSyncRun.findFirst({
        where: { status: "SUCCESS" },
        orderBy: { id: "desc" },
      }),
      this.prisma.wpsSyncRun.findFirst({
        orderBy: { id: "desc" },
      }),
    ]);
    return {
      syncing,
      lastSyncAt: lastSuccess?.finishedAt?.toISOString() ?? null,
      count,
      error: lastRun?.status === "FAILED" ? lastRun.error : null,
    };
  }

  async listRuns(page = 1, size = 20) {
    const take = Math.min(Math.max(size, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const [items, total] = await Promise.all([
      this.prisma.wpsSyncRun.findMany({
        orderBy: { id: "desc" },
        take,
        skip,
      }),
      this.prisma.wpsSyncRun.count(),
    ]);
    return { items, total, page, size: take };
  }

  async getRun(id: number) {
    return this.prisma.wpsSyncRun.findUnique({ where: { id } });
  }
}
