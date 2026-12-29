<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CaretBottom,
  Close,
  Document,
  Filter,
  Grid,
  Link,
  OfficeBuilding,
  Picture,
  Plus,
  Refresh,
  Search,
  Setting,
  SwitchButton,
  User,
} from "@element-plus/icons-vue";
import ColumnConfigPopover, {
  type TableColConfigItem,
  type TableColGroupDef,
} from "./components/ColumnConfigPopover.vue";
import LoginView from "./components/LoginView.vue";
import ProfileView, { type ProfileUser } from "./components/ProfileView.vue";
import SheetGridView, { type ExtSheetMeta } from "./components/SheetGridView.vue";
import SortOrderPopover, { type SortOptionItem } from "./components/SortOrderPopover.vue";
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
  productStart?: string | null;
  productEnd?: string | null;
  productRemark?: string;
  backendWorkload?: string;
  backendStart?: string | null;
  backendEnd?: string | null;
  backendProgress?: string;
  backendRemark?: string;
  frontendWorkload?: string;
  frontendStart?: string | null;
  frontendEnd?: string | null;
  frontendProgress?: string;
  frontendRemark?: string;
  testCaseOwner?: string;
  testCaseWorkload?: string;
  testCaseDoneAt?: string | null;
  testRound1DoneAt?: string | null;
  testRound1Progress?: string;
  testRegressDoneAt?: string | null;
  testRegressProgress?: string;
  dataCleanOwner?: string;
  dataCleanStart?: string | null;
  dataCleanEnd?: string | null;
  dataCleanRemark?: string;
  reporter?: string;
  productDoc?: string;
  techDoc?: string;
  caseBugLink?: string;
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
  testResults?: string[];
  releaseKinds?: string[];
  priorities: string[];
  counts: {
    companies: Record<string, number>;
    modules?: Record<string, number>;
    statuses: Record<string, number>;
    owners: Record<string, number>;
    testResults?: Record<string, number>;
    releaseKinds?: Record<string, number>;
    types?: Record<string, number>;
    priorities?: Record<string, number>;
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
const CUSTOM_SORT_STORAGE_KEY = "immp_custom_sort_orders";
const TASKS_CONFIG_STORAGE_PREFIX = "immp_tasks_view_config";
const OWNER_MENU_HIDDEN_USERS = new Set(["wu"]);
const EMPTY_SORT_VALUE = "__EMPTY__";

type CustomSortColKey = "module" | "testResult" | "status";
type TaskColKey =
  | "id"
  | "company"
  | "module"
  | "feature"
  | "description"
  | "owner"
  | "testResult"
  | "testResultRemark"
  | "sourceText"
  | "attachments"
  | "status"
  | "openedAt"
  | "uatPlan"
  | "releaseKind"
  | "type"
  | "priority"
  | "ownerProduct"
  | "workload"
  | "productStart"
  | "productEnd"
  | "progressText"
  | "productRemark"
  | "ownerBackend"
  | "backendWorkload"
  | "backendStart"
  | "backendEnd"
  | "backendProgress"
  | "backendRemark"
  | "ownerFrontend"
  | "frontendWorkload"
  | "frontendStart"
  | "frontendEnd"
  | "frontendProgress"
  | "frontendRemark"
  | "ownerTest"
  | "testCaseOwner"
  | "testCaseWorkload"
  | "testCaseDoneAt"
  | "testRound1DoneAt"
  | "testRound1Progress"
  | "testRegressDoneAt"
  | "testRegressProgress"
  | "dataCleanOwner"
  | "dataCleanStart"
  | "dataCleanEnd"
  | "dataCleanRemark"
  | "platform"
  | "releaseActual"
  | "reporter"
  | "productDoc"
  | "techDoc"
  | "caseBugLink";

type TableColGroupName = "基础" | "产品" | "后端" | "前端" | "测试" | "清洗" | "扩展";
type TableColKind =
  | "id"
  | "company"
  | "module"
  | "feature"
  | "person"
  | "testResult"
  | "single"
  | "attachments"
  | "status"
  | "date"
  | "releaseKind"
  | "type"
  | "priority"
  | "clamp"
  | "short"
  | "doc";

interface TableColDef {
  key: TaskColKey;
  label: string;
  group: TableColGroupName;
  kind: TableColKind;
  field?: keyof Task;
  width?: string;
  minPx: number;
  standard: boolean;
  core: boolean;
}

const TABLE_COL_DEFS: readonly TableColDef[] = [
  { key: "id", label: "记录", group: "基础", kind: "id", width: "66px", minPx: 66, standard: true, core: true },
  { key: "company", label: "公司", group: "基础", kind: "company", width: "88px", minPx: 88, standard: true, core: true },
  { key: "module", label: "功能模块", group: "基础", kind: "module", width: "102px", minPx: 102, standard: true, core: true },
  { key: "feature", label: "功能名称", group: "基础", kind: "feature", width: "210px", minPx: 210, standard: true, core: true },
  { key: "description", label: "业务描述", group: "基础", kind: "clamp", field: "description", minPx: 280, standard: true, core: true },
  { key: "owner", label: "处理人", group: "基础", kind: "person", field: "ownerProduct", width: "86px", minPx: 86, standard: true, core: true },
  { key: "testResult", label: "测试结果", group: "基础", kind: "testResult", width: "126px", minPx: 126, standard: true, core: true },
  { key: "testResultRemark", label: "测试结果备注", group: "基础", kind: "single", field: "testResultRemark", width: "150px", minPx: 150, standard: false, core: true },
  { key: "sourceText", label: "原始/反馈需求", group: "基础", kind: "single", field: "sourceText", width: "156px", minPx: 156, standard: false, core: true },
  { key: "attachments", label: "附件", group: "基础", kind: "attachments", width: "98px", minPx: 98, standard: true, core: true },
  { key: "status", label: "状态", group: "基础", kind: "status", width: "132px", minPx: 132, standard: true, core: true },
  { key: "openedAt", label: "记录日期", group: "基础", kind: "date", field: "openedAt", width: "94px", minPx: 94, standard: false, core: true },
  { key: "uatPlan", label: "计划UAT", group: "基础", kind: "date", field: "uatPlan", width: "92px", minPx: 92, standard: true, core: true },
  { key: "releaseKind", label: "发版", group: "基础", kind: "releaseKind", width: "84px", minPx: 84, standard: false, core: true },
  { key: "type", label: "类型", group: "基础", kind: "type", width: "72px", minPx: 72, standard: true, core: true },
  { key: "priority", label: "优先级", group: "基础", kind: "priority", width: "70px", minPx: 70, standard: true, core: true },

  { key: "ownerProduct", label: "产品负责人", group: "产品", kind: "person", field: "ownerProduct", width: "104px", minPx: 104, standard: false, core: false },
  { key: "workload", label: "产品工作量", group: "产品", kind: "short", field: "workload", width: "104px", minPx: 104, standard: false, core: false },
  { key: "productStart", label: "产品开始时间", group: "产品", kind: "date", field: "productStart", width: "116px", minPx: 116, standard: false, core: false },
  { key: "productEnd", label: "产品结束时间", group: "产品", kind: "date", field: "productEnd", width: "116px", minPx: 116, standard: false, core: false },
  { key: "progressText", label: "产品进度", group: "产品", kind: "clamp", field: "progressText", width: "156px", minPx: 156, standard: false, core: false },
  { key: "productRemark", label: "产品备注", group: "产品", kind: "clamp", field: "productRemark", width: "176px", minPx: 176, standard: false, core: false },

  { key: "ownerBackend", label: "后端负责人", group: "后端", kind: "person", field: "ownerBackend", width: "104px", minPx: 104, standard: false, core: false },
  { key: "backendWorkload", label: "后端工作量", group: "后端", kind: "short", field: "backendWorkload", width: "104px", minPx: 104, standard: false, core: false },
  { key: "backendStart", label: "后端开始时间", group: "后端", kind: "date", field: "backendStart", width: "116px", minPx: 116, standard: false, core: false },
  { key: "backendEnd", label: "后端结束时间", group: "后端", kind: "date", field: "backendEnd", width: "116px", minPx: 116, standard: false, core: false },
  { key: "backendProgress", label: "后端进度", group: "后端", kind: "clamp", field: "backendProgress", width: "156px", minPx: 156, standard: false, core: false },
  { key: "backendRemark", label: "后端备注", group: "后端", kind: "clamp", field: "backendRemark", width: "176px", minPx: 176, standard: false, core: false },

  { key: "ownerFrontend", label: "前端负责人", group: "前端", kind: "person", field: "ownerFrontend", width: "104px", minPx: 104, standard: false, core: false },
  { key: "frontendWorkload", label: "前端工作量", group: "前端", kind: "short", field: "frontendWorkload", width: "104px", minPx: 104, standard: false, core: false },
  { key: "frontendStart", label: "前端开始时间", group: "前端", kind: "date", field: "frontendStart", width: "116px", minPx: 116, standard: false, core: false },
  { key: "frontendEnd", label: "前端结束时间", group: "前端", kind: "date", field: "frontendEnd", width: "116px", minPx: 116, standard: false, core: false },
  { key: "frontendProgress", label: "前端进度", group: "前端", kind: "clamp", field: "frontendProgress", width: "156px", minPx: 156, standard: false, core: false },
  { key: "frontendRemark", label: "前端备注", group: "前端", kind: "clamp", field: "frontendRemark", width: "176px", minPx: 176, standard: false, core: false },

  { key: "ownerTest", label: "测试人员", group: "测试", kind: "person", field: "ownerTest", width: "98px", minPx: 98, standard: false, core: false },
  { key: "testCaseOwner", label: "用例编写人员", group: "测试", kind: "person", field: "testCaseOwner", width: "116px", minPx: 116, standard: false, core: false },
  { key: "testCaseWorkload", label: "用例编写工作量", group: "测试", kind: "short", field: "testCaseWorkload", width: "128px", minPx: 128, standard: false, core: false },
  { key: "testCaseDoneAt", label: "用例完成时间", group: "测试", kind: "date", field: "testCaseDoneAt", width: "116px", minPx: 116, standard: false, core: false },
  { key: "testRound1DoneAt", label: "首轮测试完成时间", group: "测试", kind: "date", field: "testRound1DoneAt", width: "144px", minPx: 144, standard: false, core: false },
  { key: "testRound1Progress", label: "首轮测试进度", group: "测试", kind: "clamp", field: "testRound1Progress", width: "156px", minPx: 156, standard: false, core: false },
  { key: "testRegressDoneAt", label: "回归测试完成时间", group: "测试", kind: "date", field: "testRegressDoneAt", width: "144px", minPx: 144, standard: false, core: false },
  { key: "testRegressProgress", label: "回归测试进度", group: "测试", kind: "clamp", field: "testRegressProgress", width: "156px", minPx: 156, standard: false, core: false },

  { key: "dataCleanOwner", label: "数据清洗负责人", group: "清洗", kind: "person", field: "dataCleanOwner", width: "128px", minPx: 128, standard: false, core: false },
  { key: "dataCleanStart", label: "清洗开始时间", group: "清洗", kind: "date", field: "dataCleanStart", width: "116px", minPx: 116, standard: false, core: false },
  { key: "dataCleanEnd", label: "清洗完成时间", group: "清洗", kind: "date", field: "dataCleanEnd", width: "116px", minPx: 116, standard: false, core: false },
  { key: "dataCleanRemark", label: "清洗人备注", group: "清洗", kind: "clamp", field: "dataCleanRemark", width: "176px", minPx: 176, standard: false, core: false },

  { key: "platform", label: "平台", group: "扩展", kind: "short", field: "platform", width: "80px", minPx: 80, standard: false, core: false },
  { key: "releaseActual", label: "正式发版", group: "扩展", kind: "date", field: "releaseActual", width: "96px", minPx: 96, standard: false, core: false },
  { key: "reporter", label: "提出人", group: "扩展", kind: "person", field: "reporter", width: "90px", minPx: 90, standard: false, core: false },
  { key: "productDoc", label: "产品文档", group: "扩展", kind: "doc", field: "productDoc", width: "180px", minPx: 180, standard: false, core: false },
  { key: "techDoc", label: "技术方案", group: "扩展", kind: "doc", field: "techDoc", width: "180px", minPx: 180, standard: false, core: false },
  { key: "caseBugLink", label: "用例/BUG", group: "扩展", kind: "doc", field: "caseBugLink", width: "180px", minPx: 180, standard: false, core: false },
];
const TABLE_COL_MAP = new Map<TaskColKey, TableColDef>(TABLE_COL_DEFS.map((c) => [c.key, c]));
const TABLE_COL_ORDER = TABLE_COL_DEFS.map((c) => c.key);
const TABLE_COL_INDEX = new Map<TaskColKey, number>(TABLE_COL_DEFS.map((c, idx) => [c.key, idx]));
const STANDARD_COL_KEYS = new Set<TaskColKey>(
  TABLE_COL_DEFS.filter((c) => c.standard).map((c) => c.key),
);
const STANDARD_DEFAULT_ORDER = TABLE_COL_DEFS.filter((c) => c.standard).map((c) => c.key);
const CORE_COL_KEYS = new Set<TaskColKey>(
  TABLE_COL_DEFS.filter((c) => c.core).map((c) => c.key),
);
const TABLE_COL_GROUP_DEFS: TableColGroupDef[] = (
  ["产品", "后端", "前端", "测试", "清洗", "扩展"] as const
).map((label) => ({
  key: label,
  label,
  keys: TABLE_COL_DEFS.filter((c) => c.group === label).map((c) => c.key),
}));

function sortCheckedColsFirst(list: TableColConfigItem[]): TableColConfigItem[] {
  const checked = list.filter((c) => c.visible);
  const unchecked = list
    .filter((c) => !c.visible)
    .sort(
      (a, b) =>
        (TABLE_COL_INDEX.get(a.key as TaskColKey) ?? 9999) -
        (TABLE_COL_INDEX.get(b.key as TaskColKey) ?? 9999),
    );
  return [...checked, ...unchecked];
}

function buildDefaultTableColumns(mode: "standard" | "full" = "standard"): TableColConfigItem[] {
  return sortCheckedColsFirst(
    TABLE_COL_DEFS.map((c) => ({
      key: c.key,
      label: c.label,
      visible: mode === "full" ? c.core : c.standard,
    })),
  );
}

function normalizeTableColumns(
  saved: Array<{ key: string; visible: boolean }> | undefined,
  fallbackMode: "standard" | "full" = "standard",
): TableColConfigItem[] {
  if (!saved?.length) return buildDefaultTableColumns(fallbackMode);
  const out: TableColConfigItem[] = [];
  const used = new Set<TaskColKey>();
  for (const item of saved) {
    const def = TABLE_COL_MAP.get(item.key as TaskColKey);
    if (!def || used.has(def.key)) continue;
    out.push({ key: def.key, label: def.label, visible: Boolean(item.visible) });
    used.add(def.key);
  }
  for (const def of TABLE_COL_DEFS) {
    if (!used.has(def.key)) {
      out.push({
        key: def.key,
        label: def.label,
        visible: false,
      });
    }
  }
  return out.some((x) => x.visible)
    ? sortCheckedColsFirst(out)
    : buildDefaultTableColumns(fallbackMode);
}

type RoleCardKey = "product" | "backend" | "frontend";
const DEFAULT_ROLE_CARD_ORDER: readonly RoleCardKey[] = ["product", "backend", "frontend"];

interface TasksViewConfig {
  company: string;
  owner?: string;
  status?: string[];
  overdue: boolean;
  uatMode: "week" | "custom" | "all";
  uatFrom: string;
  uatTo: string;
  colMode: "standard" | "full";
  tableColumns?: Array<{ key: TaskColKey; visible: boolean }>;
  roleCardOrder?: RoleCardKey[];
  size: number;
  sort: "uatPlan" | CustomSortColKey;
  moduleOrder: string[];
  testResultOrder: string[];
  statusOrder: string[];
  activeCustomSorts?: CustomSortColKey[];
}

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
const canViewExtSheets = computed(() => Boolean(authUser.value?.canViewExtSheets));

const meta = ref<Meta>({
  companies: [],
  modules: [],
  owners: [],
  statuses: [],
  types: [],
  testResults: [],
  releaseKinds: [],
  priorities: [],
  counts: { companies: {}, statuses: {}, owners: {} },
  people: [],
});
const stats = ref<OverviewStats>({ total: 0, overdue: 0, dev: 0, todo: 0, done: 0, week: 0 });
const scopedStats = ref<{
  total: number;
  todo: number;
  dev: number;
  overdue: number;
  byStatus?: Record<string, number>;
} | null>(null);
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
const SORT_LABELS: Record<string, string> = {
  id: "记录",
  company: "公司",
  module: "功能模块",
  owner: "处理人",
  testResult: "测试结果",
  status: "状态",
  openedAt: "记录日期",
  uatPlan: "计划UAT",
  releaseKind: "发版",
  type: "类型",
  priority: "优先级",
};
const CUSTOM_SORT_COLS = new Set<CustomSortColKey>(["module", "testResult", "status"]);

function loadSavedCustomSortOrders(): Record<string, string[]> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(CUSTOM_SORT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const customSortOrders = reactive<Record<string, string[]>>(loadSavedCustomSortOrders());
const activeCustomSorts = ref<CustomSortColKey[]>([]);
const activeSortPop = ref("");
const activeSortRules = computed(() =>
  activeCustomSorts.value
    .filter((k) => (customSortOrders[k] ?? []).length > 0)
    .map((k) => ({ key: k, order: customSortOrders[k]! })),
);
const isCustomSortActive = computed(() => activeSortRules.value.length > 0);
const sortLabel = computed(() => SORT_LABELS[sort.value] ?? sort.value);

function customSortPriority(col: CustomSortColKey): number | undefined {
  const list = activeSortRules.value;
  if (list.length <= 1) return undefined;
  const idx = list.findIndex((r) => r.key === col);
  return idx >= 0 ? idx + 1 : undefined;
}
const loading = ref(false);

const DEFAULT_STATUS_FILTERS = [
  "待评审",
  "待设计",
  "待开发",
  "开发中",
  "已发布（UAT）",
];

const initialUatRange = defaultUatRange();
const uatMode = ref<"week" | "custom" | "all">("week");
const prefsReady = ref(false);
let prefsSaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPrefsPayload: TasksViewConfig | null = null;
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
  if (!canViewExtSheets.value) {
    extSheets.value = [];
    activeExtSheetId.value = null;
    extSheetsError.value = "";
    return;
  }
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
    if (!canViewExtSheets.value) return;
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
const tableColumns = ref<TableColConfigItem[]>(buildDefaultTableColumns("standard"));
const roleCardOrder = ref<RoleCardKey[]>([...DEFAULT_ROLE_CARD_ORDER]);
const colConfigPopOpen = ref(false);
const statusColPopOpen = ref(false);

const visibleTableColumns = computed(() =>
  tableColumns.value
    .filter((c) => c.visible)
    .map((c) => TABLE_COL_MAP.get(c.key as TaskColKey))
    .filter((c): c is TableColDef => Boolean(c)),
);

const hasFluidDescription = computed(() =>
  visibleTableColumns.value.some((c) => c.key === "description"),
);

const tableMinWidth = computed(() =>
  visibleTableColumns.value.reduce((sum, c) => sum + c.minPx, 0),
);

function colWidth(col: TableColDef): string | undefined {
  if (col.key === "description") return undefined;
  if (col.key === "feature" && !hasFluidDescription.value) return undefined;
  return col.width;
}

const colPresetMode = computed<"standard" | "full" | "">(() => {
  const matchesFull = tableColumns.value.every(
    (c) => c.visible === CORE_COL_KEYS.has(c.key as TaskColKey),
  );
  if (matchesFull) return "full";
  const matchesStandard = tableColumns.value.every(
    (c) => c.visible === STANDARD_COL_KEYS.has(c.key as TaskColKey),
  );
  return matchesStandard ? "standard" : "";
});

const isTableColumnsCustomized = computed(() => {
  if (colPresetMode.value !== "standard") return true;
  const visibleKeys = visibleTableColumns.value.map((c) => c.key);
  if (visibleKeys.length !== STANDARD_DEFAULT_ORDER.length) return true;
  return visibleKeys.some((k, idx) => k !== STANDARD_DEFAULT_ORDER[idx]);
});

watch(statusColPopOpen, (v) => {
  if (v) {
    activeSortPop.value = "";
    colConfigPopOpen.value = false;
  }
});

watch(colConfigPopOpen, (v) => {
  if (v) {
    activeSortPop.value = "";
    statusColPopOpen.value = false;
  }
});

function setSortPop(col: string, val: boolean) {
  if (val) {
    statusColPopOpen.value = false;
    colConfigPopOpen.value = false;
    activeSortPop.value = col;
  } else if (activeSortPop.value === col) {
    activeSortPop.value = "";
  }
}

function setColPreset(mode: "standard" | "full") {
  colMode.value = mode;
  tableColumns.value = sortCheckedColsFirst(
    tableColumns.value.map((c) => ({
      ...c,
      visible:
        mode === "full"
          ? CORE_COL_KEYS.has(c.key as TaskColKey)
          : STANDARD_COL_KEYS.has(c.key as TaskColKey),
    })),
  );
}

function applyTableColumns(next: TableColConfigItem[]) {
  tableColumns.value = sortCheckedColsFirst(next.map((c) => ({ ...c })));
  colMode.value = colPresetMode.value === "full" ? "full" : "standard";
  if (activeSortPop.value && !next.some((c) => c.key === activeSortPop.value && c.visible)) {
    activeSortPop.value = "";
  }
  if (!next.some((c) => c.key === "status" && c.visible)) {
    statusColPopOpen.value = false;
  }
}

function resetTableColumns() {
  colMode.value = "standard";
  tableColumns.value = buildDefaultTableColumns("standard");
}

function saveCustomSortOrders() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(CUSTOM_SORT_STORAGE_KEY, JSON.stringify(customSortOrders));
  } catch {
    /* 忽略本地存储写入异常 */
  }
}

const cellDetail = reactive({
  visible: false,
  rowId: "",
  taskId: "",
  label: "业务描述",
  text: "",
  left: 0,
  top: 0,
  placeTop: false,
});

function hideCellDetail() {
  cellDetail.visible = false;
  cellDetail.rowId = "";
}

function toggleCellDetail(
  e: MouseEvent,
  rowId: string,
  text: string,
  taskId?: string,
  label = "业务描述",
) {
  const el = e.currentTarget as HTMLElement | null;
  const content = (text || "").trim();
  if (!el || !content) {
    hideCellDetail();
    return;
  }
  const isOverflow = el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
  if (!isOverflow) {
    hideCellDetail();
    return;
  }
  e.stopPropagation();
  if (cellDetail.visible && cellDetail.rowId === rowId) {
    hideCellDetail();
    return;
  }
  const rect = el.getBoundingClientRect();
  const maxWidth = 480;
  const left = Math.min(rect.left, Math.max(12, window.innerWidth - maxWidth - 16));
  const spaceBelow = window.innerHeight - rect.bottom;
  const placeTop = spaceBelow < 240 && rect.top > spaceBelow;
  const top = placeTop ? rect.top - 6 : rect.bottom + 6;
  cellDetail.rowId = rowId;
  cellDetail.taskId = taskId || rowId;
  cellDetail.label = label;
  cellDetail.text = content;
  cellDetail.left = left;
  cellDetail.top = top;
  cellDetail.placeTop = placeTop;
  cellDetail.visible = true;
}

function colText(t: Task, col: TableColDef): string {
  const field = col.field ?? (col.key as keyof Task);
  const v = t[field];
  return typeof v === "string" ? v.trim() : "";
}

function colDate(t: Task, col: TableColDef): string | null {
  const field = col.field ?? (col.key as keyof Task);
  const v = t[field];
  return typeof v === "string" && v ? v : null;
}

function parseDocCell(raw: string): { text: string; url: string | null } {
  const s = (raw || "").trim();
  if (!s) return { text: "", url: null };
  const m = s.match(/https?:\/\/[^\s"'<>]+/i);
  if (!m) return { text: s, url: null };
  const url = m[0];
  const rest = s.replace(url, "").trim();
  return { text: rest || url, url };
}

function onGlobalClick() {
  if (cellDetail.visible) hideCellDetail();
}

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

const statusCounts = computed<Record<string, number>>(() =>
  isScoped.value
    ? (scopedStats.value?.byStatus ?? {})
    : (stats.value.byStatus ?? meta.value.counts.statuses),
);

const moduleSortOptions = computed<SortOptionItem[]>(() => {
  const opts = meta.value.modules.map((v) => ({
    value: v,
    count: meta.value.counts.modules?.[v],
  }));
  const emptyCnt = meta.value.counts.modules?.[EMPTY_SORT_VALUE] ?? 0;
  if (emptyCnt > 0) {
    opts.push({ value: EMPTY_SORT_VALUE, count: emptyCnt });
  }
  return opts;
});

const testResultSortOptions = computed<SortOptionItem[]>(() => [
  {
    value: EMPTY_SORT_VALUE,
    count: meta.value.counts.testResults?.[EMPTY_SORT_VALUE] ?? 0,
  },
  ...(meta.value.testResults ?? []).map((v) => ({
    value: v,
    count: meta.value.counts.testResults?.[v],
  })),
]);

const statusSortOptions = computed<SortOptionItem[]>(() =>
  orderedStatuses.value.map((v) => ({
    value: v,
    count: statusCounts.value[v] ?? 0,
  })),
);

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
    return `已聚焦「${filters.owner}」关联任务 · 可按计划 UAT 与状态多选组合筛选`;
  }
  if (filters.company) {
    return hideOwnerMenu.value
      ? `当前按公司「${filters.company}」查看 · 可按计划 UAT 与状态多选组合筛选`
      : `当前按公司「${filters.company}」查看 · 点击左侧处理人可进一步聚焦个人`;
  }
  return hideOwnerMenu.value
    ? canViewExtSheets.value
      ? `左侧保留「全部任务 / 公司 / ${extSheetTitle.value}」视角，可按公司与状态筛选查看`
      : "左侧保留「全部任务 / 公司」视角，可按公司与状态筛选查看"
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

function tasksConfigLocalKey() {
  const uid = authUser.value?.id;
  return uid && uid > 0
    ? `${TASKS_CONFIG_STORAGE_PREFIX}:u${uid}`
    : `${TASKS_CONFIG_STORAGE_PREFIX}:local`;
}

function readLocalTasksViewConfig(): TasksViewConfig | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(tasksConfigLocalKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as TasksViewConfig) : null;
  } catch {
    return null;
  }
}

function writeLocalTasksViewConfig(cfg: TasksViewConfig) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(tasksConfigLocalKey(), JSON.stringify(cfg));
  } catch {
    /* 忽略本地存储写入异常 */
  }
}

function clearPendingPrefsSave() {
  if (prefsSaveTimer) {
    clearTimeout(prefsSaveTimer);
    prefsSaveTimer = null;
  }
  pendingPrefsPayload = null;
}

function flushSavePreferences(keepalive = false) {
  if (prefsSaveTimer) {
    clearTimeout(prefsSaveTimer);
    prefsSaveTimer = null;
  }
  const payload = pendingPrefsPayload;
  pendingPrefsPayload = null;
  if (!payload || !authUser.value?.id) return;
  void fetch("/api/preferences/tasks", {
    method: "PUT",
    credentials: "include",
    keepalive,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => undefined);
}

function scheduleSavePreferences(cfg: TasksViewConfig) {
  writeLocalTasksViewConfig(cfg);
  pendingPrefsPayload = cfg;
  if (prefsSaveTimer) clearTimeout(prefsSaveTimer);
  prefsSaveTimer = setTimeout(() => {
    flushSavePreferences(false);
  }, 120);
}

watch(
  () => ({
    company: filters.company,
    owner: filters.owner,
    status: [...filters.status],
    overdue: filters.overdue,
    uatMode: uatMode.value,
    uatFrom: filters.uatFrom || "",
    uatTo: filters.uatTo || "",
    colMode: colMode.value,
    tableColumns: tableColumns.value.map((c) => ({
      key: c.key as TaskColKey,
      visible: c.visible,
    })),
    roleCardOrder: [...roleCardOrder.value],
    size: size.value,
    sort: (activeCustomSorts.value[0] ?? "uatPlan") as "uatPlan" | CustomSortColKey,
    moduleOrder: [...(customSortOrders.module ?? [])],
    testResultOrder: [...(customSortOrders.testResult ?? [])],
    statusOrder: [...(customSortOrders.status ?? [])],
    activeCustomSorts: [...activeCustomSorts.value],
  }),
  (cfg) => {
    if (!prefsReady.value || showLoginPage.value) return;
    scheduleSavePreferences(cfg);
  },
  { deep: true },
);

async function loadMeta() {
  meta.value = await api<Meta>("/api/meta");
}
async function loadStats() {
  stats.value = await api<OverviewStats>("/api/stats/overview");
}
async function loadSync() {
  sync.value = await api("/api/sync/status");
}
async function loadTasksPreferences(): Promise<TasksViewConfig | null> {
  try {
    const r = await api<{ config: TasksViewConfig | null; persisted: boolean }>(
      "/api/preferences/tasks",
    );
    if (r.persisted) {
      if (r.config) writeLocalTasksViewConfig(r.config);
      return r.config;
    }
    return readLocalTasksViewConfig();
  } catch {
    return readLocalTasksViewConfig();
  }
}

function applyTasksPreferences(cfg: TasksViewConfig | null) {
  const validCompanies = new Set(meta.value.companies);
  const validPeople = new Set(meta.value.people.map((p) => p.name));
  const validStatuses = new Set(meta.value.statuses);
  const validModules = new Set([...meta.value.modules, EMPTY_SORT_VALUE]);
  const validTestResults = new Set([...(meta.value.testResults ?? []), EMPTY_SORT_VALUE]);

  filters.company = cfg?.company && validCompanies.has(cfg.company) ? cfg.company : "";

  if (hideOwnerMenu.value) {
    filters.owner = "";
  } else if (cfg && cfg.owner !== undefined) {
    if (cfg.owner === "") {
      filters.owner = "";
    } else if (validPeople.has(cfg.owner)) {
      filters.owner = cfg.owner;
    } else {
      filters.owner = resolvedMyOwner.value;
    }
  } else {
    filters.owner = resolvedMyOwner.value;
  }

  if (cfg && Array.isArray(cfg.status)) {
    filters.status = cfg.status.filter((s) => validStatuses.has(s));
  } else {
    filters.status = [...DEFAULT_STATUS_FILTERS];
  }

  filters.overdue = Boolean(cfg?.overdue);

  const mode = cfg?.uatMode ?? "week";
  uatMode.value = mode;
  if (mode === "week") {
    const r = defaultUatRange();
    filters.uatFrom = r.uatFrom;
    filters.uatTo = r.uatTo;
  } else if (mode === "all") {
    filters.uatFrom = "";
    filters.uatTo = "";
  } else {
    filters.uatFrom = cfg?.uatFrom || "";
    filters.uatTo = cfg?.uatTo || "";
  }

  const fallbackMode = cfg?.colMode === "full" ? "full" : "standard";
  tableColumns.value = normalizeTableColumns(cfg?.tableColumns, fallbackMode);
  colMode.value = colPresetMode.value === "full" ? "full" : fallbackMode;
  roleCardOrder.value = normalizeRoleCardOrder(cfg?.roleCardOrder);
  size.value = cfg?.size && [20, 50, 100, 200].includes(cfg.size) ? cfg.size : 50;

  const setColOrder = (key: CustomSortColKey, list: string[] | undefined, valid: Set<string>) => {
    const filtered = (list ?? []).filter((v) => valid.has(v));
    if (filtered.length) customSortOrders[key] = filtered;
    else delete customSortOrders[key];
  };

  setColOrder("module", cfg?.moduleOrder, validModules);
  setColOrder("testResult", cfg?.testResultOrder, validTestResults);
  setColOrder("status", cfg?.statusOrder, validStatuses);
  saveCustomSortOrders();

  let nextActive: CustomSortColKey[] = [];
  if (Array.isArray(cfg?.activeCustomSorts)) {
    nextActive = cfg.activeCustomSorts.filter(
      (k): k is CustomSortColKey =>
        CUSTOM_SORT_COLS.has(k) && (customSortOrders[k] ?? []).length > 0,
    );
  } else if (
    cfg?.sort &&
    CUSTOM_SORT_COLS.has(cfg.sort as CustomSortColKey) &&
    (customSortOrders[cfg.sort] ?? []).length > 0
  ) {
    nextActive = [cfg.sort as CustomSortColKey];
  }
  activeCustomSorts.value = nextActive;
  sort.value = nextActive[0] ?? "uatPlan";
  order.value = "asc";
}

async function loadScopedStats() {
  const seq = ++scopedStatsSeq;
  if (!isScoped.value) {
    scopedStats.value = null;
    return;
  }
  try {
    const p = new URLSearchParams();
    if (filters.company) p.set("company", filters.company);
    if (filters.owner) p.set("owner", filters.owner);
    const data = await api<OverviewStats>(`/api/stats/overview?${p}`);
    if (seq !== scopedStatsSeq) return;
    scopedStats.value = {
      total: data.total,
      todo: data.todo,
      dev: data.dev,
      overdue: data.overdue,
      byStatus: data.byStatus ?? {},
    };
  } catch {
    /* 统计请求失败时不阻塞主列表 */
  }
}

async function loadList() {
  hideCellDetail();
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
    if (activeSortRules.value.length) {
      p.set("sortRules", JSON.stringify(activeSortRules.value));
    }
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
    const r = await api<{
      fetched?: number;
      created?: number;
      updated?: number;
      skipped?: number;
      seconds?: number;
    }>("/api/sync", { method: "POST" });
    const created = r.created ?? 0;
    const updated = r.updated ?? 0;
    const skipped = r.skipped ?? 0;
    const changed = created + updated;
    ElMessage.success(
      changed > 0
        ? `增量同步完成：新增 ${created} 条，更新 ${updated} 条（跳过未变化 ${skipped} 条，${r.seconds ?? 0}s）`
        : `增量同步完成：暂无变更（已跳过 ${skipped || r.fetched || 0} 条未变化，${r.seconds ?? 0}s）`,
    );
    if (changed > 0) {
      await Promise.all([loadMeta(), loadList(), loadStats(), loadSync(), loadScopedStats()]);
    } else {
      await loadSync();
    }
  } catch (e: any) {
    ElMessage.error(e.message);
  } finally {
    sync.value.syncing = false;
  }
}

function applyCustomSort(col: CustomSortColKey, ordered: string[]) {
  customSortOrders[col] = [...ordered];
  saveCustomSortOrders();
  if (!activeCustomSorts.value.includes(col)) {
    activeCustomSorts.value = [...activeCustomSorts.value, col];
  }
  sort.value = activeCustomSorts.value[0] ?? col;
  order.value = "asc";
  page.value = 1;
  loadList();
}

function resetCustomSort(col: CustomSortColKey) {
  delete customSortOrders[col];
  saveCustomSortOrders();
  activeCustomSorts.value = activeCustomSorts.value.filter((c) => c !== col);
  sort.value = activeCustomSorts.value[0] ?? "uatPlan";
  order.value = "asc";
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

function applyDefaultStatuses() {
  filters.status = [...DEFAULT_STATUS_FILTERS];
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
  uatMode.value = "all";
  page.value = 1;
  backToTasksView();
  loadScopedStats();
  loadList();
}

async function resetDefaultView() {
  prefsReady.value = false;
  clearPendingPrefsSave();
  filters.q = "";
  filters.company = "";
  filters.owner = hideOwnerMenu.value ? "" : resolvedMyOwner.value;
  filters.status = [...DEFAULT_STATUS_FILTERS];
  filters.priority = "";
  filters.overdue = false;
  uatMode.value = "week";
  const r = defaultUatRange();
  filters.uatFrom = r.uatFrom;
  filters.uatTo = r.uatTo;
  colMode.value = "standard";
  tableColumns.value = buildDefaultTableColumns("standard");
  roleCardOrder.value = [...DEFAULT_ROLE_CARD_ORDER];
  size.value = 50;
  delete customSortOrders.module;
  delete customSortOrders.testResult;
  delete customSortOrders.status;
  activeCustomSorts.value = [];
  saveCustomSortOrders();
  sort.value = "uatPlan";
  order.value = "asc";
  page.value = 1;
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(tasksConfigLocalKey());
  }
  if (authUser.value?.id) {
    await fetch("/api/preferences/tasks", { method: "DELETE", credentials: "include" }).catch(() => undefined);
  }
  prefsReady.value = true;
  backToTasksView();
  loadScopedStats();
  loadList();
  ElMessage.success("已恢复默认筛选配置");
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
  filters.uatFrom = filters.uatFrom || "";
  filters.uatTo = filters.uatTo || "";
  uatMode.value = !filters.uatFrom && !filters.uatTo ? "all" : "custom";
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
  if (!canViewExtSheets.value) {
    backToTasksView();
    return;
  }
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
  if (!canViewExtSheets.value) return;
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

const PROGRESS_STEPS = [0, 20, 40, 60, 80, 100] as const;

function parseProgressPct(raw: unknown): number | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,3})\s*%?$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function progressTrackWidth(raw: unknown): string {
  const pct = parseProgressPct(raw);
  if (pct === null || pct <= 0) return "0%";
  const cols = 1 + (pct / 100) * 5;
  return `${Math.min(100, (cols / 6) * 100).toFixed(2)}%`;
}

function selectProgressStep(key: string, step: number) {
  const target = `${step}%`;
  const curPct = parseProgressPct(form[key]);
  if (curPct === step && /^\d{1,3}\s*%?$/.test(String(form[key] ?? "").trim())) {
    form[key] = "";
    return;
  }
  form[key] = target;
}

const ROLE_EDIT_CARDS = [
  {
    key: "product",
    role: "产品",
    badgeClass: "is-product",
    multiOwner: false,
    ownerKey: "ownerProduct",
    workloadKey: "workload",
    startKey: "productStart",
    endKey: "productEnd",
    progressKey: "progressText",
    remarkKey: "productRemark",
  },
  {
    key: "backend",
    role: "后端",
    badgeClass: "is-backend",
    multiOwner: true,
    ownerKey: "ownerBackendList",
    workloadKey: "backendWorkload",
    startKey: "backendStart",
    endKey: "backendEnd",
    progressKey: "backendProgress",
    remarkKey: "backendRemark",
  },
  {
    key: "frontend",
    role: "前端",
    badgeClass: "is-frontend",
    multiOwner: true,
    ownerKey: "ownerFrontendList",
    workloadKey: "frontendWorkload",
    startKey: "frontendStart",
    endKey: "frontendEnd",
    progressKey: "frontendProgress",
    remarkKey: "frontendRemark",
  },
] as const;

type RoleEditCardDef = (typeof ROLE_EDIT_CARDS)[number];
const ROLE_EDIT_CARD_MAP = new Map<RoleCardKey, RoleEditCardDef>(
  ROLE_EDIT_CARDS.map((c) => [c.key, c]),
);

function normalizeRoleCardOrder(saved: unknown): RoleCardKey[] {
  if (!Array.isArray(saved)) return [...DEFAULT_ROLE_CARD_ORDER];
  const valid = new Set<RoleCardKey>(DEFAULT_ROLE_CARD_ORDER);
  const out: RoleCardKey[] = [];
  for (const k of saved) {
    if (typeof k === "string" && valid.has(k as RoleCardKey) && !out.includes(k as RoleCardKey)) {
      out.push(k as RoleCardKey);
    }
  }
  for (const k of DEFAULT_ROLE_CARD_ORDER) {
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

const orderedRoleCards = computed<RoleEditCardDef[]>(() =>
  roleCardOrder.value
    .map((k) => ROLE_EDIT_CARD_MAP.get(k))
    .filter((c): c is RoleEditCardDef => Boolean(c)),
);

const roleDraggingKey = ref<RoleCardKey | null>(null);
const roleOverKey = ref<RoleCardKey | null>(null);
const roleOverPos = ref<"before" | "after">("before");

function resetRoleDrag() {
  roleDraggingKey.value = null;
  roleOverKey.value = null;
  roleOverPos.value = "before";
}

function onRoleDragStart(e: DragEvent, key: RoleCardKey) {
  roleDraggingKey.value = key;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", key);
    const cardEl = (e.currentTarget as HTMLElement | null)?.closest(".d-role-card");
    if (cardEl) e.dataTransfer.setDragImage(cardEl, 24, 16);
  }
}

function onRoleDragOver(e: DragEvent, targetKey: RoleCardKey) {
  if (!roleDraggingKey.value || roleDraggingKey.value === targetKey) return;
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  roleOverKey.value = targetKey;
  roleOverPos.value = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function onRoleDrop(targetKey: RoleCardKey) {
  const fromKey = roleDraggingKey.value;
  if (!fromKey || fromKey === targetKey) {
    resetRoleDrag();
    return;
  }
  const next = [...roleCardOrder.value];
  const fromIdx = next.indexOf(fromKey);
  const targetIdx = next.indexOf(targetKey);
  if (fromIdx === -1 || targetIdx === -1) {
    resetRoleDrag();
    return;
  }
  let toIdx = targetIdx + (roleOverPos.value === "after" ? 1 : 0);
  const [moved] = next.splice(fromIdx, 1);
  if (moved !== undefined) {
    if (fromIdx < toIdx) toIdx -= 1;
    next.splice(toIdx, 0, moved);
    roleCardOrder.value = next;
  }
  resetRoleDrag();
}

function moveRoleCard(key: RoleCardKey, delta: -1 | 1) {
  const idx = roleCardOrder.value.indexOf(key);
  const nextIdx = idx + delta;
  if (idx === -1 || nextIdx < 0 || nextIdx >= roleCardOrder.value.length) return;
  const next = [...roleCardOrder.value];
  const [moved] = next.splice(idx, 1);
  if (moved !== undefined) {
    next.splice(nextIdx, 0, moved);
    roleCardOrder.value = next;
  }
}

const FIELD_DIFF_LABELS: Record<string, string> = {
  feature: "功能名称",
  description: "业务描述",
  status: "状态",
  priority: "优先级",
  type: "任务类型",
  module: "功能模块",
  uatPlan: "计划UAT",
  ownerProduct: "产品负责人",
  workload: "产品工作量",
  productStart: "产品开始时间",
  productEnd: "产品结束时间",
  progressText: "产品进度",
  productRemark: "产品备注",
  ownerBackend: "后端负责人",
  backendWorkload: "后端工作量",
  backendStart: "后端开始时间",
  backendEnd: "后端结束时间",
  backendProgress: "后端进度",
  backendRemark: "后端备注",
  ownerFrontend: "前端负责人",
  frontendWorkload: "前端工作量",
  frontendStart: "前端开始时间",
  frontendEnd: "前端结束时间",
  frontendProgress: "前端进度",
  frontendRemark: "前端备注",
};

const splitPeopleNames = (s?: string) =>
  (s || "")
    .split(/[,，、/]/)
    .map((x) => x.trim())
    .filter(Boolean);

function roleOwnerOptions(cur: string | string[]) {
  const set = new Set(meta.value.people.map((p) => p.name));
  const extras = Array.isArray(cur) ? cur : cur ? [cur] : [];
  for (const n of extras) {
    if (n && !set.has(n)) set.add(n);
  }
  return [...set];
}

function assignFormFromTask(t: Task) {
  Object.assign(form, {
    status: t.status,
    priority: t.priority,
    type: t.type,
    module: t.module,
    feature: t.feature,
    description: t.description,
    uatPlan: t.uatPlan ?? "",
    ownerProduct: splitPeopleNames(t.ownerProduct)[0] ?? "",
    workload: t.workload ?? "",
    productStart: t.productStart ?? "",
    productEnd: t.productEnd ?? "",
    progressText: t.progressText ?? "",
    productRemark: t.productRemark ?? "",
    ownerBackendList: splitPeopleNames(t.ownerBackend),
    backendWorkload: t.backendWorkload ?? "",
    backendStart: t.backendStart ?? "",
    backendEnd: t.backendEnd ?? "",
    backendProgress: t.backendProgress ?? "",
    backendRemark: t.backendRemark ?? "",
    ownerFrontendList: splitPeopleNames(t.ownerFrontend),
    frontendWorkload: t.frontendWorkload ?? "",
    frontendStart: t.frontendStart ?? "",
    frontendEnd: t.frontendEnd ?? "",
    frontendProgress: t.frontendProgress ?? "",
    frontendRemark: t.frontendRemark ?? "",
  });
}

function buildPatchFields(): Record<string, string> {
  return {
    status: String(form.status ?? ""),
    priority: String(form.priority ?? ""),
    type: String(form.type ?? ""),
    module: String(form.module ?? ""),
    feature: String(form.feature ?? ""),
    description: String(form.description ?? ""),
    uatPlan: String(form.uatPlan ?? ""),
    ownerProduct: String(form.ownerProduct ?? ""),
    workload: String(form.workload ?? ""),
    productStart: String(form.productStart ?? ""),
    productEnd: String(form.productEnd ?? ""),
    progressText: String(form.progressText ?? ""),
    productRemark: String(form.productRemark ?? ""),
    ownerBackend: Array.isArray(form.ownerBackendList) ? form.ownerBackendList.join(",") : "",
    backendWorkload: String(form.backendWorkload ?? ""),
    backendStart: String(form.backendStart ?? ""),
    backendEnd: String(form.backendEnd ?? ""),
    backendProgress: String(form.backendProgress ?? ""),
    backendRemark: String(form.backendRemark ?? ""),
    ownerFrontend: Array.isArray(form.ownerFrontendList) ? form.ownerFrontendList.join(",") : "",
    frontendWorkload: String(form.frontendWorkload ?? ""),
    frontendStart: String(form.frontendStart ?? ""),
    frontendEnd: String(form.frontendEnd ?? ""),
    frontendProgress: String(form.frontendProgress ?? ""),
    frontendRemark: String(form.frontendRemark ?? ""),
  };
}

const detailDocLinks = computed(() => {
  const t = detail.value;
  if (!t) return [];
  return [
    { label: "产品文档", raw: t.productDoc || "" },
    { label: "技术方案", raw: t.techDoc || "" },
    { label: "用例/BUG", raw: t.caseBugLink || "" },
  ]
    .filter((x) => x.raw.trim().length > 0)
    .map((x) => ({ label: x.label, raw: x.raw, ...parseDocCell(x.raw) }));
});

function openTask(t: Task) {
  hideCellDetail();
  detail.value = t;
  assignFormFromTask(t);
}

function closeDetail() {
  detail.value = null;
}

async function saveTask() {
  if (!detail.value) return;
  saving.value = true;
  try {
    const fields = buildPatchFields();
    const preview = await api<any>(`/api/tasks/${detail.value.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
    });
    if (preview.dryRun) {
      const lines = Object.entries<any>(preview.diff)
        .map(([k, v]) => `${FIELD_DIFF_LABELS[k] ?? k}: ${v.from || "—"} → ${v.to || "—"}`)
        .join("\n");
      await ElMessageBox.confirm(lines, "确认写入 WPS？", {
        confirmButtonText: "写入",
        cancelButtonText: "取消",
        type: "warning",
      });
      const done = await api<any>(`/api/tasks/${detail.value.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields, confirm: true }),
      });
      ElMessage.success("已写入 WPS");
      detail.value = done.task;
      assignFormFromTask(done.task);
      await Promise.all([loadList(), loadStats(), loadScopedStats()]);
    } else {
      ElMessage.info("没有改动");
    }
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
  prefsReady.value = false;
  clearPendingPrefsSave();
  syncSavedMyOwnerFromStorage();
  await loadSync();
  if (!sync.value.count) await doSync();
  const [, , savedConfig] = await Promise.all([
    loadMeta(),
    loadStats(),
    loadTasksPreferences(),
  ]);
  applyTasksPreferences(savedConfig);
  page.value = 1;
  prefsReady.value = true;
  await Promise.all([loadScopedStats(), loadList()]);
  if (canViewExtSheets.value) {
    void loadExtSheets();
  } else {
    extSheets.value = [];
    activeExtSheetId.value = null;
    open.sheets = false;
    if (activeView.value === "sheets") {
      backToTasksView();
    }
  }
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
    prefsReady.value = false;
    clearPendingPrefsSave();
    showLoginPage.value = false;
    activeView.value = "tasks";
    syncRoutePath("tasks");
    filters.q = "";
    filters.company = "";
    filters.owner = "";
    filters.overdue = false;
    filters.status = [...DEFAULT_STATUS_FILTERS];
    uatMode.value = "week";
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
  prefsReady.value = false;
  clearPendingPrefsSave();
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => undefined);
  authUser.value = null;
  filters.q = "";
  filters.company = "";
  filters.owner = "";
  scopedStats.value = null;
  rows.value = [];
  total.value = 0;
  extSheets.value = [];
  activeExtSheetId.value = null;
  open.sheets = false;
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
  } else if (initialPath === "/sheets" && canViewExtSheets.value) {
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
    colConfigPopOpen.value = false;
    activeSortPop.value = "";
    hideCellDetail();
    if (detail.value) closeDetail();
  }
}

function onPageHide() {
  if (prefsReady.value && !showLoginPage.value) {
    flushSavePreferences(true);
  }
}

onMounted(async () => {
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("click", onGlobalClick);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("beforeunload", onPageHide);
  const sp = new URLSearchParams(location.search);
  if (sp.get("q")) filters.q = sp.get("q")!;
  await initSession(sp.get("open"));
});

onBeforeUnmount(() => {
  flushSavePreferences(true);
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("click", onGlobalClick);
  window.removeEventListener("pagehide", onPageHide);
  window.removeEventListener("beforeunload", onPageHide);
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

        <!-- 多工作表只读视图：仅对授权账号开放，其余账号隐藏 -->
        <div v-if="canViewExtSheets" class="mgroup">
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
          v-if="activeView === 'sheets' && canViewExtSheets"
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
            <el-button
              :loading="sync.syncing"
              :icon="Refresh"
              class="focus-sync-btn"
              @click="doSync"
            >
              同步 WPS
            </el-button>
            <el-button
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
              placeholder="搜索功能 / 描述 / 模块 / 人员"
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
                @change="(val: string | null) => { filters.uatFrom = val || ''; onUatRangeChange(); }"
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
                @change="(val: string | null) => { filters.uatTo = val || ''; onUatRangeChange(); }"
              />
            </div>

            <div class="status-filter-wrap">
              <span class="uat-range-label">状态</span>
              <el-select
                v-model="filters.status"
                multiple
                clearable
                placeholder="全部状态"
                class="status-multi-select"
                popper-class="status-multi-popper"
                @change="page = 1; loadList()"
              >
                <template #tag="{ data, deleteTag }">
                  <div v-if="data.length" class="st-sel-tags">
                    <span class="st-pill st-sel-chip" :class="statusBadgeClass(String(data[0].value))">
                      <span class="ell">{{ data[0].currentLabel }}</span>
                      <button
                        type="button"
                        class="st-sel-x"
                        aria-label="移除状态"
                        @click.stop="deleteTag($event, data[0])"
                      >
                        <el-icon :size="11"><Close /></el-icon>
                      </button>
                    </span>
                    <el-tooltip
                      v-if="data.length > 1"
                      effect="light"
                      placement="bottom"
                      :show-arrow="false"
                      popper-class="st-sel-tooltip"
                    >
                      <span class="st-sel-more">+{{ data.length - 1 }}</span>
                      <template #content>
                        <div class="st-sel-tip-list">
                          <span
                            v-for="item in data"
                            :key="String(item.value)"
                            class="st-pill st-pill-sm st-sel-tip-chip"
                            :class="statusBadgeClass(String(item.value))"
                          >
                            <span>{{ item.currentLabel }}</span>
                            <button
                              type="button"
                              class="st-sel-x"
                              aria-label="移除状态"
                              @click.stop="deleteTag($event, item)"
                            >
                              <el-icon :size="10"><Close /></el-icon>
                            </button>
                          </span>
                        </div>
                      </template>
                    </el-tooltip>
                  </div>
                </template>
                <template #header>
                  <div class="st-pop-head">
                    <span class="st-pop-title">已选 {{ filters.status.length }} 项</span>
                    <div class="st-pop-ops">
                      <button type="button" class="st-pop-btn" @click="applyDefaultStatuses">常用</button>
                      <button
                        type="button"
                        class="st-pop-btn"
                        :disabled="!filters.status.length"
                        @click="clearStatuses()"
                      >
                        清空
                      </button>
                    </div>
                  </div>
                </template>
                <el-option v-for="s in orderedStatuses" :key="s" :value="s" :label="s">
                  <div class="st-opt-row">
                    <span class="st-pill sel-opt-tag" :class="statusBadgeClass(s)">{{ s }}</span>
                    <span class="st-opt-cnt" :class="{ zero: !(statusCounts[s] ?? 0) }">
                      {{ statusCounts[s] ?? 0 }}
                    </span>
                  </div>
                </el-option>
              </el-select>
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
                :class="{ on: colPresetMode === 'standard' }"
                @click="setColPreset('standard')"
              >
                标准 12 列
              </button>
              <button
                type="button"
                :class="{ on: colPresetMode === 'full' }"
                @click="setColPreset('full')"
              >
                核心 16 列
              </button>
            </div>

            <el-button v-if="hasFilter()" text @click="clearAll()">清空筛选</el-button>
            <el-button text @click="resetDefaultView()">恢复默认</el-button>

            <ColumnConfigPopover
              v-model:visible="colConfigPopOpen"
              :columns="tableColumns"
              :groups="TABLE_COL_GROUP_DEFS"
              :default-order="TABLE_COL_ORDER"
              :is-customized="isTableColumnsCustomized"
              @confirm="applyTableColumns"
              @reset="resetTableColumns"
            />
          </div>
        </section>

        <!-- 独立数据表格区域（列表 + 分页） -->
        <section class="tbl-card">

          <div class="tbl-wrap" @scroll="hideCellDetail">
            <table :style="{ minWidth: `${tableMinWidth}px` }">
              <colgroup>
                <col
                  v-for="col in visibleTableColumns"
                  :key="col.key"
                  :style="colWidth(col) ? { width: colWidth(col) } : undefined"
                />
              </colgroup>

              <thead>
                <tr>
                  <th v-for="col in visibleTableColumns" :key="col.key">
                    <SortOrderPopover
                      v-if="col.key === 'module'"
                      col-key="module"
                      label="功能模块"
                      :visible="activeSortPop === 'module'"
                      :active="activeCustomSorts.includes('module')"
                      :priority="customSortPriority('module')"
                      :options="moduleSortOptions"
                      :saved-order="customSortOrders.module"
                      @update:visible="(v) => setSortPop('module', v)"
                      @confirm="(ord) => applyCustomSort('module', ord)"
                      @reset="resetCustomSort('module')"
                    >
                      <template #option="{ value }">
                        <span v-if="value === EMPTY_SORT_VALUE" class="mod-tag">无模块（—）</span>
                        <span v-else class="mod-tag" :style="moduleStyle(value)">{{ value }}</span>
                      </template>
                    </SortOrderPopover>

                    <SortOrderPopover
                      v-else-if="col.key === 'testResult'"
                      col-key="testResult"
                      label="测试结果"
                      :visible="activeSortPop === 'testResult'"
                      :active="activeCustomSorts.includes('testResult')"
                      :priority="customSortPriority('testResult')"
                      :options="testResultSortOptions"
                      :saved-order="customSortOrders.testResult"
                      @update:visible="(v) => setSortPop('testResult', v)"
                      @confirm="(ord) => applyCustomSort('testResult', ord)"
                      @reset="resetCustomSort('testResult')"
                    >
                      <template #option="{ value }">
                        <span v-if="value === EMPTY_SORT_VALUE" class="test-pill neutral">暂无结果（—）</span>
                        <span v-else class="test-pill" :class="testResultClass(value)">{{ value }}</span>
                      </template>
                    </SortOrderPopover>

                    <div v-else-if="col.key === 'status'" class="th-filter-wrap">
                      <SortOrderPopover
                        col-key="status"
                        label="状态"
                        :visible="activeSortPop === 'status'"
                        :active="activeCustomSorts.includes('status')"
                        :priority="customSortPriority('status')"
                        :options="statusSortOptions"
                        :saved-order="customSortOrders.status"
                        @update:visible="(v) => setSortPop('status', v)"
                        @confirm="(ord) => applyCustomSort('status', ord)"
                        @reset="resetCustomSort('status')"
                      >
                        <template #option="{ value }">
                          <span class="st-pill st-pill-sm" :class="statusBadgeClass(value)">{{ value }}</span>
                        </template>
                      </SortOrderPopover>
                      <el-popover
                        v-model:visible="statusColPopOpen"
                        trigger="click"
                        placement="bottom-start"
                        :width="236"
                        :show-arrow="false"
                      >
                        <template #reference>
                          <span
                            class="funnel-btn"
                            :class="{ active: filters.status.length > 0 }"
                            title="按状态多选筛选"
                            @click.stop
                          >
                            <el-icon :size="13"><Filter /></el-icon>
                          </span>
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
                              <span class="pop-cnt">
                                {{ statusCounts[s] ?? 0 }}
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
                    </div>

                    <span v-else>{{ col.label }}</span>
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
                  @dblclick="openTask(t)"
                >
                  <td
                    v-for="col in visibleTableColumns"
                    :key="col.key"
                    :class="{
                      'cell-id': col.kind === 'id',
                      date: col.kind === 'date',
                      late: col.key === 'uatPlan' && (t.overdueDays ?? 0) > 0,
                    }"
                    :title="col.kind === 'date' ? colDate(t, col) || '' : undefined"
                    @click="col.kind === 'attachments' ? $event.stopPropagation() : undefined"
                  >
                    <template v-if="col.kind === 'id'">#{{ t.id }}</template>

                    <template v-else-if="col.kind === 'company'">
                      <span
                        v-if="t.company"
                        class="co-pill"
                        :style="{ backgroundColor: companyColor(t.company) }"
                        :title="t.company"
                      >
                        {{ t.company }}
                      </span>
                      <span v-else class="muted">—</span>
                    </template>

                    <template v-else-if="col.kind === 'module'">
                      <span
                        v-if="t.module"
                        class="mod-tag"
                        :style="moduleStyle(t.module)"
                        :title="t.module"
                      >
                        {{ t.module }}
                      </span>
                      <span v-else class="muted">—</span>
                    </template>

                    <template v-else-if="col.kind === 'feature'">
                      <div class="title" :title="t.feature">{{ t.feature }}</div>
                    </template>

                    <template v-else-if="col.kind === 'clamp'">
                      <div
                        class="desc-clamp"
                        :class="{ active: cellDetail.visible && cellDetail.rowId === `${t.id}:${col.key}` }"
                        @click="toggleCellDetail($event, `${t.id}:${col.key}`, colText(t, col), t.id, col.label)"
                      >
                        {{ colText(t, col) || "—" }}
                      </div>
                    </template>

                    <template v-else-if="col.kind === 'person'">
                      <span v-if="colText(t, col)" class="person-cell" :title="colText(t, col)">
                        <span class="ell">{{ colText(t, col) }}</span>
                      </span>
                      <span v-else :class="col.key === 'owner' ? 'unassigned' : 'muted'">
                        {{ col.key === 'owner' ? "未指派" : "—" }}
                      </span>
                    </template>

                    <template v-else-if="col.kind === 'testResult'">
                      <span
                        v-if="t.testResult"
                        class="test-pill"
                        :class="testResultClass(t.testResult)"
                        :title="t.testResult"
                      >
                        {{ t.testResult }}
                      </span>
                      <span v-else class="muted">—</span>
                    </template>

                    <template v-else-if="col.kind === 'single'">
                      <div class="desc-single" :title="colText(t, col)">
                        {{ colText(t, col) || "—" }}
                      </div>
                    </template>

                    <template v-else-if="col.kind === 'short'">
                      <span class="mono" :class="{ muted: !colText(t, col) }" :title="colText(t, col)">
                        {{ colText(t, col) || "—" }}
                      </span>
                    </template>

                    <template v-else-if="col.kind === 'doc'">
                      <a
                        v-if="parseDocCell(colText(t, col)).url"
                        class="doc-link"
                        :href="parseDocCell(colText(t, col)).url!"
                        target="_blank"
                        rel="noopener noreferrer"
                        :title="colText(t, col)"
                        @click.stop
                      >
                        <el-icon :size="12"><Link /></el-icon>
                        <span>{{ parseDocCell(colText(t, col)).text }}</span>
                      </a>
                      <div
                        v-else-if="colText(t, col)"
                        class="desc-clamp"
                        :class="{ active: cellDetail.visible && cellDetail.rowId === `${t.id}:${col.key}` }"
                        @click="toggleCellDetail($event, `${t.id}:${col.key}`, colText(t, col), t.id, col.label)"
                      >
                        {{ colText(t, col) }}
                      </div>
                      <span v-else class="muted">—</span>
                    </template>

                    <template v-else-if="col.kind === 'attachments'">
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
                    </template>

                    <template v-else-if="col.kind === 'status'">
                      <span class="st-pill" :class="statusBadgeClass(t.status)">
                        {{ t.status }}
                      </span>
                    </template>

                    <template v-else-if="col.kind === 'date'">
                      {{ fmt(colDate(t, col)) }}<span v-if="col.key === 'uatPlan' && (t.overdueDays ?? 0) > 0" class="late-badge">+{{ t.overdueDays }}d</span>
                    </template>

                    <template v-else-if="col.kind === 'releaseKind'">
                      <span v-if="t.releaseKind" class="rel-pill" :class="releaseKindClass(t.releaseKind)">
                        {{ t.releaseKind }}
                      </span>
                      <span v-else class="muted">—</span>
                    </template>

                    <template v-else-if="col.kind === 'type'">
                      <span v-if="t.type" class="type-tag" :class="typeClass(t.type)">{{ t.type }}</span>
                      <span v-else class="muted">—</span>
                    </template>

                    <template v-else-if="col.kind === 'priority'">
                      <span class="pri" :class="t.priority">{{ t.priority || "—" }}</span>
                    </template>
                  </td>
                </tr>

                <tr v-if="!rows.length">
                  <td
                    :colspan="visibleTableColumns.length"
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

    <!-- 单击超出 3 行业务描述展开的全文浮层（双击行打开右侧详情） -->
    <div
      v-if="cellDetail.visible"
      class="cell-full-pop"
      :class="{ 'place-top': cellDetail.placeTop }"
      :style="{ left: `${cellDetail.left}px`, top: `${cellDetail.top}px` }"
      @click.stop
    >
      <div class="cell-full-head">
        <span>#{{ cellDetail.taskId }} · {{ cellDetail.label }}全文</span>
        <button type="button" class="cell-full-close" aria-label="关闭" @click="hideCellDetail">
          <el-icon :size="13"><Close /></el-icon>
        </button>
      </div>
      <div class="cell-full-body">{{ cellDetail.text }}</div>
    </div>

    <!-- 居中详情 / 编辑弹窗（支持遮罩点击与 Esc 关闭） -->
    <div v-if="detail" class="detail-backdrop" @click="closeDetail">
      <section class="detail-modal" role="dialog" aria-modal="true" @click.stop>
        <div class="d-head">
          <div class="d-head-top">
            <span class="d-id-chip">#{{ detail.id }}</span>
            <span
              v-if="detail.company"
              class="co-pill"
              :style="{ backgroundColor: companyColor(detail.company) }"
            >
              {{ detail.company }}
            </span>
            <span
              v-if="detail.module"
              class="mod-tag"
              :style="moduleStyle(detail.module)"
            >
              {{ detail.module }}
            </span>
            <span class="st-pill" :class="statusBadgeClass(detail.status)">
              {{ detail.status }}
            </span>
            <span class="pri" :class="detail.priority">{{ detail.priority }}</span>
            <span v-if="detail.type" class="type-tag" :class="typeClass(detail.type)">{{ detail.type }}</span>
            <span v-if="detail.releaseKind" class="rel-pill" :class="releaseKindClass(detail.releaseKind)">
              {{ detail.releaseKind }}
            </span>
            <span v-if="(detail.overdueDays ?? 0) > 0" class="late-badge">
              已逾期 {{ detail.overdueDays }} 天
            </span>
          </div>
          <h3>{{ detail.feature }}</h3>
          <button class="d-close" type="button" aria-label="关闭弹窗" @click="closeDetail">
            <el-icon :size="15"><Close /></el-icon>
          </button>
        </div>

        <div class="d-workspace">
          <div class="d-main">
            <div class="dsec dsec-first">核心需求与描述（可改写回 WPS）</div>

            <div class="d-field-block">
              <label class="d-lbl">功能名称</label>
              <el-input v-model="form.feature" class="d-feature-input" placeholder="输入功能名称" />
            </div>

            <div class="d-field-block">
              <label class="d-lbl">业务描述</label>
              <el-input
                v-model="form.description"
                type="textarea"
                :rows="5"
                placeholder="输入业务描述与菜单/路径说明"
              />
            </div>

            <div class="dsec">状态与排期属性</div>
            <div class="d-fields-3">
              <div class="d-field-block">
                <label class="d-lbl">状态</label>
                <el-select v-model="form.status">
                  <template #label="{ value }">
                    <span class="st-pill sel-tag" :class="statusBadgeClass(String(value ?? ''))">
                      {{ value }}
                    </span>
                  </template>
                  <el-option v-for="s in orderedStatuses" :key="s" :value="s" :label="s">
                    <span class="st-pill sel-opt-tag" :class="statusBadgeClass(s)">{{ s }}</span>
                  </el-option>
                </el-select>
              </div>
              <div class="d-field-block">
                <label class="d-lbl">优先级</label>
                <el-select v-model="form.priority">
                  <template #label="{ value }">
                    <span class="pri sel-tag" :class="String(value ?? '')">{{ value }}</span>
                  </template>
                  <el-option v-for="p in meta.priorities" :key="p" :value="p" :label="p">
                    <span class="pri sel-opt-tag" :class="p">{{ p }}</span>
                  </el-option>
                </el-select>
              </div>
              <div class="d-field-block">
                <label class="d-lbl">计划UAT</label>
                <el-date-picker
                  v-model="form.uatPlan"
                  type="date"
                  value-format="YYYY-MM-DD"
                  placeholder="选择日期"
                  clearable
                  style="width: 100%"
                  @change="form.uatPlan = form.uatPlan || ''"
                />
              </div>
            </div>

            <div class="d-fields-2">
              <div class="d-field-block">
                <label class="d-lbl">功能模块</label>
                <el-select v-model="form.module" filterable allow-create>
                  <template #label="{ value }">
                    <span class="mod-tag sel-tag" :style="moduleStyle(String(value ?? ''))">
                      {{ value }}
                    </span>
                  </template>
                  <el-option v-for="m in meta.modules" :key="m" :value="m" :label="m">
                    <span class="mod-tag sel-opt-tag" :style="moduleStyle(m)">{{ m }}</span>
                  </el-option>
                </el-select>
              </div>
              <div class="d-field-block">
                <label class="d-lbl">任务类型</label>
                <el-select v-model="form.type">
                  <template #label="{ value }">
                    <span class="type-tag sel-tag" :class="typeClass(String(value ?? ''))">
                      {{ value }}
                    </span>
                  </template>
                  <el-option v-for="t in meta.types" :key="t" :value="t" :label="t">
                    <span class="type-tag sel-opt-tag" :class="typeClass(t)">{{ t }}</span>
                  </el-option>
                </el-select>
              </div>
            </div>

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
            <div v-else class="d-empty-att">暂无附件</div>
          </div>

          <aside class="d-side">
            <div class="d-side-card">
              <div class="d-side-title">测试与验收</div>
              <div class="d-kv">
                <span class="dk">测试结果</span>
                <span class="dv">
                  <span
                    v-if="detail.testResult"
                    class="test-pill"
                    :class="testResultClass(detail.testResult)"
                  >
                    {{ detail.testResult }}
                  </span>
                  <span v-else class="muted">未测试</span>
                </span>
              </div>
              <div class="d-kv">
                <span class="dk">测试人员</span>
                <span v-if="detail.ownerTest" class="person-cell">
                  <span
                    class="person-av d-av-sm"
                    :style="{
                      background: avatarStyle(detail.ownerTest).bg,
                      color: avatarStyle(detail.ownerTest).fg,
                    }"
                  >
                    {{ detail.ownerTest.slice(0, 1) }}
                  </span>
                  <span class="d-owner-name">{{ detail.ownerTest }}</span>
                </span>
                <span v-else class="unassigned">未指派</span>
              </div>
              <div v-if="detail.testCaseOwner || detail.testCaseWorkload || detail.testCaseDoneAt" class="d-kv">
                <span class="dk">用例编写</span>
                <span class="dv mono">
                  {{ detail.testCaseOwner || "—" }}
                  <template v-if="detail.testCaseWorkload"> · {{ detail.testCaseWorkload }}</template>
                  <template v-if="detail.testCaseDoneAt"> · {{ detail.testCaseDoneAt }}</template>
                </span>
              </div>
              <div v-if="detail.testRound1DoneAt || detail.testRound1Progress" class="d-kv">
                <span class="dk">首轮测试</span>
                <span class="dv">
                  <span v-if="detail.testRound1DoneAt" class="mono">{{ detail.testRound1DoneAt }}</span>
                  <span v-if="detail.testRound1DoneAt && detail.testRound1Progress"> · </span>
                  <span v-if="detail.testRound1Progress">{{ detail.testRound1Progress }}</span>
                </span>
              </div>
              <div v-if="detail.testRegressDoneAt || detail.testRegressProgress" class="d-kv">
                <span class="dk">回归测试</span>
                <span class="dv">
                  <span v-if="detail.testRegressDoneAt" class="mono">{{ detail.testRegressDoneAt }}</span>
                  <span v-if="detail.testRegressDoneAt && detail.testRegressProgress"> · </span>
                  <span v-if="detail.testRegressProgress">{{ detail.testRegressProgress }}</span>
                </span>
              </div>
              <div class="d-side-remark">
                <span class="dk">测试备注</span>
                <div class="d-side-box" :class="{ empty: !detail.testResultRemark }">
                  {{ detail.testResultRemark || "无备注" }}
                </div>
              </div>
              <div v-if="detail.sourceText" class="d-side-remark">
                <span class="dk">原始 / 反馈需求</span>
                <div class="d-side-box d-side-scroll">{{ detail.sourceText }}</div>
              </div>
            </div>

            <div class="d-side-card">
              <div class="d-side-title">时间与基础信息</div>
              <div class="d-kv">
                <span class="dk">记录日期</span>
                <span class="dv mono">{{ detail.openedAt || "—" }}</span>
              </div>
              <div class="d-kv">
                <span class="dk">正式发版</span>
                <span class="dv mono">{{ detail.releaseActual || "—" }}</span>
              </div>
              <div class="d-kv">
                <span class="dk">发版类型</span>
                <span class="dv">
                  <span v-if="detail.releaseKind" class="rel-pill" :class="releaseKindClass(detail.releaseKind)">
                    {{ detail.releaseKind }}
                  </span>
                  <span v-else class="muted">—</span>
                </span>
              </div>
              <div class="d-kv">
                <span class="dk">适用平台</span>
                <span class="dv">{{ detail.platform || "—" }}</span>
              </div>
              <div class="d-kv">
                <span class="dk">所属企业</span>
                <span class="dv">{{ detail.companyAll || detail.company || "—" }}</span>
              </div>
              <div v-if="detail.reporter" class="d-kv">
                <span class="dk">提出人</span>
                <span class="dv">{{ detail.reporter }}</span>
              </div>
              <div v-if="detail.dataCleanOwner || detail.dataCleanStart || detail.dataCleanEnd || detail.dataCleanRemark" class="d-side-remark">
                <span class="dk">数据清洗</span>
                <div class="d-side-box">
                  <template v-if="detail.dataCleanOwner">{{ detail.dataCleanOwner }}</template>
                  <template v-if="detail.dataCleanStart || detail.dataCleanEnd">
                    （{{ detail.dataCleanStart || "—" }} ~ {{ detail.dataCleanEnd || "—" }}）
                  </template>
                  <template v-if="detail.dataCleanRemark">
                    {{ detail.dataCleanOwner || detail.dataCleanStart || detail.dataCleanEnd ? "\n" : "" }}{{ detail.dataCleanRemark }}
                  </template>
                </div>
              </div>
              <template v-if="detailDocLinks.length">
                <div class="d-side-subhead">关联文档</div>
                <div v-for="doc in detailDocLinks" :key="doc.label" class="d-doc-row">
                  <span class="dk">{{ doc.label }}</span>
                  <a
                    v-if="doc.url"
                    class="doc-link"
                    :href="doc.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    :title="doc.raw"
                  >
                    <el-icon :size="12"><Link /></el-icon>
                    <span>{{ doc.text }}</span>
                  </a>
                  <span v-else class="dv" :title="doc.raw">{{ doc.text }}</span>
                </div>
              </template>
            </div>
          </aside>

          <aside class="d-roles">
            <div
              v-for="(card, cardIdx) in orderedRoleCards"
              :key="card.key"
              class="d-role-card"
              :class="{
                'is-dragging': roleDraggingKey === card.key,
                'drop-before':
                  roleOverKey === card.key &&
                  roleOverPos === 'before' &&
                  roleDraggingKey !== card.key,
                'drop-after':
                  roleOverKey === card.key &&
                  roleOverPos === 'after' &&
                  roleDraggingKey !== card.key,
              }"
              @dragover.prevent="onRoleDragOver($event, card.key)"
              @drop.prevent="onRoleDrop(card.key)"
            >
              <div class="d-role-head">
                <div
                  class="d-role-head-drag"
                  draggable="true"
                  title="拖拽调整卡片显示顺序"
                  @dragstart="onRoleDragStart($event, card.key)"
                  @dragend="resetRoleDrag"
                >
                  <span class="drag-handle" aria-hidden="true">
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                      <circle cx="5.5" cy="3.5" r="1.2" />
                      <circle cx="10.5" cy="3.5" r="1.2" />
                      <circle cx="5.5" cy="8" r="1.2" />
                      <circle cx="10.5" cy="8" r="1.2" />
                      <circle cx="5.5" cy="12.5" r="1.2" />
                      <circle cx="10.5" cy="12.5" r="1.2" />
                    </svg>
                  </span>
                  <span class="d-role-badge" :class="card.badgeClass">{{ card.role }}</span>
                </div>
                <div class="d-role-order-btns">
                  <button
                    type="button"
                    class="d-role-move-btn"
                    :disabled="cardIdx === 0"
                    title="上移"
                    aria-label="上移卡片"
                    @click="moveRoleCard(card.key, -1)"
                  >
                    <el-icon :size="11"><ArrowUp /></el-icon>
                  </button>
                  <button
                    type="button"
                    class="d-role-move-btn"
                    :disabled="cardIdx === orderedRoleCards.length - 1"
                    title="下移"
                    aria-label="下移卡片"
                    @click="moveRoleCard(card.key, 1)"
                  >
                    <el-icon :size="11"><ArrowDown /></el-icon>
                  </button>
                </div>
                <el-select
                  v-model="form[card.ownerKey]"
                  size="small"
                  :multiple="card.multiOwner"
                  clearable
                  filterable
                  placeholder="未指派"
                  class="d-role-owner-select"
                >
                  <template #label="{ value }">
                    <span
                      v-if="!card.multiOwner && value"
                      class="owner-pill sel-tag"
                      :style="{
                        background: avatarStyle(String(value)).bg,
                        color: avatarStyle(String(value)).fg,
                      }"
                    >
                      {{ value }}
                    </span>
                  </template>
                  <template #tag="{ data, deleteTag }">
                    <div v-if="card.multiOwner && data.length" class="owner-sel-tags">
                      <span
                        v-for="d in data"
                        :key="String(d.value)"
                        class="owner-pill st-sel-chip"
                        :style="{
                          background: avatarStyle(String(d.currentLabel ?? d.value)).bg,
                          color: avatarStyle(String(d.currentLabel ?? d.value)).fg,
                        }"
                      >
                        <span class="ell">{{ d.currentLabel }}</span>
                        <button
                          type="button"
                          class="st-sel-x"
                          aria-label="移除负责人"
                          @click.stop="deleteTag($event, d)"
                        >
                          <el-icon :size="11"><Close /></el-icon>
                        </button>
                      </span>
                    </div>
                  </template>
                  <el-option
                    v-for="name in roleOwnerOptions(form[card.ownerKey])"
                    :key="name"
                    :value="name"
                    :label="name"
                  >
                    <span
                      class="owner-pill sel-opt-tag"
                      :style="{
                        background: avatarStyle(name).bg,
                        color: avatarStyle(name).fg,
                      }"
                    >
                      {{ name }}
                    </span>
                  </el-option>
                </el-select>
              </div>

              <div class="d-role-metrics">
                <div class="d-role-metric">
                  <span class="dk">工作量</span>
                  <el-input
                    v-model="form[card.workloadKey]"
                    size="small"
                    placeholder="如 0.5"
                    class="mono"
                  />
                </div>
                <div class="d-role-metric">
                  <span class="dk">开始时间</span>
                  <el-date-picker
                    v-model="form[card.startKey]"
                    size="small"
                    type="date"
                    value-format="YYYY-MM-DD"
                    placeholder="开始日期"
                    clearable
                    style="width: 100%"
                    @change="(val: string | null) => { form[card.startKey] = val || ''; }"
                  />
                </div>
                <div class="d-role-metric">
                  <span class="dk">结束时间</span>
                  <el-date-picker
                    v-model="form[card.endKey]"
                    size="small"
                    type="date"
                    value-format="YYYY-MM-DD"
                    placeholder="结束日期"
                    clearable
                    style="width: 100%"
                    @change="(val: string | null) => { form[card.endKey] = val || ''; }"
                  />
                </div>
              </div>

              <div class="d-role-progress-box">
                <div class="d-role-progress-top">
                  <span class="dk">{{ card.role }}进度</span>
                  <el-input
                    v-model="form[card.progressKey]"
                    size="small"
                    clearable
                    placeholder="自定义输入（如 35% / 进度说明）"
                    :title="String(form[card.progressKey] ?? '')"
                    class="d-prog-custom-input"
                  />
                </div>
                <div class="d-prog-bar" role="group" :aria-label="`${card.role}进度梯度`">
                  <div
                    class="d-prog-track"
                    :class="{ 'is-done': parseProgressPct(form[card.progressKey]) === 100 }"
                    :style="{ width: progressTrackWidth(form[card.progressKey]) }"
                  />
                  <button
                    v-for="step in PROGRESS_STEPS"
                    :key="step"
                    type="button"
                    class="d-prog-step mono"
                    :class="{
                      active: parseProgressPct(form[card.progressKey]) === step,
                      passed:
                        parseProgressPct(form[card.progressKey]) !== null &&
                        step <= (parseProgressPct(form[card.progressKey]) ?? -1),
                      'is-done': parseProgressPct(form[card.progressKey]) === 100,
                    }"
                    @click="selectProgressStep(card.progressKey, step)"
                  >
                    {{ step }}%
                  </button>
                </div>
              </div>

              <div class="d-side-remark">
                <span class="dk">{{ card.role }}备注</span>
                <el-input
                  v-model="form[card.remarkKey]"
                  type="textarea"
                  :autosize="{ minRows: 2, maxRows: 3 }"
                  size="small"
                  :placeholder="`填写${card.role}备注…`"
                />
              </div>
            </div>
          </aside>
        </div>

        <div class="d-foot">
          <span class="d-foot-note">保存时先做 dry-run 展示 diff，确认后再写回 WPS 并更新本地缓存</span>
          <div class="d-foot-actions">
            <el-button @click="suspendTask">挂起</el-button>
            <el-button @click="closeDetail">关闭</el-button>
            <el-button type="primary" :loading="saving" @click="saveTask">保存（先看 diff）</el-button>
          </div>
        </div>
      </section>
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
          <template #label="{ value }">
            <span class="co-pill sel-tag" :style="{ backgroundColor: companyColor(String(value ?? '')) }">
              {{ value }}
            </span>
          </template>
          <el-option v-for="c in meta.companies" :key="c" :value="c" :label="c">
            <span class="co-pill sel-opt-tag" :style="{ backgroundColor: companyColor(c) }">{{ c }}</span>
          </el-option>
        </el-select>
      </div>
      <div class="field">
        <span class="fk">功能</span>
        <el-input v-model="createForm.feature" />
      </div>
      <div class="field">
        <span class="fk">模块</span>
        <el-select v-model="createForm.module" filterable allow-create>
          <template #label="{ value }">
            <span class="mod-tag sel-tag" :style="moduleStyle(String(value ?? ''))">{{ value }}</span>
          </template>
          <el-option v-for="m in meta.modules" :key="m" :value="m" :label="m">
            <span class="mod-tag sel-opt-tag" :style="moduleStyle(m)">{{ m }}</span>
          </el-option>
        </el-select>
      </div>
      <div class="create-grid-2">
        <div class="field">
          <span class="fk">状态</span>
          <el-select v-model="createForm.status">
            <template #label="{ value }">
              <span class="st-pill sel-tag" :class="statusBadgeClass(String(value ?? ''))">{{ value }}</span>
            </template>
            <el-option v-for="s in orderedStatuses" :key="s" :value="s" :label="s">
              <span class="st-pill sel-opt-tag" :class="statusBadgeClass(s)">{{ s }}</span>
            </el-option>
          </el-select>
        </div>
        <div class="field">
          <span class="fk">类型</span>
          <el-select v-model="createForm.type">
            <template #label="{ value }">
              <span class="type-tag sel-tag" :class="typeClass(String(value ?? ''))">{{ value }}</span>
            </template>
            <el-option v-for="t in meta.types" :key="t" :value="t" :label="t">
              <span class="type-tag sel-opt-tag" :class="typeClass(t)">{{ t }}</span>
            </el-option>
          </el-select>
        </div>
        <div class="field">
          <span class="fk">优先级</span>
          <el-select v-model="createForm.priority">
            <template #label="{ value }">
              <span class="pri sel-tag" :class="String(value ?? '')">{{ value }}</span>
            </template>
            <el-option v-for="p in meta.priorities" :key="p" :value="p" :label="p">
              <span class="pri sel-opt-tag" :class="p">{{ p }}</span>
            </el-option>
          </el-select>
        </div>
        <div class="field">
          <span class="fk">计划UAT</span>
          <el-date-picker
            v-model="createForm.uatPlan"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择日期"
            clearable
            style="width: 100%"
            @change="createForm.uatPlan = createForm.uatPlan || ''"
          />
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
