<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowLeft, Key, Plus, Refresh } from "@element-plus/icons-vue";

interface PersonOption {
  name: string;
  total: number;
  wpsUserId?: string | null;
}

interface AdminUserRow {
  id: number;
  username: string;
  displayName: string;
  role: string;
  isAdmin: boolean;
  wpsOwnerName: string | null;
  wpsAccount: string | null;
  defaultOwnerRole: "PRODUCT" | "BACKEND" | "FRONTEND" | "TEST" | null;
  isActive: boolean;
  createdAt: string;
}

const props = defineProps<{
  currentUserId: number;
  people: PersonOption[];
}>();

const emit = defineEmits<{
  (e: "back"): void;
}>();

const ROLE_LABELS: Record<string, string> = {
  PRODUCT: "产品负责人",
  BACKEND: "后端负责人",
  FRONTEND: "前端负责人",
  TEST: "测试人员",
};

const loading = ref(false);
const users = ref<AdminUserRow[]>([]);

const editOpen = ref(false);
const editMode = ref<"create" | "edit">("create");
const editingId = ref<number | null>(null);
const savingUser = ref(false);
const userForm = reactive({
  username: "",
  displayName: "",
  password: "",
  isAdmin: false,
  isActive: true,
  wpsOwnerName: "",
  wpsAccount: "",
  defaultOwnerRole: "" as "" | "PRODUCT" | "BACKEND" | "FRONTEND" | "TEST",
});

const resetOpen = ref(false);
const resetTarget = ref<AdminUserRow | null>(null);
const resetPasswordVal = ref("");
const resetting = ref(false);

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

async function loadUsers() {
  loading.value = true;
  try {
    const res = await apiJson<{ items: AdminUserRow[] }>("/api/admin/users");
    users.value = res.items;
  } catch (e: any) {
    ElMessage.error(e?.message ?? "加载成员列表失败");
  } finally {
    loading.value = false;
  }
}

function wpsIdOf(name: string | null | undefined) {
  if (!name) return "";
  return props.people.find((p) => p.name === name)?.wpsUserId || "";
}

function openCreate() {
  editMode.value = "create";
  editingId.value = null;
  Object.assign(userForm, {
    username: "",
    displayName: "",
    password: "",
    isAdmin: false,
    isActive: true,
    wpsOwnerName: "",
    wpsAccount: "",
    defaultOwnerRole: "",
  });
  editOpen.value = true;
}

function openEdit(u: AdminUserRow) {
  editMode.value = "edit";
  editingId.value = u.id;
  Object.assign(userForm, {
    username: u.username,
    displayName: u.displayName,
    password: "",
    isAdmin: u.isAdmin,
    isActive: u.isActive,
    wpsOwnerName: u.wpsOwnerName ?? "",
    wpsAccount: u.wpsAccount ?? "",
    defaultOwnerRole: u.defaultOwnerRole ?? "",
  });
  editOpen.value = true;
}

async function saveUser() {
  if (!userForm.displayName.trim()) {
    ElMessage.warning("请填写姓名");
    return;
  }
  savingUser.value = true;
  try {
    const common = {
      displayName: userForm.displayName.trim(),
      isAdmin: userForm.isAdmin,
      wpsOwnerName: userForm.wpsOwnerName.trim() || null,
      wpsAccount: userForm.wpsAccount.trim() || null,
      defaultOwnerRole: userForm.defaultOwnerRole || null,
    };
    if (editMode.value === "create") {
      if (!userForm.username.trim()) {
        ElMessage.warning("请填写登录账号");
        savingUser.value = false;
        return;
      }
      if (userForm.password.length < 6) {
        ElMessage.warning("初始密码至少 6 位");
        savingUser.value = false;
        return;
      }
      await apiJson("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: userForm.username.trim(),
          password: userForm.password,
          ...common,
        }),
      });
      ElMessage.success("成员账号已创建");
    } else if (editingId.value) {
      await apiJson(`/api/admin/users/${editingId.value}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...common,
          isActive: userForm.isActive,
        }),
      });
      ElMessage.success("成员信息已更新");
    }
    editOpen.value = false;
    await loadUsers();
  } catch (e: any) {
    ElMessage.error(e?.message ?? "保存失败");
  } finally {
    savingUser.value = false;
  }
}

function openResetPassword(u: AdminUserRow) {
  resetTarget.value = u;
  resetPasswordVal.value = "";
  resetOpen.value = true;
}

async function submitResetPassword() {
  if (!resetTarget.value) return;
  if (resetPasswordVal.value.length < 6) {
    ElMessage.warning("新密码至少 6 位");
    return;
  }
  resetting.value = true;
  try {
    await apiJson(`/api/admin/users/${resetTarget.value.id}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword: resetPasswordVal.value }),
    });
    ElMessage.success(`已重置「${resetTarget.value.displayName}」的密码`);
    resetOpen.value = false;
  } catch (e: any) {
    ElMessage.error(e?.message ?? "重置失败");
  } finally {
    resetting.value = false;
  }
}

async function removeUser(u: AdminUserRow) {
  try {
    await ElMessageBox.confirm(
      `确定删除成员「${u.displayName}（${u.username}）」？删除后无法使用该账号登录，但历史操作记录会保留。`,
      "确认删除",
      { type: "warning", confirmButtonText: "删除", cancelButtonText: "取消" },
    );
  } catch {
    return;
  }
  try {
    await apiJson(`/api/admin/users/${u.id}`, { method: "DELETE" });
    ElMessage.success("已删除成员账号");
    await loadUsers();
  } catch (e: any) {
    ElMessage.error(e?.message ?? "删除失败");
  }
}

onMounted(loadUsers);
</script>

<template>
  <div class="profile-wrap">
    <div class="users-inner">
      <div class="profile-topbar">
        <el-button :icon="ArrowLeft" @click="emit('back')">返回任务工作台</el-button>
        <div class="profile-heading">
          <h1 class="profile-title">多用户管理</h1>
          <span class="profile-sub">管理员可增减成员账号并为其关联 WPS 姓名与默认负责岗位</span>
        </div>
        <div class="spacer" />
        <el-button :icon="Refresh" :loading="loading" @click="loadUsers">刷新</el-button>
        <el-button type="primary" :icon="Plus" @click="openCreate">新增成员</el-button>
      </div>

      <section class="tbl-card">
        <div class="tbl-wrap">
          <table class="users-tbl">
            <thead>
              <tr>
                <th style="width: 140px">登录账号</th>
                <th style="width: 120px">姓名</th>
                <th style="width: 100px">身份</th>
                <th>关联 WPS 处理人</th>
                <th style="width: 130px">默认岗位</th>
                <th style="width: 120px">WPS ID</th>
                <th style="width: 80px">状态</th>
                <th style="width: 190px">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="u in users" :key="u.id">
                <td class="mono">{{ u.username }}</td>
                <td class="f-name">{{ u.displayName }}</td>
                <td>
                  <span v-if="u.isAdmin" class="role-badge">管理员</span>
                  <span v-else class="member-badge">成员</span>
                </td>
                <td>{{ u.wpsOwnerName || "未绑定" }}</td>
                <td>{{ u.defaultOwnerRole ? ROLE_LABELS[u.defaultOwnerRole] : "自动匹配" }}</td>
                <td class="mono dim">{{ wpsIdOf(u.wpsOwnerName) || "—" }}</td>
                <td>
                  <span class="st" :class="u.isActive ? 'st-prod' : 'st-susp'">
                    {{ u.isActive ? "启用" : "停用" }}
                  </span>
                </td>
                <td>
                  <div class="row-ops">
                    <el-button link type="primary" size="small" @click="openEdit(u)">编辑</el-button>
                    <el-button link type="primary" size="small" :icon="Key" @click="openResetPassword(u)">
                      改密
                    </el-button>
                    <el-button
                      v-if="u.id !== currentUserId"
                      link
                      type="danger"
                      size="small"
                      @click="removeUser(u)"
                    >
                      删除
                    </el-button>
                  </div>
                </td>
              </tr>
              <tr v-if="!users.length">
                <td colspan="8" style="text-align: center; padding: 36px; color: var(--dim)">
                  {{ loading ? "加载中..." : "暂无成员数据" }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- 新增 / 编辑成员 -->
    <el-dialog
      v-model="editOpen"
      :title="editMode === 'create' ? '新增成员账号' : `编辑成员：${userForm.username}`"
      width="460px"
    >
      <div class="field">
        <span class="fk">登录账号</span>
        <el-input
          v-model="userForm.username"
          :disabled="editMode === 'edit'"
          placeholder="支持邮箱或字母、数字、. _ -"
        />
      </div>
      <div class="field">
        <span class="fk">姓名</span>
        <el-input v-model="userForm.displayName" placeholder="建议与 WPS 姓名一致" />
      </div>
      <div v-if="editMode === 'create'" class="field">
        <span class="fk">初始密码</span>
        <el-input v-model="userForm.password" type="password" show-password placeholder="至少 6 位" />
      </div>
      <div class="field">
        <span class="fk">关联 WPS</span>
        <el-select
          v-model="userForm.wpsOwnerName"
          filterable
          clearable
          allow-create
          placeholder="选择 WPS 处理人姓名"
          style="width: 100%"
        >
          <el-option
            v-for="p in people"
            :key="p.name"
            :label="`${p.name}${p.wpsUserId ? '' : '（待同步 ID）'}`"
            :value="p.name"
          />
        </el-select>
      </div>
      <div class="field">
        <span class="fk">默认岗位</span>
        <el-select
          v-model="userForm.defaultOwnerRole"
          clearable
          placeholder="新建任务时默认写入哪一列"
          style="width: 100%"
        >
          <el-option value="PRODUCT" label="产品负责人" />
          <el-option value="BACKEND" label="后端负责人" />
          <el-option value="FRONTEND" label="前端负责人" />
          <el-option value="TEST" label="测试人员" />
        </el-select>
      </div>
      <div class="field">
        <span class="fk">WPS 账号</span>
        <el-input v-model="userForm.wpsAccount" placeholder="选填：WPS 账号/邮箱/手机号" />
      </div>
      <div class="field">
        <span class="fk">管理员权限</span>
        <el-checkbox v-model="userForm.isAdmin">设为管理员（可增删管理其他账号）</el-checkbox>
      </div>
      <div v-if="editMode === 'edit'" class="field">
        <span class="fk">账号状态</span>
        <el-checkbox v-model="userForm.isActive">启用登录</el-checkbox>
      </div>
      <template #footer>
        <el-button @click="editOpen = false">取消</el-button>
        <el-button type="primary" :loading="savingUser" @click="saveUser">保存</el-button>
      </template>
    </el-dialog>

    <!-- 重置密码 -->
    <el-dialog
      v-model="resetOpen"
      :title="`重置密码：${resetTarget?.displayName ?? ''}`"
      width="380px"
    >
      <div class="field">
        <span class="fk">新密码</span>
        <el-input
          v-model="resetPasswordVal"
          type="password"
          show-password
          placeholder="至少 6 位字符"
          @keyup.enter="submitResetPassword"
        />
      </div>
      <template #footer>
        <el-button @click="resetOpen = false">取消</el-button>
        <el-button type="primary" :loading="resetting" @click="submitResetPassword">确认重置</el-button>
      </template>
    </el-dialog>
  </div>
</template>
