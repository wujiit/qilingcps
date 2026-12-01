<template>
  <div class="theme-picker-panel">
    <div class="theme-header">
      <div class="header-main">
        <span class="theme-title">视觉风格与调色盘</span>
        <span class="theme-count">{{ THEME_OPTIONS.length }} 款精选</span>
      </div>
      <span class="theme-subtitle">一键热切换管理台色彩体系 · 即刻生效</span>
    </div>
    <div class="theme-list">
      <div
        v-for="item in THEME_OPTIONS"
        :key="item.key"
        class="theme-card"
        :class="{ active: currentTheme === item.key }"
        @click="selectTheme(item.key)"
      >
        <div class="swatches">
          <span class="swatch swatch-primary" :style="{ backgroundColor: item.primary }" title="主强调色" />
          <span class="swatch swatch-sidebar" :style="{ backgroundColor: item.sidebar }" title="导航暗基调" />
          <span class="swatch swatch-surface" :style="{ backgroundColor: item.surface }" title="背景画布" />
        </div>
        <div class="theme-info">
          <div class="theme-name-row">
            <span class="theme-name">{{ item.name.split(' (')[0] }}</span>
            <span v-if="currentTheme === item.key" class="theme-badge">当前生效</span>
          </div>
          <span class="theme-desc">{{ item.desc }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { THEME_OPTIONS, getSavedTheme, applyTheme } from '../lib/theme.js';

const currentTheme = ref(getSavedTheme());

function selectTheme(key) {
  currentTheme.value = key;
  applyTheme(key);
}
</script>

<style scoped>
.theme-picker-panel {
  width: 326px;
  max-height: 540px;
  overflow-y: auto;
  background: #ffffff;
  border-radius: 14px;
  border: 1px solid var(--ql-border-default, #e2e8f0);
  box-shadow: 0 12px 30px -6px rgba(15, 23, 42, 0.12), 0 4px 8px -2px rgba(15, 23, 42, 0.05);
  padding: 16px;
  user-select: none;
  animation: pickerPop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes pickerPop {
  from {
    opacity: 0;
    transform: translateY(-4px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.theme-header {
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--ql-border-light, #f1f5f9);
}

.header-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.theme-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
  letter-spacing: -0.01em;
}

.theme-count {
  font-size: 11px;
  font-weight: 600;
  color: var(--ql-text-muted, #94a3b8);
  background: var(--ql-surface-bg, #f8fafc);
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--ql-border-light, #f1f5f9);
}

.theme-subtitle {
  display: block;
  font-size: 11.5px;
  color: var(--ql-text-secondary, #64748b);
  margin-top: 3px;
}

.theme-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.theme-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--ql-border-light, #f1f5f9);
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.16, 1, 0.3, 1);
  background: var(--ql-surface-bg, #f8fafc);
}

.theme-card:hover {
  background: #ffffff;
  border-color: #cbd5e1;
  transform: translateY(-1px);
  box-shadow: 0 3px 8px -2px rgba(15, 23, 42, 0.06);
}

.theme-card.active {
  background: var(--ql-color-primary-light, #eef2ff);
  border-color: var(--ql-color-primary, #4f46e5);
  box-shadow: 0 0 0 1px var(--ql-color-primary, #4f46e5);
}

.swatches {
  display: flex;
  align-items: center;
  gap: 5px;
  background: #ffffff;
  padding: 4px 6px;
  border-radius: 8px;
  border: 1px solid rgba(0, 0, 0, 0.06);
  flex-shrink: 0;
}

.theme-card.active .swatches {
  background: rgba(255, 255, 255, 0.85);
  border-color: rgba(0, 0, 0, 0.08);
}

.swatch {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  display: inline-block;
  box-sizing: border-box;
}

.swatch-primary {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
}

.swatch-sidebar {
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.swatch-surface {
  border: 1px solid rgba(0, 0, 0, 0.15);
}

.theme-info {
  flex: 1;
  min-width: 0;
}

.theme-name-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.theme-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.theme-badge {
  font-size: 10px;
  font-weight: 700;
  color: var(--ql-color-primary, #4f46e5);
  background: #ffffff;
  padding: 1px 7px;
  border-radius: 999px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  border: 1px solid rgba(0, 0, 0, 0.04);
}

.theme-desc {
  display: block;
  font-size: 11px;
  color: var(--ql-text-secondary, #64748b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 3px;
  line-height: 1.3;
}
</style>
