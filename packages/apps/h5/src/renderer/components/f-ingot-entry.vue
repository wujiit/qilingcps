<template>
  <view class="f-ingot" @tap="go">
    <view class="ig-left">
      <text class="ig-coin">🧡</text>
      <view class="ig-txt">
        <text class="ig-title">{{ title }}</text>
        <text class="ig-sub">{{ subtitle }}</text>
      </view>
    </view>
    <view class="ig-btn">
      <text class="ig-btn-txt">{{ action_text }}</text>
      <text class="ig-arrow">›</text>
    </view>
  </view>
</template>

<script>
export default {
  name: 'FIngotEntry',
  props: {
    title: { type: String, default: '我的元宝' },
    subtitle: { type: String, default: '下单返元宝 · 元宝当钱花' },
    action_text: { type: String, default: '去查看' },
    action: { type: Object, default: null },
  },
  emits: ['action'],
  methods: {
    go() {
      if (this.action && this.action.type !== 'none') this.$emit('action', this.action);
    },
  },
};
</script>

<style scoped>
.f-ingot {
  display: flex; align-items: center; justify-content: space-between;
  background: #ffffff;
  border: 1rpx solid #f1f5f9;
  border-radius: var(--fyt-radius-lg, 20rpx); padding: 22rpx 28rpx;
  box-shadow: 0 4rpx 16rpx rgba(15, 23, 42, 0.03);
  transition: transform 0.15s ease;
}
.f-ingot:active { transform: scale(0.98); }
.ig-left { display: flex; align-items: center; gap: 18rpx; min-width: 0; }
.ig-coin { font-size: 44rpx; }
.ig-txt { display: flex; flex-direction: column; min-width: 0; }
.ig-title { font-size: 28rpx; font-weight: 700; color: #1e293b; }
.ig-sub { font-size: 22rpx; color: #64748b; margin-top: 4rpx; }
.ig-btn {
  display: flex; align-items: center; gap: 4rpx;
  background: linear-gradient(135deg, #ff2442 0%, #e11d48 100%);
  border-radius: 999rpx; padding: 10rpx 24rpx;
  box-shadow: 0 4rpx 12rpx rgba(225, 29, 72, 0.25);
}
.ig-btn-txt { color: #ffffff; font-size: 22rpx; font-weight: 700; }
.ig-arrow { color: #ffffff; font-size: 24rpx; font-weight: 800; }
</style>
