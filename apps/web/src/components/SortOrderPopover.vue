<script setup lang="ts">
import { ref, watch } from "vue";
import { CaretBottom } from "@element-plus/icons-vue";

export interface SortOptionItem {
  value: string;
  count?: number;
}

const props = defineProps<{
  colKey: string;
  label: string;
  visible: boolean;
  active: boolean;
  priority?: number;
  options: SortOptionItem[];
  savedOrder?: string[];
}>();

const emit = defineEmits<{
  "update:visible": [val: boolean];
  confirm: [ordered: string[]];
  reset: [];
}>();

const draft = ref<SortOptionItem[]>([]);
const draggingIdx = ref<number | null>(null);
const overIdx = ref<number | null>(null);
const overPos = ref<"before" | "after">("before");

function buildDraft(): SortOptionItem[] {
  const byValue = new Map(props.options.map((opt) => [opt.value, opt]));
  const result: SortOptionItem[] = [];
  const used = new Set<string>();
  for (const val of props.savedOrder ?? []) {
    const item = byValue.get(val);
    if (item && !used.has(val)) {
      result.push({ ...item });
      used.add(val);
    }
  }
  for (const opt of props.options) {
    if (!used.has(opt.value)) {
      result.push({ ...opt });
      used.add(opt.value);
    }
  }
  return result;
}

function resetDrag() {
  draggingIdx.value = null;
  overIdx.value = null;
  overPos.value = "before";
}

watch(
  () => [props.visible, props.options] as const,
  ([vis]) => {
    if (vis) {
      draft.value = buildDraft();
      resetDrag();
    }
  },
  { immediate: true },
);

function onDragStart(e: DragEvent, idx: number) {
  draggingIdx.value = idx;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(idx));
  }
}

function onDragOver(e: DragEvent, idx: number) {
  if (draggingIdx.value === null) return;
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  overIdx.value = idx;
  overPos.value = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function onDrop(idx: number) {
  const from = draggingIdx.value;
  if (from === null) {
    resetDrag();
    return;
  }
  let to = idx + (overPos.value === "after" ? 1 : 0);
  const next = [...draft.value];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) {
    if (from < to) to -= 1;
    next.splice(to, 0, moved);
    draft.value = next;
  }
  resetDrag();
}

function reverseDraft() {
  draft.value = [...draft.value].reverse();
}

function onReset() {
  draft.value = [...props.options];
  emit("reset");
  emit("update:visible", false);
}

function onConfirm() {
  emit(
    "confirm",
    draft.value.map((x) => x.value),
  );
  emit("update:visible", false);
}
</script>

<template>
  <el-popover
    :visible="visible"
    trigger="click"
    placement="bottom-start"
    :width="256"
    :show-arrow="false"
    @update:visible="(v: boolean) => emit('update:visible', v)"
  >
    <template #reference>
      <span
        class="th-sort th-sort-pop"
        :class="{ active }"
        :title="`按「${label}」自定义拖拽排序`"
      >
        <span>{{ label }}</span>
        <span class="sort-drop-btn" :class="{ active, open: visible }">
          <span v-if="priority" class="sort-pri-num">{{ priority }}</span>
          <el-icon :size="11"><CaretBottom /></el-icon>
        </span>
      </span>
    </template>

    <div class="sort-pop-body" @click.stop>
      <div class="sort-pop-head">
        <span>拖拽调整「{{ label }}」顺序</span>
        <button
          v-if="draft.length > 1"
          type="button"
          class="sort-pop-rev"
          @click="reverseDraft"
        >
          倒序
        </button>
      </div>

      <div v-if="draft.length" class="sort-pop-list">
        <div
          v-for="(item, idx) in draft"
          :key="item.value"
          class="sort-pop-item"
          :class="{
            'is-dragging': draggingIdx === idx,
            'drop-before': overIdx === idx && overPos === 'before' && draggingIdx !== idx,
            'drop-after': overIdx === idx && overPos === 'after' && draggingIdx !== idx,
          }"
          draggable="true"
          @dragstart="onDragStart($event, idx)"
          @dragover.prevent="onDragOver($event, idx)"
          @drop.prevent="onDrop(idx)"
          @dragend="resetDrag"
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
          <span class="sort-rank">{{ idx + 1 }}</span>
          <div class="sort-item-tag">
            <slot name="option" :value="item.value">
              <span>{{ item.value }}</span>
            </slot>
          </div>
          <span v-if="item.count !== undefined" class="pop-cnt">{{ item.count }}</span>
        </div>
      </div>

      <div v-else class="sort-pop-empty">暂无可排序选项</div>

      <div class="col-pop-foot">
        <el-button size="small" text @click="onReset">重置</el-button>
        <el-button size="small" type="primary" :disabled="!draft.length" @click="onConfirm">
          确认
        </el-button>
      </div>
    </div>
  </el-popover>
</template>
