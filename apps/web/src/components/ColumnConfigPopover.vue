<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Check, Close, Plus, Search, Setting } from "@element-plus/icons-vue";

export interface TableColConfigItem {
  key: string;
  label: string;
  visible: boolean;
}

export interface TableColGroupDef {
  key: string;
  label: string;
  keys: string[];
}

const props = defineProps<{
  visible: boolean;
  columns: TableColConfigItem[];
  groups?: TableColGroupDef[];
  defaultOrder?: string[];
  isCustomized: boolean;
}>();

const emit = defineEmits<{
  "update:visible": [val: boolean];
  confirm: [columns: TableColConfigItem[]];
  reset: [];
}>();

const draft = ref<TableColConfigItem[]>([]);
const keyword = ref("");
const onlyChecked = ref(false);
const draggingKey = ref<string | null>(null);
const overKey = ref<string | null>(null);
const overPos = ref<"before" | "after">("before");

const checkedCount = computed(() => draft.value.filter((c) => c.visible).length);
const visibleCount = computed(() => props.columns.filter((c) => c.visible).length);

const keyToGroupLabel = computed(() => {
  const map = new Map<string, string>();
  for (const g of props.groups ?? []) {
    for (const k of g.keys) {
      map.set(k, g.label);
    }
  }
  return map;
});

const canonicalRank = computed(() => {
  const map = new Map<string, number>();
  (props.defaultOrder ?? []).forEach((k, idx) => map.set(k, idx));
  return map;
});

function partitionCheckedFirst(list: TableColConfigItem[]): TableColConfigItem[] {
  const checked = list.filter((c) => c.visible);
  const unchecked = list.filter((c) => !c.visible);
  if (canonicalRank.value.size > 0) {
    unchecked.sort(
      (a, b) => (canonicalRank.value.get(a.key) ?? 9999) - (canonicalRank.value.get(b.key) ?? 9999),
    );
  }
  return [...checked, ...unchecked];
}

const displayRows = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  const ordered = partitionCheckedFirst(draft.value);
  const matched: Array<{
    item: TableColConfigItem;
    checkedSeq: number | null;
    groupLabel: string;
    isFirstUnchecked: boolean;
  }> = [];

  let checkedSeqCounter = 0;
  let hasAnyCheckedInDisplay = false;
  let firstUncheckedMarked = false;
  let uncheckedDisplayCount = 0;

  for (const item of ordered) {
    const seq = item.visible ? ++checkedSeqCounter : null;
    if (onlyChecked.value && !item.visible) continue;
    const groupLabel = keyToGroupLabel.value.get(item.key) || "核心";
    if (
      kw &&
      !item.label.toLowerCase().includes(kw) &&
      !groupLabel.toLowerCase().includes(kw)
    ) {
      continue;
    }
    if (item.visible) {
      hasAnyCheckedInDisplay = true;
    } else {
      uncheckedDisplayCount += 1;
    }
    const isFirstUnchecked = !item.visible && hasAnyCheckedInDisplay && !firstUncheckedMarked;
    if (isFirstUnchecked) firstUncheckedMarked = true;
    matched.push({
      item,
      checkedSeq: seq,
      groupLabel,
      isFirstUnchecked,
    });
  }
  return { items: matched, uncheckedDisplayCount };
});

function resetDrag() {
  draggingKey.value = null;
  overKey.value = null;
  overPos.value = "before";
}

watch(
  () => [props.visible, props.columns] as const,
  ([vis]) => {
    if (vis) {
      draft.value = partitionCheckedFirst(props.columns.map((c) => ({ ...c })));
      keyword.value = "";
      onlyChecked.value = false;
      resetDrag();
    }
  },
  { immediate: true },
);

function groupCheckedCount(g: TableColGroupDef): number {
  const keySet = new Set(g.keys);
  return draft.value.filter((c) => keySet.has(c.key) && c.visible).length;
}

function isGroupAllChecked(g: TableColGroupDef): boolean {
  return g.keys.length > 0 && groupCheckedCount(g) === g.keys.length;
}

function isGroupPartialChecked(g: TableColGroupDef): boolean {
  const cnt = groupCheckedCount(g);
  return cnt > 0 && cnt < g.keys.length;
}

function toggleGroup(g: TableColGroupDef) {
  const keySet = new Set(g.keys);
  const turnOn = !isGroupAllChecked(g);
  if (!turnOn) {
    const remainingOutside = draft.value.filter((c) => c.visible && !keySet.has(c.key)).length;
    if (remainingOutside < 1) return;
  }
  draft.value = partitionCheckedFirst(
    draft.value.map((c) => (keySet.has(c.key) ? { ...c, visible: turnOn } : c)),
  );
}

function onDragStart(e: DragEvent, item: TableColConfigItem) {
  if (!item.visible) {
    e.preventDefault();
    return;
  }
  draggingKey.value = item.key;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", item.key);
  }
}

function onDragOver(e: DragEvent, item: TableColConfigItem) {
  if (!draggingKey.value || !item.visible) return;
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  overKey.value = item.key;
  overPos.value = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function onDrop(targetItem: TableColConfigItem) {
  const fromKey = draggingKey.value;
  if (!fromKey || !targetItem.visible || fromKey === targetItem.key) {
    resetDrag();
    return;
  }
  const next = partitionCheckedFirst([...draft.value]);
  const fromIdx = next.findIndex((c) => c.key === fromKey);
  const targetIdx = next.findIndex((c) => c.key === targetItem.key);
  if (fromIdx === -1 || targetIdx === -1) {
    resetDrag();
    return;
  }
  let toIdx = targetIdx + (overPos.value === "after" ? 1 : 0);
  const [moved] = next.splice(fromIdx, 1);
  if (moved !== undefined) {
    if (fromIdx < toIdx) toIdx -= 1;
    next.splice(toIdx, 0, moved);
    draft.value = partitionCheckedFirst(next);
  }
  resetDrag();
}

function toggleVisible(key: string) {
  const target = draft.value.find((c) => c.key === key);
  if (!target) return;
  if (target.visible && checkedCount.value <= 1) return;
  draft.value = partitionCheckedFirst(
    draft.value.map((c) => (c.key === key ? { ...c, visible: !c.visible } : c)),
  );
}

function selectAll() {
  draft.value = partitionCheckedFirst(draft.value.map((c) => ({ ...c, visible: true })));
}

function onReset() {
  emit("reset");
  emit("update:visible", false);
}

function onConfirm() {
  if (checkedCount.value < 1) return;
  emit(
    "confirm",
    partitionCheckedFirst(draft.value).map((c) => ({ ...c })),
  );
  emit("update:visible", false);
}
</script>

<template>
  <el-popover
    :visible="visible"
    trigger="click"
    placement="bottom-end"
    :width="340"
    :show-arrow="false"
    @update:visible="(v: boolean) => emit('update:visible', v)"
  >
    <template #reference>
      <button
        type="button"
        class="filter-chip-btn col-cfg-btn"
        :class="{ active: visible || isCustomized }"
        title="配置显示列与表头顺序"
      >
        <el-icon :size="14"><Setting /></el-icon>
        <span>表头设置</span>
        <span class="col-cfg-cnt">{{ visibleCount }}/{{ columns.length }}</span>
      </button>
    </template>

    <div class="sort-pop-body" @click.stop>
      <div class="sort-pop-head">
        <span>已勾选列置顶展示 · 拖拽调序</span>
        <button
          type="button"
          class="sort-pop-rev"
          :disabled="checkedCount === draft.length"
          @click="selectAll"
        >
          全选 ({{ draft.length }})
        </button>
      </div>

      <div v-if="groups?.length" class="col-cfg-chips">
        <button
          v-for="g in groups"
          :key="g.key"
          type="button"
          class="col-cfg-chip"
          :class="{ on: isGroupAllChecked(g), partial: isGroupPartialChecked(g) }"
          :title="`切换「${g.label}」相关列（${groupCheckedCount(g)}/${g.keys.length}）`"
          @click="toggleGroup(g)"
        >
          <el-icon :size="11"><Check v-if="isGroupAllChecked(g)" /><Plus v-else /></el-icon>
          <span>{{ g.label }}</span>
        </button>
      </div>

      <div class="col-cfg-search">
        <el-icon :size="13" class="col-cfg-search-ico"><Search /></el-icon>
        <input
          v-model="keyword"
          type="text"
          class="col-cfg-search-input"
          placeholder="搜索列名或岗位…"
        />
        <button
          v-if="keyword"
          type="button"
          class="col-cfg-clear"
          aria-label="清空搜索"
          @click="keyword = ''"
        >
          <el-icon :size="12"><Close /></el-icon>
        </button>
        <button
          type="button"
          class="col-cfg-only"
          :class="{ on: onlyChecked }"
          @click="onlyChecked = !onlyChecked"
        >
          已选 {{ checkedCount }}
        </button>
      </div>

      <div class="sort-pop-list col-cfg-list">
        <template v-for="row in displayRows.items" :key="row.item.key">
          <div v-if="row.isFirstUnchecked" class="col-cfg-divider">
            未展示列（{{ displayRows.uncheckedDisplayCount }}）
          </div>
          <div
            class="sort-pop-item col-cfg-item"
            :class="{
              'is-dragging': draggingKey === row.item.key,
              'is-hidden-col': !row.item.visible,
              'drop-before':
                row.item.visible &&
                overKey === row.item.key &&
                overPos === 'before' &&
                draggingKey !== row.item.key,
              'drop-after':
                row.item.visible &&
                overKey === row.item.key &&
                overPos === 'after' &&
                draggingKey !== row.item.key,
            }"
            :draggable="row.item.visible"
            @dragstart="onDragStart($event, row.item)"
            @dragover.prevent="onDragOver($event, row.item)"
            @drop.prevent="onDrop(row.item)"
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
            <input
              type="checkbox"
              class="col-cfg-check"
              :checked="row.item.visible"
              :disabled="row.item.visible && checkedCount <= 1"
              @change="toggleVisible(row.item.key)"
              @click.stop
            />
            <span class="sort-rank">{{ row.checkedSeq ?? "—" }}</span>
            <span class="col-cfg-name" @click="toggleVisible(row.item.key)">{{ row.item.label }}</span>
            <span class="col-cfg-group-tag">{{ row.groupLabel }}</span>
          </div>
        </template>
        <div v-if="!displayRows.items.length" class="col-cfg-empty">暂无匹配的列名</div>
      </div>

      <div class="col-pop-foot">
        <el-button size="small" text @click="onReset">恢复默认</el-button>
        <el-button size="small" type="primary" :disabled="checkedCount < 1" @click="onConfirm">
          确认
        </el-button>
      </div>
    </div>
  </el-popover>
</template>
