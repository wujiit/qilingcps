<template>
  <!-- ① float 悬浮球（fixed，corner 四角可配；同页 ≤1 由 schema 校验层保证） -->
  <view v-if="shape === 'float'" class="aie-float" :class="`corner-${corner}`" @click="go">
    <view v-if="bubble" class="aie-bubble">{{ bubble }}</view>
    <view class="aie-ball">
      <text class="aie-ball-icon">{{ iconChar }}</text>
    </view>
  </view>

  <!-- ② banner 通栏横幅（楼层流内，玫红底 + 数字钩子副文） -->
  <view v-else-if="shape === 'banner'" class="aie-banner" @click="go">
    <view class="aie-banner-icon"><text class="aie-banner-icon-txt">{{ iconChar }}</text></view>
    <view class="aie-banner-main">
      <text class="aie-banner-title">{{ title }}</text>
      <text class="aie-banner-note">{{ note }}</text>
    </view>
    <view class="aie-banner-btn"><text class="aie-banner-btn-txt">开问</text></view>
  </view>

  <!-- ③ block 按钮块（白卡粗描边，塞任意楼层位） -->
  <view v-else class="aie-block" @click="go">
    <view class="aie-block-icon"><text class="aie-block-icon-txt">{{ iconChar }}</text></view>
    <view class="aie-block-main">
      <text class="aie-block-title">{{ title }}</text>
      <text class="aie-block-note">{{ note }}</text>
    </view>
    <text class="aie-block-arrow">›</text>
  </view>
</template>

<script>
/**
 * f-ai-chat-entry：AI 助手入口楼层（第 28 种 KNOWN_TYPES，决策 #46/#47）
 * 三形态 shape：float 悬浮球 / banner 通栏横幅 / block 按钮块 —— 点击一律进 mini-29 对话页。
 * 悬浮球气泡 V1 为静态文案（props.bubble，D先生 2026-10-07 裁决：动态结果气泡不做）。
 * 样式铁律：只写 var(--fyt-*)，波普粗描边 + 硬阴影。
 */
export default {
  name: 'FAiChatEntry',
  props: {
    shape: { type: String, default: 'block' },          // float | banner | block
    corner: { type: String, default: 'br' },            // float 专用：tl/tr/bl/br
    title: { type: String, default: 'AI 管家' },        // banner/block 主文案
    note: { type: String, default: '找券 · 转链 · 点餐 · 返利，随口一句话' },
    bubble: { type: String, default: '帮你找券，一句话搞定~' }, // float 气泡（静态）
    icon: { type: String, default: 'robot' },           // 内置图标 key
  },
  computed: {
    /** 内置图标集：品牌首字贴纸风格（#47 四视觉锤），emoji 兜底 */
    iconChar() {
      const map = { robot: '🤖', sparkles: '✨', ticket: '🎫', magic: '🪄' };
      return map[this.icon] ?? '🤖';
    },
  },
  methods: {
    go() {
      uni.navigateTo({ url: '/pages/chat/index', fail: () => uni.showToast({ title: 'AI 助手建设中', icon: 'none' }) });
    },
  },
};
</script>

<style scoped>
/* ── ① float ── */
.aie-float { position: fixed; z-index: 90; display: flex; flex-direction: column; align-items: flex-end; gap: 12rpx; }
.corner-br { right: 32rpx; bottom: 200rpx; }
.corner-bl { left: 32rpx; bottom: 200rpx; align-items: flex-start; }
.corner-tr { right: 32rpx; top: 320rpx; }
.corner-tl { left: 32rpx; top: 320rpx; align-items: flex-start; }
.aie-bubble { max-width: 340rpx; background: rgba(30, 41, 59, 0.95); backdrop-filter: blur(8px); color: #fff; font-size: 22rpx; line-height: 1.5;
  padding: 14rpx 22rpx; border-radius: 20rpx 20rpx 4rpx 20rpx; box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.12); }
.aie-ball { width: 104rpx; height: 104rpx; border-radius: 50%; background: #ffffff;
  border: 1rpx solid #f1f5f9; box-shadow: 0 8rpx 24rpx rgba(15, 23, 42, 0.12);
  display: flex; align-items: center; justify-content: center; }
.aie-ball-icon { font-size: 52rpx; }

/* ── ② banner ── */
.aie-banner { display: flex; align-items: center; gap: 20rpx; margin: var(--fyt-space-3);
  padding: 24rpx 28rpx; background: linear-gradient(135deg, #ff2442 0%, #ff5263 100%);
  border-radius: var(--fyt-radius-lg); box-shadow: 0 8rpx 24rpx rgba(255, 36, 66, 0.25); }
.aie-banner-icon { width: 72rpx; height: 72rpx; border-radius: 50%; background: rgba(255, 255, 255, 0.2);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.aie-banner-icon-txt { font-size: 36rpx; }
.aie-banner-main { flex: 1; display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.aie-banner-title { color: #ffffff; font-size: 30rpx; font-weight: 700; }
.aie-banner-note { color: rgba(255, 255, 255, 0.85); font-size: 22rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aie-banner-btn { background: #ffffff; border-radius: var(--fyt-radius-full);
  padding: 10rpx 28rpx; flex-shrink: 0; box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1); }
.aie-banner-btn-txt { color: #ff2442; font-size: 24rpx; font-weight: 700; }

/* ── ③ block ── */
.aie-block { display: flex; align-items: center; gap: 20rpx; margin: var(--fyt-space-3);
  padding: 28rpx; background: #ffffff; border: 1rpx solid #f1f5f9;
  border-radius: var(--fyt-radius-lg); box-shadow: 0 4rpx 16rpx rgba(15, 23, 42, 0.04); }
.aie-block-icon { width: 84rpx; height: 84rpx; border-radius: 50%; background: #f8fafc;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.aie-block-icon-txt { font-size: 44rpx; }
.aie-block-main { flex: 1; display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.aie-block-title { color: #1e293b; font-size: 28rpx; font-weight: 700; }
.aie-block-note { color: #64748b; font-size: 22rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aie-block-arrow { color: #94a3b8; font-size: 36rpx; font-weight: 700; flex-shrink: 0; }
</style>
