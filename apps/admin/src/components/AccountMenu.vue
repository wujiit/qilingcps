<template>
  <!-- 账户信息 · 头像下拉（决策 #37 三态之三）
       身份区（鎏金头像 + 角色徽标）+ 四项菜单；刻意不放「切换站点」——顶栏徽标是唯一入口（决策 #27） -->
  <div class="am">
    <div class="am-identity">
      <span class="am-avatar">
        <img v-if="avatarUrl" :src="avatarUrl" alt="" />
        <template v-else>{{ initial }}</template>
      </span>
      <span class="am-id">
        <span class="am-name">{{ displayName }}</span>
        <span class="am-roles">
          <span class="am-role">{{ roleLabel }}</span>
          <span class="am-scope">{{ scopeText }}</span>
        </span>
      </span>
    </div>

    <div class="am-menu">
      <button v-for="m in MENUS" :key="m.key" class="am-item" @click="$emit('navigate', m.key)">
        <el-icon class="am-icon"><component :is="m.icon" /></el-icon>
        <span>{{ m.label }}</span>
      </button>
    </div>

    <p class="am-foot">站点切换见顶栏徽标（唯一入口）</p>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { User, Lock, Tickets, SwitchButton } from '@element-plus/icons-vue';

const props = defineProps({
  username: { type: String, default: '' },
  nickname: { type: String, default: '' },
  avatar: { type: String, default: '' },
  role: { type: String, default: '' },
  siteCount: { type: Number, default: 0 },
});
defineEmits(['navigate']);

const ROLE_LABEL = { platform_admin: '平台管理员', site_admin: '站点管理员', readonly: '只读运营' };
const MENUS = [
  { key: 'profile', label: '个人资料', icon: User },
  { key: 'password', label: '修改密码', icon: Lock },
  { key: 'audit', label: '我的操作日志', icon: Tickets },
  { key: 'logout', label: '退出登录', icon: SwitchButton },
];

const displayName = computed(() => props.nickname || props.username || '管理员');
const initial = computed(() => displayName.value.slice(0, 1).toUpperCase());
const avatarUrl = computed(() => props.avatar || '');
const roleLabel = computed(() => ROLE_LABEL[props.role] ?? '管理员');
const scopeText = computed(() => (props.role === 'platform_admin' ? '超级管理员·平台工作台' : `站点管理员·${props.siteCount} 个站点`));
</script>

<style scoped>
.am {
  width: 240px;
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
  overflow: hidden;
}
.am-identity {
  display: flex; align-items: center; gap: 10px;
  padding: 14px 16px; background: var(--ql-surface-bg, #f8fafc);
  border-bottom: 1px solid var(--ql-border-default, #e2e8f0);
}
.am-avatar {
  flex-shrink: 0; width: 38px; height: 38px; border-radius: 50%;
  background: var(--ql-color-primary, #4f46e5); color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-size: 16px; font-weight: 700; overflow: hidden;
}
.am-avatar img { width: 100%; height: 100%; object-fit: cover; }
.am-id { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.am-name { font-size: 14px; font-weight: 700; color: var(--ql-text-primary, #0f172a); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am-roles { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.am-role { background: var(--ql-color-primary, #4f46e5); color: #fff; border-radius: 999px; padding: 1px 8px; font-size: 11px; font-weight: 600; }
.am-scope { font-size: 11px; color: var(--ql-text-secondary, #64748b); }

.am-menu { padding: 6px 0; }
.am-item {
  display: flex; align-items: center; gap: 9px; width: 100%; text-align: left;
  border: none; background: none; cursor: pointer;
  padding: 9px 16px; font-size: 13px; font-weight: 500; color: var(--ql-text-primary, #0f172a);
  transition: all 0.15s ease;
}
.am-item:hover { background: var(--ql-surface-bg, #f1f5f9); color: var(--ql-color-primary, #4f46e5); }
.am-icon { font-size: 15px; }
.am-foot { margin: 0; padding: 8px 16px; border-top: 1px solid var(--ql-border-default, #e2e8f0); background: var(--ql-surface-bg, #f8fafc); font-size: 11px; color: var(--ql-text-muted, #94a3b8); }
</style>
