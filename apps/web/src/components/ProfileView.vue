<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { ArrowLeft, Key, Link, User } from "@element-plus/icons-vue";

export interface ProfileUser {
  id: number;
  username: string;
  displayName: string;
  role: string;
  wpsOwnerName?: string | null;
  wpsAccount?: string | null;
  defaultOwnerRole?: "PRODUCT" | "BACKEND" | "FRONTEND" | "TEST" | null;
  companyNames?: string[];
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
  wpsAccount: "",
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

watch(
  () => props.user,
  (u) => {
    profileForm.displayName = u?.displayName ?? "";
    profileForm.wpsOwnerName = u?.wpsOwnerName ?? "";
    profileForm.wpsAccount = u?.wpsAccount ?? "";
    profileForm.defaultOwnerRole = u?.defaultOwnerRole ?? "";
  },
  { immediate: true },
);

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
        wpsAccount: profileForm.wpsAccount.trim() || null,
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

            <div class="profile-form-item">
              <label class="pf-label">WPS 登录账号</label>
              <el-input
                v-model="profileForm.wpsAccount"
                placeholder="选填：WPS 手机号 / 邮箱 / 账号标识"
                :disabled="isAnonymous"
              />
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
    </div>
  </div>
</template>
