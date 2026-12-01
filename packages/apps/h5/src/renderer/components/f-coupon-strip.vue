<template>
  <view class="f-coupon" @click="tap(action)">
    <view class="coupon-left">
      <text class="coupon-amount">{{ amount }}</text>
      <view class="coupon-note">
        <text>{{ note_top }}</text>
        <text>{{ note_bottom }}</text>
      </view>
    </view>
    <view class="coupon-btn">
      <text>{{ action_text }}</text>
    </view>
  </view>
</template>

<script>
/**
 * f-coupon-strip 优惠券横条（现代典雅轻奢版）
 */
import { request } from '@/utils/request';

export default {
  name: 'FCouponStrip',
  props: {
    amount: { type: String, default: '' },
    note_top: { type: String, default: '满额可用' },
    note_bottom: { type: String, default: '全平台品类通用' },
    action_text: { type: String, default: '立即领取' },
    coupon_id: { type: [Number, String], default: 0 },
    action: { type: Object, default: null },
  },
  methods: {
    tap(action) {
      const cid = Number(this.coupon_id ?? 0);
      if (cid > 0) {
        this.receive(cid);
        return;
      }
      if (action && action.type !== 'none') this.$emit('action', action);
    },
    async receive(cid) {
      uni.showLoading({ title: '领取中…', mask: true });
      try {
        const d = await request(`/api/me/member/coupons/${cid}/receive`, { method: 'POST' });
        uni.hideLoading();
        uni.showToast({ title: d.already ? '已在券包中' : '领取成功', icon: 'success' });
        setTimeout(() => {
          uni.navigateTo({
            url: '/pkg-rights/pages/rights/coupons',
            fail: () => uni.showToast({ title: '打开券包失败', icon: 'none' }),
          });
        }, 700);
      } catch (e) {
        uni.hideLoading();
        uni.showToast({ title: e?.message ?? '领取失败', icon: 'none' });
      }
    },
  },
};
</script>

<style scoped>
.f-coupon {
  background: linear-gradient(135deg, #ff2442 0%, #e11d48 100%);
  border-radius: 20rpx;
  box-shadow: 0 4rpx 16rpx rgba(225, 29, 72, 0.22);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 32rpx;
  position: relative;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.15s ease;
}

.f-coupon:active {
  transform: scale(0.98);
}

.f-coupon::before,
.f-coupon::after {
  content: '';
  position: absolute;
  width: 28rpx;
  height: 28rpx;
  background: #f6f7fb;
  border-radius: 50%;
  top: 50%;
  transform: translateY(-50%);
}
.f-coupon::before { left: -14rpx; }
.f-coupon::after { right: -14rpx; }

.coupon-left {
  display: flex;
  align-items: center;
  gap: 18rpx;
}

.coupon-amount {
  color: #ffffff;
  font-size: 68rpx;
  font-weight: 900;
  font-style: italic;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.coupon-note {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.coupon-note text {
  color: rgba(255, 255, 255, 0.95);
  font-size: 24rpx;
  font-weight: 600;
}

.coupon-btn {
  background: #ffffff;
  border-radius: 999rpx;
  padding: 12rpx 32rpx;
  color: #e11d48;
  font-size: 26rpx;
  font-weight: 800;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.08);
  z-index: 1;
}
</style>
