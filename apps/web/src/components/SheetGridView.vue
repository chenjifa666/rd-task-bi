<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { Link, Refresh, Search } from "@element-plus/icons-vue";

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
  syncedAt?: string;
}

interface SheetCell {
  r: number;
  c: number;
  v: string;
  p?: true;
}

interface SheetMerge {
  r: number;
  c: number;
  rs: number;
  cs: number;
}

interface SheetData {
  sheetId: number;
  name: string;
  tableName: string;
  rowFrom: number;
  colFrom: number;
  rowCount: number;
  colCount: number;
  dataRowCount: number;
  cells: SheetCell[];
  merges: SheetMerge[];
  updatedAt: string;
}

interface RenderCell {
  key: string;
  text: string;
  pic: boolean;
  rs: number;
  cs: number;
  hit: boolean;
  long: boolean;
}

interface RenderRow {
  no: number;
  cells: RenderCell[];
}

const props = defineProps<{
  title: string;
  subtitle: string;
  sheets: ExtSheetMeta[];
  activeSheetId: number | null;
  fileUrl: string;
  lastSyncAt: string | null;
  syncing?: boolean;
  syncError?: string | null;
  sheetsLoading?: boolean;
  sheetsError?: string;
}>();

const emit = defineEmits<{
  (e: "sync"): void;
}>();

const data = ref<SheetData | null>(null);
const sheetLoading = ref(false);
const error = ref("");
const keyword = ref("");
const fetchedAt = ref("");
const expanded = reactive(new Set<string>());
let loadSeq = 0;

function toggleExpand(key: string) {
  if (expanded.has(key)) expanded.delete(key);
  else expanded.add(key);
}

async function request<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include" });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg = json.message ?? json.error ?? `HTTP ${res.status}`;
    throw new Error(String(msg));
  }
  return json as T;
}

async function loadSheet(sheetId: number) {
  const seq = ++loadSeq;
  sheetLoading.value = true;
  error.value = "";
  try {
    const res = await request<SheetData>(`/api/ext-sheets/sheets/${sheetId}`);
    if (seq !== loadSeq) return;
    data.value = res;
    fetchedAt.value = res.updatedAt;
    expanded.clear();
  } catch (e) {
    if (seq !== loadSeq) return;
    data.value = null;
    error.value = (e as Error).message;
  } finally {
    if (seq === loadSeq) sheetLoading.value = false;
  }
}

function triggerSync() {
  emit("sync");
}

const loading = computed(
  () => Boolean(props.sheetsLoading) || Boolean(props.syncing) || sheetLoading.value,
);
const displayError = computed(
  () => props.syncError || error.value || props.sheetsError || "",
);
const activeSheet = computed(
  () => props.sheets.find((s) => s.sheetId === props.activeSheetId) ?? null,
);

const updatedText = computed(() => {
  const raw = fetchedAt.value || props.lastSyncAt;
  if (!raw) return "尚未同步";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("zh-CN", { hour12: false });
});

const render = computed<{
  headerRows: RenderRow[];
  bodyRows: RenderRow[];
  colCount: number;
  widths: number[];
}>(() => {
  const d = data.value;
  if (!d) return { headerRows: [], bodyRows: [], colCount: 0, widths: [] };

  const cellMap = new Map<string, SheetCell>();
  for (const c of d.cells) cellMap.set(`${c.r}:${c.c}`, c);

  const mergeMap = new Map<string, SheetMerge>();
  const covered = new Set<string>();
  for (const m of d.merges) {
    mergeMap.set(`${m.r}:${m.c}`, m);
    for (let dr = 0; dr < m.rs; dr++) {
      for (let dc = 0; dc < m.cs; dc++) {
        if (dr || dc) covered.add(`${m.r + dr}:${m.c + dc}`);
      }
    }
  }

  let headerCount = 0;
  if (d.rowCount >= 1) {
    let hasFirstRowMerge = false;
    let maxRowSpan = 1;
    for (const m of d.merges) {
      if (m.r === d.rowFrom) {
        hasFirstRowMerge = true;
        if (m.rs > maxRowSpan) maxRowSpan = m.rs;
      }
    }
    headerCount = hasFirstRowMerge ? Math.max(maxRowSpan, 2) : 1;
    for (const m of d.merges) {
      if (m.r >= d.rowFrom && m.r < d.rowFrom + headerCount) {
        const end = m.r - d.rowFrom + m.rs;
        if (end > headerCount && end <= 4) headerCount = end;
      }
    }
    headerCount = Math.min(headerCount, d.rowCount);
  }

  const kw = keyword.value.trim().toLowerCase();
  const buildRow = (ri: number): RenderRow => {
    const r = d.rowFrom + ri;
    const cells: RenderCell[] = [];
    for (let ci = 0; ci < d.colCount; ci++) {
      const c = d.colFrom + ci;
      const key = `${r}:${c}`;
      if (covered.has(key)) continue;
      const merge = mergeMap.get(key);
      const cell = cellMap.get(key);
      const text = cell?.v ?? "";
      cells.push({
        key,
        text,
        pic: Boolean(cell?.p),
        rs: merge?.rs ?? 1,
        cs: merge?.cs ?? 1,
        hit: Boolean(kw) && text.toLowerCase().includes(kw),
        long: text.length > 150 || (text.match(/\n/g)?.length ?? 0) >= 6,
      });
    }
    return { no: ri + 1, cells };
  };

  const headerRows: RenderRow[] = [];
  const bodyRows: RenderRow[] = [];
  for (let ri = 0; ri < d.rowCount; ri++) {
    const row = buildRow(ri);
    if (ri < headerCount) {
      headerRows.push(row);
    } else {
      bodyRows.push({ ...row, no: ri - headerCount + 1 });
    }
  }

  const widths: number[] = [];
  for (let ci = 0; ci < d.colCount; ci++) {
    const c = d.colFrom + ci;
    let maxUnits = 4;
    for (let ri = 0; ri < d.rowCount; ri++) {
      const key = `${d.rowFrom + ri}:${c}`;
      const merge = mergeMap.get(key);
      if (merge && merge.cs > 1) continue;
      const cell = cellMap.get(key);
      if (!cell?.v) continue;
      for (const line of cell.v.split("\n")) {
        let units = 0;
        for (const ch of line) units += /[\u3400-\u9fff]/.test(ch) ? 1 : 0.55;
        if (units > maxUnits) maxUnits = units;
      }
    }
    widths.push(Math.round(Math.min(400, Math.max(110, 24 + maxUnits * 12.5))));
  }

  return { headerRows, bodyRows, colCount: d.colCount, widths };
});

const hitCount = computed(() =>
  keyword.value.trim()
    ? render.value.bodyRows.reduce((n, row) => n + row.cells.filter((c) => c.hit).length, 0)
    : 0,
);

watch(
  [() => props.activeSheetId, () => props.lastSyncAt],
  ([id]) => {
    if (id == null) {
      data.value = null;
      return;
    }
    void loadSheet(id);
  },
  { immediate: true },
);
</script>

<template>
  <div class="sheet-wrap">
    <!-- 顶部标题与摘要指标（与任务工作台 focus-bar 对齐） -->
    <section class="focus-bar">
      <div class="focus-who">
        <div class="focus-title-row">
          <h1 class="focus-title">
            {{ activeSheet ? `${activeSheet.name} · ${props.title}` : props.title }}
          </h1>
        </div>
        <p class="focus-sub">
          {{ props.subtitle }} · 左侧子菜单切换工作表
        </p>
      </div>

      <div class="focus-stats">
        <div class="stat-pill">
          <span class="sp-k">数据行</span>
          <span class="sp-v">{{ render.bodyRows.length }}</span>
        </div>
        <div class="stat-pill">
          <span class="sp-k">列数</span>
          <span class="sp-v">{{ render.colCount }}</span>
        </div>
        <div v-if="keyword.trim()" class="stat-pill active">
          <span class="sp-k">查找命中</span>
          <span class="sp-v">{{ hitCount }}</span>
        </div>
      </div>
    </section>

    <!-- 独立搜索与操作白卡（与任务工作台 filter-panel 对齐） -->
    <section class="filter-panel">
      <div class="tbl-controls">
        <el-input
          v-model="keyword"
          class="search-input"
          placeholder="在当前工作表内查找…"
          clearable
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>

        <a
          v-if="props.fileUrl"
          class="filter-chip-btn sheet-link-btn"
          :href="props.fileUrl"
          target="_blank"
          rel="noreferrer"
        >
          <el-icon><Link /></el-icon>
          <span>在 WPS 中打开</span>
        </a>

        <!-- 暂隐藏手动同步按钮，后端 POST /api/ext-sheets/sync 保留供后续按需开启 -->
        <el-button
          v-if="false"
          type="primary"
          :icon="Refresh"
          :loading="Boolean(props.syncing)"
          @click="triggerSync"
        >
          {{ props.syncing ? "同步入库中…" : "同步工作表" }}
        </el-button>

        <span class="summary-meta">
          {{ props.lastSyncAt ? `同步于 ${updatedText}` : "尚未同步到数据库" }}
        </span>
      </div>
    </section>

    <div v-if="displayError" class="sheet-error">
      <span class="sheet-error-msg">{{ displayError }}</span>
    </div>

    <!-- 未同步过时的引导空状态 -->
    <section v-else-if="!props.sheets.length && !props.sheetsLoading" class="tbl-card sheet-empty-wrap">
      <el-empty description="暂无已同步的工作表数据" />
    </section>

    <!-- 独立纯白数据表格卡片（与任务工作台 tbl-card 对齐） -->
    <section v-else class="tbl-card">
      <div v-loading="loading" class="sheet-grid-scroll">
        <table v-if="render.headerRows.length || render.bodyRows.length" class="sheet-table">
          <colgroup>
            <col style="width: 56px" />
            <col
              v-for="(w, i) in render.widths"
              :key="i"
              :style="{ width: w + 'px' }"
            />
          </colgroup>
          <thead v-if="render.headerRows.length" class="sheet-thead">
            <tr v-for="(hrow, hIdx) in render.headerRows" :key="hrow.no">
              <th
                v-if="hIdx === 0"
                class="rn"
                :rowspan="render.headerRows.length"
              >
                序号
              </th>
              <th
                v-for="cell in hrow.cells"
                :key="cell.key"
                :rowspan="cell.rs"
                :colspan="cell.cs"
                :class="{ 'is-group': cell.cs > 1 }"
              >
                {{ cell.text }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in render.bodyRows" :key="row.no">
              <td class="rn">#{{ row.no }}</td>
              <td
                v-for="cell in row.cells"
                :key="cell.key"
                :rowspan="cell.rs"
                :colspan="cell.cs"
                :title="cell.long ? cell.text : undefined"
                :class="{ hit: cell.hit, pic: cell.pic }"
              >
                <span v-if="cell.pic" class="pic-badge">图片</span>
                <template v-else-if="cell.long">
                  <span class="cell-text" :class="{ clamped: !expanded.has(cell.key) }">{{ cell.text }}</span>
                  <button class="cell-more" type="button" @click="toggleExpand(cell.key)">
                    {{ expanded.has(cell.key) ? "收起" : "展开" }}
                  </button>
                </template>
                <template v-else>{{ cell.text }}</template>
              </td>
            </tr>
            <tr v-if="!render.bodyRows.length && !loading">
              <td :colspan="render.colCount + 1" class="sheet-empty-cell">
                该工作表暂无数据行
              </td>
            </tr>
          </tbody>
        </table>
        <el-empty v-else-if="!loading" description="该工作表暂无可展示的数据" />
      </div>

      <div class="pager">
        <span>共 {{ render.bodyRows.length }} 条 · {{ render.colCount }} 列</span>
        <span style="margin-left: auto; color: var(--dim)">
          只读视图 · 单元格图片暂以「图片」占位，合并单元格按原表矩形展示
        </span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.sheet-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sheet-link-btn {
  text-decoration: none;
}

.sheet-empty-wrap {
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.sheet-error {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: var(--danger-tint);
  border: 1px solid var(--danger-border);
  border-radius: 6px;
  color: var(--danger);
  font-size: 13px;
  flex: 1;
  align-content: flex-start;
}
.sheet-error-msg {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}

.sheet-grid-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: var(--surface);
}
.sheet-grid-scroll::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.sheet-grid-scroll::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 0;
}

.sheet-table {
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  width: max-content;
  min-width: 100%;
  background: var(--surface);
  font-size: 13px;
}

.sheet-thead {
  position: sticky;
  top: 0;
  z-index: 4;
  background: var(--surface);
}
.sheet-thead th {
  text-align: left;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
  background: var(--surface);
  border-right: 1px solid #eef2f6;
  border-bottom: 1px solid var(--border);
  padding: 10px 10px;
  white-space: pre-wrap;
  word-break: break-word;
  font-variant-numeric: tabular-nums;
}
.sheet-thead tr:last-child th,
.sheet-thead tr:first-child th[rowspan]:not([rowspan="1"]) {
  border-bottom: 2px solid #cbd5e1;
}
.sheet-thead th.is-group {
  text-align: center;
}
.sheet-thead th:last-child {
  border-right: 0;
}

.sheet-table th.rn,
.sheet-table td.rn {
  position: sticky;
  left: 0;
  width: 56px;
  min-width: 56px;
  background: var(--surface);
  font-family: var(--mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-align: left;
  padding: 7px 10px;
  border-right: 1px solid #eef2f6;
  z-index: 2;
}
.sheet-thead th.rn {
  z-index: 5;
  font-family: var(--sans);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink);
  border-bottom: 2px solid #cbd5e1;
}
.sheet-table tbody td.rn {
  color: var(--muted);
  border-bottom: 1px solid var(--border);
}

.sheet-table tbody tr {
  background: var(--surface);
  transition: background-color 0.12s ease;
}
.sheet-table tbody td {
  padding: 7px 10px;
  vertical-align: middle;
  color: var(--ink-2);
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--surface);
  border-right: 1px solid #eef2f6;
  border-bottom: 1px solid var(--border);
  font-variant-numeric: tabular-nums;
  transition: background-color 0.12s ease;
}
.sheet-table tbody td:last-child {
  border-right: 0;
}
.sheet-table tbody tr:hover td {
  background: #edf4ff;
}

.sheet-table tbody td.hit,
.sheet-table tbody tr:hover td.hit {
  background: var(--warning-soft);
  box-shadow: inset 0 0 0 1px var(--warning-border);
}
.sheet-table tbody td.pic {
  color: var(--dim);
}
.sheet-empty-cell {
  text-align: center;
  padding: 36px 12px !important;
  color: var(--dim) !important;
}
.pic-badge {
  display: inline-block;
  padding: 1px 7px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface-soft);
  color: var(--muted);
  font-size: 11.5px;
}
.cell-text {
  display: block;
  white-space: pre-wrap;
}
.cell-text.clamped {
  display: -webkit-box;
  -webkit-line-clamp: 8;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.cell-more {
  margin-top: 2px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--primary);
  font-size: 11.5px;
  font-family: inherit;
  cursor: pointer;
}
.cell-more:hover {
  color: var(--primary-hover);
}
</style>
