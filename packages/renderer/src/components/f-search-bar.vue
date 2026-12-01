<template>
  <view class="f-search">
    <view class="search-logo"><text>{{ logo_text }}</text></view>
    <view class="search-box" @click="tap(search_action)">
      <text class="search-icon">🔍</text>
      <text class="search-placeholder">{{ placeholder }}</text>
    </view>
    <view class="search-action" @click="tap(action)">
      <text>{{ action_text }}</text>
    </view>
  </view>
</template>

<script>
/**
 * f-search-bar 搜索条（现代电商质感版）
 */
export default {
  name: 'FSearchBar',
  props: {
    logo_text: { type: String, default: '券' },
    placeholder: { type: String, default: '搜索优惠券 · 输入商品名称或粘贴链接' },
    action_text: { type: String, default: '签到有礼' },
    action: { type: Object, default: null },
    search_action: { type: Object, default: () => ({ type: 'jump', target: 'page', value: '/pages/goods/search-result' }) },
  },
  methods: {
    tap(act) {
      if (act && act.type !== 'none') this.$emit('action', act);
    },
  },
};
</script>

<style scoped>
.f-search {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 4rpx 0;
}

.search-logo {
  width: 68rpx;
  height: 68rpx;
  border-radius: 16rpx;
  background: linear-gradient(135deg, #ff2442 0%, #e11d48 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 32rpx;
  font-weight: 900;
  box-shadow: 0 4rpx 12rpx rgba(225, 29, 72, 0.28);
  flex-shrink: 0;
}

.search-box {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 12rpx;
  background: #ffffff;
  border: 1rpx solid #e2e8f0;
  border-radius: 999rpx;
  height: 72rpx;
  padding: 0 24rpx;
  box-shadow: 0 2rpx 8rpx rgba(15, 23, 42, 0.03);
  cursor: pointer;
}

.search-icon {
  font-size: 26rpx;
  opacity: 0.6;
}

.search-placeholder {
  color: #94a3b8;
  font-size: 25rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.search-action {
  background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
  border-radius: 999rpx;
  height: 64rpx;
  padding: 0 22rpx;
  display: flex;
  align-items: center;
  color: #ffffff;
  font-size: 23rpx;
  font-weight: 700;
  box-shadow: 0 4rpx 12rpx rgba(217, 119, 6, 0.25);
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.15s ease;
}

.search-action:active {
  transform: scale(0.95);
}
</style>
