<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import UatDateSelect from "./components/UatDateSelect.vue";

interface Attachment { name: string; type: string; size: number; uploadId: string }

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
}

interface Meta {
  companies: string[];
  modules: string[];
  owners: string[];
  statuses: string[];
  types: string[];
  priorities: string[];
  counts: { companies: Record<string, number>; statuses: Record<string, number>; owners: Record<string, number> };
  people: Person[];
}

const PALETTE = ["#6f8ff0", "#e07a45", "#d4b13f", "#47b39a", "#a97ce0", "#5fb3d4", "#e46b8a", "#8fbf6f"];
const colorMap = reactive<Record<string, string>>({});
const colorOf = (k: string) => (colorMap[k] ??= PALETTE[Object.keys(colorMap).length % PALETTE.length]);

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function defaultUatDates() {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  const friday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 4 - mondayOffset);
  const nextFriday = new Date(friday.getFullYear(), friday.getMonth(), friday.getDate() + 7);
  return [dateKey(friday), dateKey(nextFriday)];
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...init });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    authRequired.value = true;
    loginOpen.value = true;
  }
  if (!res.ok) throw new Error((data as any).error ?? `HTTP ${res.status}`);
  return data as T;
}

const authUser = ref<{ username: string; displayName: string; role: string } | null>(null);
const authRequired = ref(false);
const loginOpen = ref(false);
const loginLoading = ref(false);
const loginForm = reactive({ username: "admin", password: "" });

const meta = ref<Meta>({
  companies: [], modules: [], owners: [], statuses: [], types: [], priorities: [],
  counts: { companies: {}, statuses: {}, owners: {} },
  people: [],
});
const stats = ref<any>({ total: 0, overdue: 0, dev: 0, todo: 0, done: 0, week: 0 });
const sync = ref<{ lastSyncAt: string | null; count: number; syncing: boolean; error: string | null }>({
  lastSyncAt: null, count: 0, syncing: false, error: null,
});

const rows = ref<Task[]>([]);
const total = ref(0);
const page = ref(1);
const size = ref(50);
const order = ref<"asc" | "desc">("asc");
const sort = ref("uatPlan");
const loading = ref(false);

const filters = reactive({
  q: "",
  company: "",
  status: [] as string[],
  owner: "",
  priority: "",
  overdue: false,
  uatDates: defaultUatDates(),
});
const open = reactive({ company: true, status: false, owner: true });
const toggle = (k: "company" | "status" | "owner") => (open[k] = !open[k]);

const detail = ref<Task | null>(null);
const form = reactive<Record<string, any>>({});
const saving = ref(false);

const createOpen = ref(false);
const createForm = reactive<any>({ company: "", feature: "", module: "", status: "待评审", type: "需求", priority: "P2", uatPlan: "", description: "" });

const statusClass = (s: string) => {
  if (!s) return "todo";
  if (s === "已挂起") return "susp";
  if (s.startsWith("已发布")) return "done";
  if (s === "开发中" || s === "排查中") return "dev";
  return "todo";
};
const fmt = (d: string | null) => (d ? `${d.slice(5, 7)}/${d.slice(8, 10)}` : "—");
const imgs = (t: Task) =>
  (t.attachments ?? []).filter((a) => a.type.startsWith("image/")).map((a) => `/api/att/${a.uploadId}`);
const attCount = (t: Task) => (t.attachments ?? []).length;

async function loadMeta() { meta.value = await api<Meta>("/api/meta"); }
async function loadStats() { stats.value = await api("/api/stats/overview"); }
async function loadSync() { sync.value = await api("/api/sync/status"); }
const dateCounts = ref<Record<string, number>>({});
async function loadDateCounts() {
  const data = await api<{ items: { date: string; count: number }[] }>("/api/stats/uat-dates");
  dateCounts.value = Object.fromEntries(data.items.map((item) => [item.date, item.count]));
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
    if (filters.uatDates.length) p.set("uatDates", filters.uatDates.join(","));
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
    await Promise.all([loadList(), loadStats(), loadSync(), loadDateCounts()]);
  } catch (e: any) {
    ElMessage.error(e.message);
  } finally {
    sync.value.syncing = false;
  }
}

function toggleSort(key: string) {
  if (sort.value === key) order.value = order.value === "asc" ? "desc" : "asc";
  else { sort.value = key; order.value = "asc"; }
  page.value = 1;
  loadList();
}

function pick(key: "company" | "owner", value: string) {
  filters[key] = filters[key] === value ? "" : value;
  page.value = 1;
  loadList();
}

/** 状态是多选：点一次加入，再点一次移除 */
function pickStatus(value: string) {
  const i = filters.status.indexOf(value);
  if (i >= 0) filters.status.splice(i, 1);
  else filters.status.push(value);
  page.value = 1;
  loadList();
}

function pickView(overdue: boolean) {
  filters.overdue = overdue;
  page.value = 1;
  loadList();
}

function clearAll() {
  filters.company = "";
  filters.status = [];
  filters.owner = "";
  filters.overdue = false;
  filters.uatDates = [];
  page.value = 1;
  loadList();
}

function hasFilter() {
  return !!(
    filters.q || filters.company || filters.status.length || filters.owner ||
    filters.overdue || filters.uatDates.length
  );
}

function openTask(t: Task) {
  detail.value = t;
  Object.assign(form, {
    status: t.status, priority: t.priority, type: t.type, module: t.module,
    feature: t.feature, description: t.description, uatPlan: t.uatPlan ?? "",
  });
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
    if (preview.changed === false) {
      if (preview.dryRun === false) { ElMessage.info("没有改动"); }
    }
    if (preview.dryRun) {
      const lines = Object.entries<any>(preview.diff)
        .map(([k, v]) => `${k}: ${v.from || "—"} → ${v.to || "—"}`)
        .join("\n");
      await ElMessageBox.confirm(lines, "确认写入 WPS？", {
        confirmButtonText: "写入", cancelButtonText: "取消", type: "warning",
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
    await Promise.all([loadList(), loadStats(), loadDateCounts()]);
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
  } catch { return; }
  try {
    const r = await api<any>(`/api/tasks/${detail.value.id}`, { method: "DELETE" });
    ElMessage.success("已挂起");
    detail.value = r.task;
    await Promise.all([loadList(), loadStats()]);
  } catch (e: any) {
    ElMessage.error(e.message);
  }
}

async function createTask() {
  if (!createForm.company || !createForm.feature) return ElMessage.warning("公司、功能必填");
  try {
    const r = await api<any>("/api/tasks", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(createForm),
    });
    ElMessage.success(`已新建（记录 ${r.id}）`);
    createOpen.value = false;
    Object.assign(createForm, { feature: "", description: "", uatPlan: "" });
    await Promise.all([loadList(), loadStats(), loadMeta(), loadDateCounts()]);
  } catch (e: any) {
    ElMessage.error(e.message);
  }
}

const syncText = computed(() => {
  if (sync.value.syncing) return "同步中…";
  if (!sync.value.lastSyncAt) return "未同步";
  const d = new Date(sync.value.lastSyncAt);
  return `同步于 ${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
});

async function bootstrapData(openId: string | null) {
  await loadSync();
  if (!sync.value.count) await doSync();
  await Promise.all([loadMeta(), loadStats(), loadDateCounts(), loadList()]);
  if (openId) {
    try {
      const t = await api<Task>(`/api/tasks/${openId}`);
      openTask(t);
    } catch { /* 记录不存在就忽略 */ }
  }
}

async function submitLogin() {
  if (!loginForm.username || !loginForm.password) {
    return ElMessage.warning("请输入用户名和密码");
  }
  loginLoading.value = true;
  try {
    const r = await api<{ user: { username: string; displayName: string; role: string } }>(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      },
    );
    authUser.value = r.user;
    loginOpen.value = false;
    loginForm.password = "";
    const sp = new URLSearchParams(location.search);
    await bootstrapData(sp.get("open"));
  } catch (e: any) {
    ElMessage.error(e.message ?? "登录失败");
  } finally {
    loginLoading.value = false;
  }
}

async function doLogout() {
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => undefined);
  authUser.value = null;
  loginOpen.value = true;
}

onMounted(async () => {
  const sp = new URLSearchParams(location.search);
  if (sp.get("q")) filters.q = sp.get("q")!;
  try {
    const res = await fetch("/api/auth/me", { credentials: "include" });
    if (res.status === 401) {
      authRequired.value = true;
      loginOpen.value = true;
      return;
    }
    if (res.ok) {
      const me = await res.json();
      authUser.value = me.user ?? null;
      authRequired.value = Boolean(me.authRequired);
    }
  } catch { /* ignore */ }
  await bootstrapData(sp.get("open"));
});
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="mark">IMP</div>
      <div class="brand">
        <div class="t">产研任务 BI</div>
        <div class="s">WPS LIVE · NO DB</div>
      </div>
      <div class="spacer" />
      <div class="chip"><span class="dot" :class="{ off: !sync.count }" />{{ sync.count }} 条</div>
      <div class="chip"><span class="dot warn" />逾期 {{ stats.overdue }}</div>
      <div class="chip"><span class="dot" :class="{ off: !sync.lastSyncAt }" />{{ syncText }}</div>
      <el-button size="small" :loading="sync.syncing" @click="doSync">⟳ 同步 WPS</el-button>
      <el-button size="small" @click="createOpen = true">＋ 新建</el-button>
      <el-button v-if="authRequired && authUser" size="small" @click="doLogout">
        {{ authUser.displayName }} · 退出
      </el-button>
    </header>

    <div class="shell">
      <aside class="rail">
        <nav class="menu">
          <div class="mgroup">
            <div class="mhead">视图</div>
            <div class="r-aitem" :class="{ on: !hasFilter() }" @click="clearAll()">
              全部任务<span class="n">{{ stats.total }}</span>
            </div>
            <div class="r-aitem" :class="{ on: filters.overdue }" @click="pickView(true)">
              逾期预警<span class="n warn">{{ stats.overdue }}</span>
            </div>
          </div>

          <div class="mgroup">
            <div class="mhead" :class="{ open: open.company, active: !!filters.company }" @click="toggle('company')">
              公司<span class="chev">▸</span>
            </div>
            <div v-show="open.company" class="mbody">
              <div v-for="c in meta.companies" :key="c" class="r-aitem sub" :class="{ on: filters.company === c }" @click="pick('company', c)">
                <span class="dot" :style="{ background: colorOf(c) }" />
                <span class="ell">{{ c }}</span>
                <span class="n">{{ meta.counts.companies[c] ?? 0 }}</span>
              </div>
            </div>
          </div>

          <div class="mgroup">
            <div class="mhead" :class="{ open: open.status, active: !!filters.status }" @click="toggle('status')">
              状态<span class="chev">▸</span>
            </div>
            <div v-show="open.status" class="mbody">
              <div v-for="s in meta.statuses" :key="s" class="r-aitem sub" :class="{ on: filters.status.includes(s) }" @click="pickStatus(s)">
                <span class="ell">{{ s }}</span>
                <span class="n">{{ meta.counts.statuses[s] ?? 0 }}</span>
              </div>
            </div>
          </div>

          <div class="mgroup">
            <div class="mhead" :class="{ open: open.owner, active: !!filters.owner }" @click="toggle('owner')">
              处理人<span class="cnt">{{ meta.people.length }}</span><span class="chev">▸</span>
            </div>
            <div v-show="open.owner" class="mbody">
              <div v-for="p in meta.people" :key="p.name" class="r-aitem sub" :class="{ on: filters.owner === p.name }"
                   :title="`产品 ${p.product} · 后端 ${p.backend} · 前端 ${p.frontend} · 测试 ${p.test}`"
                   @click="pick('owner', p.name)">
                <span class="ell">{{ p.name }}</span>
                <span class="n">{{ p.total }}</span>
              </div>
            </div>
          </div>
        </nav>
      </aside>

      <main class="main">
        <section class="kpis">
          <div class="kpi"><div class="lbl">在册</div><div class="val">{{ stats.total }}</div><div class="sub">WPS 实时</div></div>
          <div class="kpi"><div class="lbl">在研</div><div class="val">{{ stats.dev }}</div><div class="sub">开发中 + 排查中</div></div>
          <div class="kpi"><div class="lbl">待办</div><div class="val">{{ stats.todo }}</div><div class="sub">待评审 / 设计 / 开发 / 测试</div></div>
          <div class="kpi warn"><div class="lbl">逾期</div><div class="val">{{ stats.overdue }}</div><div class="sub">计划UAT 已过</div></div>
          <div class="kpi"><div class="lbl">本周发版</div><div class="val">{{ stats.week }}</div><div class="sub">正式发版 7 天内</div></div>
        </section>

        <div class="toolbar">
          <el-input v-model="filters.q" class="search" placeholder="搜索 功能 / 描述 / 公司 / 处理人" clearable
                    @keyup.enter="page = 1; loadList()" @clear="loadList()" />

          <el-select v-model="filters.status" multiple collapse-tags collapse-tags-tooltip clearable
                     placeholder="状态" style="width: 190px" @change="page = 1; loadList()">
            <el-option v-for="s in meta.statuses" :key="s" :value="s" :label="s">
              <span>{{ s }}</span>
              <span class="opt-n">{{ meta.counts.statuses[s] ?? 0 }}</span>
            </el-option>
          </el-select>

          <UatDateSelect v-model="filters.uatDates" :counts="dateCounts"
                         @change="page = 1; loadList()" />

          <el-button @click="page = 1; loadList()">查询</el-button>
          <el-button v-if="hasFilter()" text @click="clearAll()">重置</el-button>

          <span class="summary">
            {{ total }} 条 · 第 {{ page }} 页 · {{ sort }} {{ order.toUpperCase() }}
          </span>
        </div>

        <div class="tbl-wrap">
          <table>
            <colgroup>
              <col style="width: 66px" /><col style="width: 100px" /><col style="width: 108px" /><col style="width: 84px" />
              <col style="width: 16%" /><col /><col style="width: 96px" /><col style="width: 110px" />
              <col style="width: 180px" /><col style="width: 110px" /><col style="width: 88px" />
              <col style="width: 64px" /><col style="width: 72px" />
            </colgroup>
            <thead>
              <tr>
                <th>记录</th><th>公司</th><th>处理人</th><th>模块</th><th>功能</th><th>功能描述</th>
                <th>附件</th><th>状态</th>
                <th>测试结果备注</th><th>测试结果</th>
                <th class="srt" @click="toggleSort('uatPlan')">计划UAT ↕</th>
                <th>类型</th>
                <th class="srt" @click="toggleSort('priority')">优先级 ↕</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in rows" :key="t.id" :class="{ past: (t.overdueDays ?? 0) > 0 }" @click="openTask(t)">
                <td class="cell-id">#{{ t.id }}</td>
                <td><span class="co" :title="t.company"><i :style="{ background: colorOf(t.company) }" /><span class="ell">{{ t.company || "—" }}</span></span></td>
                <td><span class="co" :title="t.ownerProduct"><i :style="{ background: colorOf(t.ownerProduct || '未指派') }" /><span class="ell">{{ t.ownerProduct || "—" }}</span></span></td>
                <td><span class="tag">{{ t.module || "—" }}</span></td>
                <td class="title" :title="t.feature">{{ t.feature }}</td>
                <td class="desc" :title="t.description">{{ t.description || "—" }}</td>
                <td @click.stop>
                  <div v-if="attCount(t)" class="atts">
                    <el-image
                      v-for="(a, i) in (t.attachments ?? []).slice(0, 2)" :key="a.uploadId"
                      class="thumb" :src="`/api/att/${a.uploadId}`" fit="cover" lazy
                      :preview-src-list="imgs(t)" :initial-index="i" preview-teleported hide-on-click-modal>
                      <template #error><div class="thumb-err">!</div></template>
                    </el-image>
                    <span v-if="attCount(t) > 2" class="att-more">+{{ attCount(t) - 2 }}</span>
                  </div>
                  <span v-else class="muted">—</span>
                </td>
                <td><span class="st" :class="statusClass(t.status)">{{ t.status }}</span></td>
                <td class="desc" :title="t.testResultRemark">{{ t.testResultRemark || "—" }}</td>
                <td class="test-result" :title="t.testResult">{{ t.testResult || "—" }}</td>
                <td class="date" :class="{ late: (t.overdueDays ?? 0) > 0 }">
                  {{ fmt(t.uatPlan) }}<span v-if="(t.overdueDays ?? 0) > 0" class="late-badge">+{{ t.overdueDays }}d</span>
                </td>
                <td><span class="tag" :class="{ bug: t.type === 'BUG' }">{{ t.type }}</span></td>
                <td><span class="pri" :class="t.priority">{{ t.priority }}</span></td>
              </tr>
              <tr v-if="!rows.length"><td colspan="13" style="text-align: center; color: var(--dim); padding: 24px">
                {{ loading ? "加载中…" : "没有匹配的记录" }}</td></tr>
            </tbody>
          </table>
        </div>

        <div class="pager">
          <el-button size="small" :disabled="page <= 1" @click="page--; loadList()">上一页</el-button>
          <span class="mono">第 {{ page }} / {{ Math.max(1, Math.ceil(total / size)) }} 页 · 共 {{ total }} 条</span>
          <el-button size="small" :disabled="page >= Math.ceil(total / size)" @click="page++; loadList()">下一页</el-button>
          <el-select v-model="size" size="small" style="width: 96px; margin-left: auto" @change="page = 1; loadList()">
            <el-option :value="20" label="20 条" /><el-option :value="50" label="50 条" />
            <el-option :value="100" label="100 条" /><el-option :value="200" label="200 条" />
          </el-select>
        </div>
      </main>
    </div>

    <!-- 详情 / 编辑 -->
    <div v-if="detail" class="drawer">
      <div class="d-head">
        <div class="k">记录 {{ detail.id }} · {{ detail.company }} / {{ detail.module || "—" }}
          <span v-if="(detail.overdueDays ?? 0) > 0" style="color: var(--amber)">· 逾期 {{ detail.overdueDays }} 天</span>
        </div>
        <h3>{{ detail.feature }}</h3>
        <button class="d-close" @click="detail = null">✕</button>
      </div>
      <div class="d-body">
        <div class="dsec">可改字段（直接写回 WPS）</div>
        <div class="field"><span class="fk">状态</span>
          <el-select v-model="form.status" size="small"><el-option v-for="s in meta.statuses" :key="s" :value="s" :label="s" /></el-select>
        </div>
        <div class="field"><span class="fk">优先级</span>
          <el-select v-model="form.priority" size="small"><el-option v-for="p in meta.priorities" :key="p" :value="p" :label="p" /></el-select>
        </div>
        <div class="field"><span class="fk">类型</span>
          <el-select v-model="form.type" size="small"><el-option v-for="t in meta.types" :key="t" :value="t" :label="t" /></el-select>
        </div>
        <div class="field"><span class="fk">模块</span>
          <el-select v-model="form.module" size="small"><el-option v-for="m in meta.modules" :key="m" :value="m" :label="m" /></el-select>
        </div>
        <div class="field"><span class="fk">功能</span><el-input v-model="form.feature" size="small" /></div>
        <div class="field"><span class="fk">描述</span><el-input v-model="form.description" type="textarea" :rows="3" /></div>
        <div class="field"><span class="fk">计划UAT</span><el-input v-model="form.uatPlan" size="small" placeholder="YYYY-MM-DD" /></div>
        <div class="actions">
          <el-button type="primary" size="small" :loading="saving" @click="saveTask">保存（先看 diff）</el-button>
          <el-button size="small" @click="suspendTask">挂起</el-button>
        </div>

        <div class="dsec">WPS 原样字段（只读）</div>
        <div class="lock">
          <div class="field"><span class="fk">平台</span><span class="fv">{{ detail.platform || "—" }}</span></div>
          <div class="field"><span class="fk">发版类型</span><span class="fv">{{ detail.releaseKind || "—" }}</span></div>
          <div class="field"><span class="fk">正式发版</span><span class="fv mono">{{ detail.releaseActual || "—" }}</span></div>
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
            v-for="(a, i) in detail.attachments" :key="a.uploadId"
            class="att-big" :src="`/api/att/${a.uploadId}`"
            :preview-src-list="imgs(detail)" :initial-index="i" preview-teleported fit="cover">
            <template #error><div class="att-file">{{ a.name }}</div></template>
          </el-image>
        </div>
        <div v-else class="muted" style="font-size: 12px">无附件</div>
      </div>
    </div>

    <!-- 新建 -->
    <el-dialog v-model="createOpen" title="新建任务（直接写入 WPS）" width="560px">
      <div class="field"><span class="fk">公司</span>
        <el-select v-model="createForm.company" filterable allow-create size="small">
          <el-option v-for="c in meta.companies" :key="c" :value="c" :label="c" />
        </el-select>
      </div>
      <div class="field"><span class="fk">功能</span><el-input v-model="createForm.feature" size="small" /></div>
      <div class="field"><span class="fk">模块</span>
        <el-select v-model="createForm.module" filterable allow-create size="small">
          <el-option v-for="m in meta.modules" :key="m" :value="m" :label="m" />
        </el-select>
      </div>
      <div class="field"><span class="fk">类型</span>
        <el-select v-model="createForm.type" size="small">
          <el-option v-for="t in meta.types" :key="t" :value="t" :label="t" />
        </el-select>
      </div>
      <div class="field"><span class="fk">优先级</span>
        <el-select v-model="createForm.priority" size="small">
          <el-option v-for="p in meta.priorities" :key="p" :value="p" :label="p" />
        </el-select>
      </div>
      <div class="field"><span class="fk">计划UAT</span><el-input v-model="createForm.uatPlan" size="small" placeholder="2026-12-25" /></div>
      <div class="field"><span class="fk">描述</span><el-input v-model="createForm.description" type="textarea" :rows="3" /></div>
      <template #footer>
        <el-button size="small" @click="createOpen = false">取消</el-button>
        <el-button type="primary" size="small" @click="createTask">写入 WPS</el-button>
      </template>
    </el-dialog>

    <!-- 登录 -->
    <el-dialog
      v-model="loginOpen"
      title="登录 产研任务 BI"
      width="380px"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
      :show-close="false"
    >
      <div class="field"><span class="fk">账号</span><el-input v-model="loginForm.username" size="small" @keyup.enter="submitLogin" /></div>
      <div class="field"><span class="fk">密码</span><el-input v-model="loginForm.password" type="password" show-password size="small" @keyup.enter="submitLogin" /></div>
      <template #footer>
        <el-button type="primary" size="small" :loading="loginLoading" @click="submitLogin">登录</el-button>
      </template>
    </el-dialog>
  </div>
</template>
