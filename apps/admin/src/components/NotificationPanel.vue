<template>
  <!-- 消息中心 · 铃铛面板（决策 #37 三态之二）
       三源=订单异动/审计回执/系统公告；未读=玫红圆点，已读=浅底；底部仅显示最近 30 天 -->
  <div class="np">
    <div class="np-head">
      <span class="np-title">消息中心</span>
      <button class="np-readall" :disabled="!hasUnread || busy" @click="markAll">
        全部已读
      </button>
    </div>

    <div class="np-tabs">
      <button
        v-for="t in TABS"
        :key="t.key"
        class="np-tab"
        :class="{ active: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}<span v-if="counts[t.key]" class="np-tab-n">{{ counts[t.key] }}</span>
      </button>
    </div>

    <div class="np-list">
      <p v-if="loading" class="np-tip">加载中…</p>
      <p v-else-if="err" class="np-tip err">{{ err }}</p>
      <p v-else-if="!list.length" class="np-tip">暂无消息</p>
      <button
        v-for="n in list"
        :key="n.id"
        class="np-item"
        :class="{ unread: !n.read }"
        @click="onItem(n)"
      >
        <span class="np-dot" />
        <span class="np-body">
          <span class="np-item-title">{{ n.title }}</span>
          <span class="np-item-desc">{{ n.desc }}</span>
        </span>
        <span class="np-at">{{ relTime(n.at) }}</span>
      </button>
    </div>

    <p class="np-foot">仅显示最近 30 天</p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { adminApi, relTime } from '../lib/api';

const props = defineProps({ site: { type: String, default: '' } });
const emit = defineEmits(['navigate']);

const TABS = [
  { key: 'all', label: '全部' },
  { key: 'order', label: '订单异动' },
  { key: 'audit', label: '审计回执' },
  { key: 'system', label: '系统公告' },
];

const tab = ref('all');
const loading = ref(false);
const busy = ref(false);
const err = ref('');
const items = ref([]);
const counts = ref({ all: 0, order: 0, audit: 0, system: 0 });
const hasUnread = computed(() => items.value.some((n) => !n.read));
const list = computed(() => (tab.value === 'all' ? items.value : items.value.filter((n) => n.source === tab.value)));

async function load(force) {
  loading.value = true;
  err.value = '';
  try {
    const q = props.site ? `?site=${encodeURIComponent(props.site)}` : '';
    const d = await adminApi(`/admin/account/notifications${q}${q ? '&' : ''}${force ? 'fresh=1' : ''}`);
    items.value = d.items ?? [];
    counts.value = d.counts ?? { all: 0, order: 0, audit: 0, system: 0 };
  } catch (e) {
    err.value = e.message || '消息加载失败';
  } finally {
    loading.value = false;
  }
}

async function markAll() {
  const ids = items.value.filter((n) => !n.read).map((n) => n.id);
  if (!ids.length) return;
  busy.value = true;
  try {
    await adminApi('/admin/account/notifications/read', { method: 'POST', body: JSON.stringify({ ids }) });
    await load();
  } catch (e) {
    err.value = e.message || '操作失败';
  } finally {
    busy.value = false;
  }
}

async function onItem(n) {
  if (!n.read) {
    // 乐观置已读，失败不回滚（消息中心非关键路径）
    n.read = true;
    adminApi('/admin/account/notifications/read', { method: 'POST', body: JSON.stringify({ ids: [n.id] }) }).catch(() => {});
  }
  if (n.nav_key === 'account') emit('navigate', 'account', { tab: 'audit' });
  else emit('navigate', n.nav_key);
}

onMounted(() => load());
defineExpose({ reload: load });
</script>

<style scoped>
.np {
  width: 340px;
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
  overflow: hidden;
}
.np-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 16px 10px; border-bottom: 1px solid var(--ql-border-default, #e2e8f0);
}
.np-title { font-size: 14px; font-weight: 700; color: var(--ql-text-primary, #0f172a); }
.np-readall {
  border: none; background: none; cursor: pointer;
  font-size: 12px; font-weight: 600; color: var(--ql-color-primary, #4f46e5);
}
.np-readall:disabled { color: var(--ql-text-muted, #94a3b8); cursor: default; }

.np-tabs { display: flex; gap: 4px; padding: 8px 12px; border-bottom: 1px solid var(--ql-border-default, #e2e8f0); }
.np-tab {
  border: none; background: none; cursor: pointer; border-radius: 999px;
  padding: 4px 10px; font-size: 12px; font-weight: 500; color: var(--ql-text-secondary, #64748b);
  transition: all 0.15s ease;
}
.np-tab.active { background: var(--ql-color-primary, #4f46e5); color: #ffffff; }
.np-tab-n { margin-left: 3px; font-size: 11px; opacity: 0.85; }

.np-list { max-height: 300px; overflow-y: auto; }
.np-tip { margin: 0; padding: 24px 16px; text-align: center; font-size: 13px; color: var(--ql-text-muted, #94a3b8); }
.np-tip.err { color: var(--ql-color-danger, #ef4444); }
.np-item {
  display: flex; align-items: flex-start; gap: 10px; width: 100%; text-align: left;
  border: none; background: none; cursor: pointer; padding: 10px 14px;
  border-bottom: 1px solid var(--ql-border-default, #f1f5f9);
  transition: background 0.15s ease;
}
.np-item:hover { background: var(--ql-surface-bg, #f8fafc); }
.np-item.unread { background: rgba(79, 70, 229, 0.04); }
.np-dot {
  flex-shrink: 0; width: 7px; height: 7px; border-radius: 50%;
  background: transparent; margin-top: 5px;
}
.np-item.unread .np-dot { background: var(--ql-color-primary, #4f46e5); }
.np-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.np-item-title { font-size: 13px; font-weight: 600; color: var(--ql-text-primary, #0f172a); }
.np-item.unread .np-item-title { color: var(--ql-color-primary, #4f46e5); }
.np-item-desc { font-size: 12px; color: var(--ql-text-secondary, #64748b); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.np-at { flex-shrink: 0; font-size: 11px; color: var(--ql-text-muted, #94a3b8); }
.np-foot { margin: 0; padding: 8px; text-align: center; font-size: 11px; color: var(--ql-text-muted, #94a3b8); background: var(--ql-surface-bg, #f8fafc); }
</style>
