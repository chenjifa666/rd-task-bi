<script setup lang="ts">
import { reactive } from "vue";
import { Lock, User } from "@element-plus/icons-vue";

defineProps<{
  loading?: boolean;
  error?: string;
  allowBack?: boolean;
}>();

const emit = defineEmits<{
  (e: "submit", payload: { username: string; password: string }): void;
  (e: "back"): void;
}>();

const form = reactive({
  username: "",
  password: "",
});

function onSubmit() {
  emit("submit", {
    username: form.username.trim(),
    password: form.password,
  });
}
</script>

<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-head">
        <div class="login-mark">IMP</div>
        <div class="login-brand-text">
          <h1 class="login-title">产研任务 BI</h1>
          <p class="login-sub">团队产研台账与 WPS 多维表格协同工作台</p>
        </div>
      </div>

      <div class="login-body">
        <div v-if="error" class="login-error">{{ error }}</div>

        <div class="login-field">
          <label class="login-label" for="login-username">账号</label>
          <el-input
            id="login-username"
            v-model="form.username"
            size="large"
            placeholder="请输入登录账号"
            :prefix-icon="User"
            autocomplete="username"
            @keyup.enter="onSubmit"
          />
        </div>

        <div class="login-field">
          <label class="login-label" for="login-password">密码</label>
          <el-input
            id="login-password"
            v-model="form.password"
            type="password"
            size="large"
            show-password
            placeholder="请输入登录密码"
            :prefix-icon="Lock"
            autocomplete="current-password"
            @keyup.enter="onSubmit"
          />
        </div>

        <el-button
          type="primary"
          class="login-submit"
          :loading="loading"
          @click="onSubmit"
        >
          登录工作台
        </el-button>

        <el-button
          v-if="allowBack"
          class="login-back"
          @click="emit('back')"
        >
          返回工作台（本地免密模式）
        </el-button>
      </div>

      <div class="login-foot">
        <span>登录后将自动选中你的姓名，展示个人关联任务</span>
      </div>
    </div>
  </div>
</template>
