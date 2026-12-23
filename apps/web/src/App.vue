<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import {
  ArrowLeft,
  ArrowRight,
  CaretBottom,
  CaretTop,
  Close,
  DCaret,
  Document,
  Filter,
  Grid,
  OfficeBuilding,
  Picture,
  Plus,
  Refresh,
  Search,
  Setting,
  SwitchButton,
  User,
} from "@element-plus/icons-vue";
import LoginView from "./components/LoginView.vue";
import ProfileView, { type ProfileUser } from "./components/ProfileView.vue";
import SheetGridView, { type ExtSheetMeta } from "./components/SheetGridView.vue";
import UsersView from "./components/UsersView.vue";

interface Attachment {
  name: string;
  type: string;
  size: number;
  uploadId: string;
}

interface Task {
  id: string;
  company: string;
  companyAll: string;
  module: string;
  feature: string;
  description: string;
  sourceText: string;
  status: string;
  type: string;
  priority: string;
  platform: string;
  ownerProduct: string;
  ownerBackend: string;
  ownerFrontend: string;
  ownerTest: string;
  openedAt: string | null;
  uatPlan: string | null;
  releaseActual: string | null;
  releaseKind: string;
  workload: string;
  progressText: string;
  testResult: string;
  testResultRemark: string;
  attachments: Attachment[];
  overdueDays?: number;
}

interface Person {
  name: string;
  product: number;
  backend: number;
  frontend: number;
  test: number;
  total: number;
  wpsUserId?: string | null;
}

interface Meta {
  companies: string[];
  modules: string[];
  owners: string[];
  statuses: string[];
  types: string[];
  priorities: string[];
  counts: {
    companies: Record<string, number>;
    statuses: Record<string, number>;
    owners: Record<string, number>;
  };
  people: Person[];
}

interface OverviewStats {
  total: number;
  overdue: number;
  dev: number;
  todo: number;
  done: number;
  week: number;
  byStatus?: Record<string, number>;
}

const COMPANY_PALETTE = [
  "#5f78e0",
  "#e06a3b",
  "#3d9b6e",
  "#3b8eab",
  "#8066d1",
  "#3b8e85",
  "#cc8636",
  "#56677d",
];

const COMPANY_COLORS: Record<string, string> = {
  香港明华: "#5f78e0",
  东升: "#e06a3b",
  上海明华: "#3d9b6e",
  香港海宏: "#3b8eab",
  深圳滚装: "#8066d1",
  武汉滚装: "#3b8e85",
  外运集运: "#cc8636",
  所有公司: "#56677d",
};

const MODULE_PALETTES = [
  { bg: "#fdf3d7", fg: "#92400e", border: "transparent" },
  { bg: "#fcebf3", fg: "#9d174d", border: "transparent" },
  { bg: "#f4ecfd", fg: "#6b21a8", border: "transparent" },
  { bg: "#fff1e4", fg: "#9a3412", border: "transparent" },
  { bg: "#e8f1fe", fg: "#1e40af", border: "transparent" },
  { bg: "#e3f7fa", fg: "#155e75", border: "transparent" },
  { bg: "#e7f7ec", fg: "#166534", border: "transparent" },
  { bg: "#ebeffe", fg: "#3730a3", border: "transparent" },
];

const MODULE_STYLES: Record<string, { bg: string; fg: string; border: string }> = {
  星级: { bg: "#fdf3d7", fg: "#92400e", border: "transparent" },
  费用: { bg: "#fcebf3", fg: "#9d174d", border: "transparent" },
  船账: { bg: "#f4ecfd", fg: "#6b21a8", border: "transparent" },
  调配: { bg: "#fff1e4", fg: "#9a3412", border: "transparent" },
  薪酬: { bg: "#e8f1fe", fg: "#1e40af", border: "transparent" },
  人事: { bg: "#e3f7fa", fg: "#155e75", border: "transparent" },
  培训: { bg: "#e7f7ec", fg: "#166534", border: "transparent" },
  考核: { bg: "#ebeffe", fg: "#3730a3", border: "transparent" },
  "IMP-APP": { bg: "#fdecef", fg: "#9f1239", border: "transparent" },
  证书: { bg: "#e6f6ef", fg: "#065f46", border: "transparent" },
  健康: { bg: "#ebf8ee", fg: "#166534", border: "transparent" },
  在船管理: { bg: "#e7f4fc", fg: "#075985", border: "transparent" },
  账单池: { bg: "#fbeff6", fg: "#831843", border: "transparent" },
  代理平台: { bg: "#f2eefd", fg: "#5b21b6", border: "transparent" },
  基础数据: { bg: "#f1f4f8", fg: "#1e293b", border: "transparent" },
};

const AVATAR_PALETTES = [
  { bg: "#dbeafe", fg: "#1d4ed8" },
  { bg: "#fce7f3", fg: "#be185d" },
  { bg: "#dcfce7", fg: "#15803d" },
  { bg: "#fef3c7", fg: "#b45309" },
  { bg: "#e0e7ff", fg: "#4338ca" },
  { bg: "#cffafe", fg: "#0e7490" },
  { bg: "#f3e8ff", fg: "#7e22ce" },
  { bg: "#ffedd5", fg: "#c2410c" },
];

const STATUS_ORDER = [
  "待评审",
  "待规划",
  "规划中",
  "待设计",
  "待开发",
  "待排查",
  "开发中",
  "排查中",
  "待测试",
  "待验证",
  "已验证",
  "UAT测试通过",
  "已发布（UAT）",
  "已发布 (UAT)",
  "已发布（正式）",
  "已发布 (正式)",
  "通过（生成验证）",
  "不通过（生产验证）",
  "已挂起",
];

const MY_OWNER_STORAGE_KEY = "immp_my_owner";
const RAIL_COLLAPSED_STORAGE_KEY = "immp_rail_collapsed";
const OWNER_MENU_HIDDEN_USERS = new Set(["wu"]);

function hashIndex(text: string, len: number) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash % len;
}

const companyColor = (k: string) =>
  COMPANY_COLORS[k] ?? COMPANY_PALETTE[hashIndex(k || "default", COMPANY_PALETTE.length)];

function moduleStyle(mod: string) {
  const palette = MODULE_STYLES[mod] ?? MODULE_PALETTES[hashIndex(mod || "default", MODULE_PALETTES.length)];
  return {
    backgroundColor: palette.bg,
    color: palette.fg,
    borderColor: palette.border,
  };
}

function avatarStyle(name: string) {
  return AVATAR_PALETTES[hashIndex(name, AVATAR_PALETTES.length)];
}

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function defaultUatRange() {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  const thisFriday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 4 - mondayOffset);
  const lastFriday = new Date(thisFriday.getFullYear(), thisFriday.getMonth(), thisFriday.getDate() - 7);
  return {
    uatFrom: dateKey(lastFriday),
    uatTo: dateKey(thisFriday),
  };
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...init });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    authRequired.value = true;
    showLoginPage.value = true;
  }
  if (!res.ok) throw new Error((data as any).error ?? `HTTP ${res.status}`);
  return data as T;
}

const authUser = ref<ProfileUser | null>(null);
const authRequired = ref(false);
const authChecked = ref(false);
const showLoginPage = ref(false);
const activeView = ref<"tasks" | "profile" | "users" | "sheets">("tasks");
const loginLoading = ref(false);
const loginError = ref("");
const hideOwnerMenu = computed(() =>
  OWNER_MENU_HIDDEN_USERS.has((authUser.value?.username ?? "").trim().toLowerCase()),
);

const meta = ref<Meta>({
  companies: [],
  modules: [],
  owners: [],
  statuses: [],
  types: [],
  priorities: [],
  counts: { companies: {}, statuses: {}, owners: {} },
  people: [],
});
const stats = ref<OverviewStats>({ total: 0, overdue: 0, dev: 0, todo: 0, done: 0, week: 0 });
const scopedStats = ref<{ total: number; todo: number; dev: number; overdue: number } | null>(null);
let scopedStatsSeq = 0;

const sync = ref<{ lastSyncAt: string | null; count: number; syncing: boolean; error: string | null }>({
  lastSyncAt: null,
  count: 0,
  syncing: false,
  error: null,
});

const rows = ref<Task[]>([]);
const total = ref(0);
const page = ref(1);
const size = ref(50);
const order = ref<"asc" | "desc">("asc");
const sort = ref("uatPlan");
const loading = ref(false);

const DEFAULT_STATUS_FILTERS = [
  "待评审",
  "待设计",
  "待开发",
  "开发中",
  "已发布（UAT）",
];

const initialUatRange = defaultUatRange();
const filters = reactive({
  q: "",
  company: "",
  status: [...DEFAULT_STATUS_FILTERS],
  owner: "",
  priority: "",
  overdue: false,
  uatFrom: initialUatRange.uatFrom,
  uatTo: initialUatRange.uatTo,
});

const open = reactive({ company: false, owner: true, sheets: false });
const railCollapsed = ref(
  typeof localStorage !== "undefined" && localStorage.getItem(RAIL_COLLAPSED_STORAGE_KEY) === "1",
);

function toggleRailCollapsed() {
  railCollapsed.value = !railCollapsed.value;
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(RAIL_COLLAPSED_STORAGE_KEY, railCollapsed.value ? "1" : "0");
  }
}
const extSheetTitle = ref("多工作表只读视图");
const extSheetSubtitle = ref("数据源：WPS 在线表格 · 已同步至本地 MySQL 数据库");
const extSheets = ref<ExtSheetMeta[]>([]);
const activeExtSheetId = ref<number | null>(null);
const extFileUrl = ref("");
const extSheetsLoading = ref(false);
const extSheetsError = ref("");
const extSync = ref<{ lastSyncAt: string | null; syncing: boolean; error: string | null }>({
  lastSyncAt: null,
  syncing: false,
  error: null,
});

async function loadExtSheets() {
  if (extSheetsLoading.value) return;
  extSheetsLoading.value = true;
  extSheetsError.value = "";
  try {
    const res = await api<{
      title: string;
      subtitle: string;
      fileUrl: string;
      sheets: ExtSheetMeta[];
      lastSyncAt: string | null;
      syncing: boolean;
      error: string | null;
    }>("/api/ext-sheets/sheets");
    if (res.title) extSheetTitle.value = res.title;
    if (res.subtitle) extSheetSubtitle.value = res.subtitle;
    extSheets.value = res.sheets ?? [];
    extFileUrl.value = res.fileUrl ?? "";
    extSync.value.lastSyncAt = res.lastSyncAt ?? null;
    extSync.value.syncing = Boolean(res.syncing);
    extSync.value.error = res.error ?? null;
    if (!extSheets.value.length) {
      activeExtSheetId.value = null;
      return;
    }
    const keep = extSheets.value.find((s) => s.sheetId === activeExtSheetId.value);
    activeExtSheetId.value = (keep ?? extSheets.value[0]).sheetId;
  } catch (e: any) {
    extSheetsError.value = e?.message ?? "读取工作表目录失败";
  } finally {
    extSheetsLoading.value = false;
  }
}

async function doExtSheetSync() {
  if (extSync.value.syncing) return;
  extSync.value.syncing = true;
  extSync.value.error = null;
  try {
    const r = await api<{ ok: boolean; sheetsCount: number; seconds: number; lastSyncAt: string }>(
      "/api/ext-sheets/sync",
      { method: "POST" },
    );
    extSync.value.lastSyncAt = r.lastSyncAt;
    ElMessage.success(`工作表同步入库完成：${r.sheetsCount} 个子表 / ${r.seconds}s`);
    await loadExtSheets();
  } catch (e: any) {
    const msg = e?.message ?? "工作表同步失败";
    extSync.value.error = msg;
    ElMessage.error(msg);
  } finally {
    extSync.value.syncing = false;
  }
}

const toggle = (k: "company" | "owner" | "sheets") => {
  if (k === "sheets") {
    const willOpen = !open.sheets;
    open.sheets = willOpen;
    if (willOpen) {
      if (!extSheets.value.length || extSheetsError.value) {
        void loadExtSheets();
      }
      if (activeView.value !== "sheets") {
        openExtSheetsView();
      }
    }
    return;
  }
  open[k] = !open[k];
};

const ownerSearch = ref("");
const colMode = ref<"standard" | "full">("standard");
const statusColPopOpen = ref(false);

function myOwnerStorageKey() {
  const u = authUser.value?.username;
  return u && u !== "local:dev" ? `${MY_OWNER_STORAGE_KEY}:${u}` : MY_OWNER_STORAGE_KEY;
}

const savedMyOwner = ref(
  typeof localStorage !== "undefined" ? localStorage.getItem(MY_OWNER_STORAGE_KEY) || "" : "",
);

function syncSavedMyOwnerFromStorage() {
  if (typeof localStorage === "undefined") return;
  savedMyOwner.value = localStorage.getItem(myOwnerStorageKey()) || "";
}
const identityDialogOpen = ref(false);

const detail = ref<Task | null>(null);
const form = reactive<Record<string, any>>({});
const saving = ref(false);

const createOpen = ref(false);
const creating = ref(false);
const createForm = reactive<any>({
  company: "",
  feature: "",
  module: "",
  status: "待评审",
  type: "需求",
  priority: "P2",
  uatPlan: "",
  description: "",
  ownerProduct: "",
  ownerBackend: "",
  ownerFrontend: "",
  ownerTest: "",
});

const isDoneStatus = (s: string) => s.startsWith("已发布");
const isSuspendedStatus = (s: string) => s === "已挂起";
const isDevStatus = (s: string) => s === "开发中" || s === "排查中";
const isTodoStatus = (s: string) => !isDoneStatus(s) && !isSuspendedStatus(s) && !isDevStatus(s);

const statusBadgeClass = (s: string) => {
  if (!s) return "st-review";
  if (isSuspendedStatus(s)) return "st-susp";
  if (s.includes("不通过")) return "st-fail";
  if ((isDoneStatus(s) && s.includes("正式")) || s.includes("通过（生成")) return "st-prod";
  if (isDoneStatus(s)) return "st-uat";
  if (isDevStatus(s)) return "st-dev";
  if (s === "待开发") return "st-todo-dev";
  if (s === "待测试" || s === "待验证" || s === "已验证" || s.includes("测试通过") || s.includes("验证")) {
    return "st-test";
  }
  if (s === "待设计" || s === "待排查") return "st-design";
  return "st-review";
};

const orderedStatuses = computed(() => {
  const rank = new Map(STATUS_ORDER.map((s, idx) => [s, idx]));
  return [...meta.value.statuses].sort((a, b) => {
    const ra = rank.get(a) ?? 999;
    const rb = rank.get(b) ?? 999;
    return ra - rb || a.localeCompare(b);
  });
});

const todoStatuses = computed(() => meta.value.statuses.filter(isTodoStatus));
const devStatuses = computed(() => meta.value.statuses.filter(isDevStatus));

const filteredPeople = computed(() => {
  const kw = ownerSearch.value.trim().toLowerCase();
  if (!kw) return meta.value.people;
  return meta.value.people.filter((p) => p.name.toLowerCase().includes(kw));
});

const isScoped = computed(() => Boolean(filters.company || filters.owner));

const displayStats = computed(() => {
  if (isScoped.value && scopedStats.value) return scopedStats.value;
  return {
    total: stats.value.total,
    todo: stats.value.todo,
    dev: stats.value.dev,
    overdue: stats.value.overdue,
  };
});

function sameSet(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

const activeBucket = computed<"all" | "todo" | "dev" | "overdue" | "">(() => {
  if (filters.overdue && !filters.status.length) return "overdue";
  if (!filters.overdue && !filters.status.length) return "all";
  if (!filters.overdue && todoStatuses.value.length && sameSet(filters.status, todoStatuses.value)) {
    return "todo";
  }
  if (!filters.overdue && devStatuses.value.length && sameSet(filters.status, devStatuses.value)) {
    return "dev";
  }
  return "";
});

const resolvedMyOwner = computed(() => {
  const names = new Set(meta.value.people.map((p) => p.name));
  // 优先读取数据库绑定的 WPS 处理人，其次匹配显示名称，最后读本地缓存
  if (authUser.value?.wpsOwnerName && names.has(authUser.value.wpsOwnerName)) {
    return authUser.value.wpsOwnerName;
  }
  if (authUser.value?.displayName && names.has(authUser.value.displayName)) {
    return authUser.value.displayName;
  }
  if (savedMyOwner.value && names.has(savedMyOwner.value)) return savedMyOwner.value;
  return "";
});

const isFocusingMe = computed(() =>
  Boolean(resolvedMyOwner.value && filters.owner === resolvedMyOwner.value),
);

const topbarUser = computed(() => {
  if (authUser.value && authUser.value.username !== "local:dev") {
    return {
      name: authUser.value.displayName,
      title: `${authUser.value.displayName}（${authUser.value.username}）`,
    };
  }
  if (resolvedMyOwner.value) {
    return {
      name: resolvedMyOwner.value,
      title: authUser.value
        ? `${resolvedMyOwner.value}（${authUser.value.username}）`
        : `${resolvedMyOwner.value}（本地视角）`,
    };
  }
  return {
    name: authUser.value?.displayName || "未登录",
    title: authUser.value?.username || "点击右侧按钮登录",
  };
});

const focusTitle = computed(() => {
  const parts: string[] = [];
  if (filters.owner) parts.push(`${filters.owner} 的任务`);
  if (filters.company) parts.push(filters.company);
  return parts.length ? parts.join(" · ") : "全部产研任务";
});

const focusSubtitle = computed(() => {
  if (filters.owner) {
    return `已聚焦「${filters.owner}」关联任务 · 下方状态筛选可多选组合`;
  }
  if (filters.company) {
    return hideOwnerMenu.value
      ? `当前按公司「${filters.company}」查看 · 下方状态筛选可多选组合`
      : `当前按公司「${filters.company}」查看 · 点击左侧处理人可进一步聚焦个人`;
  }
  return hideOwnerMenu.value
    ? `左侧保留「全部任务 / 公司 / ${extSheetTitle.value}」视角，可按公司与状态筛选查看`
    : "左侧保留「全部 / 公司 / 处理人」极简视角，点击处理人即可专注个人工作台";
});

const fmt = (d: string | null) => (d ? `${d.slice(5, 7)}/${d.slice(8, 10)}` : "—");
const imgs = (t: Task) =>
  (t.attachments ?? []).filter((a) => a.type.startsWith("image/")).map((a) => `/api/att/${a.uploadId}`);
const attCount = (t: Task) => (t.attachments ?? []).length;

const testResultClass = (res: string) => {
  if (!res) return "";
  if (res.includes("不通过")) return "fail";
  if (res.includes("通过")) return "ok";
  if (res.includes("待定") || res.includes("备注")) return "wait";
  return "neutral";
};

const releaseKindClass = (kind: string) => {
  if (!kind) return "";
  if (kind.includes("紧急")) return "urgent";
  if (kind.includes("双周")) return "biweekly";
  return "normal";
};

const typeClass = (t: string) => {
  if (t === "BUG") return "bug";
  if (t === "迭代") return "iter";
  if (t === "需求") return "req";
  if (t.includes("数据")) return "data";
  return "plain";
};

async function loadMeta() {
  meta.value = await api<Meta>("/api/meta");
}
async function loadStats() {
  stats.value = await api<OverviewStats>("/api/stats/overview");
}
async function loadSync() {
  sync.value = await api("/api/sync/status");
}

async function fetchCount(extra: Record<string, string>) {
  const p = new URLSearchParams();
  if (filters.company) p.set("company", filters.company);
  if (filters.owner) p.set("owner", filters.owner);
  for (const [k, v] of Object.entries(extra)) {
    if (v) p.set(k, v);
  }
  p.set("page", "1");
  p.set("size", "1");
  const data = await api<{ total: number }>(`/api/tasks?${p}`);
  return data.total;
}

async function loadScopedStats() {
  const seq = ++scopedStatsSeq;
  if (!isScoped.value) {
    scopedStats.value = null;
    return;
  }
  try {
    const [allTotal, todoTotal, devTotal, overdueTotal] = await Promise.all([
      fetchCount({}),
      todoStatuses.value.length ? fetchCount({ status: todoStatuses.value.join(",") }) : Promise.resolve(0),
      devStatuses.value.length ? fetchCount({ status: devStatuses.value.join(",") }) : Promise.resolve(0),
      fetchCount({ overdue: "true" }),
    ]);
    if (seq !== scopedStatsSeq) return;
    scopedStats.value = {
      total: allTotal,
      todo: todoTotal,
      dev: devTotal,
      overdue: overdueTotal,
    };
  } catch {
    /* 统计请求失败时不阻塞主列表 */
  }
}

async function loadList() {
  loading.value = true;
  try {
    const p = new URLSearchParams();
    if (filters.q) p.set("q", filters.q);
    if (filters.company) p.set("company", filters.company);
    if (filters.status.length) p.set("status", filters.status.join(","));
    if (filters.owner) p.set("owner", filters.owner);
    if (filters.priority) p.set("priority", filters.priority);
    if (filters.overdue) p.set("overdue", "true");
    if (filters.uatFrom) p.set("uatFrom", filters.uatFrom);
    if (filters.uatTo) p.set("uatTo", filters.uatTo);
    p.set("page", String(page.value));
    p.set("size", String(size.value));
    p.set("sort", sort.value);
    p.set("order", order.value);
    const data = await api<{ items: Task[]; total: number }>(`/api/tasks?${p}`);
    rows.value = data.items;
    total.value = data.total;
  } catch (e: any) {
    ElMessage.error(e.message);
  } finally {
    loading.value = false;
  }
}

async function doSync() {
  sync.value.syncing = true;
  try {
    const r = await api<any>("/api/sync", { method: "POST" });
    ElMessage.success(`同步完成：${r.fetched} 条 / ${r.seconds}s`);
    await Promise.all([loadMeta(), loadList(), loadStats(), loadSync(), loadScopedStats()]);
  } catch (e: any) {
    ElMessage.error(e.message);
  } finally {
    sync.value.syncing = false;
  }
}

function toggleSort(key: string) {
  if (sort.value === key) order.value = order.value === "asc" ? "desc" : "asc";
  else {
    sort.value = key;
    order.value = "asc";
  }
  page.value = 1;
  loadList();
}

function pick(key: "company" | "owner", value: string) {
  filters[key] = filters[key] === value ? "" : value;
  page.value = 1;
  backToTasksView();
  loadScopedStats();
  loadList();
}

function pickStatus(value: string) {
  const i = filters.status.indexOf(value);
  if (i >= 0) filters.status.splice(i, 1);
  else filters.status.push(value);
  page.value = 1;
  loadList();
}

function clearStatuses() {
  if (!filters.status.length) return;
  filters.status = [];
  page.value = 1;
  loadList();
}

function pickBucket(bucket: "all" | "todo" | "dev" | "overdue") {
  if (bucket === "all") {
    filters.status = [];
    filters.overdue = false;
  } else if (bucket === "overdue") {
    filters.overdue = !filters.overdue;
    if (filters.overdue) filters.status = [];
  } else if (bucket === "todo") {
    filters.overdue = false;
    filters.status = activeBucket.value === "todo" ? [] : [...todoStatuses.value];
  } else if (bucket === "dev") {
    filters.overdue = false;
    filters.status = activeBucket.value === "dev" ? [] : [...devStatuses.value];
  }
  page.value = 1;
  loadList();
}

function toggleOverdueOnly() {
  filters.overdue = !filters.overdue;
  page.value = 1;
  loadList();
}

function clearAll() {
  filters.q = "";
  filters.company = "";
  filters.status = [];
  filters.owner = "";
  filters.priority = "";
  filters.overdue = false;
  filters.uatFrom = "";
  filters.uatTo = "";
  page.value = 1;
  backToTasksView();
  loadScopedStats();
  loadList();
}

function hasFilter() {
  return !!(
    filters.q ||
    filters.company ||
    filters.status.length ||
    filters.owner ||
    filters.priority ||
    filters.overdue ||
    filters.uatFrom ||
    filters.uatTo
  );
}

function disabledStartDate(d: Date) {
  if (!filters.uatTo) return false;
  return dateKey(d) > filters.uatTo;
}

function disabledEndDate(d: Date) {
  if (!filters.uatFrom) return false;
  return dateKey(d) < filters.uatFrom;
}

function onUatRangeChange() {
  page.value = 1;
  loadList();
}

function handleFocusMe() {
  if (!resolvedMyOwner.value) {
    identityDialogOpen.value = true;
    return;
  }
  filters.owner = isFocusingMe.value ? "" : resolvedMyOwner.value;
  page.value = 1;
  loadScopedStats();
  loadList();
}

function syncRoutePath(target: "tasks" | "profile" | "users" | "sheets" | "login") {
  if (typeof window === "undefined") return;
  const current = window.location.pathname;
  const search = target === "tasks" ? window.location.search : "";
  const desired = target === "tasks" ? `/${search}` : `/${target}`;
  if (current !== (target === "tasks" ? "/" : `/${target}`)) {
    window.history.replaceState(null, "", desired);
  }
}

function openProfileView() {
  activeView.value = "profile";
  syncRoutePath("profile");
}

function openUsersView() {
  activeView.value = "users";
  syncRoutePath("users");
}

function openExtSheetsView() {
  detail.value = null;
  createOpen.value = false;
  identityDialogOpen.value = false;
  open.sheets = true;
  if (!extSheets.value.length && !extSheetsLoading.value) {
    void loadExtSheets();
  }
  activeView.value = "sheets";
  syncRoutePath("sheets");
}

function pickExtSheet(sheetId: number) {
  activeExtSheetId.value = sheetId;
  openExtSheetsView();
}

function backToTasksView() {
  activeView.value = "tasks";
  syncRoutePath("tasks");
}

function onProfileUpdated(updated: ProfileUser) {
  authUser.value = updated;
  if (updated.wpsOwnerName) {
    const names = new Set(meta.value.people.map((p) => p.name));
    if (names.has(updated.wpsOwnerName)) {
      filters.owner = updated.wpsOwnerName;
      page.value = 1;
      loadScopedStats();
      loadList();
    }
  }
}

function handleUserMenu(cmd: string) {
  if (cmd === "profile") {
    openProfileView();
  } else if (cmd === "users") {
    openUsersView();
  } else if (cmd === "logout") {
    doLogout();
  }
}

function openTask(t: Task) {
  detail.value = t;
  Object.assign(form, {
    status: t.status,
    priority: t.priority,
    type: t.type,
    module: t.module,
    feature: t.feature,
    description: t.description,
    uatPlan: t.uatPlan ?? "",
  });
}

function closeDetail() {
  detail.value = null;
}

async function saveTask() {
  if (!detail.value) return;
  saving.value = true;
  try {
    const preview = await api<any>(`/api/tasks/${detail.value.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { ...form } }),
    });
    if (preview.changed === false && preview.dryRun === false) {
      ElMessage.info("没有改动");
    }
    if (preview.dryRun) {
      const lines = Object.entries<any>(preview.diff)
        .map(([k, v]) => `${k}: ${v.from || "—"} → ${v.to || "—"}`)
        .join("\n");
      await ElMessageBox.confirm(lines, "确认写入 WPS？", {
        confirmButtonText: "写入",
        cancelButtonText: "取消",
        type: "warning",
      });
      const done = await api<any>(`/api/tasks/${detail.value.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields: { ...form }, confirm: true }),
      });
      ElMessage.success("已写入 WPS");
      detail.value = done.task;
    } else {
      ElMessage.info("没有改动");
    }
    await Promise.all([loadList(), loadStats(), loadScopedStats()]);
  } catch (e: any) {
    if (e !== "cancel") ElMessage.error(e.message ?? String(e));
  } finally {
    saving.value = false;
  }
}

async function suspendTask() {
  if (!detail.value) return;
  try {
    await ElMessageBox.confirm("把状态改为「已挂起」（软删除，可恢复）？", "确认", { type: "warning" });
  } catch {
    return;
  }
  try {
    const r = await api<any>(`/api/tasks/${detail.value.id}`, { method: "DELETE" });
    ElMessage.success("已挂起");
    detail.value = r.task;
    await Promise.all([loadList(), loadStats(), loadScopedStats()]);
  } catch (e: any) {
    ElMessage.error(e.message);
  }
}

function inferDefaultOwnerRole(name: string): "PRODUCT" | "BACKEND" | "FRONTEND" | "TEST" {
  const explicit = authUser.value?.defaultOwnerRole;
  if (explicit) return explicit;
  const p = meta.value.people.find((x) => x.name === name);
  if (!p) return "PRODUCT";
  const pairs: Array<["PRODUCT" | "BACKEND" | "FRONTEND" | "TEST", number]> = [
    ["PRODUCT", p.product],
    ["BACKEND", p.backend],
    ["FRONTEND", p.frontend],
    ["TEST", p.test],
  ];
  pairs.sort((a, b) => b[1] - a[1]);
  return pairs[0][1] > 0 ? pairs[0][0] : "PRODUCT";
}

function openCreateDialog() {
  Object.assign(createForm, {
    feature: "",
    description: "",
    uatPlan: "",
    ownerProduct: "",
    ownerBackend: "",
    ownerFrontend: "",
    ownerTest: "",
  });
  if (!createForm.company && filters.company) {
    createForm.company = filters.company;
  }
  const me = resolvedMyOwner.value;
  if (me) {
    const role = inferDefaultOwnerRole(me);
    if (role === "PRODUCT") createForm.ownerProduct = me;
    else if (role === "BACKEND") createForm.ownerBackend = me;
    else if (role === "FRONTEND") createForm.ownerFrontend = me;
    else if (role === "TEST") createForm.ownerTest = me;
  }
  createOpen.value = true;
}

async function createTask() {
  if (!createForm.company || !createForm.feature) return ElMessage.warning("公司、功能必填");
  creating.value = true;
  try {
    const r = await api<any>("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createForm),
    });
    if (r.warnings?.length) {
      ElMessage.warning(`已新建（记录 ${r.id}），注意：${r.warnings.join("；")}`);
    } else {
      ElMessage.success(`已新建并同步到 WPS（记录 ${r.id}）`);
    }
    createOpen.value = false;
    Object.assign(createForm, {
      feature: "",
      description: "",
      uatPlan: "",
      ownerProduct: "",
      ownerBackend: "",
      ownerFrontend: "",
      ownerTest: "",
    });
    await Promise.all([loadList(), loadStats(), loadMeta(), loadScopedStats()]);
  } catch (e: any) {
    ElMessage.error(e.message);
  } finally {
    creating.value = false;
  }
}

const syncText = computed(() => {
  if (sync.value.syncing) return "同步中…";
  if (sync.value.error) return "同步异常";
  if (!sync.value.lastSyncAt) return "未同步";
  const d = new Date(sync.value.lastSyncAt);
  return `同步于 ${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
});

const extSyncText = computed(() => {
  if (extSync.value.syncing) return "同步中…";
  if (extSync.value.error) return "同步异常";
  if (!extSync.value.lastSyncAt) return "未同步";
  const d = new Date(extSync.value.lastSyncAt);
  return `同步于 ${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
});

async function bootstrapData(openId: string | null) {
  syncSavedMyOwnerFromStorage();
  await loadSync();
  if (!sync.value.count) await doSync();
  await Promise.all([loadMeta(), loadStats()]);
  if (!filters.owner && resolvedMyOwner.value) {
    filters.owner = resolvedMyOwner.value;
  }
  await Promise.all([loadScopedStats(), loadList()]);
  void loadExtSheets();
  if (openId) {
    try {
      const t = await api<Task>(`/api/tasks/${openId}`);
      openTask(t);
    } catch {
      /* 记录不存在就忽略 */
    }
  }
}

function setMyOwner(name: string) {
  savedMyOwner.value = name;
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(myOwnerStorageKey(), name);
  }
  identityDialogOpen.value = false;
  filters.owner = name;
  page.value = 1;
  loadScopedStats();
  loadList();
  ElMessage.success(`已设置「${name}」为我的任务默认视角`);
}

async function submitLogin(payload: { username: string; password: string }) {
  if (!payload.username || !payload.password) {
    loginError.value = "请输入账号和密码";
    return;
  }
  loginError.value = "";
  loginLoading.value = true;
  try {
    const r = await api<{ user: ProfileUser }>(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    authUser.value = r.user;
    showLoginPage.value = false;
    activeView.value = "tasks";
    syncRoutePath("tasks");
    filters.owner = "";
    filters.status = [...DEFAULT_STATUS_FILTERS];
    const uatRange = defaultUatRange();
    filters.uatFrom = uatRange.uatFrom;
    filters.uatTo = uatRange.uatTo;
    scopedStats.value = null;
    const sp = new URLSearchParams(location.search);
    await bootstrapData(sp.get("open"));
  } catch (e: any) {
    const msg = String(e?.message ?? "");
    loginError.value = msg.includes("404") || msg.includes("Not Found")
      ? "当前连接的是本地无库桥（8788），请切换至正式后端（8789）后再登录"
      : msg || "登录失败，请检查账号或密码";
  } finally {
    loginLoading.value = false;
  }
}

async function doLogout() {
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => undefined);
  authUser.value = null;
  filters.owner = "";
  scopedStats.value = null;
  rows.value = [];
  total.value = 0;
  detail.value = null;
  loginError.value = "";
  activeView.value = "tasks";
  showLoginPage.value = true;
  syncRoutePath("login");
}

async function initSession(openId: string | null) {
  const initialPath = typeof window !== "undefined" ? window.location.pathname : "/";
  try {
    const res = await fetch("/api/auth/me", { credentials: "include" });
    if (res.status === 401) {
      authRequired.value = true;
      showLoginPage.value = true;
      authChecked.value = true;
      syncRoutePath("login");
      return;
    }
    if (res.ok) {
      const me = await res.json();
      authUser.value = me.user ?? null;
      authRequired.value = Boolean(me.authRequired);
    }
  } catch {
    /* ignore */
  }
  showLoginPage.value = false;
  authChecked.value = true;
  if (initialPath === "/profile") {
    activeView.value = "profile";
  } else if (initialPath === "/users" && authUser.value?.role === "ADMIN") {
    activeView.value = "users";
  } else if (initialPath === "/sheets") {
    activeView.value = "sheets";
    open.sheets = true;
  } else {
    activeView.value = "tasks";
    syncRoutePath("tasks");
  }
  await bootstrapData(openId);
}

async function backToLocalWorkspace() {
  const sp = new URLSearchParams(location.search);
  await initSession(sp.get("open"));
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    statusColPopOpen.value = false;
    if (detail.value) closeDetail();
  }
}

onMounted(async () => {
  window.addEventListener("keydown", onKeydown);
  const sp = new URLSearchParams(location.search);
  if (sp.get("q")) filters.q = sp.get("q")!;
  await initSession(sp.get("open"));
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <LoginView
    v-if="showLoginPage"
    :loading="loginLoading"
    :error="loginError"
    :allow-back="!authRequired"
    @submit="submitLogin"
    @back="backToLocalWorkspace"
  />

  <div v-else-if="authChecked" class="app">
    <header class="topbar">
      <div class="brand">
        <div class="mark">IMP</div>
        <span class="brand-title">产研任务 BI</span>
        <span
          v-if="activeView === 'tasks'"
          class="sync-pill"
          :class="{ idle: !sync.lastSyncAt && !sync.syncing, err: Boolean(sync.error) }"
        >
          <span class="sync-dot" />
          {{ syncText }}
        </span>
        <span
          v-else-if="activeView === 'sheets'"
          class="sync-pill"
          :class="{ idle: !extSync.lastSyncAt && !extSync.syncing, err: Boolean(extSync.error) }"
        >
          <span class="sync-dot" />
          {{ extSyncText }}
        </span>
      </div>

      <div class="spacer" />

      <button
        v-if="activeView === 'tasks'"
        class="focus-me-btn"
        :class="{ active: isFocusingMe }"
        :title="resolvedMyOwner ? `点击切换聚焦「${resolvedMyOwner}」的任务` : '选择你的姓名，快速聚焦个人任务'"
        @click="handleFocusMe"
      >
        <el-icon><User /></el-icon>
        <span v-if="resolvedMyOwner">
          {{ isFocusingMe ? `已聚焦：${resolvedMyOwner}` : `聚焦我的任务（${resolvedMyOwner}）` }}
        </span>
        <span v-else>聚焦我的任务</span>
      </button>

      <el-dropdown trigger="click" @command="handleUserMenu">
        <button type="button" class="user-chip clickable" :title="topbarUser.title">
          <span class="user-av">{{ topbarUser.name.slice(0, 1) }}</span>
          <span class="user-name">{{ topbarUser.name }}</span>
          <el-icon :size="12" class="user-caret"><CaretBottom /></el-icon>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="profile" :icon="User">个人信息</el-dropdown-item>
            <el-dropdown-item
              v-if="authUser?.role === 'ADMIN'"
              command="users"
              :icon="Setting"
            >
              用户管理
            </el-dropdown-item>
            <el-dropdown-item command="logout" :icon="SwitchButton" divided>
              {{ authRequired || (authUser && authUser.id > 0) ? "退出登录" : "登录账号" }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </header>

    <ProfileView
      v-if="activeView === 'profile'"
      :user="authUser"
      :people="meta.people"
      @back="backToTasksView"
      @updated="onProfileUpdated"
      @go-login="doLogout"
    />

    <UsersView
      v-else-if="activeView === 'users'"
      :current-user-id="authUser?.id ?? 0"
      :people="meta.people"
      @back="backToTasksView"
    />

    <div v-else class="shell" :class="{ 'rail-collapsed': railCollapsed }">
      <!-- 左侧极简菜单：仅保留「全部任务」「公司」「处理人」 -->
      <aside class="rail">
        <div class="rail-inner">
        <div class="all-btn" :class="{ on: activeView === 'tasks' && !hasFilter() }" @click="clearAll()">
          <el-icon><Grid /></el-icon>
          <span>全部任务</span>
          <span class="r-num">{{ stats.total }}</span>
        </div>

        <div class="mgroup">
          <div
            class="mhead"
            :class="{ open: open.company, active: activeView === 'tasks' && !!filters.company }"
            @click="toggle('company')"
          >
            <el-icon :size="15"><OfficeBuilding /></el-icon>
            <span>公司</span>
            <span v-if="meta.companies.length" class="cnt">{{ meta.companies.length }}</span>
            <span class="chev"><el-icon :size="12"><ArrowRight /></el-icon></span>
          </div>
          <div class="mbody-collapse" :class="{ open: open.company }">
            <div class="mbody-inner">
              <div
                v-for="c in meta.companies"
                :key="c"
                class="r-item"
                :class="{ on: activeView === 'tasks' && filters.company === c }"
                @click="pick('company', c)"
              >
                <span class="dot" :style="{ background: companyColor(c) }" />
                <span class="ell">{{ c }}</span>
                <span class="r-num">{{ meta.counts.companies[c] ?? 0 }}</span>
              </div>
            </div>
          </div>
        </div>

        <div v-if="!hideOwnerMenu" class="mgroup">
          <div
            class="mhead"
            :class="{ open: open.owner, active: activeView === 'tasks' && !!filters.owner }"
            @click="toggle('owner')"
          >
            <el-icon :size="15"><User /></el-icon>
            <span>处理人</span>
            <span v-if="meta.people.length" class="cnt">{{ meta.people.length }}</span>
            <span class="chev"><el-icon :size="12"><ArrowRight /></el-icon></span>
          </div>
          <div class="mbody-collapse" :class="{ open: open.owner }">
            <div class="mbody-inner">
              <div class="rail-search">
                <el-icon class="rail-search-ico"><Search /></el-icon>
                <input v-model="ownerSearch" type="text" placeholder="快速找人…" />
                <button
                  v-if="ownerSearch"
                  class="rail-search-clear"
                  type="button"
                  aria-label="清空找人"
                  @click="ownerSearch = ''"
                >
                  <el-icon :size="12"><Close /></el-icon>
                </button>
              </div>
              <div
                v-for="p in filteredPeople"
                :key="p.name"
                class="r-item"
                :class="{ on: activeView === 'tasks' && filters.owner === p.name }"
                :title="`产品 ${p.product} · 后端 ${p.backend} · 前端 ${p.frontend} · 测试 ${p.test}`"
                @click="pick('owner', p.name)"
              >
                <span class="person-av" :style="{ background: avatarStyle(p.name).bg, color: avatarStyle(p.name).fg }">
                  {{ p.name.slice(0, 1) }}
                </span>
                <span class="ell">{{ p.name }}</span>
                <span class="r-num">{{ p.total }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 多工作表只读视图：与上方公司/处理人菜单风格一致的可折叠子菜单 -->
        <div class="mgroup">
          <div
            class="mhead"
            :class="{ open: open.sheets, active: activeView === 'sheets' }"
            @click="toggle('sheets')"
          >
            <el-icon :size="15"><Document /></el-icon>
            <span>{{ extSheetTitle }}</span>
            <span v-if="extSheets.length" class="cnt">{{ extSheets.length }}</span>
            <span class="chev"><el-icon :size="12"><ArrowRight /></el-icon></span>
          </div>
          <div class="mbody-collapse" :class="{ open: open.sheets }">
            <div class="mbody-inner">
              <div
                v-for="s in extSheets"
                :key="s.sheetId"
                class="r-item"
                :class="{ on: activeView === 'sheets' && activeExtSheetId === s.sheetId }"
                :title="`${s.name} · ${s.dataRowCount} 条数据 × ${s.colCount} 列`"
                @click="pickExtSheet(s.sheetId)"
              >
                <span
                  class="dot"
                  :style="{
                    background:
                      activeView === 'sheets' && activeExtSheetId === s.sheetId
                        ? 'var(--primary)'
                        : '#94a3b8',
                  }"
                />
                <span class="ell">{{ s.name }}</span>
                <span class="r-num">{{ s.dataRowCount }}</span>
              </div>
              <div v-if="extSheetsLoading && !extSheets.length" class="rail-empty">
                加载工作表中…
              </div>
              <div v-else-if="extSheetsError && !extSheets.length" class="rail-empty rail-err">
                <span class="ell">{{ extSheetsError }}</span>
                <button type="button" class="rail-retry" @click.stop="loadExtSheets()">重试</button>
              </div>
              <div v-else-if="!extSheets.length" class="rail-empty">
                <span>尚未同步入库</span>
                <button type="button" class="rail-retry" @click.stop="openExtSheetsView()">查看</button>
              </div>
            </div>
          </div>
        </div>
        </div>
      </aside>

      <main class="main">
        <button
          type="button"
          class="rail-toggle"
          :title="railCollapsed ? '展开侧边栏' : '收起侧边栏'"
          :aria-label="railCollapsed ? '展开侧边栏' : '收起侧边栏'"
          :aria-expanded="!railCollapsed"
          @click="toggleRailCollapsed"
        >
          <el-icon :size="12" class="rail-toggle-ico">
            <ArrowLeft />
          </el-icon>
        </button>

        <SheetGridView
          v-if="activeView === 'sheets'"
          :title="extSheetTitle"
          :subtitle="extSheetSubtitle"
          :sheets="extSheets"
          :active-sheet-id="activeExtSheetId"
          :file-url="extFileUrl"
          :last-sync-at="extSync.lastSyncAt"
          :syncing="extSync.syncing"
          :sync-error="extSync.error"
          :sheets-loading="extSheetsLoading"
          :sheets-error="extSheetsError"
          @sync="doExtSheetSync"
        />

        <template v-else>
        <!-- 动态个人聚焦摘要条（跟随所选公司与处理人实时计算） -->
        <section class="focus-bar">
          <div class="focus-who">
            <div class="focus-title-row">
              <h1 class="focus-title">{{ focusTitle }}</h1>
              <button
                v-if="filters.owner && filters.owner !== resolvedMyOwner"
                class="pin-me-link"
                type="button"
                @click="setMyOwner(filters.owner)"
              >
                设为我的默认视角
              </button>
              <button
                v-else-if="!resolvedMyOwner && meta.people.length"
                class="pin-me-link"
                type="button"
                @click="identityDialogOpen = true"
              >
                绑定我的姓名
              </button>
            </div>
            <p class="focus-sub">{{ focusSubtitle }}</p>
          </div>

          <div class="focus-actions">
            <el-button :loading="sync.syncing" :icon="Refresh" @click="doSync">同步 WPS</el-button>
            <el-button
              type="primary"
              :icon="Plus"
              class="focus-create-btn"
              @click="openCreateDialog"
            >
              新建任务
            </el-button>

            <div class="stat-pills">
            <div
              class="stat-pill"
              :class="{ active: activeBucket === 'all' }"
              @click="pickBucket('all')"
            >
              <span class="sp-k">全部</span>
              <span class="sp-v">{{ displayStats.total }}</span>
            </div>
            <div
              class="stat-pill"
              :class="{ active: activeBucket === 'todo' }"
              @click="pickBucket('todo')"
            >
              <span class="sp-k">待办</span>
              <span class="sp-v">{{ displayStats.todo }}</span>
            </div>
            <div
              class="stat-pill"
              :class="{ active: activeBucket === 'dev' }"
              @click="pickBucket('dev')"
            >
              <span class="sp-k">开发中</span>
              <span class="sp-v">{{ displayStats.dev }}</span>
            </div>
            <div
              class="stat-pill warn"
              :class="{ active: activeBucket === 'overdue' }"
              @click="pickBucket('overdue')"
            >
              <span class="sp-k">逾期</span>
              <span class="sp-v">{{ displayStats.overdue }}</span>
            </div>
          </div>
          </div>
        </section>

        <!-- 独立搜索与筛选区域 -->
        <section class="filter-panel">
          <div class="tbl-controls">
            <el-input
              v-model="filters.q"
              class="search-input"
              placeholder="搜索 功能 / 描述 / 模块 / 公司 / 处理人"
              clearable
              @keyup.enter="page = 1; loadList()"
              @clear="page = 1; loadList()"
            >
              <template #prefix>
                <el-icon><Search /></el-icon>
              </template>
            </el-input>

            <div class="uat-range">
              <span class="uat-range-label">计划UAT</span>
              <el-date-picker
                v-model="filters.uatFrom"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="起始日期"
                :disabled-date="disabledStartDate"
                :editable="false"
                clearable
                class="uat-date-input"
                @change="onUatRangeChange"
              />
              <span class="uat-range-sep">至</span>
              <el-date-picker
                v-model="filters.uatTo"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="结束日期"
                :disabled-date="disabledEndDate"
                :editable="false"
                clearable
                class="uat-date-input"
                @change="onUatRangeChange"
              />
            </div>

            <button
              type="button"
              class="filter-chip-btn"
              :class="{ 'warn-on': filters.overdue }"
              @click="toggleOverdueOnly"
            >
              仅看逾期
            </button>

            <div class="seg">
              <button
                type="button"
                :class="{ on: colMode === 'standard' }"
                @click="colMode = 'standard'"
              >
                标准 12 列
              </button>
              <button
                type="button"
                :class="{ on: colMode === 'full' }"
                @click="colMode = 'full'"
              >
                全量 16 列
              </button>
            </div>

            <el-button v-if="hasFilter()" text @click="clearAll()">清空筛选</el-button>

            <span class="summary-meta">
              共 {{ total }} 条 · 第 {{ page }} 页 · {{ sort }} {{ order.toUpperCase() }}
            </span>
          </div>

          <!-- 状态多选筛选栏 -->
          <div class="status-strip">
            <span class="strip-lbl">状态筛选：</span>
            <button
              type="button"
              class="st-filter-pill"
              :class="{ on: filters.status.length === 0 }"
              @click="clearStatuses()"
            >
              全部
            </button>
            <button
              v-for="s in orderedStatuses"
              :key="s"
              type="button"
              class="st-filter-pill"
              :class="{ on: filters.status.includes(s) }"
              @click="pickStatus(s)"
            >
              <span class="st-strip-dot" :class="statusBadgeClass(s)" />
              <span>{{ s }}</span>
              <span v-if="!isScoped" class="n">
                {{ stats.byStatus?.[s] ?? meta.counts.statuses[s] ?? 0 }}
              </span>
            </button>
          </div>
        </section>

        <!-- 独立数据表格区域（列表 + 分页） -->
        <section class="tbl-card">

          <div class="tbl-wrap">
            <table :class="colMode === 'standard' ? 'standard-mode' : 'full-mode'">
              <colgroup v-if="colMode === 'standard'">
                <col style="width: 58px" />
                <col style="width: 96px" />
                <col style="width: 86px" />
                <col style="width: 16%" />
                <col />
                <col style="width: 102px" />
                <col style="width: 124px" />
                <col style="width: 98px" />
                <col style="width: 126px" />
                <col style="width: 96px" />
                <col style="width: 72px" />
                <col style="width: 66px" />
              </colgroup>
              <colgroup v-else>
                <col style="width: 58px" />
                <col style="width: 96px" />
                <col style="width: 86px" />
                <col style="width: 14%" />
                <col />
                <col style="width: 102px" />
                <col style="width: 124px" />
                <col style="width: 150px" />
                <col style="width: 156px" />
                <col style="width: 98px" />
                <col style="width: 126px" />
                <col style="width: 88px" />
                <col style="width: 96px" />
                <col style="width: 88px" />
                <col style="width: 72px" />
                <col style="width: 66px" />
              </colgroup>

              <thead>
                <tr>
                  <th>记录</th>
                  <th>公司</th>
                  <th>功能模块</th>
                  <th>功能名称</th>
                  <th>业务描述</th>
                  <th>处理人</th>
                  <th>测试结果</th>
                  <th v-if="colMode === 'full'">测试结果备注</th>
                  <th v-if="colMode === 'full'">原始/反馈需求</th>
                  <th>附件</th>
                  <th>
                    <el-popover
                      v-model:visible="statusColPopOpen"
                      trigger="click"
                      placement="bottom-start"
                      :width="236"
                      :show-arrow="false"
                    >
                      <template #reference>
                        <div class="th-filter-wrap">
                          <span>状态</span>
                          <span
                            class="funnel-btn"
                            :class="{ active: filters.status.length > 0 }"
                            title="按状态多选筛选"
                          >
                            <el-icon :size="13"><Filter /></el-icon>
                          </span>
                        </div>
                      </template>
                      <div>
                        <div class="col-pop-list">
                          <label
                            v-for="s in orderedStatuses"
                            :key="s"
                            class="col-pop-opt"
                          >
                            <input
                              type="checkbox"
                              :checked="filters.status.includes(s)"
                              @change="pickStatus(s)"
                            />
                            <span class="st-pill st-pill-sm" :class="statusBadgeClass(s)">{{ s }}</span>
                            <span v-if="!isScoped" class="pop-cnt">
                              {{ stats.byStatus?.[s] ?? meta.counts.statuses[s] ?? 0 }}
                            </span>
                          </label>
                        </div>
                        <div class="col-pop-foot">
                          <el-button
                            size="small"
                            text
                            :disabled="!filters.status.length"
                            @click="clearStatuses(); statusColPopOpen = false"
                          >
                            清空
                          </el-button>
                          <el-button
                            size="small"
                            type="primary"
                            @click="statusColPopOpen = false"
                          >
                            完成
                          </el-button>
                        </div>
                      </div>
                    </el-popover>
                  </th>
                  <th v-if="colMode === 'full'" class="srt" @click="toggleSort('openedAt')">
                    <span class="th-sort">
                      <span>记录日期</span>
                      <el-icon :size="12">
                        <CaretTop v-if="sort === 'openedAt' && order === 'asc'" />
                        <CaretBottom v-else-if="sort === 'openedAt' && order === 'desc'" />
                        <DCaret v-else />
                      </el-icon>
                    </span>
                  </th>
                  <th class="srt" @click="toggleSort('uatPlan')">
                    <span class="th-sort">
                      <span>计划UAT</span>
                      <el-icon :size="12">
                        <CaretTop v-if="sort === 'uatPlan' && order === 'asc'" />
                        <CaretBottom v-else-if="sort === 'uatPlan' && order === 'desc'" />
                        <DCaret v-else />
                      </el-icon>
                    </span>
                  </th>
                  <th v-if="colMode === 'full'">发版</th>
                  <th>类型</th>
                  <th class="srt" @click="toggleSort('priority')">
                    <span class="th-sort">
                      <span>优先级</span>
                      <el-icon :size="12">
                        <CaretTop v-if="sort === 'priority' && order === 'asc'" />
                        <CaretBottom v-else-if="sort === 'priority' && order === 'desc'" />
                        <DCaret v-else />
                      </el-icon>
                    </span>
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="t in rows"
                  :key="t.id"
                  :class="{
                    past: (t.overdueDays ?? 0) > 0,
                    'susp-row': isSuspendedStatus(t.status),
                    selected: detail?.id === t.id,
                  }"
                  @click="openTask(t)"
                >
                  <td class="cell-id">#{{ t.id }}</td>
                  <td>
                    <span
                      v-if="t.company"
                      class="co-pill"
                      :style="{ backgroundColor: companyColor(t.company) }"
                      :title="t.company"
                    >
                      {{ t.company }}
                    </span>
                    <span v-else class="muted">—</span>
                  </td>
                  <td>
                    <span
                      v-if="t.module"
                      class="mod-tag"
                      :style="moduleStyle(t.module)"
                      :title="t.module"
                    >
                      {{ t.module }}
                    </span>
                    <span v-else class="muted">—</span>
                  </td>
                  <td><div class="title" :title="t.feature">{{ t.feature }}</div></td>
                  <td><div class="desc-single" :title="t.description">{{ t.description || "—" }}</div></td>
                  <td>
                    <span v-if="t.ownerProduct" class="person-cell" :title="t.ownerProduct">
                      <span
                        class="person-av"
                        :style="{
                          background: avatarStyle(t.ownerProduct).bg,
                          color: avatarStyle(t.ownerProduct).fg,
                        }"
                      >
                        {{ t.ownerProduct.slice(0, 1) }}
                      </span>
                      <span class="ell">{{ t.ownerProduct }}</span>
                    </span>
                    <span v-else class="unassigned">未指派</span>
                  </td>

                  <td>
                    <span
                      v-if="t.testResult"
                      class="test-pill"
                      :class="testResultClass(t.testResult)"
                      :title="t.testResult"
                    >
                      {{ t.testResult }}
                    </span>
                    <span v-else class="muted">—</span>
                  </td>

                  <td v-if="colMode === 'full'">
                    <div class="desc-single" :title="t.testResultRemark">
                      {{ t.testResultRemark || "—" }}
                    </div>
                  </td>

                  <td v-if="colMode === 'full'">
                    <div class="desc-single" :title="t.sourceText">
                      {{ t.sourceText || "—" }}
                    </div>
                  </td>

                  <td @click.stop>
                    <div v-if="attCount(t)" class="atts">
                      <el-image
                        v-for="(a, i) in (t.attachments ?? []).slice(0, 2)"
                        :key="a.uploadId"
                        class="thumb"
                        :src="`/api/att/${a.uploadId}`"
                        fit="cover"
                        lazy
                        :preview-src-list="imgs(t)"
                        :initial-index="i"
                        preview-teleported
                        hide-on-click-modal
                      >
                        <template #error>
                          <div class="thumb-err" :title="a.name">
                            <el-icon :size="15"><Picture /></el-icon>
                          </div>
                        </template>
                      </el-image>
                      <span v-if="attCount(t) > 2" class="att-more">+{{ attCount(t) - 2 }}</span>
                    </div>
                    <span v-else class="muted">—</span>
                  </td>

                  <td>
                    <span class="st-pill" :class="statusBadgeClass(t.status)">
                      {{ t.status }}
                    </span>
                  </td>

                  <td v-if="colMode === 'full'" class="date" :title="t.openedAt || ''">
                    {{ fmt(t.openedAt) }}
                  </td>

                  <td class="date" :class="{ late: (t.overdueDays ?? 0) > 0 }" :title="t.uatPlan || ''">
                    {{ fmt(t.uatPlan) }}<span v-if="(t.overdueDays ?? 0) > 0" class="late-badge">+{{ t.overdueDays }}d</span>
                  </td>

                  <td v-if="colMode === 'full'">
                    <span v-if="t.releaseKind" class="rel-pill" :class="releaseKindClass(t.releaseKind)">
                      {{ t.releaseKind }}
                    </span>
                    <span v-else class="muted">—</span>
                  </td>

                  <td>
                    <span v-if="t.type" class="type-tag" :class="typeClass(t.type)">{{ t.type }}</span>
                    <span v-else class="muted">—</span>
                  </td>

                  <td>
                    <span class="pri" :class="t.priority">{{ t.priority || "—" }}</span>
                  </td>
                </tr>

                <tr v-if="!rows.length">
                  <td
                    :colspan="colMode === 'standard' ? 12 : 16"
                    style="text-align: center; color: var(--dim); padding: 48px 16px"
                  >
                    {{ loading ? "加载中…" : "当前筛选条件下暂无匹配任务" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="pager">
            <el-button size="small" :disabled="page <= 1" @click="page--; loadList()">上一页</el-button>
            <span class="mono">第 {{ page }} / {{ Math.max(1, Math.ceil(total / size)) }} 页 · 共 {{ total }} 条</span>
            <el-button
              size="small"
              :disabled="page >= Math.ceil(total / size)"
              @click="page++; loadList()"
            >
              下一页
            </el-button>
            <el-select
              v-model="size"
              size="small"
              style="width: 100px; margin-left: auto"
              @change="page = 1; loadList()"
            >
              <el-option :value="20" label="20 条 / 页" />
              <el-option :value="50" label="50 条 / 页" />
              <el-option :value="100" label="100 条 / 页" />
              <el-option :value="200" label="200 条 / 页" />
            </el-select>
          </div>
        </section>
        </template>
      </main>
    </div>

    <!-- 右侧滑出详情 / 编辑抽屉（支持遮罩点击与 Esc 关闭） -->
    <div v-if="detail" class="drawer-backdrop" @click="closeDetail">
      <aside class="drawer" @click.stop>
        <div class="d-head">
          <div class="k">
            <span>#{{ detail.id }}</span>
            <span>·</span>
            <span>{{ detail.company }} / {{ detail.module || "—" }}</span>
            <span v-if="(detail.overdueDays ?? 0) > 0" class="late-badge">
              已逾期 {{ detail.overdueDays }} 天
            </span>
          </div>
          <h3>{{ detail.feature }}</h3>
          <div class="d-head-badges">
            <span class="st-pill" :class="statusBadgeClass(detail.status)">
              {{ detail.status }}
            </span>
            <span class="pri" :class="detail.priority">{{ detail.priority }}</span>
            <span v-if="detail.type" class="type-tag" :class="typeClass(detail.type)">{{ detail.type }}</span>
            <span v-if="detail.releaseKind" class="rel-pill" :class="releaseKindClass(detail.releaseKind)">
              {{ detail.releaseKind }}
            </span>
          </div>
          <button class="d-close" type="button" aria-label="关闭抽屉" @click="closeDetail">
            <el-icon :size="15"><Close /></el-icon>
          </button>
        </div>

        <div class="d-body">
          <div class="dsec">可改字段（直接写回 WPS）</div>
          <div class="field">
            <span class="fk">状态</span>
            <el-select v-model="form.status">
              <el-option v-for="s in meta.statuses" :key="s" :value="s" :label="s" />
            </el-select>
          </div>
          <div class="field">
            <span class="fk">优先级</span>
            <el-select v-model="form.priority">
              <el-option v-for="p in meta.priorities" :key="p" :value="p" :label="p" />
            </el-select>
          </div>
          <div class="field">
            <span class="fk">类型</span>
            <el-select v-model="form.type">
              <el-option v-for="t in meta.types" :key="t" :value="t" :label="t" />
            </el-select>
          </div>
          <div class="field">
            <span class="fk">模块</span>
            <el-select v-model="form.module">
              <el-option v-for="m in meta.modules" :key="m" :value="m" :label="m" />
            </el-select>
          </div>
          <div class="field">
            <span class="fk">功能</span>
            <el-input v-model="form.feature" />
          </div>
          <div class="field align-top">
            <span class="fk">描述</span>
            <el-input v-model="form.description" type="textarea" :rows="3" />
          </div>
          <div class="field">
            <span class="fk">计划UAT</span>
            <el-input v-model="form.uatPlan" placeholder="YYYY-MM-DD" />
          </div>

          <div class="dsec">WPS 原样字段（只读）</div>
          <div class="lock">
            <div class="field"><span class="fk">平台</span><span class="fv">{{ detail.platform || "—" }}</span></div>
            <div class="field"><span class="fk">发版类型</span><span class="fv">{{ detail.releaseKind || "—" }}</span></div>
            <div class="field"><span class="fk">正式发版</span><span class="fv mono">{{ detail.releaseActual || "—" }}</span></div>
            <div class="field"><span class="fk">产品</span><span class="fv">{{ detail.ownerProduct || "未指派" }}</span></div>
            <div class="field"><span class="fk">后端</span><span class="fv">{{ detail.ownerBackend || "—" }}</span></div>
            <div class="field"><span class="fk">前端</span><span class="fv">{{ detail.ownerFrontend || "—" }}</span></div>
            <div class="field"><span class="fk">测试</span><span class="fv">{{ detail.ownerTest || "—" }}</span></div>
            <div class="field"><span class="fk">测试结果备注</span><span class="fv">{{ detail.testResultRemark || "—" }}</span></div>
            <div class="field"><span class="fk">测试结果</span><span class="fv">{{ detail.testResult || "—" }}</span></div>
            <div class="field"><span class="fk">进度</span><span class="fv">{{ detail.progressText || "—" }}</span></div>
            <div class="field"><span class="fk">企业</span><span class="fv">{{ detail.companyAll }}</span></div>
          </div>
          <p class="note">保存时先做 dry-run 展示 diff，确认后才写 WPS；写成功后回读该记录覆盖本地缓存。</p>

          <div class="dsec">附件（{{ attCount(detail) }}）</div>
          <div v-if="attCount(detail)" class="att-grid">
            <el-image
              v-for="(a, i) in detail.attachments"
              :key="a.uploadId"
              class="att-big"
              :src="`/api/att/${a.uploadId}`"
              :preview-src-list="imgs(detail)"
              :initial-index="i"
              preview-teleported
              fit="cover"
            >
              <template #error>
                <div class="att-file">
                  <el-icon :size="18" style="margin-bottom: 4px"><Document /></el-icon>
                  <span>{{ a.name }}</span>
                </div>
              </template>
            </el-image>
          </div>
          <div v-else class="muted" style="font-size: 13px">无附件</div>
        </div>

        <div class="d-foot">
          <el-button type="primary" :loading="saving" @click="saveTask">保存（先看 diff）</el-button>
          <el-button @click="suspendTask">挂起</el-button>
          <el-button text style="margin-left: auto" @click="closeDetail">关闭</el-button>
        </div>
      </aside>
    </div>

    <!-- 选择“我的身份”弹窗 -->
    <el-dialog v-model="identityDialogOpen" title="绑定我的任务身份" width="380px">
      <p style="font-size: 13px; color: var(--muted); line-height: 1.6">
        选择你的姓名后，后续点击顶栏「聚焦我的任务」即可一键查看名下任务（保存在本机浏览器）。
      </p>
      <div class="identity-list">
        <div
          v-for="p in meta.people"
          :key="p.name"
          class="identity-opt"
          :class="{ on: savedMyOwner === p.name }"
          @click="setMyOwner(p.name)"
        >
          <span
            class="person-av"
            :style="{ background: avatarStyle(p.name).bg, color: avatarStyle(p.name).fg }"
          >
            {{ p.name.slice(0, 1) }}
          </span>
          <span>{{ p.name }}</span>
          <span class="r-num">{{ p.total }}</span>
        </div>
      </div>
    </el-dialog>

    <!-- 新建任务 -->
    <el-dialog v-model="createOpen" title="新建任务（直接写入 WPS 并同步个人视图）" width="600px">
      <div class="field">
        <span class="fk">公司</span>
        <el-select v-model="createForm.company" filterable allow-create>
          <el-option v-for="c in meta.companies" :key="c" :value="c" :label="c" />
        </el-select>
      </div>
      <div class="field">
        <span class="fk">功能</span>
        <el-input v-model="createForm.feature" />
      </div>
      <div class="field">
        <span class="fk">模块</span>
        <el-select v-model="createForm.module" filterable allow-create>
          <el-option v-for="m in meta.modules" :key="m" :value="m" :label="m" />
        </el-select>
      </div>
      <div class="create-grid-2">
        <div class="field">
          <span class="fk">状态</span>
          <el-select v-model="createForm.status">
            <el-option v-for="s in meta.statuses" :key="s" :value="s" :label="s" />
          </el-select>
        </div>
        <div class="field">
          <span class="fk">类型</span>
          <el-select v-model="createForm.type">
            <el-option v-for="t in meta.types" :key="t" :value="t" :label="t" />
          </el-select>
        </div>
        <div class="field">
          <span class="fk">优先级</span>
          <el-select v-model="createForm.priority">
            <el-option v-for="p in meta.priorities" :key="p" :value="p" :label="p" />
          </el-select>
        </div>
        <div class="field">
          <span class="fk">计划UAT</span>
          <el-input v-model="createForm.uatPlan" placeholder="YYYY-MM-DD" />
        </div>
      </div>

      <div class="dsec" style="margin: 12px 0 8px">绑定 WPS 负责人（自动匹配当前登录人）</div>
      <div class="create-grid-2">
        <div class="field">
          <span class="fk">产品</span>
          <el-select v-model="createForm.ownerProduct" filterable clearable placeholder="未指派">
            <el-option v-for="p in meta.people" :key="p.name" :value="p.name" :label="p.name" />
          </el-select>
        </div>
        <div class="field">
          <span class="fk">后端</span>
          <el-select v-model="createForm.ownerBackend" filterable clearable placeholder="未指派">
            <el-option v-for="p in meta.people" :key="p.name" :value="p.name" :label="p.name" />
          </el-select>
        </div>
        <div class="field">
          <span class="fk">前端</span>
          <el-select v-model="createForm.ownerFrontend" filterable clearable placeholder="未指派">
            <el-option v-for="p in meta.people" :key="p.name" :value="p.name" :label="p.name" />
          </el-select>
        </div>
        <div class="field">
          <span class="fk">测试</span>
          <el-select v-model="createForm.ownerTest" filterable clearable placeholder="未指派">
            <el-option v-for="p in meta.people" :key="p.name" :value="p.name" :label="p.name" />
          </el-select>
        </div>
      </div>

      <div class="field align-top">
        <span class="fk">描述</span>
        <el-input v-model="createForm.description" type="textarea" :rows="3" />
      </div>
      <template #footer>
        <el-button @click="createOpen = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="createTask">写入 WPS</el-button>
      </template>
    </el-dialog>
  </div>
</template>
