<template>
  <view class="f-nav">
    <view
      v-for="(item, i) in items"
      :key="i"
      class="nav-item"
      :style="{ width: 'calc(100% / ' + columns + ')' }"
      @tap="tap(item)"
      @click="tap(item)"
    >
      <view class="nav-icon-wrap" :class="{ hot: item.hot }">
        <text class="nav-emoji">{{ item.icon }}</text>
      </view>
      <text class="nav-label">{{ item.label }}</text>
    </view>
  </view>
</template>

<script>
/**
 * f-nav 金刚区宫格导航（现代扁平化轻量版）
 */
export default {
  name: 'FNav',
  props: {
    items: { type: Array, default: () => [] },
    columns: { type: Number, default: 5 },
  },
  methods: {
    tap(item) {
      if (item.action && item.action.type !== 'none') this.$emit('action', item.action);
    },
  },
};
</script>

<style scoped>
.f-nav {
  display: flex;
  flex-wrap: wrap;
  background: #ffffff;
  border: 1rpx solid #f1f5f9;
  border-radius: 20rpx;
  padding: 24rpx 0 8rpx;
  box-shadow: 0 4rpx 20rpx rgba(15, 23, 42, 0.04);
}

.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 20rpx;
  cursor: pointer;
  transition: transform 0.15s ease;
}

.nav-item:active {
  transform: scale(0.92);
}

.nav-icon-wrap {
  width: 86rpx;
  height: 86rpx;
  border-radius: 50%;
  background: #f8fafc;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.nav-emoji {
  font-size: 42rpx;
}

.nav-icon-wrap.hot {
  background: linear-gradient(135deg, #ff2442 0%, #e11d48 100%);
  box-shadow: 0 4rpx 12rpx rgba(225, 29, 72, 0.3);
}

.nav-icon-wrap.hot .nav-emoji {
  color: #ffffff;
  font-weight: 900;
  font-size: 34rpx;
}

.nav-label {
  font-size: 23rpx;
  color: #334155;
  font-weight: 600;
}
</style>
