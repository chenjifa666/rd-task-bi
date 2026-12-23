import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  computeOverdueDays,
  isDevStatus,
  isDoneStatus,
  isSuspendedStatus,
} from "@immp/shared";
import type { AuthUser } from "../common/auth.decorators";
import { PrismaService } from "../prisma/prisma.service";

function fmtDate(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class StatsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private scopeWhere(user?: AuthUser): Prisma.TaskWhereInput {
    if (!user || user.role === "ADMIN" || user.role === "PM") return {};
    if (!user.companyIds.length) return {};
    return {
      companies: { some: { companyId: { in: user.companyIds } } },
    };
  }

  async overview(user?: AuthUser, q?: Record<string, unknown>) {
    const where: Prisma.TaskWhereInput = {
      deletedAt: null,
      ...this.scopeWhere(user),
    };
    if (typeof q?.company === "string" && q.company) {
      where.companyDisplay = q.company;
    }
    if (typeof q?.owner === "string" && q.owner) {
      const owner = q.owner;
      where.OR = [
        { ownerProductDisplay: owner },
        { ownerBackendDisplay: owner },
        { ownerFrontendDisplay: owner },
        { ownerTestDisplay: owner },
        { owners: { some: { person: { name: owner } } } },
      ];
    }

    const [rows, lastSuccess] = await Promise.all([
      this.prisma.task.findMany({
        where,
        select: {
          statusDisplay: true,
          uatPlan: true,
          releaseActual: true,
        },
      }),
      this.prisma.wpsSyncRun.findFirst({
        where: { status: "SUCCESS" },
        orderBy: { id: "desc" },
        select: { finishedAt: true },
      }),
    ]);

    const byStatus: Record<string, number> = {};
    let overdue = 0;
    let dev = 0;
    let todo = 0;
    let done = 0;
    let week = 0;
    const now = Date.now();

    for (const t of rows) {
      byStatus[t.statusDisplay] = (byStatus[t.statusDisplay] ?? 0) + 1;
      if (isDoneStatus(t.statusDisplay)) done++;
      else if (isSuspendedStatus(t.statusDisplay)) {
        /* 挂起不计 */
      } else if (isDevStatus(t.statusDisplay)) dev++;
      else todo++;

      if (computeOverdueDays(fmtDate(t.uatPlan), t.statusDisplay) > 0) overdue++;

      if (t.releaseActual) {
        const d = t.releaseActual.getTime();
        if (d >= now - 864e5 && d <= now + 6 * 864e5) week++;
      }
    }

    return {
      total: rows.length,
      byStatus,
      overdue,
      dev,
      todo,
      done,
      week,
      lastSyncAt: lastSuccess?.finishedAt?.toISOString() ?? null,
    };
  }

  async people(user?: AuthUser) {
    const rows = await this.prisma.task.findMany({
      where: { deletedAt: null, ...this.scopeWhere(user) },
      select: {
        ownerProductDisplay: true,
        statusDisplay: true,
        uatPlan: true,
      },
    });

    const map = new Map<
      string,
      { owner: string; total: number; todo: number; dev: number; done: number; late: number }
    >();

    for (const t of rows) {
      const k = t.ownerProductDisplay;
      if (!k) continue;
      const row = map.get(k) ?? {
        owner: k,
        total: 0,
        todo: 0,
        dev: 0,
        done: 0,
        late: 0,
      };
      row.total++;
      if (isDoneStatus(t.statusDisplay)) row.done++;
      else if (isDevStatus(t.statusDisplay)) row.dev++;
      else if (!isSuspendedStatus(t.statusDisplay)) row.todo++;
      if (computeOverdueDays(fmtDate(t.uatPlan), t.statusDisplay) > 0) row.late++;
      map.set(k, row);
    }

    const items = [...map.values()].sort(
      (a, b) => b.late - a.late || b.total - a.total,
    );
    return { items, people: items.length };
  }

  async uatDates(user?: AuthUser) {
    const grouped = await this.prisma.task.groupBy({
      by: ["uatPlan"],
      where: {
        deletedAt: null,
        uatPlan: { not: null },
        ...this.scopeWhere(user),
      },
      _count: { _all: true },
      orderBy: { uatPlan: "asc" },
    });

    const items = grouped
      .filter((g) => g.uatPlan !== null)
      .map((g) => ({
        date: fmtDate(g.uatPlan)!,
        count: g._count._all,
      }));
    const total = items.reduce((acc, i) => acc + i.count, 0);
    return { items, total };
  }

  async byCompany(user?: AuthUser) {
    const rows = await this.prisma.task.findMany({
      where: { deletedAt: null, ...this.scopeWhere(user) },
      select: {
        companyDisplay: true,
        statusDisplay: true,
        uatPlan: true,
      },
    });
    const map = new Map<
      string,
      { company: string; total: number; done: number; dev: number; todo: number; overdue: number }
    >();
    for (const r of rows) {
      const k = r.companyDisplay || "(未分配)";
      const item = map.get(k) ?? {
        company: k,
        total: 0,
        done: 0,
        dev: 0,
        todo: 0,
        overdue: 0,
      };
      item.total++;
      if (isDoneStatus(r.statusDisplay)) item.done++;
      else if (isDevStatus(r.statusDisplay)) item.dev++;
      else if (!isSuspendedStatus(r.statusDisplay)) item.todo++;
      if (computeOverdueDays(fmtDate(r.uatPlan), r.statusDisplay) > 0) item.overdue++;
      map.set(k, item);
    }
    return {
      items: [...map.values()].sort((a, b) => b.total - a.total),
    };
  }
}
