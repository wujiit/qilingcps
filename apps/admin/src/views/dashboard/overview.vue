<template>
  <!-- admin-29 数据看板（重构版）：净收益主卡 + 毛收入/现金支出两个账房 + 4KPI + 趋势 + 来源占比 + 成交额灰行 + 最近订单 -->
  <div class="ov">
    <!-- 顶行：问候 + 时间区间 -->
    <div class="head-row">
      <h2 class="greet">{{ greeting }}，{{ admin?.username ?? '管理员' }}</h2>
      <div class="head-right">
        <span class="scope-pill">数据范围：{{ isPlatform ? `全部站点（${data.sites_count}）` : '我的站点' }}</span>
        <div class="range-tabs">
          <button
            v-for="r in RANGES" :key="r.key"
            class="range-tab" :class="{ active: range === r.key }"
            @click="onRange(r.key)"
          >{{ r.label }}</button>
        </div>
        <el-date-picker
          v-if="range === 'custom'"
          v-model="customRange"
          type="daterange" range-separator="至"
          start-placeholder="开始" end-placeholder="结束"
          value-format="YYYY-MM-DD" size="small" style="width: 220px" :clearable="false"
        />
      </div>
    </div>

    <!-- 主卡：净收益（平台留存） -->
    <div class="hero">
      <div class="hero-label">
        <span class="hero-title">{{ rangeLabel }}净收益（平台留存）</span>
        <span class="hero-tip" :class="deltaCls(headline.net_delta)">{{ deltaText(headline.net_delta) }}</span>
      </div>
      <div class="hero-value">
        <span class="hero-currency">¥</span>
        <span class="hero-num">{{ money(headline.net_income) }}</span>
      </div>
      <div class="hero-sub">
        <span class="sub-part">毛收入 ¥{{ money(headline.gross_income) }}</span>
        <b class="sub-op">−</b>
        <span class="sub-part">现金支出 ¥{{ money(headline.cash_expense) }}</span>
        <template v-if="headline.margin_rate !== null && headline.margin_rate !== undefined">
          <b class="sub-op">=</b>
          <span class="margin-pill">净利率 {{ headline.margin_rate }}%</span>
        </template>
      </div>
    </div>

    <!-- 4 KPI -->
    <div class="kpi-row">
      <div v-for="c in kpiCards" :key="c.key" class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">{{ c.label }}</span>
          <span v-if="c.delta !== null && c.delta !== undefined" class="trend" :class="deltaCls(c.delta, true)">{{ deltaText(c.delta) }}</span>
        </div>
        <div class="kpi-value">
          {{ c.unit === '单' ? c.value : `¥ ${money(c.value)}` }}<i v-if="c.unit === '单'"> 单</i>
        </div>
        <div class="kpi-sub">{{ c.sub }}</div>
      </div>
    </div>

    <!-- 两个账房 -->
    <div class="ledger-row">
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">毛收入业务线账房</span>
          <span class="panel-total">毛收入合计 <b>¥{{ money(gross.total) }}</b></span>
        </div>
        <div v-for="it in gross.items" :key="it.key" class="ledger-item">
          <div class="li-main">
            <span class="li-label">{{ it.label }}</span>
            <span v-if="warnText(it)" class="li-warn" :title="warnTitle(it)">{{ warnText(it) }}</span>
          </div>
          <div class="li-amount">¥{{ money(it.amount) }}</div>
          <div class="li-bar"><span :style="{ width: clampPct(it.share) }" /></div>
          <div class="li-desc">
            {{ it.desc }}
            <template v-if="it.key === 'self_goods' && it.orders">
              · 收款 ¥{{ money(it.receipt) }} − 成本 ¥{{ money(it.cost) }} − 佣金 ¥{{ money(it.commission) }} − 手续费 ¥{{ money(it.fee) }}
            </template>
          </div>
        </div>
        <p v-if="grossIncomplete" class="ledger-warn">
          到店团购有 {{ grossCostMissing }} 单未录商家成本，毛利口径不完整 —— 请到「商品与品牌 → 到店团购管理」补录成本价。
        </p>
      </div>

      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">现金支出账房（真金白银流出）</span>
          <span class="panel-total">现金支出合计 <b>¥{{ money(expense.total) }}</b></span>
        </div>
        <div v-for="it in expense.items" :key="it.key" class="ledger-item" :class="{ 'li-excluded': it.excluded }">
          <div class="li-main">
            <span class="li-label">{{ it.label }}</span>
            <span v-if="it.orders" class="li-cnt">{{ it.orders }} 单</span>
            <span v-if="warnText(it)" class="li-warn" :title="warnTitle(it)">{{ warnText(it) }}</span>
          </div>
          <div class="li-amount">{{ it.excluded ? '不计支出' : `¥${money(it.amount)}` }}</div>
          <div class="li-bar"><span class="out" :style="{ width: clampPct(it.share) }" /></div>
          <div class="li-desc">
            {{ it.desc }}
            <template v-if="it.levels && it.levels.some((l) => l.amount > 0)">
              ·
              <span v-for="(l, li) in it.levels" :key="l.label">{{ l.label }} ¥{{ money(l.amount) }}<span v-if="li < it.levels.length - 1"> / </span></span>
            </template>
          </div>
        </div>
        <!-- 元宝：灰显单列，绝不计入合计（元宝非现金，铁律） -->
        <div class="ingot-row">
          <span class="ingot-label">元宝发放（不计支出）</span>
          <span class="ingot-amt">{{ expense.ingot_issued }} 元宝</span>
        </div>
        <p class="ledger-note">{{ expense.note }}</p>
      </div>
    </div>

    <!-- 趋势 + 来源占比 -->
    <div class="chart-row">
      <div class="panel chart-panel">
        <div class="panel-head">
          <span class="panel-title">收益趋势</span>
          <div class="legend-inline">
            <span><i class="sw sw-gross" />毛收入</span>
            <span><i class="sw sw-out" />现金支出</span>
          </div>
        </div>
        <div class="bars">
          <div v-for="(b, i) in bars" :key="i" class="bar-col" :title="barTitle(b)">
            <div class="bar-stack">
              <div class="bar gross" :style="{ height: pct(b.gross) + '%' }" />
              <div class="bar out" :style="{ height: pct(b.expense) + '%' }" />
            </div>
            <span class="bar-label">{{ b.label }}</span>
          </div>
        </div>
        <p class="chart-foot">
          区间合计：毛收入 ¥{{ money(sumTrend('gross')) }} · 现金支出 ¥{{ money(sumTrend('expense')) }} · 净收益 ¥{{ money(sumTrend('net')) }}
        </p>
      </div>

      <div class="panel donut-panel">
        <div class="panel-head"><span class="panel-title">毛收入来源占比</span></div>
        <div class="donut-wrap">
          <div class="donut" :style="{ background: donutCss }">
            <div class="donut-hole">
              <span class="donut-num">¥{{ money(cpsTotal) }}</span>
              <span class="donut-cap">毛收入</span>
            </div>
          </div>
          <div class="legend">
            <div v-for="(c, i) in sourceLegend" :key="c.key" class="legend-item">
              <span class="dot" :style="{ background: DONUT_COLORS[i % DONUT_COLORS.length] }" />
              <span class="legend-name">{{ c.label }}</span>
              <span class="legend-pct">{{ c.pct }}%</span>
            </div>
            <p v-if="!sources.length" class="legend-empty">该区间暂无毛收入</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 成交额（灰行：非平台收入，不可与收益混算） -->
    <div class="gmv-row">
      <span class="gmv-title">成交额（蚂蚁星球平台口径） ¥{{ money(gmv.total) }}</span>
      <span v-if="gmv.delta !== null && gmv.delta !== undefined" class="gmv-delta" :class="deltaCls(gmv.delta)">{{ deltaText(gmv.delta) }}</span>
      <p class="gmv-note">{{ gmv.note }}</p>
    </div>

    <!-- 最近订单 -->
    <div class="panel orders-panel">
      <div class="panel-head">
        <span class="panel-title">最近订单</span>
        <el-link type="primary" :underline="false" @click="onAllOrders">查看全部 &gt;</el-link>
      </div>
      <el-table :data="data.recent_orders" size="large" :header-cell-style="{ background: 'var(--ql-border-light, #f8fafc)', color: 'var(--ql-text-primary, #0f172a)', fontWeight: 600 }">
        <el-table-column prop="order_sn" label="订单号" width="200" show-overflow-tooltip />
        <el-table-column label="商品" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">{{ row.title || '—' }}</template>
        </el-table-column>
        <el-table-column label="站点" width="105" show-overflow-tooltip>
          <template #default="{ row }">{{ row.site_name }}</template>
        </el-table-column>
        <el-table-column label="渠道" width="95">
          <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
        </el-table-column>
        <el-table-column label="成交额" width="95" align="right">
          <template #default="{ row }"><span class="money-muted">¥{{ money(row.pay_price) }}</span></template>
        </el-table-column>
        <!-- 决策#38：收益一律显示佣金口径，成交额单独一列且弱化 -->
        <el-table-column label="佣金" width="95" align="right">
          <template #default="{ row }"><span class="money">¥{{ money(row.commission) }}</span></template>
        </el-table-column>
        <el-table-column label="下单时间" width="140">
          <template #default="{ row }"><span class="otime">{{ fmtTime(row.paid_at ?? row.settled_at) }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <span class="st" :class="statusCls(row)">{{ statusText(row) }}</span>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!data.recent_orders.length" description="暂无订单" :image-size="60" />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { adminApi } from '../../lib/api';

const emit = defineEmits(['kpi', 'go']);
const admin = JSON.parse(localStorage.getItem('fyt_admin_info') ?? 'null');
const isPlatform = admin?.role === 'platform_admin';

const RANGES = [
  { key: 'today', label: '今日' },
  { key: 'yesterday', label: '昨日' },
  { key: '7d', label: '近 7 日' },
  { key: '30d', label: '近 30 日' },
  { key: 'custom', label: '自定义' },
];
const RANGE_LABEL = { today: '今日', yesterday: '昨日', '7d': '近 7 日', '30d': '近 30 日', custom: '区间' };

const range = ref('today');
const customRange = ref([]);

const data = reactive({
  sites_count: 0, range: {}, headline: {},
  gross: { items: [], total: 0 }, expense: { items: [], total: 0, ingot_issued: 0, note: '' },
  kpi: [], trend: [], sources: [], gmv_reference: { total: 0, delta: null, note: '' },
  ingot: {}, recent_orders: [],
});

const gross = computed(() => data.gross ?? { items: [], total: 0 });
const expense = computed(() => data.expense ?? { items: [], total: 0, ingot_issued: 0, note: '' });
const headline = computed(() => data.headline ?? {});
const gmv = computed(() => data.gmv_reference ?? { total: 0, delta: null, note: '' });
const trend = computed(() => data.trend ?? []);
const sources = computed(() => data.sources ?? []);

const rangeLabel = computed(() => RANGE_LABEL[range.value] ?? '区间');
const cpsTotal = computed(() => sources.value.reduce((a, s) => a + Number(s.amount || 0), 0));
const grossIncomplete = computed(() => gross.value.items.some((i) => i.key === 'self_goods' && !i.ready));
const grossCostMissing = computed(() => gross.value.items.find((i) => i.key === 'self_goods')?.cost_missing ?? 0);

const hour = new Date().getHours();
const greeting = hour < 6 ? '凌晨好' : hour < 12 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

const DONUT_COLORS = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
const PROVIDER_LABEL = {
  self: '到店团购', jd: '京东', tb: '淘宝', pdd: '拼多多', vip: '唯品会', fzy: '飞猪', ks: '快手',
  meituan: '美团', local: '本地生活', didi: '滴滴', eleme: '饿了么',
  dc: '点餐', movie: '电影票', recharge: '权益直充', liucard: '流量卡', other: '其他', pf: '其他',
};

const money = (n) => Number(n ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const providerLabel = (p) => PROVIDER_LABEL[p] ?? p ?? '—';
const clampPct = (v) => `${Math.max(0, Math.min(100, Number(v ?? 0)))}%`;

/** 环比：null = 基期为 0（显示「新增」，不显示 +∞）；inverse=true 用于支出类（涨=不好） */
function deltaCls(v, inverse = false) {
  if (v === null || v === undefined) return 'flat';
  const up = Number(v) >= 0;
  return (inverse ? !up : up) ? 'good' : 'bad';
}
function deltaText(v) {
  if (v === null || v === undefined) return '新增';
  return `${Number(v) >= 0 ? '↑' : '↓'} ${Math.abs(Number(v))}%`;
}

/** 未就绪行的原因（都是真实情况，不是占位符） */
function warnText(item) {
  if (item.key === 'dist_commission' && !item.ready) return '待接入';
  if (item.key === 'withdraw' && !item.ready) return '待接入';
  if (item.key === 'pay_fee' && !item.ready) return '无实收';
  if (item.key === 'self_goods' && !item.ready) return '成本待录';
  return '';
}
function warnTitle(item) {
  if (item.key === 'dist_commission') return 'commission_flow 三级拆分明细表当前 0 行，此金额是真实 0，不是没算';
  if (item.key === 'withdraw') return 'withdraw 表当前 0 行，此金额是真实 0，不是没算';
  if (item.key === 'pay_fee') return '该区间内自营单无微信支付流水（CPS 钱不经我手），金额为真实 0';
  if (item.key === 'self_goods') return `${item.cost_missing} 单自营订单未录商家成本，毛利口径不完整`;
  return '';
}

const kpiCards = computed(() => (data.kpi ?? []).map((c) => ({ ...c, value: Number(c.value ?? 0) })));

/** 双柱（毛收入 / 现金支出）同轴；净收益以区间合计与 tooltip 呈现 */
const bars = computed(() => trend.value.map((x) => ({
  label: String(x.label),
  gross: Number(x.gross ?? 0),
  expense: Number(x.expense ?? 0),
  net: Number(x.net ?? 0),
})));
const trendMax = computed(() => Math.max(...bars.value.map((b) => Math.max(b.gross, b.expense)), 1));
function pct(v) {
  return Math.max(2, Math.min(100, (Math.abs(Number(v)) / trendMax.value) * 100));
}
function barTitle(b) {
  return `${b.label}\n毛收入 ¥${money(b.gross)}\n现金支出 ¥${money(b.expense)}\n净收益 ¥${money(b.net)}`;
}
function sumTrend(field) {
  return bars.value.reduce((a, x) => a + Number(x[field] ?? 0), 0);
}

const sourceLegend = computed(() => {
  const total = cpsTotal.value || 1;
  return sources.value.map((s) => ({ ...s, pct: Math.round((Number(s.amount || 0) / total) * 100) }));
});
const donutCss = computed(() => {
  const total = cpsTotal.value || 1;
  let acc = 0;
  const stops = sources.value.map((s, i) => {
    const from = (acc / total) * 100;
    acc += Number(s.amount || 0);
    return `${DONUT_COLORS[i % DONUT_COLORS.length]} ${from}% ${(acc / total) * 100}%`;
  });
  return stops.length ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(#e2e8f0 0% 100%)';
});

function statusText(row) {
  if (row.refund_status === 'refunded') return '已退款';
  if (row.fulfill_status === 'verified' || row.fulfill_status === 'used') return '已核销';
  return { created: '待付款', paid: '结算中', settled: '已结算', closed: '已关闭' }[row.platform_status] ?? row.platform_status ?? '—';
}
function statusCls(row) {
  if (row.refund_status === 'refunded') return 'st-refund';
  if (row.fulfill_status === 'verified' || row.fulfill_status === 'used') return 'st-ok';
  if (row.platform_status === 'settled') return 'st-ok';
  if (row.platform_status === 'closed') return 'st-closed';
  return 'st-wait';
}

/** 下单时间：YYYY-MM-DD HH:mm */
function fmtTime(t) {
  if (!t) return '—';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function load() {
  try {
    const qs = new URLSearchParams({ range: range.value });
    if (range.value === 'custom' && customRange.value?.length === 2) {
      qs.set('from', customRange.value[0]);
      qs.set('to', customRange.value[1]);
    }
    const d = await adminApi(`/admin/dashboard/summary?${qs}`);
    Object.assign(data, d);
    // 侧栏「订单管理」角标：待结算单数（口径与看板一致）
    const unsettled = (d.kpi ?? []).find((c) => c.key === 'unsettled');
    emit('kpi', { pending_orders: Number(unsettled?.value ?? 0) });
  } catch (e) {
    ElMessage.error(e.message ?? '看板数据加载失败');
  }
}

function onRange(key) {
  range.value = key;
  if (key === 'custom' && customRange.value.length !== 2) {
    // 默认给近 7 天，避免面对空选择器
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = new Date();
    const f = new Date(t);
    f.setDate(t.getDate() - 6);
    customRange.value = [ymd(f), ymd(t)];
  }
  load();
}

function onAllOrders() {
  emit('go', 'orderlist');
}

onMounted(load);
</script>

<style scoped>
.ov { display: flex; flex-direction: column; gap: 14px; }

/* 顶行 */
.head-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.greet { font-size: 20px; font-weight: 800; color: var(--ql-text-primary, #0f172a); margin: 0; }
.head-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.scope-pill {
  background: var(--ql-card-bg, #fff); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 999px;
  font-size: 12.5px; font-weight: 600; color: var(--ql-text-secondary, #475569); padding: 5px 14px;
}
.range-tabs { display: flex; gap: 4px; background: var(--ql-card-bg, #fff); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 999px; padding: 3px; }
.range-tab {
  border: none; background: transparent; cursor: pointer;
  font-size: 12.5px; font-weight: 600; color: var(--ql-text-secondary, #64748b);
  border-radius: 999px; padding: 5px 12px; transition: all 0.15s ease;
}
.range-tab.active { background: var(--ql-color-primary, #4f46e5); color: #fff; box-shadow: 0 2px 6px var(--ql-color-primary-ring, rgba(79, 70, 229, 0.25)); }

/* 主卡：现代化高质感看板卡片 */
.hero {
  position: relative;
  background: var(--ql-hero-bg, #ffffff);
  border: 1px solid var(--ql-hero-border, var(--ql-border-default, #e2e8f0));
  border-radius: 16px;
  padding: 24px 28px;
  color: var(--ql-hero-text, var(--ql-text-primary, #0f172a));
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.03), 0 8px 20px -4px rgba(15, 23, 42, 0.05);
  transition: all 0.2s ease;
  overflow: hidden;
}
.hero::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--ql-color-primary) 0%, var(--ql-color-secondary, var(--ql-color-primary)) 100%);
  border-radius: 16px 16px 0 0;
}
.hero-label {
  display: flex;
  align-items: center;
  gap: 10px;
}
.hero-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ql-text-secondary, #475569);
}
.hero-tip {
  font-size: 11.5px;
  font-weight: 700;
  border-radius: 999px;
  padding: 2px 9px;
  line-height: 1.4;
}
.hero-tip.good {
  background: #ecfdf5;
  color: #059669;
  border: 1px solid #d1fae5;
}
.hero-tip.bad {
  background: #fef2f2;
  color: #dc2626;
  border: 1px solid #fee2e2;
}
.hero-tip.flat {
  background: #f1f5f9;
  color: #64748b;
  border: 1px solid #e2e8f0;
}
.hero-value {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin: 10px 0 8px;
}
.hero-currency {
  font-size: 24px;
  font-weight: 700;
  color: var(--ql-color-primary, #4f46e5);
}
.hero-num {
  font-size: 38px;
  font-weight: 800;
  color: var(--ql-text-primary, #0f172a);
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.hero-sub {
  font-size: 13px;
  color: var(--ql-text-secondary, #64748b);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.sub-op {
  margin: 0 4px;
  font-weight: 700;
  color: var(--ql-text-muted, #94a3b8);
}
.margin-pill {
  background: var(--ql-color-primary-light, #eef2ff);
  color: var(--ql-color-primary, #4f46e5);
  font-weight: 700;
  font-size: 12px;
  padding: 1px 8px;
  border-radius: 6px;
  margin-left: 2px;
}

/* KPI */
.kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.kpi-card { background: var(--ql-card-bg, #fff); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 14px; padding: 16px 18px; box-shadow: var(--ql-shadow-sm, 0 1px 2px rgba(0,0,0,0.04)); transition: all 0.2s; }
.kpi-card:hover { border-color: var(--ql-color-primary, #4f46e5); transform: translateY(-1px); }
.kpi-head { display: flex; align-items: center; justify-content: space-between; }
.kpi-label { font-size: 13px; color: var(--ql-text-secondary, #64748b); font-weight: 600; }
.trend { font-size: 11.5px; font-weight: 700; border-radius: 999px; padding: 2px 9px; }
.trend.good { background: var(--ql-color-primary-light, #eef2ff); color: var(--ql-color-primary, #4f46e5); }
.trend.bad { background: #fee2e2; color: #dc2626; }
.trend.flat { background: #f1f5f9; color: #64748b; }
.kpi-value { font-size: 24px; font-weight: 800; color: var(--ql-text-primary, #0f172a); margin: 7px 0 3px; font-variant-numeric: tabular-nums; }
.kpi-value i { font-size: 13px; font-weight: 600; font-style: normal; color: var(--ql-text-muted, #94a3b8); }
.kpi-sub { font-size: 12px; color: var(--ql-text-muted, #94a3b8); }

/* 账房 */
.ledger-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.panel { background: var(--ql-card-bg, #fff); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 16px; padding: 18px 20px; box-shadow: var(--ql-shadow-sm, 0 1px 2px rgba(0,0,0,0.04)); }
.panel-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.panel-title { font-size: 15px; font-weight: 700; color: var(--ql-text-primary, #0f172a); }
.panel-total { font-size: 13px; color: var(--ql-text-secondary, #64748b); }
.panel-total b { color: var(--ql-color-primary, #4f46e5); font-size: 15px; margin-left: 4px; font-weight: 800; }
.ledger-item { padding: 10px 0; border-top: 1px dashed var(--ql-border-light, #f1f5f9); }
.ledger-item:first-of-type { border-top: none; padding-top: 0; }
.li-main { display: flex; align-items: center; gap: 8px; }
.li-label { font-size: 13.5px; font-weight: 600; color: var(--ql-text-primary, #0f172a); }
.li-warn {
  font-size: 11px; font-weight: 700; color: #ea580c;
  border: 1px dashed #fdba74; border-radius: 999px; padding: 1px 8px; cursor: help; background: #fff7ed;
}
.li-amount { font-size: 19px; font-weight: 800; color: var(--ql-text-primary, #0f172a); margin: 3px 0 5px; font-variant-numeric: tabular-nums; }
.li-bar { height: 6px; background: var(--ql-border-light, #f1f5f9); border-radius: 999px; overflow: hidden; }
.li-bar span { display: block; height: 100%; background: var(--ql-color-primary, #4f46e5); border-radius: 999px; }
.li-bar span.out { background: #f59e0b; }
.li-desc { font-size: 12px; color: var(--ql-text-muted, #94a3b8); margin-top: 5px; }
.li-excluded { opacity: 0.62; }
.li-excluded .li-label { color: var(--ql-text-muted, #94a3b8); }
.li-excluded .li-amount { font-size: 13px; font-weight: 700; color: var(--ql-text-muted, #94a3b8); }
.li-excluded .li-bar { display: none; }
.li-cnt { font-size: 11px; color: var(--ql-text-secondary, #64748b); background: var(--ql-border-light, #f1f5f9); border-radius: 999px; padding: 1px 8px; font-weight: 600; }
.ledger-warn { margin: 12px 0 0; font-size: 12px; color: #dc2626; background: #fef2f2; border-radius: 10px; padding: 10px 12px; border: 1px solid #fee2e2; }
.ledger-note { margin: 12px 0 0; font-size: 12px; color: var(--ql-text-muted, #94a3b8); }
.ingot-row {
  display: flex; align-items: center; justify-content: space-between;
  margin-top: 12px; padding: 10px 14px;
  background: var(--ql-border-light, #f8fafc); border-radius: 10px; border: 1px dashed var(--ql-border-default, #e2e8f0);
}
.ingot-label { font-size: 12.5px; color: var(--ql-text-secondary, #64748b); font-weight: 600; }
.ingot-amt { font-size: 13px; color: var(--ql-text-primary, #0f172a); font-weight: 700; }

/* 图表 */
.chart-row { display: grid; grid-template-columns: 1fr 330px; gap: 14px; }
.legend-inline { display: flex; gap: 14px; font-size: 12px; color: var(--ql-text-secondary, #64748b); }
.legend-inline span { display: flex; align-items: center; gap: 5px; }
.sw { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
.sw-gross { background: var(--ql-color-primary, #4f46e5); }
.sw-out { background: #f59e0b; }
.bars { display: flex; align-items: flex-end; gap: 8px; height: 175px; padding-top: 8px; }
.bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; min-width: 0; }
.bar-stack { display: flex; flex-direction: column; justify-content: flex-end; width: 100%; max-width: 30px; height: 100%; }
.bar { width: 100%; }
.bar.gross { background: var(--ql-color-primary, #4f46e5); opacity: 0.85; border-radius: 5px 5px 0 0; }
.bar.out { background: #f59e0b; opacity: 0.85; border-radius: 0 0 5px 5px; }
.bar-label { font-size: 10.5px; color: var(--ql-text-muted, #94a3b8); margin-top: 6px; white-space: nowrap; }
.chart-foot { margin: 12px 0 0; font-size: 12px; color: var(--ql-text-secondary, #64748b); }

.donut-wrap { display: flex; align-items: center; gap: 18px; }
.donut { width: 128px; height: 128px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.donut-hole {
  width: 76px; height: 76px; border-radius: 50%; background: #fff;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
}
.donut-num { font-size: 14px; font-weight: 800; color: var(--ql-text-primary, #0f172a); }
.donut-cap { font-size: 10px; color: var(--ql-text-muted, #94a3b8); }
.legend { flex: 1; display: flex; flex-direction: column; gap: 8px; }
.legend-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.dot { width: 9px; height: 9px; border-radius: 2px; flex-shrink: 0; }
.legend-name { color: var(--ql-text-primary, #0f172a); font-weight: 500; }
.legend-pct { margin-left: auto; color: var(--ql-text-secondary, #64748b); font-weight: 700; }
.legend-empty { font-size: 12px; color: var(--ql-text-muted, #94a3b8); margin: 0; }

/* 成交额灰行：非平台收入，不可与收益混算 */
.gmv-row { background: var(--ql-border-light, #f8fafc); border: 1px dashed var(--ql-border-default, #cbd5e1); border-radius: 14px; padding: 14px 18px; color: var(--ql-text-secondary, #64748b); }
.gmv-title { font-size: 14px; font-weight: 700; color: var(--ql-text-primary, #0f172a); }
.gmv-delta { font-size: 12px; font-weight: 700; margin-left: 10px; }
.gmv-delta.good { color: #10b981; }
.gmv-delta.bad { color: #ef4444; }
.gmv-delta.flat { color: #64748b; }
.gmv-note { margin: 6px 0 0; font-size: 12px; line-height: 1.5; color: var(--ql-text-muted, #94a3b8); }

/* 最近订单 */
.money { color: var(--ql-color-primary, #4f46e5); font-weight: 700; font-variant-numeric: tabular-nums; }
.money-muted { color: var(--ql-text-muted, #94a3b8); font-weight: 500; font-variant-numeric: tabular-nums; }
.otime { font-size: 12px; color: var(--ql-text-secondary, #64748b); font-variant-numeric: tabular-nums; white-space: nowrap; }
.st { font-size: 11.5px; font-weight: 600; border-radius: 999px; padding: 3px 11px; }
.st-ok { background: #ecfdf5; color: #059669; }
.st-wait { background: #fffbeb; color: #d98c0a; }
.st-closed { background: #f1f5f9; color: #64748b; }
.st-refund { background: #fef2f2; color: #dc2626; }
</style>
