<template>
  <view class="f-feed">
    <view class="feed-head">
      <view class="title-wrap">
        <text class="feed-title">{{ title }}</text>
        <text class="feed-tag">大额券 · 高返利</text>
      </view>
      <text class="feed-more-link">{{ more_text }}</text>
    </view>

    <!-- 平台切换 Tab：高亮药丸胶囊 + 独立品牌色系 + 响应式触控反馈 -->
    <view v-if="tabs.length > 1" class="feed-tabs-scroll">
      <view class="feed-tabs">
        <view
          v-for="t in tabs"
          :key="t.key"
          class="feed-tab"
          :class="{ active: t.key === activeTab }"
          :style="t.key === activeTab ? { background: t.gradient, boxShadow: '0 6rpx 18rpx ' + t.shadow, color: '#ffffff' } : {}"
          @click="switchTab(t.key)"
        >
          <text
            class="tab-badge"
            :style="{
              backgroundColor: t.key === activeTab ? 'rgba(255,255,255,0.25)' : t.color,
              color: '#ffffff'
            }"
          >{{ t.icon }}</text>
          <text class="tab-text">{{ t.label }}</text>
        </view>
      </view>
    </view>

    <!-- 异常状态（带重新加载保护） -->
    <view v-if="error && !items.length" class="feed-state error">
      <text class="err-icon">⚠️</text>
      <text class="err-msg">{{ error }}</text>
      <view class="retry-btn" @click.stop="retryLoad"><text>点击重试</text></view>
    </view>

    <!-- 空数据 -->
    <view v-else-if="!loading && !items.length" class="feed-state empty">
      <text class="empty-icon">📦</text>
      <text class="empty-msg">{{ activeTab === 'self' ? '到店团购商品暂未上架' : '该分类暂未获取到商品，请稍后再试' }}</text>
      <view class="retry-btn retry-subtle" @click.stop="retryLoad"><text>重新获取</text></view>
    </view>

    <!-- 商品瀑布流网格（现代双列流体排版） -->
    <view v-if="items.length" class="feed-grid" :class="{ big: isBigLayout, dimmed: loading }">
      <view
        v-for="g in items"
        :key="g.id"
        class="goods-card"
        @click="onTap(g)"
      >
        <view class="pic-wrap">
          <image class="goods-pic" :src="g.pic" mode="aspectFill" lazy-load />
          <!-- 平台标识角标：动态对齐商品所属平台 -->
          <view
            class="plat-tag"
            :class="g._platform || activeTab"
            :style="{ backgroundColor: getPlatformColor(g._platform || activeTab) }"
          >
            <text>{{ getPlatformName(g._platform || activeTab) }}</text>
          </view>
          <view v-if="showBadge" class="goods-badge"><text>到店团购</text></view>
        </view>

        <view class="goods-body">
          <text class="goods-title">{{ g.title }}</text>
          
          <view class="goods-price-row">
            <view class="price-box">
              <text class="price-symbol">¥</text>
              <text class="goods-final">{{ formatPrice(g.finalPrice ?? g.price) }}</text>
            </view>
            <view v-if="g.coupon" class="goods-coupon">
              <text class="coupon-txt">券 ¥{{ g.coupon }}</text>
            </view>
          </view>

          <view class="goods-sub-row">
            <text v-if="g.price && g.price > (g.finalPrice ?? g.price)" class="goods-origin">¥{{ g.price }}</text>
            <text v-if="g.sales" class="goods-sales">已售 {{ formatSales(g.sales) }}</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 首次加载中占位（无旧数据时展示优雅骨架动画） -->
    <view v-if="loading && !items.length" class="feed-state loading">
      <view class="feed-loading-spinner" />
      <text class="loading-txt">正在拉取全网精选好物…</text>
    </view>

    <!-- 加载更多按钮 -->
    <view v-if="canLoadMore" class="feed-more" @click.stop="load(true)">
      <text v-if="loading">加载中…</text>
      <text v-else>点击加载更多商品 ▾</text>
    </view>
  </view>
</template>

<script>
/**
 * f-goods-feed 商品流组件（极致视觉 + 全链路状态守卫重构版）：
 * 1. 彻底解决切 Tab 转圈卡死 / 异步竞态数据覆盖问题（带 ReqSeq 序列守卫 + 内存 TabCache 瞬切）
 * 2. 彻底解决 Tab 视觉激活态卡在京东红问题（各平台独立品牌色渐变 + 柔光光晕 + 动态装修无缝适配）
 * 3. 增强自定义装修支持：深度监听 dataSource 与 tabSwitch 变化，支持任意平台排列组合与自定义扩展
 */
const PLATFORM_METAS = {
  tb: {
    label: '淘宝天猫',
    icon: '淘',
    color: '#ff5000',
    gradient: 'linear-gradient(135deg, #ff6000 0%, #ff5000 100%)',
    shadow: 'rgba(255, 80, 0, 0.35)',
    name: '淘宝',
  },
  jd: {
    label: '京东精选',
    icon: 'JD',
    color: '#e1251b',
    gradient: 'linear-gradient(135deg, #e1251b 0%, #c91523 100%)',
    shadow: 'rgba(225, 37, 27, 0.35)',
    name: '京东',
  },
  pdd: {
    label: '拼多多',
    icon: '拼',
    color: '#e02e24',
    gradient: 'linear-gradient(135deg, #e02e24 0%, #bd1a14 100%)',
    shadow: 'rgba(224, 46, 36, 0.35)',
    name: '拼多多',
  },
  vip: {
    label: '唯品特卖',
    icon: '唯',
    color: '#f10180',
    gradient: 'linear-gradient(135deg, #f10180 0%, #d8006f 100%)',
    shadow: 'rgba(241, 1, 128, 0.35)',
    name: '唯品会',
  },
  self: {
    label: '到店生活',
    icon: '店',
    color: '#ea580c',
    gradient: 'linear-gradient(135deg, #ff6b00 0%, #ea580c 100%)',
    shadow: 'rgba(234, 88, 12, 0.35)',
    name: '自营',
  },
};

export default {
  name: 'FGoodsFeed',
  props: {
    title: { type: String, default: '爆款精选' },
    more_text: { type: String, default: '全部商品 >' },
    page_size: { type: Number, default: 10 },
    layout: { type: String, default: 'grid' },
    badge: { type: Boolean, default: false },
    dataSource: { type: Object, default: null },
    tabSwitch: { type: Array, default: null },
  },
  inject: { fytFetcher: { default: null } },
  data() {
    return {
      tabs: [],
      activeTab: '',
      items: [],
      page: 1,
      hasMore: false,
      loading: false,
      error: '',
    };
  },
  computed: {
    canLoadMore() {
      return this.hasMore && this.activeTab !== 'tb';
    },
    isBigLayout() {
      return (this.dataSource?.mode ?? '') === 'self' && this.layout === 'big';
    },
    showBadge() {
      return (this.dataSource?.mode ?? '') === 'self' && this.badge;
    },
  },
  watch: {
    dataSource: {
      deep: true,
      handler() {
        this.initTabs();
      },
    },
    tabSwitch: {
      deep: true,
      handler() {
        this.initTabs();
      },
    },
  },
  created() {
    this._reqSeq = 0;
    this._tabCache = {};
    this.initTabs();
    this.load(false);
  },
  methods: {
    initTabs() {
      if ((this.dataSource?.mode ?? '') === 'self') {
        this.tabs = [];
        this.activeTab = 'self';
        return;
      }

      const rawTabs =
        this.dataSource?.params?.tabs ??
        this.dataSource?.tabs ??
        this.tabSwitch ?? ['jd', 'tb', 'pdd', 'vip', 'self'];

      const customMap = this.dataSource?.params?.custom_tabs || {};

      this.tabs = rawTabs.map((item) => {
        const key = typeof item === 'string' ? item : item?.key;
        const custom = (typeof item === 'object' ? item : null) || customMap[key];
        const meta = PLATFORM_METAS[key] || {
          label: custom?.label || (key === 'self' ? '到店生活' : key),
          icon: custom?.icon || (key ? key.slice(0, 1).toUpperCase() : '特'),
          color: custom?.color || '#ff2442',
          gradient: custom?.gradient || 'linear-gradient(135deg, var(--fyt-primary, #ff2442) 0%, #e11d48 100%)',
          shadow: custom?.shadow || 'rgba(225, 29, 72, 0.35)',
          name: custom?.name || key,
        };

        return {
          key,
          label: custom?.label || meta.label,
          icon: custom?.icon || meta.icon,
          color: custom?.color || meta.color,
          gradient: custom?.gradient || meta.gradient,
          shadow: custom?.shadow || meta.shadow,
        };
      });

      // 保持当前选中的合法性：如果已有选中的 activeTab 且仍然存在于 tabs 中，坚决保留！
      const hasCurrent = this.tabs.some((t) => t.key === this.activeTab);
      if (!hasCurrent && this.tabs.length > 0) {
        this.activeTab = this.tabs[0].key;
      }
    },
    getPlatformName(p) {
      return PLATFORM_METAS[p]?.name || '特惠';
    },
    getPlatformColor(p) {
      return PLATFORM_METAS[p]?.color || '#ff2442';
    },
    formatPrice(val) {
      if (val == null || val === '') return '0.00';
      const n = Number(val);
      return n % 1 === 0 ? String(n) : n.toFixed(2);
    },
    formatSales(val) {
      const n = Number(val || 0);
      if (n >= 10000) return (n / 10000).toFixed(1) + '万+';
      return String(n);
    },
    switchTab(key) {
      if (!key || key === this.activeTab) return;

      // 1. 保存当前 tab 的数据缓存
      if (this.activeTab && this.items.length) {
        this._tabCache[this.activeTab] = {
          items: [...this.items],
          page: this.page,
          hasMore: this.hasMore,
        };
      }

      // 2. 立即切换当前 activeTab，高亮药丸瞬时移位
      this.activeTab = key;
      this.error = '';

      // 3. 检查是否有缓存数据：有缓存则瞬间切换，提供丝滑 0 延迟体验；无缓存则拉取
      const cached = this._tabCache[key];
      if (cached && cached.items && cached.items.length) {
        this.items = cached.items;
        this.page = cached.page;
        this.hasMore = cached.hasMore;
        this.loading = false;
        return;
      }

      this.items = [];
      this.page = 1;
      this.hasMore = false;
      this.load(false);
    },
    retryLoad() {
      if (this.activeTab && this._tabCache) {
        delete this._tabCache[this.activeTab];
      }
      this.load(false);
    },
    async load(append = false) {
      if (!this.fytFetcher) return;

      const currentTab = this.activeTab;
      const seq = ++this._reqSeq;
      const pageToFetch = append ? this.page + 1 : 1;
      const path = currentTab === 'self'
        ? `/api/goods/self/list?page=${pageToFetch}&size=${this.page_size}`
        : `/api/goods/${currentTab}/list?page=${pageToFetch}&size=${this.page_size}`;

      this.loading = true;
      this.error = '';

      try {
        // 设置 10s 超时保护，避免第三方接口卡住导致一直在转圈
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('商品拉取超时，请检查网络或配置')), 10000)
        );

        const d = await Promise.race([this.fytFetcher(path), timeoutPromise]);

        // 异步竞态守卫：如果用户已经切换到其他 Tab 或触发了新请求，废弃旧响应，严禁覆盖
        if (seq !== this._reqSeq || currentTab !== this.activeTab) {
          return;
        }

        const rawItems = d?.items ?? [];
        // 为商品标记所属平台，确保角标与转链精确无误
        const taggedItems = rawItems.map((item) => ({
          ...item,
          _platform: currentTab,
        }));

        this.page = pageToFetch;
        this.items = append ? this.items.concat(taggedItems) : taggedItems;
        this.hasMore = Boolean(d?.hasMore);

        // 同步写入 Tab 缓存
        this._tabCache[currentTab] = {
          items: [...this.items],
          page: this.page,
          hasMore: this.hasMore,
        };
      } catch (e) {
        // 同样受竞态守卫保护
        if (seq !== this._reqSeq || currentTab !== this.activeTab) {
          return;
        }
        this.error = e.message || '商品加载失败，请检查网络或授权';
      } finally {
        if (seq === this._reqSeq && currentTab === this.activeTab) {
          this.loading = false;
        }
      }
    },
    onTap(g) {
      this.$emit('goods-tap', { item: g, platform: g._platform || this.activeTab });
    },
  },
};
</script>

<style scoped>
.f-feed {
  background: var(--fyt-surface, #ffffff);
  border: 1rpx solid var(--fyt-border-strong, #f1f5f9);
  border-radius: var(--fyt-radius-lg, 20rpx);
  padding: 24rpx;
  box-shadow: 0 4rpx 20rpx rgba(15, 23, 42, 0.04);
}

.feed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.title-wrap {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.feed-title {
  font-size: 32rpx;
  font-weight: 900;
  color: var(--fyt-text, #0f172a);
  letter-spacing: -0.5rpx;
}

.feed-tag {
  font-size: 20rpx;
  font-weight: 700;
  color: #ff2442;
  background: #ffe4e6;
  padding: 2rpx 10rpx;
  border-radius: 6rpx;
}

.feed-more-link {
  font-size: 23rpx;
  color: var(--fyt-text-3, #94a3b8);
  font-weight: 500;
}

/* 平台 Tab 滚动横条 */
.feed-tabs-scroll {
  margin: 16rpx 0 20rpx;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.feed-tabs-scroll::-webkit-scrollbar {
  display: none;
}

.feed-tabs {
  display: flex;
  gap: 14rpx;
  padding: 6rpx 2rpx;
  width: max-content;
}

.feed-tab {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 12rpx 24rpx;
  border-radius: 999rpx;
  background: #f1f5f9;
  color: #475569;
  font-size: 25rpx;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
  white-space: nowrap;
  user-select: none;
  box-sizing: border-box;
  border: 1rpx solid rgba(0, 0, 0, 0.04);
}

/* 触压即刻微缩反馈 */
.feed-tab:active {
  transform: scale(0.94);
  opacity: 0.88;
}

/* 选中高亮态：饱满动态渐变 + 柔光阴影 + 微放大 */
.feed-tab.active {
  font-weight: 800;
  transform: scale(1.03);
  border-color: transparent;
}

.tab-badge {
  font-size: 19rpx;
  font-weight: 900;
  padding: 2rpx 8rpx;
  border-radius: 6rpx;
  line-height: 1.2;
  pointer-events: none;
}

.tab-text {
  pointer-events: none;
}

/* 状态展示 */
.feed-state {
  border-radius: 16rpx;
  padding: 48rpx 20rpx;
  margin-top: 14rpx;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
}

.feed-state.error {
  background: #fff1f2;
  color: #e11d48;
}

.feed-state.empty {
  background: #f8fafc;
  color: #64748b;
}

.feed-state.loading {
  background: #f8fafc;
  color: #64748b;
}

.err-icon, .empty-icon {
  font-size: 48rpx;
}

.err-msg, .empty-msg {
  font-size: 25rpx;
  font-weight: 600;
}

.retry-btn {
  margin-top: 8rpx;
  background: #e11d48;
  color: #fff;
  padding: 10rpx 32rpx;
  border-radius: 999rpx;
  font-size: 23rpx;
  font-weight: 700;
  cursor: pointer;
  transition: opacity 0.15s ease;
}
.retry-btn:active {
  opacity: 0.85;
}

.retry-subtle {
  background: #e2e8f0;
  color: #475569;
}

.feed-loading-spinner {
  width: 36rpx;
  height: 36rpx;
  border: 4rpx solid #e2e8f0;
  border-top-color: #ff2442;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.loading-txt {
  font-size: 24rpx;
  color: #94a3b8;
}

/* 双列瀑布流 */
.feed-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-top: 8rpx;
  transition: opacity 0.2s ease;
}

.feed-grid.dimmed {
  opacity: 0.65;
}

.goods-card {
  width: calc(50% - 8rpx);
  box-sizing: border-box;
  background: #ffffff;
  border: 1rpx solid #f1f5f9;
  border-radius: 18rpx;
  overflow: hidden;
  box-shadow: 0 2rpx 10rpx rgba(15, 23, 42, 0.04);
  position: relative;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.goods-card:active {
  transform: scale(0.97);
  box-shadow: 0 1rpx 4rpx rgba(0, 0, 0, 0.04);
}

.pic-wrap {
  position: relative;
  width: 100%;
  height: 330rpx;
  background: #f8fafc;
}

.goods-pic {
  width: 100%;
  height: 100%;
  display: block;
}

.plat-tag {
  position: absolute;
  top: 10rpx;
  left: 10rpx;
  font-size: 19rpx;
  font-weight: 800;
  color: #fff;
  padding: 3rpx 10rpx;
  border-radius: 6rpx;
  backdrop-filter: blur(4px);
  box-shadow: 0 2rpx 6rpx rgba(0, 0, 0, 0.2);
}

.goods-badge {
  position: absolute;
  top: 10rpx;
  right: 10rpx;
  background: #f59e0b;
  color: #fff;
  font-size: 19rpx;
  font-weight: 800;
  padding: 3rpx 10rpx;
  border-radius: 6rpx;
}

.goods-body {
  padding: 16rpx 14rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.goods-title {
  font-size: 26rpx;
  color: #1e293b;
  font-weight: 600;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  height: 72rpx;
}

.goods-price-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6rpx;
}

.price-box {
  display: flex;
  align-items: baseline;
  gap: 2rpx;
}

.price-symbol {
  font-size: 22rpx;
  font-weight: 800;
  color: #ff2442;
}

.goods-final {
  color: #ff2442;
  font-size: 36rpx;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.goods-coupon {
  font-size: 20rpx;
  color: #ff2442;
  background: #ffe4e6;
  border: 1rpx solid #fecdd3;
  border-radius: 6rpx;
  padding: 2rpx 10rpx;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
}

.goods-sub-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-size: 22rpx;
  color: #94a3b8;
  margin-top: 2rpx;
}

.goods-origin {
  text-decoration: line-through;
  color: #cbd5e1;
}

.goods-sales {
  font-size: 21rpx;
  color: #94a3b8;
}

.feed-more {
  margin-top: 24rpx;
  text-align: center;
  padding: 18rpx 0;
  font-size: 25rpx;
  color: #64748b;
  font-weight: 600;
  background: #f8fafc;
  border-radius: 999rpx;
  cursor: pointer;
  transition: all 0.15s ease;
}

.feed-more:active {
  background: #f1f5f9;
  transform: scale(0.98);
}
</style>
