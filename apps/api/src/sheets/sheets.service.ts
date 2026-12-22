import {
  BadGatewayException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { ENV } from "../config/env";
import { KdocsService, type KdocsExecOpts } from "../kdocs/kdocs.service";
import { PrismaService } from "../prisma/prisma.service";

export interface ExtSheetMeta {
  sheetId: number;
  name: string;
  tableName: string;
  index: number;
  rowFrom: number;
  colFrom: number;
  rowCount: number;
  colCount: number;
  dataRowCount: number;
  syncedAt: string;
}

export interface ExtSheetCell {
  r: number;
  c: number;
  v: string;
  p?: true;
}

export interface ExtSheetMerge {
  r: number;
  c: number;
  rs: number;
  cs: number;
}

export interface ExtSheetsResult {
  title: string;
  subtitle: string;
  fileUrl: string;
  sheets: ExtSheetMeta[];
  lastSyncAt: string | null;
  syncing: boolean;
  error: string | null;
}

export interface ExtSheetData {
  sheetId: number;
  name: string;
  tableName: string;
  rowFrom: number;
  colFrom: number;
  rowCount: number;
  colCount: number;
  dataRowCount: number;
  cells: ExtSheetCell[];
  merges: ExtSheetMerge[];
  updatedAt: string;
}

type TabDelegate =
  | "extSheetTab1"
  | "extSheetTab2"
  | "extSheetTab3"
  | "extSheetTab4"
  | "extSheetTab5"
  | "extSheetTab6"
  | "extSheetTab7"
  | "extSheetTab8"
  | "extSheetTab9"
  | "extSheetTabExtra";

interface TabTarget {
  tableName: string;
  delegate: TabDelegate;
  isExtra?: boolean;
}

const TAB_SLOTS: readonly TabTarget[] = [
  { tableName: "ext_sheet_tab_1", delegate: "extSheetTab1" },
  { tableName: "ext_sheet_tab_2", delegate: "extSheetTab2" },
  { tableName: "ext_sheet_tab_3", delegate: "extSheetTab3" },
  { tableName: "ext_sheet_tab_4", delegate: "extSheetTab4" },
  { tableName: "ext_sheet_tab_5", delegate: "extSheetTab5" },
  { tableName: "ext_sheet_tab_6", delegate: "extSheetTab6" },
  { tableName: "ext_sheet_tab_7", delegate: "extSheetTab7" },
  { tableName: "ext_sheet_tab_8", delegate: "extSheetTab8" },
  { tableName: "ext_sheet_tab_9", delegate: "extSheetTab9" },
];

const EXTRA_TAB_TARGET: TabTarget = {
  tableName: "ext_sheet_tab_extra",
  delegate: "extSheetTabExtra",
  isExtra: true,
};

function targetByTableName(tableName?: string): TabTarget {
  if (tableName) {
    const found = TAB_SLOTS.find((t) => t.tableName === tableName);
    if (found) return found;
  }
  return EXTRA_TAB_TARGET;
}

function countHeaderRows(
  rowFrom: number,
  rowCount: number,
  merges: ExtSheetMerge[],
): number {
  if (rowCount <= 0) return 0;
  let hasFirstRowMerge = false;
  let maxRowSpan = 1;
  for (const m of merges) {
    if (m.r === rowFrom) {
      hasFirstRowMerge = true;
      if (m.rs > maxRowSpan) maxRowSpan = m.rs;
    }
  }
  let count = hasFirstRowMerge ? Math.max(maxRowSpan, 2) : 1;
  for (const m of merges) {
    if (m.r >= rowFrom && m.r < rowFrom + count) {
      const end = m.r - rowFrom + m.rs;
      if (end > count && end <= 4) count = end;
    }
  }
  return Math.min(count, rowCount);
}

function cleanLabel(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function buildColumnHeaders(
  rowFrom: number,
  colFrom: number,
  colCount: number,
  headerRows: number,
  cells: ExtSheetCell[],
  merges: ExtSheetMerge[],
): string[] {
  const headerGrid = new Map<string, string>();
  const cellMap = new Map<string, ExtSheetCell>();
  for (const c of cells) cellMap.set(`${c.r}:${c.c}`, c);

  for (let ri = 0; ri < headerRows; ri++) {
    const r = rowFrom + ri;
    for (let ci = 0; ci < colCount; ci++) {
      const c = colFrom + ci;
      const cell = cellMap.get(`${r}:${c}`);
      if (cell?.v) headerGrid.set(`${r}:${c}`, cleanLabel(cell.v));
    }
  }

  for (const m of merges) {
    if (m.r < rowFrom || m.r >= rowFrom + headerRows) continue;
    const text = headerGrid.get(`${m.r}:${m.c}`);
    if (!text) continue;
    for (let dr = 0; dr < m.rs; dr++) {
      if (m.r + dr >= rowFrom + headerRows) break;
      for (let dc = 0; dc < m.cs; dc++) {
        headerGrid.set(`${m.r + dr}:${m.c + dc}`, text);
      }
    }
  }

  const used = new Map<string, number>();
  const result: string[] = [];
  for (let ci = 0; ci < colCount; ci++) {
    const c = colFrom + ci;
    const parts: string[] = [];
    for (let ri = 0; ri < headerRows; ri++) {
      const val = headerGrid.get(`${rowFrom + ri}:${c}`) ?? "";
      if (val && parts[parts.length - 1] !== val) parts.push(val);
    }
    const base = parts.join(".") || `列${ci + 1}`;
    const seq = (used.get(base) ?? 0) + 1;
    used.set(base, seq);
    result.push(seq > 1 ? `${base}#${seq}` : base);
  }
  return result;
}

function buildRowPayloads(
  rowFrom: number,
  colFrom: number,
  rowCount: number,
  colCount: number,
  headerRows: number,
  cells: ExtSheetCell[],
  merges: ExtSheetMerge[],
  syncedAt: Date,
) {
  const colHeaders = buildColumnHeaders(
    rowFrom,
    colFrom,
    colCount,
    headerRows,
    cells,
    merges,
  );

  const expandedVal = new Map<string, string>();
  for (const c of cells) {
    expandedVal.set(`${c.r}:${c.c}`, c.p ? "[图片]" : c.v);
  }
  for (const m of merges) {
    if (m.r < rowFrom + headerRows) continue;
    const val = expandedVal.get(`${m.r}:${m.c}`);
    if (!val) continue;
    for (let dr = 0; dr < m.rs; dr++) {
      for (let dc = 0; dc < m.cs; dc++) {
        const key = `${m.r + dr}:${m.c + dc}`;
        if (!expandedVal.has(key)) expandedVal.set(key, val);
      }
    }
  }

  const cellsByRow = new Map<number, ExtSheetCell[]>();
  for (const c of cells) {
    const arr = cellsByRow.get(c.r) ?? [];
    arr.push(c);
    cellsByRow.set(c.r, arr);
  }

  const mergesByRow = new Map<number, ExtSheetMerge[]>();
  for (const m of merges) {
    const arr = mergesByRow.get(m.r) ?? [];
    arr.push(m);
    mergesByRow.set(m.r, arr);
  }

  const rows: Array<{
    rowNo: number;
    isHeader: boolean;
    rowTitle: string;
    rowText: string;
    namedJson: Prisma.InputJsonValue;
    cellsJson: Prisma.InputJsonValue;
    mergesJson: Prisma.InputJsonValue;
    syncedAt: Date;
  }> = [];

  for (let ri = 0; ri < rowCount; ri++) {
    const r = rowFrom + ri;
    const isHeader = ri < headerRows;
    const rowCells = cellsByRow.get(r) ?? [];
    const rowMerges = mergesByRow.get(r) ?? [];

    const named: Record<string, string> = {};
    const textParts: string[] = [];
    const titleCandidates: string[] = [];

    for (let ci = 0; ci < colCount; ci++) {
      const c = colFrom + ci;
      const val = expandedVal.get(`${r}:${c}`)?.trim() ?? "";
      if (!val) continue;
      const colName = colHeaders[ci] ?? `列${ci + 1}`;
      named[colName] = val;
      textParts.push(val);
      const isSeqCol = /^(序号|No\.?)$/i.test(colName) && /^\d+$/.test(val);
      if (!isSeqCol && titleCandidates.length < 2 && ci < 4) {
        titleCandidates.push(cleanLabel(val));
      }
    }

    const rowTitle = (titleCandidates.join(" · ") || textParts[0] || "").slice(0, 250);
    rows.push({
      rowNo: r + 1,
      isHeader,
      rowTitle,
      rowText: textParts.join(" | "),
      namedJson: named as unknown as Prisma.InputJsonValue,
      cellsJson: rowCells as unknown as Prisma.InputJsonValue,
      mergesJson: rowMerges as unknown as Prisma.InputJsonValue,
      syncedAt,
    });
  }

  return rows;
}

@Injectable()
export class ExtSheetsService {
  private readonly logger = new Logger(ExtSheetsService.name);
  private syncing = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(KdocsService) private readonly kdocs: KdocsService,
  ) {}

  private extExecOpts(): KdocsExecOpts | undefined {
    const opts: KdocsExecOpts = {};
    if (ENV.extSheetKdocsCli) opts.cliPath = ENV.extSheetKdocsCli;
    if (ENV.extSheetKdocsToken) opts.token = ENV.extSheetKdocsToken;
    if (ENV.extSheetKdocsHome) opts.homeDir = ENV.extSheetKdocsHome;
    return Object.keys(opts).length ? opts : undefined;
  }

  private requireFileUrl(): string {
    if (!ENV.extSheetUrl) {
      throw new BadGatewayException(
        "缺少环境变量 EXT_SHEET_URL，无法同步外部工作表",
      );
    }
    return ENV.extSheetUrl;
  }

  private async callSheet(
    command: string,
    params: Record<string, unknown>,
    timeout = 120_000,
  ): Promise<any> {
    const json = await this.kdocs.invokeService(
      "sheet",
      { command, url: this.requireFileUrl(), ...params },
      timeout,
      this.extExecOpts(),
    );
    const code = Number(json?.code ?? 0);
    if (code !== 0) {
      throw new BadGatewayException(
        `WPS 工作表读取失败：${json?.message ?? json?.msg ?? "未知错误"}`,
      );
    }
    return json;
  }

  /** 工作表列表（从目录表 ext_sheet_menus 读取） */
  async listSheets(): Promise<ExtSheetsResult> {
    const [rows, lastSuccess, latestRun] = await Promise.all([
      this.prisma.extSheetMenu.findMany({
        orderBy: { sheetIndex: "asc" },
      }),
      this.prisma.extSheetSyncRun.findFirst({
        where: { status: "SUCCESS" },
        orderBy: { id: "desc" },
        select: { finishedAt: true },
      }),
      this.prisma.extSheetSyncRun.findFirst({
        orderBy: { id: "desc" },
        select: { status: true, error: true },
      }),
    ]);

    return {
      title: ENV.extSheetTitle,
      subtitle: ENV.extSheetSubtitle,
      fileUrl: ENV.extSheetUrl,
      sheets: rows.map((r) => ({
        sheetId: r.sheetId,
        name: r.name,
        tableName: r.tableName,
        index: r.sheetIndex,
        rowFrom: r.rowFrom,
        colFrom: r.colFrom,
        rowCount: r.rowCount,
        colCount: r.colCount,
        dataRowCount: r.dataRowCount,
        syncedAt: r.syncedAt.toISOString(),
      })),
      lastSyncAt:
        lastSuccess?.finishedAt?.toISOString() ??
        rows[0]?.syncedAt.toISOString() ??
        null,
      syncing: this.syncing,
      error: latestRun?.status === "FAILED" ? (latestRun.error ?? "同步失败") : null,
    };
  }

  /** 单个工作表内容（从该工作表对应的独立 MySQL 表读取并还原网格） */
  async getSheet(sheetId: number): Promise<ExtSheetData> {
    const menu = await this.prisma.extSheetMenu.findUnique({ where: { sheetId } });
    if (!menu) {
      throw new NotFoundException("该工作表尚未同步到本地数据库，请先执行同步");
    }

    const target = targetByTableName(menu.tableName);
    const model = this.prisma[target.delegate] as any;
    const dbRows: Array<{
      cellsJson: unknown;
      mergesJson: unknown;
    }> = await model.findMany({
      ...(target.isExtra ? { where: { sheetId } } : {}),
      orderBy: { rowNo: "asc" },
      select: { cellsJson: true, mergesJson: true },
    });

    const cells: ExtSheetCell[] = [];
    const merges: ExtSheetMerge[] = [];
    for (const row of dbRows) {
      if (Array.isArray(row.cellsJson)) cells.push(...(row.cellsJson as ExtSheetCell[]));
      if (Array.isArray(row.mergesJson)) merges.push(...(row.mergesJson as ExtSheetMerge[]));
    }

    return {
      sheetId: menu.sheetId,
      name: menu.name,
      tableName: menu.tableName,
      rowFrom: menu.rowFrom,
      colFrom: menu.colFrom,
      rowCount: menu.rowCount,
      colCount: menu.colCount,
      dataRowCount: menu.dataRowCount,
      cells,
      merges,
      updatedAt: menu.syncedAt.toISOString(),
    };
  }

  async syncStatus() {
    const [count, lastSuccess, latestRun] = await Promise.all([
      this.prisma.extSheetMenu.count(),
      this.prisma.extSheetSyncRun.findFirst({
        where: { status: "SUCCESS" },
        orderBy: { id: "desc" },
        select: { finishedAt: true },
      }),
      this.prisma.extSheetSyncRun.findFirst({
        orderBy: { id: "desc" },
        select: { status: true, error: true },
      }),
    ]);
    return {
      syncing: this.syncing,
      count,
      lastSyncAt: lastSuccess?.finishedAt?.toISOString() ?? null,
      error: latestRun?.status === "FAILED" ? (latestRun.error ?? "同步失败") : null,
    };
  }

  private async fetchMerges(sheetId: number): Promise<ExtSheetMerge[]> {
    const json = await this.callSheet(
      "get-merged-cells",
      { worksheet_id: sheetId },
      180_000,
    );
    const raw: any[] = Array.isArray(json?.detail?.merged_ranges)
      ? json.detail.merged_ranges
      : Array.isArray(json?.merged_ranges)
        ? json.merged_ranges
        : [];
    return raw
      .map((m) => {
        const r = Math.min(Number(m?.row_from ?? 0), Number(m?.row_to ?? 0));
        const c = Math.min(Number(m?.col_from ?? 0), Number(m?.col_to ?? 0));
        const rs = Math.abs(Number(m?.row_to ?? 0) - Number(m?.row_from ?? 0)) + 1;
        const cs = Math.abs(Number(m?.col_to ?? 0) - Number(m?.col_from ?? 0)) + 1;
        return { r, c, rs, cs };
      })
      .filter((m) => m.rs > 1 || m.cs > 1);
  }

  /** 使用独立 WPS 凭证同步全量工作表，并分别写入各自独立数据表 */
  async syncAll(actor = "manual") {
    if (this.syncing) {
      throw new ConflictException("扩展工作表正在同步中，请稍候");
    }
    this.syncing = true;
    const started = Date.now();
    const run = await this.prisma.extSheetSyncRun.create({
      data: { status: "RUNNING", actor },
    });

    try {
      const infoJson = await this.callSheet("get-sheets-info", {});
      const info: any[] = Array.isArray(infoJson?.detail?.sheetsInfo)
        ? infoJson.detail.sheetsInfo
        : [];

      const sheetMetas = info
        .filter((s) => s?.isVisible !== false && s?.isEmpty !== true)
        .map((s) => {
          const rowFrom = Number(s?.rowFrom ?? 0);
          const colFrom = Number(s?.colFrom ?? 0);
          return {
            sheetId: Number(s?.sheetId ?? 0),
            name: String(s?.sheetName ?? "").trim() || `Sheet${Number(s?.sheetIdx ?? 0) + 1}`,
            index: Number(s?.sheetIdx ?? 0),
            rowFrom,
            colFrom,
            rawRowCount: Math.max(0, Number(s?.rowTo ?? 0) - rowFrom + 1),
            rawColCount: Math.max(0, Number(s?.colTo ?? 0) - colFrom + 1),
          };
        })
        .filter((s) => s.sheetId > 0 && s.rawRowCount > 0 && s.rawColCount > 0)
        .sort((a, b) => a.index - b.index);

      const existingMenus = await this.prisma.extSheetMenu.findMany({
        select: { sheetId: true, tableName: true },
      });
      const existingBySheetId = new Map(existingMenus.map((m) => [m.sheetId, m.tableName]));
      const incomingIds = new Set(sheetMetas.map((s) => s.sheetId));
      const usedTables = new Set(
        existingMenus
          .filter((m) => incomingIds.has(m.sheetId))
          .map((m) => m.tableName),
      );

      const allocateTarget = (sheetId: number): TabTarget => {
        const existing = existingBySheetId.get(sheetId);
        if (existing) return targetByTableName(existing);
        const freeSlot = TAB_SLOTS.find((t) => !usedTables.has(t.tableName));
        if (freeSlot) {
          usedTables.add(freeSlot.tableName);
          return freeSlot;
        }
        return EXTRA_TAB_TARGET;
      };

      const snapshots: Array<{
        sheetId: number;
        name: string;
        target: TabTarget;
        sheetIndex: number;
        rowFrom: number;
        colFrom: number;
        rowCount: number;
        colCount: number;
        dataRowCount: number;
        cells: ExtSheetCell[];
        merges: ExtSheetMerge[];
        headerRows: number;
      }> = [];

      for (const meta of sheetMetas) {
        const rowTo = meta.rowFrom + meta.rawRowCount - 1;
        const colTo = meta.colFrom + meta.rawColCount - 1;
        const rangeJson = await this.callSheet(
          "get-range-data",
          {
            worksheet_id: meta.sheetId,
            range: {
              rowFrom: meta.rowFrom,
              rowTo,
              colFrom: meta.colFrom,
              colTo,
            },
          },
          180_000,
        );
        const rawCells: any[] = Array.isArray(rangeJson?.detail?.rangeData)
          ? rangeJson.detail.rangeData
          : [];

        const cells: ExtSheetCell[] = [];
        for (const raw of rawCells) {
          const r = Number(raw?.rowFrom ?? 0);
          const c = Number(raw?.colFrom ?? 0);
          if (r < meta.rowFrom || c < meta.colFrom || r > rowTo || c > colTo) continue;
          if (raw?.isCellPic) {
            cells.push({ r, c, v: "", p: true });
            continue;
          }
          const text = raw?.cellText == null ? "" : String(raw.cellText);
          if (!text.trim()) continue;
          cells.push({ r, c, v: text });
        }

        const allMerges = await this.fetchMerges(meta.sheetId);
        const merges = allMerges
          .filter(
            (m) =>
              m.r >= meta.rowFrom &&
              m.c >= meta.colFrom &&
              m.r <= rowTo &&
              m.c <= colTo,
          )
          .map((m) => ({
            r: m.r,
            c: m.c,
            rs: Math.min(m.rs, rowTo - m.r + 1),
            cs: Math.min(m.cs, colTo - m.c + 1),
          }))
          .sort((a, b) => a.r - b.r || a.c - b.c);

        let maxRow = meta.rowFrom;
        let maxCol = meta.colFrom;
        for (const cell of cells) {
          if (cell.r > maxRow) maxRow = cell.r;
          if (cell.c > maxCol) maxCol = cell.c;
        }
        for (const m of merges) {
          maxRow = Math.max(maxRow, m.r + m.rs - 1);
          maxCol = Math.max(maxCol, m.c + m.cs - 1);
        }

        const rowCount = maxRow - meta.rowFrom + 1;
        const colCount = maxCol - meta.colFrom + 1;
        const headerRows = countHeaderRows(meta.rowFrom, rowCount, merges);
        const dataRowCount = Math.max(0, rowCount - headerRows);

        snapshots.push({
          sheetId: meta.sheetId,
          name: meta.name,
          target: allocateTarget(meta.sheetId),
          sheetIndex: meta.index,
          rowFrom: meta.rowFrom,
          colFrom: meta.colFrom,
          rowCount,
          colCount,
          dataRowCount,
          cells: cells.sort((a, b) => a.r - b.r || a.c - b.c),
          merges,
          headerRows,
        });
      }

      const now = new Date();
      const syncedIds = snapshots.map((s) => s.sheetId);
      const syncedExtraIds = snapshots
        .filter((s) => s.target.isExtra)
        .map((s) => s.sheetId);

      await this.prisma.$transaction(
        async (tx) => {
          await tx.extSheetMenu.deleteMany(
            syncedIds.length ? { where: { sheetId: { notIn: syncedIds } } } : undefined,
          );
          await tx.extSheetTabExtra.deleteMany(
            syncedExtraIds.length
              ? { where: { sheetId: { notIn: syncedExtraIds } } }
              : undefined,
          );

          for (const s of snapshots) {
            await tx.extSheetMenu.upsert({
              where: { sheetId: s.sheetId },
              create: {
                sheetId: s.sheetId,
                name: s.name,
                tableName: s.target.tableName,
                sheetIndex: s.sheetIndex,
                rowFrom: s.rowFrom,
                colFrom: s.colFrom,
                rowCount: s.rowCount,
                colCount: s.colCount,
                dataRowCount: s.dataRowCount,
                syncedAt: now,
              },
              update: {
                name: s.name,
                tableName: s.target.tableName,
                sheetIndex: s.sheetIndex,
                rowFrom: s.rowFrom,
                colFrom: s.colFrom,
                rowCount: s.rowCount,
                colCount: s.colCount,
                dataRowCount: s.dataRowCount,
                syncedAt: now,
              },
            });

            const rowPayloads = buildRowPayloads(
              s.rowFrom,
              s.colFrom,
              s.rowCount,
              s.colCount,
              s.headerRows,
              s.cells,
              s.merges,
              now,
            );
            const model = (tx as any)[s.target.delegate];
            if (s.target.isExtra) {
              await model.deleteMany({ where: { sheetId: s.sheetId } });
              if (rowPayloads.length) {
                await model.createMany({
                  data: rowPayloads.map((r) => ({ sheetId: s.sheetId, ...r })),
                });
              }
            } else {
              await model.deleteMany({});
              if (rowPayloads.length) {
                await model.createMany({ data: rowPayloads });
              }
            }
          }
        },
        { timeout: 60_000 },
      );

      const finishedAt = new Date();
      await this.prisma.extSheetSyncRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCESS",
          sheetsCount: snapshots.length,
          finishedAt,
        },
      });
      const seconds = Number(((Date.now() - started) / 1000).toFixed(1));
      this.logger.log(
        `扩展工作表分表同步完成：${snapshots.length} 个独立工作表 / ${seconds}s`,
      );
      return {
        ok: true,
        sheetsCount: snapshots.length,
        seconds,
        lastSyncAt: finishedAt.toISOString(),
      };
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err);
      await this.prisma.extSheetSyncRun
        .update({
          where: { id: run.id },
          data: {
            status: "FAILED",
            error: msg.slice(0, 2000),
            finishedAt: new Date(),
          },
        })
        .catch(() => undefined);
      throw err;
    } finally {
      this.syncing = false;
    }
  }
}
