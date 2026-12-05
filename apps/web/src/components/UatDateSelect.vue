<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ArrowDown, Calendar, CircleClose, Search } from "@element-plus/icons-vue";

interface DateNode {
  key: string;
  label: string;
  count: number;
  search: string;
  date?: string;
  children?: DateNode[];
}

const props = withDefaults(defineProps<{
  modelValue: string[];
  counts: Record<string, number>;
  width?: number;
}>(), {
  width: 258,
});

const emit = defineEmits<{
  "update:modelValue": [value: string[]];
  change: [value: string[]];
}>();

const visible = ref(false);
const keyword = ref("");
const treeRef = ref<any>(null);
const draft = ref<string[]>([]);

const selected = computed(() => [...new Set(props.modelValue.filter(Boolean))].sort());

const treeData = computed<DateNode[]>(() => {
  const years = new Map<string, Map<string, DateNode[]>>();
  const dates = [...new Set([...Object.keys(props.counts), ...selected.value])]
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  for (const date of dates) {
    const [year, month, day] = date.split("-");
    if (!years.has(year)) years.set(year, new Map());
    const months = years.get(year)!;
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push({
      key: `d:${date}`,
      label: `${Number(day)}日`,
      count: props.counts[date] ?? 0,
      date,
      search: `${year}年${Number(month)}月${Number(day)}日 ${date} ${month}月${day}日 ${year}-${month}`,
    });
  }

  return [...years.entries()].map(([year, months]) => {
    const monthNodes: DateNode[] = [...months.entries()].map(([month, days]) => ({
      key: `m:${year}-${month}`,
      label: `${Number(month)}月`,
      count: days.reduce((sum, day) => sum + day.count, 0),
      search: `${year}年${Number(month)}月 ${year}-${month} ${month}月`,
      children: days,
    }));
    return {
      key: `y:${year}`,
      label: `${year}年`,
      count: monthNodes.reduce((sum, month) => sum + month.count, 0),
      search: `${year}年 ${year}`,
      children: monthNodes,
    };
  });
});

const triggerText = computed(() => {
  if (!selected.value.length) return "计划UAT";
  if (selected.value.length === 1) return selected.value[0];
  return `已选 ${selected.value.length} 个日期`;
});

const triggerTitle = computed(() =>
  selected.value.length ? selected.value.join("、") : "按计划UAT日期筛选",
);

watch(visible, async (value) => {
  if (!value) return;
  draft.value = [...selected.value];
  keyword.value = "";
  await nextTick();
  treeRef.value?.filter("");
  treeRef.value?.setCheckedKeys(draft.value.map((date) => `d:${date}`));
  draft.value = checkedDates();
  setTimeout(scrollToFirstSelected, 250);
}, { flush: "post" });

watch(keyword, (value) => {
  treeRef.value?.filter(value.trim());
});

function checkedDates() {
  return (treeRef.value?.getCheckedKeys(true) ?? [])
    .map((key: string) => String(key).slice(2))
    .filter(Boolean);
}

function scrollToFirstSelected() {
  const firstDate = draft.value[0];
  if (!firstDate) return;
  const monthKey = `m:${firstDate.slice(0, 7)}`;
  const label = treeRef.value?.$el?.querySelector(`[data-node-key="${monthKey}"]`)
    ?? treeRef.value?.$el?.querySelector(`[data-node-key="d:${firstDate}"]`);
  const nodeEl = label?.closest(".el-tree-node__content");
  const wrap = treeRef.value?.$el?.closest(".uat-tree-wrap");
  if (!nodeEl || !wrap) return;
  const nodeRect = nodeEl.getBoundingClientRect();
  const wrapRect = wrap.getBoundingClientRect();
  wrap.scrollTop += nodeRect.top - wrapRect.top - 8;
}

function onCheck() {
  draft.value = checkedDates();
}

function filterNode(value: string, data: DateNode) {
  if (!value) return true;
  return data.search.toLowerCase().includes(value.toLowerCase());
}

function clearDraft() {
  treeRef.value?.setCheckedKeys([]);
  draft.value = [];
}

function cancel() {
  draft.value = [...selected.value];
  visible.value = false;
}

function confirm() {
  const value = [...new Set(draft.value)].sort();
  emit("update:modelValue", value);
  emit("change", value);
  visible.value = false;
}

function clearFromTrigger() {
  clearDraft();
  emit("update:modelValue", []);
  emit("change", []);
}
</script>

<template>
  <el-popover
    v-model:visible="visible"
    trigger="click"
    placement="bottom-start"
    :width="352"
    :show-arrow="false"
    :popper-style="{ padding: 0, borderRadius: '8px' }"
  >
    <template #reference>
      <div
        class="uat-trigger"
        :class="{ active: selected.length }"
        :style="{ width: `${width}px` }"
        :title="triggerTitle"
      >
        <el-icon class="uat-trigger-icon"><Calendar /></el-icon>
        <span class="uat-trigger-text">{{ triggerText }}</span>
        <span v-if="selected.length" class="uat-trigger-count">{{ selected.length }}</span>
        <el-icon
          v-if="selected.length"
          class="uat-trigger-clear"
          title="清空日期筛选"
          @click.stop="clearFromTrigger"
        >
          <CircleClose />
        </el-icon>
        <el-icon v-else class="uat-trigger-arrow"><ArrowDown /></el-icon>
      </div>
    </template>

    <div class="uat-panel">
      <div class="uat-search">
        <el-input v-model="keyword" size="small" clearable placeholder="搜索">
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
      </div>

      <div class="uat-tree-wrap">
        <el-tree
          v-if="treeData.length"
          ref="treeRef"
          class="uat-tree"
          :data="treeData"
          node-key="key"
          show-checkbox
          default-expand-all
          :expand-on-click-node="false"
          check-on-click-node
          :indent="16"
          :filter-node-method="filterNode"
          @check="onCheck"
        >
          <template #default="{ data }">
            <span class="uat-node-label" :data-node-key="data.key">
              <span>{{ data.label }}</span>
              <span class="uat-node-count">({{ data.count }})</span>
            </span>
          </template>
        </el-tree>
        <div v-else class="uat-empty">暂无可选日期</div>
      </div>

      <div class="uat-footer">
        <el-button text size="small" :disabled="!draft.length" @click="clearDraft">清空</el-button>
        <span class="uat-foot-count">已选 {{ draft.length }}</span>
        <el-button size="small" @click="cancel">取消</el-button>
        <el-button size="small" type="primary" @click="confirm">确定</el-button>
      </div>
    </div>
  </el-popover>
</template>

<style scoped>
.uat-trigger {
  height: 32px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  font-size: 13px;
  cursor: pointer;
  user-select: none;
  transition: border-color .15s, box-shadow .15s;
}

.uat-trigger:hover,
.uat-trigger.active {
  border-color: var(--el-color-primary);
}

.uat-trigger.active {
  box-shadow: 0 0 0 1px rgb(64 158 255 / 12%);
}

.uat-trigger-icon {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.uat-trigger-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.uat-trigger-count {
  flex: none;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-family: var(--mono);
  font-size: 10px;
  line-height: 16px;
  text-align: center;
}

.uat-trigger-clear,
.uat-trigger-arrow {
  flex: none;
  margin-left: auto;
  color: var(--el-text-color-placeholder);
  font-size: 13px;
}

.uat-trigger-clear:hover {
  color: var(--el-text-color-secondary);
}

.uat-panel {
  display: flex;
  flex-direction: column;
  max-height: 430px;
}

.uat-search {
  padding: 8px;
  border-bottom: 1px solid var(--line-soft);
}

.uat-tree-wrap {
  min-height: 180px;
  padding: 4px 6px;
  overflow: auto;
}

.uat-tree {
  --el-tree-node-hover-bg-color: var(--surface-2);
  background: transparent;
}

.uat-tree :deep(.el-tree-node__content) {
  height: 30px;
  border-radius: 4px;
}

.uat-tree :deep(.el-checkbox) {
  margin-right: 2px;
}

.uat-node-label {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12.5px;
  color: var(--ink-2);
}

.uat-node-count {
  color: var(--dim);
  font-family: var(--mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.uat-empty {
  display: grid;
  place-items: center;
  height: 180px;
  color: var(--dim);
  font-size: 12px;
}

.uat-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-top: 1px solid var(--line-soft);
}

.uat-foot-count {
  flex: 1;
  color: var(--dim);
  font-family: var(--mono);
  font-size: 10.5px;
}

.uat-footer :deep(.el-button--primary) {
  --el-button-bg-color: var(--ink);
  --el-button-border-color: var(--ink);
  --el-button-hover-bg-color: var(--ink-2);
  --el-button-hover-border-color: var(--ink-2);
  --el-button-active-bg-color: var(--ink);
  --el-button-active-border-color: var(--ink);
}
</style>
