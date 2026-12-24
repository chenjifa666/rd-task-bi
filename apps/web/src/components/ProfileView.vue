<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowLeft, Connection, CopyDocument, Key, Link, Plus, User } from "@element-plus/icons-vue";

export interface ProfileUser {
  id: number;
  username: string;
  displayName: string;
  role: string;
  wpsOwnerName?: string | null;
  wpsAccount?: string | null;
  defaultOwnerRole?: "PRODUCT" | "BACKEND" | "FRONTEND" | "TEST" | null;
  companyNames?: string[];
  canViewExtSheets?: boolean;
}

interface ApiKeyItem {
  id: number;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

const props = defineProps<{
  user: ProfileUser | null;
  people: Array<{ name: string; total: number; wpsUserId?: string | null }>;
}>();

const emit = defineEmits<{
  (e: "back"): void;
  (e: "updated", user: ProfileUser): void;
  (e: "goLogin"): void;
}>();

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "管理员",
  PM: "管理员",
  DEV: "普通成员",
  VIEWER: "普通成员",
};

const isAnonymous = computed(() => !props.user || props.user.id === 0);
const roleLabel = computed(() => ROLE_LABELS[props.user?.role ?? ""] ?? props.user?.role ?? "—");

const profileForm = reactive({
  displayName: "",
  wpsOwnerName: "",
  defaultOwnerRole: "" as "" | "PRODUCT" | "BACKEND" | "FRONTEND" | "TEST",
});
const savingProfile = ref(false);

const matchedWpsUserId = computed(() => {
  if (!profileForm.wpsOwnerName) return "";
  return props.people.find((p) => p.name === profileForm.wpsOwnerName)?.wpsUserId || "";
});

const pwdForm = reactive({
  oldPassword: "",
  newPassword: "",
  confirmPassword: "",
});
const savingPwd = ref(false);

const apiKeys = ref<ApiKeyItem[]>([]);
const loadingKeys = ref(false);
const creatingKey = ref(false);
const newKeyName = ref("");
const plainKeyOnce = ref("");

const mcpEndpointUrl = computed(() => `${window.location.origin}/mcp`);
const mcpConfigSnippet = computed(() => {
  const key = plainKeyOnce.value || "<你的_MCP_API_Key>";
  return JSON.stringify(
    {
      mcpServers: {
        "rd-task-bi": {
          url: mcpEndpointUrl.value,
          headers: {
            Authorization: `Bearer ${key}`,
          },
        },
      },
    },
    null,
    2,
  );
});

watch(
  () => props.user,
  (u) => {
    profileForm.displayName = u?.displayName ?? "";
    profileForm.wpsOwnerName = u?.wpsOwnerName ?? "";
    profileForm.defaultOwnerRole = u?.defaultOwnerRole ?? "";
    if (u && u.id > 0) loadApiKeys();
  },
  { immediate: true },
);

onMounted(() => {
  if (!isAnonymous.value) loadApiKeys();
});

async function loadApiKeys() {
  if (isAnonymous.value) return;
  loadingKeys.value = true;
  try {
    const res = await fetch("/api/auth/api-keys", { credentials: "include" });
    const data = await res.json().catch(() => ({}));
    if (res.ok) apiKeys.value = data.items ?? [];
  } finally {
    loadingKeys.value = false;
  }
}

async function createApiKey() {
  if (isAnonymous.value) {
    ElMessage.warning("请先登录具体账号");
    return;
  }
  const name = newKeyName.value.trim() || "AI 助手客户端";
  creatingKey.value = true;
  try {
    const res = await fetch("/api/auth/api-keys", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    plainKeyOnce.value = data.plainKey ?? "";
    newKeyName.value = "";
    ElMessage.success("MCP Key 已生成，请立即复制保存（仅本次展示完整明文）");
    await loadApiKeys();
  } catch (e: any) {
    ElMessage.error(e?.message ?? "创建失败");
  } finally {
    creatingKey.value = false;
  }
}

async function revokeApiKey(k: ApiKeyItem) {
  try {
    await ElMessageBox.confirm(
      `确定吊销凭证「${k.name}（${k.keyPrefix}...）」？吊销后对应 AI 客户端将无法继续创建或修改任务。`,
      "确认吊销",
      { type: "warning", confirmButtonText: "确认吊销", cancelButtonText: "取消" },
    );
  } catch {
    return;
  }
  try {
    const res = await fetch(`/api/auth/api-keys/${k.id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    ElMessage.success("已吊销该 MCP Key");
    await loadApiKeys();
  } catch (e: any) {
    ElMessage.error(e?.message ?? "吊销失败");
  }
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success(`已复制${label}`);
  } catch {
    ElMessage.warning("浏览器禁止自动写入剪贴板，请手动选中复制");
  }
}

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  return iso.slice(0, 16).replace("T", " ");
}

async function saveProfile() {
  if (isAnonymous.value) {
    ElMessage.warning("请先登录具体账号");
    return;
  }
  if (!profileForm.displayName.trim()) {
    ElMessage.warning("显示名称不能为空");
    return;
  }
  savingProfile.value = true;
  try {
    const res = await fetch("/api/auth/profile", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: profileForm.displayName.trim(),
        wpsOwnerName: profileForm.wpsOwnerName.trim() || null,
        defaultOwnerRole: profileForm.defaultOwnerRole || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    emit("updated", data.user);
    ElMessage.success("个人资料与 WPS 绑定已保存");
  } catch (e: any) {
    ElMessage.error(e?.message ?? "保存失败");
  } finally {
    savingProfile.value = false;
  }
}

async function savePassword() {
  if (isAnonymous.value) {
    ElMessage.warning("请先登录具体账号");
    return;
  }
  if (!pwdForm.oldPassword) {
    ElMessage.warning("请输入当前密码");
    return;
  }
  if (pwdForm.newPassword.length < 6) {
    ElMessage.warning("新密码长度不能少于 6 位");
    return;
  }
  if (pwdForm.newPassword !== pwdForm.confirmPassword) {
    ElMessage.warning("两次输入的新密码不一致");
    return;
  }
  savingPwd.value = true;
  try {
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oldPassword: pwdForm.oldPassword,
        newPassword: pwdForm.newPassword,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    pwdForm.oldPassword = "";
    pwdForm.newPassword = "";
    pwdForm.confirmPassword = "";
    ElMessage.success("登录密码已更新");
  } catch (e: any) {
    ElMessage.error(e?.message ?? "修改密码失败");
  } finally {
    savingPwd.value = false;
  }
}
</script>

<template>
  <div class="profile-wrap">
    <div class="profile-inner">
      <div class="profile-topbar">
        <el-button :icon="ArrowLeft" @click="emit('back')">返回任务工作台</el-button>
        <div class="profile-heading">
          <h1 class="profile-title">个人信息</h1>
          <span class="profile-sub">管理个人显示名称、WPS 账号/处理人绑定与登录密码</span>
        </div>
      </div>

      <div v-if="isAnonymous" class="profile-notice">
        <span>当前处于本地免密模式或未登录具体账号，暂不能保存个人资料和修改密码。</span>
        <el-button type="primary" size="small" @click="emit('goLogin')">去登录账号</el-button>
      </div>

      <div class="profile-grid">
        <!-- 卡片 1：个人资料与 WPS 绑定 -->
        <section class="profile-card">
          <div class="profile-card-head">
            <el-icon><Link /></el-icon>
            <span>账号资料与 WPS 绑定</span>
          </div>

          <div class="profile-card-body">
            <div class="profile-row">
              <span class="pk">登录账号</span>
              <span class="pv mono">{{ user?.username || "—" }}</span>
            </div>
            <div class="profile-row">
              <span class="pk">账号角色</span>
              <span class="pv">
                <span class="role-badge">{{ roleLabel }}</span>
              </span>
            </div>

            <div class="profile-divider" />

            <div class="profile-form-item">
              <label class="pf-label">
                <el-icon><User /></el-icon>
                <span>显示名称</span>
              </label>
              <el-input
                v-model="profileForm.displayName"
                placeholder="请输入姓名或昵称"
                :disabled="isAnonymous"
              />
            </div>

            <div class="profile-form-item">
              <label class="pf-label">绑定 WPS 处理人</label>
              <el-select
                v-model="profileForm.wpsOwnerName"
                filterable
                clearable
                allow-create
                placeholder="选择你在 WPS 表格中的处理人姓名"
                style="width: 100%"
                :disabled="isAnonymous"
              >
                <el-option
                  v-for="p in people"
                  :key="p.name"
                  :label="`${p.name}（${p.total} 条任务）`"
                  :value="p.name"
                />
              </el-select>
              <p class="pf-hint">
                绑定后，每次登录将自动选中该处理人，并在新建任务时自动归属到你的 WPS 个人视图。
                <span v-if="matchedWpsUserId" class="wps-id-ok">
                  （已匹配 WPS ID: {{ matchedWpsUserId }}）
                </span>
                <span v-else-if="profileForm.wpsOwnerName" class="wps-id-wait">
                  （暂未采集到 WPS ID，点击顶栏「同步 WPS」一次即可自动匹配）
                </span>
              </p>
            </div>

            <div class="profile-form-item">
              <label class="pf-label">新建任务默认岗位</label>
              <el-select
                v-model="profileForm.defaultOwnerRole"
                clearable
                placeholder="不指定时按历史任务最多的岗位自动填充"
                style="width: 100%"
                :disabled="isAnonymous"
              >
                <el-option value="PRODUCT" label="产品负责人" />
                <el-option value="BACKEND" label="后端负责人" />
                <el-option value="FRONTEND" label="前端负责人" />
                <el-option value="TEST" label="测试人员" />
              </el-select>
            </div>

            <div class="profile-row">
              <span class="pk">WPS 识别状态</span>
              <span class="pv">
                <span v-if="matchedWpsUserId" class="wps-id-ok mono">
                  已匹配 WPS ID: {{ matchedWpsUserId }}
                </span>
                <span v-else-if="profileForm.wpsOwnerName" class="wps-id-wait">
                  已绑定「{{ profileForm.wpsOwnerName }}」，待点击「同步 WPS」采集 ID
                </span>
                <span v-else class="dim">未绑定 WPS 处理人（由服务器公共通道写表）</span>
              </span>
            </div>

            <div class="profile-actions">
              <el-button
                type="primary"
                :loading="savingProfile"
                :disabled="isAnonymous"
                @click="saveProfile"
              >
                保存个人资料
              </el-button>
            </div>
          </div>
        </section>

        <!-- 卡片 2：修改登录密码 -->
        <section class="profile-card">
          <div class="profile-card-head">
            <el-icon><Key /></el-icon>
            <span>修改登录密码</span>
          </div>

          <div class="profile-card-body">
            <div class="profile-form-item">
              <label class="pf-label">当前密码</label>
              <el-input
                v-model="pwdForm.oldPassword"
                type="password"
                show-password
                placeholder="请输入当前正在使用的密码"
                autocomplete="current-password"
                :disabled="isAnonymous"
              />
            </div>

            <div class="profile-form-item">
              <label class="pf-label">新密码</label>
              <el-input
                v-model="pwdForm.newPassword"
                type="password"
                show-password
                placeholder="至少 6 位字符"
                autocomplete="new-password"
                :disabled="isAnonymous"
              />
            </div>

            <div class="profile-form-item">
              <label class="pf-label">确认新密码</label>
              <el-input
                v-model="pwdForm.confirmPassword"
                type="password"
                show-password
                placeholder="请再次输入新密码"
                autocomplete="new-password"
                :disabled="isAnonymous"
                @keyup.enter="savePassword"
              />
            </div>

            <div class="profile-actions">
              <el-button
                type="primary"
                :loading="savingPwd"
                :disabled="isAnonymous"
                @click="savePassword"
              >
                更新密码
              </el-button>
            </div>
          </div>
        </section>
      </div>

      <!-- 卡片 3：我的 MCP 接入凭证 -->
      <section class="profile-card">
        <div class="profile-card-head">
          <el-icon><Connection /></el-icon>
          <span>我的 MCP 接入凭证（AI 助手创建个人 WPS 任务）</span>
        </div>

        <div class="profile-card-body">
          <p class="pf-hint">
            为本地 AI 编辑器（Cursor / Claude Code / Antigravity）生成专属 API Key。AI 调用
            <code>{{ mcpEndpointUrl }}</code> 创建或修改任务时，将自动使用你上方绑定的 WPS 处理人与默认岗位归属到你本人名下。
          </p>

          <div class="mcp-create-bar">
            <el-input
              v-model="newKeyName"
              placeholder="凭证备注，例如：Cursor 公司电脑"
              style="max-width: 280px"
              :disabled="isAnonymous"
              @keyup.enter="createApiKey"
            />
            <el-button
              type="primary"
              :icon="Plus"
              :loading="creatingKey"
              :disabled="isAnonymous"
              @click="createApiKey"
            >
              生成我的 MCP Key
            </el-button>
          </div>

          <div v-if="plainKeyOnce" class="mcp-secret-box">
            <div class="mcp-secret-head">
              <strong>新凭证已生成（仅本次显示完整明文，请立即复制保存）</strong>
              <div class="row-ops">
                <el-button
                  size="small"
                  type="primary"
                  :icon="CopyDocument"
                  @click="copyText(plainKeyOnce, ' API Key')"
                >
                  复制 Key
                </el-button>
                <el-button
                  size="small"
                  :icon="CopyDocument"
                  @click="copyText(mcpConfigSnippet, ' MCP 配置 JSON')"
                >
                  复制 MCP 配置
                </el-button>
              </div>
            </div>
            <div class="mcp-secret-val mono">{{ plainKeyOnce }}</div>
            <pre class="mcp-snippet mono">{{ mcpConfigSnippet }}</pre>
          </div>

          <div class="tbl-wrap">
            <table class="users-tbl">
              <thead>
                <tr>
                  <th>备注名称</th>
                  <th style="width: 170px">Key 前缀</th>
                  <th style="width: 150px">最近使用</th>
                  <th style="width: 150px">创建时间</th>
                  <th style="width: 80px">状态</th>
                  <th style="width: 90px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="k in apiKeys" :key="k.id">
                  <td class="f-name">{{ k.name }}</td>
                  <td class="mono">{{ k.keyPrefix }}...</td>
                  <td class="mono dim">{{ fmtDateTime(k.lastUsedAt) }}</td>
                  <td class="mono dim">{{ fmtDateTime(k.createdAt) }}</td>
                  <td>
                    <span class="st" :class="k.revokedAt ? 'st-susp' : 'st-prod'">
                      {{ k.revokedAt ? "已吊销" : "有效" }}
                    </span>
                  </td>
                  <td>
                    <el-button
                      v-if="!k.revokedAt"
                      link
                      type="danger"
                      size="small"
                      @click="revokeApiKey(k)"
                    >
                      吊销
                    </el-button>
                    <span v-else class="dim">—</span>
                  </td>
                </tr>
                <tr v-if="!apiKeys.length">
                  <td colspan="6" style="text-align: center; padding: 24px; color: var(--dim)">
                    {{ loadingKeys ? "加载中..." : "尚未生成 MCP Key，点击上方按钮即可生成" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
