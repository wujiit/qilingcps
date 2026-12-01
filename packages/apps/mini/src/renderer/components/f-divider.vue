<template>
  <view class="f-divider">
    <view class="dv-line" />
    <view class="dv-mid">
      <text class="dv-title">{{ title }}</text>
      <text v-if="subtitle" class="dv-sub">{{ subtitle }}</text>
    </view>
    <view class="dv-line" />
  </view>
</template>

<script>
export default {
  name: 'FDivider',
  props: {
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
  },
};
</script>

<style scoped>
.f-divider { display: flex; align-items: center; justify-content: center; gap: 20rpx; padding: 16rpx 0; }
.dv-line { flex: 1; height: 1rpx; background: #e2e8f0; }
.dv-mid { display: flex; align-items: baseline; gap: 12rpx; }
.dv-title {
  font-size: 28rpx; font-weight: 700; color: #475569;
}
.dv-sub { font-size: 20rpx; color: #94a3b8; font-weight: 500; }
</style>
