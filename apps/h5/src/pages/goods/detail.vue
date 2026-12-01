<template>
  <view class="gd-page">
    <!-- 主图轮播 -->
    <view class="gd-gallery">
      <swiper class="gd-swiper" circular @change="(e) => (galIdx = e.detail.current)">
        <swiper-item v-for="(img, i) in gallery" :key="i">
          <image :src="img" mode="aspectFill" class="gd-img" @click="preview(i)" />
        </swiper-item>
        <swiper-item v-if="!gallery.length">
          <view class="gd-img gd-ph"><text class="gd-ph-t">🎁</text></view>
        </swiper-item>
      </swiper>
      <view v-if="gallery.length > 1" class="gd-indicator">
        <text class="gd-ind-t">{{ galIdx + 1 }} / {{ gallery.length }}</text>
      </view>
    </view>

    <!-- 价格卡（券后价 + 划线价 + 已售 + 标题 + 标签） -->
    <view class="price-card">
      <view class="pc-row">
        <view class="pc-price">
          <text class="pc-y">¥</text>
          <text class="pc-num">{{ fmt(g.finalPrice ?? g.price) }}</text>
          <text v-if="g.finalPrice != null" class="pc-tag">券后价</text>
        </view>
        <text v-if="g.finalPrice != null && g.price > g.finalPrice" class="pc-market">¥{{ fmt(g.price) }}</text>
        <text v-if="g.sales" class="pc-sold">已售 {{ fmtSales(g.sales) }}件</text>
      </view>
      <text class="pc-title">{{ g.title }}</text>
      <view class="pc-tags">
        <text v-if="g.coupon > 0" class="pc-tag-coupon">减¥{{ fmtInt(g.coupon) }}券</text>
        <text class="pc-tag-plat" :class="platform">{{ platName }}</text>
        <text v-if="g.shop" class="pc-tag-shop">{{ g.shop }}</text>
      </view>
    </view>

    <!-- 平台专享券条（立即领取 → 转链） -->
    <view v-if="g.coupon > 0" class="coupon-strip">
      <view class="cs-left">
        <view class="cs-amt-row">
          <text class="cs-yen">¥</text>
          <text class="cs-amount">{{ fmtInt(g.coupon) }}</text>
        </view>
        <view class="cs-info">
          <text class="cs-title">平台专享大额券</text>
          <text class="cs-desc">领券立减 {{ fmtInt(g.coupon) }} 元{{ quotaText }}</text>
        </view>
      </view>
      <view class="cs-btn" @tap="buy">
        <text class="cs-btn-t">立即领券</text>
      </view>
    </view>

    <!-- 服务保障条 -->
    <view class="serve-card">
      <view class="serve-item">
        <text class="serve-icon">✓</text>
        <text class="serve-text">官方平台下单</text>
      </view>
      <view class="serve-item">
        <text class="serve-icon">✓</text>
        <text class="serve-text">正品优质保障</text>
      </view>
      <view class="serve-item">
        <text class="serve-icon">✓</text>
        <text class="serve-text">售后无忧服务</text>
      </view>
    </view>

    <!-- 图文详情 -->
    <view class="detail-sec">
      <view class="ds-header">
        <view class="ds-line"></view>
        <text class="ds-title">商品详情</text>
        <view class="ds-line"></view>
      </view>
      <view class="ds-body">
        <text v-if="desc" class="ds-desc">{{ desc }}</text>
        <text v-else class="ds-desc dim">商品规格、资质与售后以对应平台官方商品页为准</text>
        <image v-if="g.pic" :src="g.pic" mode="widthFix" class="ds-pic" />
      </view>
    </view>

    <!-- 底部操作条 -->
    <view class="bottom-bar">
      <view class="bb-icon" @tap="onKefu">
        <text class="bb-i">🎧</text>
        <text class="bb-t">客服</text>
      </view>
      <view class="bb-icon" @tap="todo('收藏')">
        <text class="bb-i">♡</text>
        <text class="bb-t">收藏</text>
      </view>
      <button class="buy-btn" @tap="buy">
        <text class="buy-btn-main">领券购买</text>
        <text v-if="g.coupon > 0" class="buy-btn-sub">立省¥{{ fmtInt(g.coupon) }}</text>
      </button>
    </view>
  </view>
</template>

<script>
/**
 * CPS 商品详情页（H5 端）
 */
import { request } from '../../utils/request';
import { convertJump } from '../../core/link';
import { openCustomerService, prefetchKf } from '../../utils/kefu';

const PLAT_NAMES = { jd: '京东', tb: '淘宝', pdd: '拼多多', vip: '唯品会' };

export default {
  data() {
    return {
      platform: 'jd',
      g: { id: '', title: '', price: null, finalPrice: null, coupon: null, pic: '', sales: null, shop: '', raw: {} },
      galIdx: 0,
      loading: true,
    };
  },
  computed: {
    platName() {
      return PLAT_NAMES[this.platform] ?? this.platform;
    },
    gallery() {
      const urls = this.g.raw?.picurls ?? this.g.raw?.pic_urls ?? [];
      const list = Array.isArray(urls) ? urls.filter(Boolean) : [];
      if (this.g.pic && !list.includes(this.g.pic)) list.unshift(this.g.pic);
      return list.slice(0, 5);
    },
    quotaText() {
      const q = Number(this.g.raw?.quota);
      return Number.isFinite(q) && q > 0 ? ` · 满${q % 1 === 0 ? q : q.toFixed(2)}可用` : '';
    },
    desc() {
      return String(this.g.raw?.goods_desc ?? this.g.raw?.goodsShortDescription ?? '').trim();
    },
  },
  onLoad(q) {
    prefetchKf();
    this.platform = String(q?.platform ?? 'jd');
    const id = String(q?.id ?? '');
    this.g.id = id;
    try {
      const cached = JSON.parse(uni.getStorageSync(`fyt_gd_${this.platform}_${id}`) || 'null');
      if (cached) this.applyGoods(cached);
    } catch (e) { /* 无缓存走回源 */ }
    if (this.platform !== 'tb') this.refresh();
    else this.loading = false;
  },
  methods: {
    fmt(n) {
      const v = Number(n ?? 0);
      return v % 1 === 0 ? String(v) : v.toFixed(2).replace(/0$/, '');
    },
    fmtInt(n) {
      return Number(n ?? 0).toLocaleString('zh-CN');
    },
    fmtSales(n) {
      const v = Number(n ?? 0);
      if (v >= 10000) return `${(v / 10000).toFixed(1)}万+`;
      return v.toLocaleString('zh-CN');
    },
    applyGoods(d) {
      this.g = {
        id: d.id ?? this.g.id,
        title: d.title ?? this.g.title,
        price: d.price ?? this.g.price,
        finalPrice: d.finalPrice ?? this.g.finalPrice,
        coupon: d.coupon ?? this.g.coupon,
        pic: d.pic ?? this.g.pic,
        sales: d.sales ?? this.g.sales,
        shop: d.shop ?? this.g.shop,
        raw: { ...(this.g.raw ?? {}), ...(d.raw ?? {}), goods_sign: d.sign ?? d.raw?.goods_sign ?? this.g.raw?.goods_sign ?? '' },
      };
      if (d.title) document.title = d.title.slice(0, 16);
    },
    async refresh() {
      try {
        const qs = [`goods_id=${encodeURIComponent(this.g.id)}`];
        if (this.g.raw?.goods_sign) qs.push(`goods_sign=${encodeURIComponent(this.g.raw.goods_sign)}`);
        const d = await request(`/api/goods/${this.platform}/detail?${qs.join('&')}`);
        if (d?.goods?.id) this.applyGoods({ ...d.goods, raw: d.goods.raw });
      } catch (e) {
        // 回源失败不阻塞：缓存载荷已可渲染
      } finally {
        this.loading = false;
      }
    },
    preview(i) {
      if (!this.gallery.length) return;
      uni.previewImage({ urls: this.gallery, current: i });
    },
    buy() {
      this.g.platform = this.platform;
      convertJump(this.g, this.platform);
    },
    onKefu() {
      openCustomerService();
    },
    todo(what) {
      uni.showToast({ title: `${what}功能即将开放`, icon: 'none' });
    },
  },
};
</script>

<style scoped>
.gd-page {
  min-height: 100vh;
  background-color: #f6f7fb;
  padding-bottom: calc(140rpx + env(safe-area-inset-bottom));
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  color: #1e293b;
}

.gd-gallery {
  position: relative;
  background: #ffffff;
}
.gd-swiper {
  width: 100%;
  height: 750rpx;
}
.gd-img {
  width: 100%;
  height: 750rpx;
  background-color: #f8fafc;
}
.gd-ph {
  display: flex;
  align-items: center;
  justify-content: center;
}
.gd-ph-t {
  font-size: 140rpx;
}
.gd-indicator {
  position: absolute;
  right: 28rpx;
  bottom: 28rpx;
  background: rgba(15, 23, 42, 0.6);
  backdrop-filter: blur(8px);
  border-radius: 999rpx;
  padding: 6rpx 20rpx;
}
.gd-ind-t {
  font-size: 22rpx;
  color: #ffffff;
  font-weight: 600;
  letter-spacing: 1rpx;
}

.price-card {
  margin: 20rpx 24rpx 0;
  background: #ffffff;
  border-radius: 20rpx;
  padding: 28rpx;
  box-shadow: 0 4rpx 20rpx rgba(15, 23, 42, 0.04);
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.pc-row {
  display: flex;
  align-items: baseline;
  gap: 14rpx;
  flex-wrap: wrap;
}
.pc-price {
  display: flex;
  align-items: baseline;
}
.pc-y {
  font-size: 28rpx;
  font-weight: 800;
  color: #ff2442;
  margin-right: 2rpx;
}
.pc-num {
  font-size: 56rpx;
  font-weight: 800;
  color: #ff2442;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.pc-tag {
  margin-left: 12rpx;
  font-size: 20rpx;
  font-weight: 700;
  color: #ff2442;
  background: #fff0f2;
  border-radius: 6rpx;
  padding: 4rpx 12rpx;
}
.pc-market {
  font-size: 24rpx;
  color: #94a3b8;
  text-decoration: line-through;
}
.pc-sold {
  margin-left: auto;
  font-size: 22rpx;
  color: #94a3b8;
}
.pc-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1e293b;
  line-height: 1.5;
}
.pc-tags {
  display: flex;
  gap: 12rpx;
  flex-wrap: wrap;
  align-items: center;
}
.pc-tag-coupon {
  font-size: 22rpx;
  font-weight: 700;
  color: #ff2442;
  background: #fff0f2;
  border: 1rpx solid #ffd6dc;
  border-radius: 8rpx;
  padding: 4rpx 14rpx;
}
.pc-tag-plat {
  font-size: 22rpx;
  font-weight: 600;
  padding: 4rpx 14rpx;
  border-radius: 8rpx;
  background: #f1f5f9;
  color: #475569;
}
.pc-tag-plat.jd { background: #fee2e2; color: #dc2626; }
.pc-tag-plat.tb { background: #ffedd5; color: #ea580c; }
.pc-tag-plat.pdd { background: #fef2f2; color: #e11d48; }
.pc-tag-plat.vip { background: #fce7f3; color: #db2777; }
.pc-tag-shop {
  font-size: 22rpx;
  color: #64748b;
  background: #f8fafc;
  padding: 4rpx 12rpx;
  border-radius: 6rpx;
}

.coupon-strip {
  margin: 20rpx 24rpx 0;
  background: linear-gradient(135deg, #ff2442 0%, #ff5263 100%);
  border-radius: 20rpx;
  padding: 24rpx 28rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 8rpx 24rpx rgba(255, 36, 66, 0.25);
}
.cs-left {
  display: flex;
  align-items: center;
  gap: 20rpx;
}
.cs-amt-row {
  display: flex;
  align-items: baseline;
  color: #ffffff;
}
.cs-yen {
  font-size: 26rpx;
  font-weight: 800;
}
.cs-amount {
  font-size: 52rpx;
  font-weight: 900;
  line-height: 1;
}
.cs-info {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.cs-title {
  font-size: 28rpx;
  font-weight: 800;
  color: #ffffff;
}
.cs-desc {
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.85);
}
.cs-btn {
  background: #ffffff;
  border-radius: 999rpx;
  padding: 14rpx 32rpx;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.1);
  transition: transform 0.15s ease;
}
.cs-btn:active {
  transform: scale(0.94);
}
.cs-btn-t {
  font-size: 26rpx;
  font-weight: 800;
  color: #ff2442;
}

.serve-card {
  margin: 20rpx 24rpx 0;
  background: #ffffff;
  border-radius: 16rpx;
  padding: 22rpx 28rpx;
  display: flex;
  justify-content: space-between;
  box-shadow: 0 2rpx 12rpx rgba(15, 23, 42, 0.03);
}
.serve-item {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.serve-icon {
  font-size: 24rpx;
  color: #10b981;
  font-weight: 800;
}
.serve-text {
  font-size: 24rpx;
  color: #64748b;
  font-weight: 500;
}

.detail-sec {
  margin: 32rpx 24rpx 0;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.ds-header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20rpx;
}
.ds-line {
  width: 60rpx;
  height: 2rpx;
  background: #e2e8f0;
}
.ds-title {
  font-size: 26rpx;
  font-weight: 700;
  color: #64748b;
}
.ds-body {
  background: #ffffff;
  border-radius: 20rpx;
  padding: 28rpx;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  box-shadow: 0 4rpx 20rpx rgba(15, 23, 42, 0.04);
}
.ds-desc {
  font-size: 26rpx;
  color: #334155;
  line-height: 1.7;
}
.ds-desc.dim {
  color: #94a3b8;
  font-size: 24rpx;
}
.ds-pic {
  width: 100%;
  border-radius: 12rpx;
}

.bottom-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
  background: #ffffff;
  border-top: 1rpx solid #f1f5f9;
  display: flex;
  align-items: center;
  gap: 32rpx;
  padding: 16rpx 32rpx calc(16rpx + env(safe-area-inset-bottom));
  box-shadow: 0 -4rpx 20rpx rgba(15, 23, 42, 0.05);
}
.bb-icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
}
.bb-i {
  font-size: 38rpx;
  line-height: 1.2;
}
.bb-t {
  font-size: 20rpx;
  color: #64748b;
  font-weight: 500;
}
.buy-btn {
  flex: 1;
  background: linear-gradient(135deg, #ff2442 0%, #e11d48 100%);
  border-radius: 999rpx;
  box-shadow: 0 8rpx 24rpx rgba(225, 29, 72, 0.35);
  border: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16rpx 0;
  line-height: 1.2;
  transition: transform 0.15s ease, opacity 0.15s ease;
}
.buy-btn:active {
  transform: scale(0.97);
  opacity: 0.9;
}
.buy-btn-main {
  font-size: 30rpx;
  font-weight: 800;
  color: #ffffff;
}
.buy-btn-sub {
  font-size: 20rpx;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.85);
  margin-top: 4rpx;
}
</style>
