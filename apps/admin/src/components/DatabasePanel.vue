<template>
  <div class="db-panel">
    <!-- 头部工具栏 -->
    <div class="db-header">
      <div class="db-title-wrap">
        <div class="db-badge">PostgreSQL</div>
        <div class="db-title-text">
          <h3 class="db-title">数据库运维与资产面板</h3>
          <p class="db-sub">自建独立服务器数据存储监控 · 容量分析 · 碎片整理 · 进程追踪与备份守护</p>
        </div>
      </div>
      <div class="db-actions">
        <el-button size="default" :loading="loading" @click="fetchData">
          <el-icon><Refresh /></el-icon>
          <span>刷新</span>
        </el-button>
        <el-button type="primary" size="default" :loading="vacuuming" @click="onGlobalAnalyze">
          <el-icon><DataAnalysis /></el-icon>
          <span>一键全库分析</span>
        </el-button>
        <el-button size="default" @click="showCleanDialog = true">
          <el-icon><Delete /></el-icon>
          <span>清理历史日志</span>
        </el-button>
        <el-button size="default" @click="openActivityModal">
          <el-icon><Monitor /></el-icon>
          <span>活跃会话 ({{ overview.connections?.active || 0 }})</span>
        </el-button>
        <el-button size="default" @click="openBackupModal">
          <el-icon><DocumentCopy /></el-icon>
          <span>定时备份脚本</span>
        </el-button>
      </div>
    </div>

    <!-- 4 大核心指标卡片 -->
    <div class="kpi-grid">
      <!-- 物理磁盘总容量 -->
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">物理存储占用</span>
          <span class="kpi-pill safe">状态健康</span>
        </div>
        <div class="kpi-main-val">
          <span class="val-num">{{ overview.totalSizeFormatted || '0 B' }}</span>
        </div>
        <div class="kpi-foot">
          <span>总库名：<code>{{ overview.databaseName || 'postgres' }}</code></span>
          <span>缓存命中率：<b>{{ overview.cacheHitRatio ?? 99.8 }}%</b></span>
        </div>
      </div>

      <!-- 核心表与总行数 -->
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">数据规模</span>
          <span class="kpi-pill info">{{ overview.tableCount || 0 }} 张业务表</span>
        </div>
        <div class="kpi-main-val">
          <span class="val-num">{{ formatNumber(overview.totalLiveRows || 0) }}</span>
          <span class="val-unit">行记录</span>
        </div>
        <div class="kpi-foot">
          <span>业务表覆盖：核心订单/会员/分销/站点</span>
        </div>
      </div>

      <!-- 连接池与并发 -->
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">连接池与并发</span>
          <span class="kpi-pill success">Node pg Pool</span>
        </div>
        <div class="kpi-main-val">
          <span class="val-num">{{ overview.connections?.active || 0 }}</span>
          <span class="val-unit">/ {{ overview.connections?.poolLimit || 10 }} (当前/上限)</span>
        </div>
        <div class="kpi-foot">
          <span>空闲会话：{{ overview.connections?.idle || 0 }} · DB最大承载：{{ overview.connections?.max || 100 }}</span>
        </div>
      </div>

      <!-- 引擎与响应延迟 -->
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">数据库引擎与网络</span>
          <span class="kpi-pill ping" :class="{ warn: overview.pingMs > 50 }">
            Ping {{ overview.pingMs || 1 }} ms
          </span>
        </div>
        <div class="kpi-main-val">
          <span class="val-num text-sm">{{ overview.version || 'PostgreSQL' }}</span>
        </div>
        <div class="kpi-foot">
          <span>运行环境：Linux VPS · TCP 独立直连</span>
        </div>
      </div>
    </div>

    <!-- 数据表资产与体量明细 -->
    <div class="section-card">
      <div class="table-toolbar">
        <div class="filter-left">
          <div class="cat-tabs">
            <button
              v-for="cat in categories"
              :key="cat.key"
              class="cat-tab"
              :class="{ active: selectedCat === cat.key }"
              @click="selectedCat = cat.key"
            >
              {{ cat.label }} ({{ countCategory(cat.key) }})
            </button>
          </div>
          <el-input
            v-model="searchKeyword"
            placeholder="搜索表名或中文含义..."
            clearable
            style="width: 220px;"
          >
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </div>
        <div class="filter-right">
          <span class="sort-tip">排序：</span>
          <el-select v-model="sortBy" style="width: 140px;">
            <el-option label="按总空间降序" value="totalBytes" />
            <el-option label="按记录行数降序" value="rowCount" />
            <el-option label="按数据量降序" value="dataBytes" />
            <el-option label="按索引量降序" value="indexBytes" />
          </el-select>
        </div>
      </div>

      <!-- 表格清单 -->
      <div class="db-table-container">
        <table class="db-table">
          <thead>
            <tr>
              <th style="width: 240px;">数据表名称 / 模块</th>
              <th>业务中文定义 / 用途说明</th>
              <th style="width: 110px; text-align: right;">记录行数</th>
              <th style="width: 240px;">空间占用 (数据 + 索引)</th>
              <th style="width: 140px;">最近分析优化</th>
              <th style="width: 90px; text-align: center;">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in filteredTables" :key="t.name">
              <td>
                <div class="table-name-cell">
                  <span class="t-name">{{ t.name }}</span>
                  <span class="t-cat" :class="t.category">{{ getCategoryLabel(t.category) }}</span>
                </div>
              </td>
              <td>
                <div class="table-desc-cell">
                  <span class="t-label">{{ t.label }}</span>
                  <span class="t-desc">{{ t.desc }}</span>
                </div>
              </td>
              <td style="text-align: right;">
                <span class="num-rows">{{ formatNumber(t.rowCount) }}</span>
              </td>
              <td>
                <div class="size-bar-wrap">
                  <div class="size-info">
                    <b class="size-total">{{ t.totalFormatted }}</b>
                    <span class="size-detail">数据 {{ t.dataFormatted }} + 索引 {{ t.indexFormatted }}</span>
                  </div>
                  <div class="progress-track">
                    <div
                      class="progress-fill"
                      :style="{ width: calcPercent(t.totalBytes) + '%' }"
                    />
                  </div>
                </div>
              </td>
              <td>
                <span class="last-time">{{ formatTime(t.lastAnalyze || t.lastVacuum) }}</span>
              </td>
              <td style="text-align: center;">
                <button
                  class="action-btn"
                  :disabled="vacuumingTable === t.name"
                  @click="onSingleVacuum(t.name)"
                >
                  {{ vacuumingTable === t.name ? '优化中...' : '优化' }}
                </button>
              </td>
            </tr>
            <tr v-if="filteredTables.length === 0">
              <td colspan="6" class="empty-cell">未检索到匹配的数据表</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 活跃查询/会话弹窗 -->
    <el-dialog v-model="showActivityDialog" title="当前活跃数据库会话与进程 (pg_stat_activity)" width="820px">
      <div v-loading="loadingActivity">
        <p class="dialog-tip">展示当前正在连接并执行 SQL 的数据库后台工作进程（不包含当前查询自身）：</p>
        <div class="activity-list">
          <div v-for="act in activityList" :key="act.pid" class="activity-card">
            <div class="act-head">
              <span class="act-pid">PID: <b>{{ act.pid }}</b></span>
              <span class="act-user">用户: {{ act.user }} ({{ act.clientIp }})</span>
              <span class="act-state" :class="act.state">{{ act.state }}</span>
              <span class="act-time">耗时: {{ act.durationMs }}ms</span>
            </div>
            <div class="act-wait" v-if="act.waitEvent !== '无等待'">等待状态: {{ act.waitEvent }}</div>
            <pre class="act-sql"><code>{{ act.query || '(无活跃执行语句)' }}</code></pre>
          </div>
          <div v-if="activityList.length === 0" class="empty-act">
            当前无锁表、长事务或阻塞查询，数据库连接状态极佳。
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="showActivityDialog = false">关闭</el-button>
        <el-button type="primary" :loading="loadingActivity" @click="fetchActivity">刷新进程</el-button>
      </template>
    </el-dialog>

    <!-- 清理历史日志弹窗 -->
    <el-dialog v-model="showCleanDialog" title="安全清理过期历史日志" width="500px">
      <div class="clean-dialog-body">
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          title="清理范围仅限：后台操作审计日志 (admin_audit_log)、用户行为埋点 (track_event) 以及大模型 Token 记录 (llm_log)。"
          description="核心业务表（订单、会员、佣金账单、站点、商品）受绝对保护，绝不触碰！"
          style="margin-bottom: 16px;"
        />
        <div class="clean-form-row">
          <span>清理时间范围：</span>
          <el-radio-group v-model="cleanDays">
            <el-radio :label="15">保留最近 15 天</el-radio>
            <el-radio :label="30">保留最近 30 天</el-radio>
            <el-radio :label="60">保留最近 60 天</el-radio>
          </el-radio-group>
        </div>
      </div>
      <template #footer>
        <el-button @click="showCleanDialog = false">取消</el-button>
        <el-button type="danger" :loading="cleaning" @click="onExecuteClean">
          确认安全清理
        </el-button>
      </template>
    </el-dialog>

    <!-- 备份指引与脚本弹窗 -->
    <el-dialog v-model="showBackupDialog" title="自建服务器数据库备份与 Crontab 定时守护" width="700px">
      <div v-loading="loadingBackup" class="backup-guide">
        <div class="bg-section">
          <h4>1. 终端一行命令即时导出压缩备份</h4>
          <p class="bg-desc">在服务器 SSH 终端中执行以下命令，可直接生成带日期的 gzip 压缩 SQL 备份文件：</p>
          <div class="code-box">
            <code>{{ backupData.oneLineDump }}</code>
            <button class="copy-btn" @click="copyText(backupData.oneLineDump)">复制</button>
          </div>
        </div>

        <div class="bg-section">
          <h4>2. Crontab 每日凌晨 3 点自动备份任务</h4>
          <p class="bg-desc">在服务器执行 <code>crontab -e</code>，粘贴以下计划任务，每日凌晨自动静默备份：</p>
          <div class="code-box">
            <code>{{ backupData.cronLine }}</code>
            <button class="copy-btn" @click="copyText(backupData.cronLine)">复制</button>
          </div>
        </div>

        <div class="bg-section">
          <h4>3. 生产级滚动清理备份脚本（建议保存至 <code>/data/backup/db_backup.sh</code>）</h4>
          <p class="bg-desc">脚本自带保留 7 天滚动备份机制，避免因历史文件堆积占满服务器磁盘：</p>
          <div class="code-box multi">
            <pre><code>{{ backupData.sampleScript }}</code></pre>
            <button class="copy-btn" @click="copyText(backupData.sampleScript)">复制脚本</button>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button type="primary" @click="showBackupDialog = false">完成</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import {
  Refresh,
  DataAnalysis,
  Delete,
  Monitor,
  DocumentCopy,
  Search,
} from '@element-plus/icons-vue';
import { adminApi } from '../lib/api.js';

// 概览指标
const loading = ref(false);
const overview = ref({});
const tables = ref([]);

// 排序与筛选
const searchKeyword = ref('');
const selectedCat = ref('all');
const sortBy = ref('totalBytes');

const categories = [
  { key: 'all', label: '全部表' },
  { key: 'core', label: '核心业务' },
  { key: 'finance', label: '财务与佣金' },
  { key: 'user', label: '用户与权限' },
  { key: 'marketing', label: '营销与装修' },
  { key: 'system', label: '系统与日志' },
];

const categoryLabels = {
  core: '核心业务',
  finance: '财务佣金',
  user: '用户体系',
  marketing: '营销装修',
  system: '系统日志',
};

// 交互弹窗状态
const vacuuming = ref(false);
const vacuumingTable = ref('');
const showActivityDialog = ref(false);
const loadingActivity = ref(false);
const activityList = ref([]);

const showCleanDialog = ref(false);
const cleaning = ref(false);
const cleanDays = ref(30);

const showBackupDialog = ref(false);
const loadingBackup = ref(false);
const backupData = ref({});

// 计算分类数量
function countCategory(cat) {
  if (cat === 'all') return tables.value.length;
  return tables.value.filter((t) => t.category === cat).length;
}

function getCategoryLabel(cat) {
  return categoryLabels[cat] || '业务表';
}

// 格式化数字
function formatNumber(num) {
  return (num || 0).toLocaleString();
}

// 格式化时间
function formatTime(iso) {
  if (!iso) return '尚未分析';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '尚未分析';
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// 计算占比
const maxTableBytes = computed(() => {
  if (!tables.value.length) return 1;
  return Math.max(...tables.value.map((t) => t.totalBytes || 0), 1);
});

function calcPercent(bytes) {
  const p = Math.round(((bytes || 0) / maxTableBytes.value) * 100);
  return Math.max(p, 4); // 至少 4% 展示微条
}

// 筛选与排序后的数据表清单
const filteredTables = computed(() => {
  let list = tables.value;
  if (selectedCat.value !== 'all') {
    list = list.filter((t) => t.category === selectedCat.value);
  }
  if (searchKeyword.value.trim()) {
    const q = searchKeyword.value.trim().toLowerCase();
    list = list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.label && t.label.toLowerCase().includes(q)) ||
        (t.desc && t.desc.toLowerCase().includes(q))
    );
  }

  const key = sortBy.value;
  return [...list].sort((a, b) => (b[key] || 0) - (a[key] || 0));
});

// 获取概览与表列表
async function fetchData() {
  loading.value = true;
  try {
    const [ov, tb] = await Promise.all([
      adminApi('/admin/database/overview'),
      adminApi('/admin/database/tables'),
    ]);
    overview.value = ov || {};
    tables.value = tb || [];
  } catch (err) {
    ElMessage.error(err.message || '获取数据库资产统计失败');
  } finally {
    loading.value = false;
  }
}

// 一键全库分析
async function onGlobalAnalyze() {
  vacuuming.value = true;
  try {
    const res = await adminApi('/admin/database/vacuum', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    ElMessage.success(res.message || '全库统计信息优化分析已完成');
    await fetchData();
  } catch (err) {
    ElMessage.error(err.message || '全库优化失败');
  } finally {
    vacuuming.value = false;
  }
}

// 单表优化
async function onSingleVacuum(tableName) {
  vacuumingTable.value = tableName;
  try {
    const res = await adminApi('/admin/database/vacuum', {
      method: 'POST',
      body: JSON.stringify({ table: tableName }),
    });
    ElMessage.success(res.message || `表 [${tableName}] 碎片整理完成`);
    await fetchData();
  } catch (err) {
    ElMessage.error(err.message || '单表优化失败');
  } finally {
    vacuumingTable.value = '';
  }
}

// 打开活跃会话弹窗
async function openActivityModal() {
  showActivityDialog.value = true;
  await fetchActivity();
}

async function fetchActivity() {
  loadingActivity.value = true;
  try {
    const res = await adminApi('/admin/database/activity');
    activityList.value = res || [];
  } catch (err) {
    ElMessage.error(err.message || '获取活跃会话失败');
  } finally {
    loadingActivity.value = false;
  }
}

// 执行清理日志
async function onExecuteClean() {
  cleaning.value = true;
  try {
    const res = await adminApi('/admin/database/clean-logs', {
      method: 'POST',
      body: JSON.stringify({ days: cleanDays.value }),
    });
    ElMessage.success(res.message || '历史日志清理成功');
    showCleanDialog.value = false;
    await fetchData();
  } catch (err) {
    ElMessage.error(err.message || '清理日志失败');
  } finally {
    cleaning.value = false;
  }
}

// 打开备份指引弹窗
async function openBackupModal() {
  showBackupDialog.value = true;
  loadingBackup.value = true;
  try {
    const res = await adminApi('/admin/database/backup-guide');
    backupData.value = res || {};
  } catch (err) {
    ElMessage.error(err.message || '获取备份脚本失败');
  } finally {
    loadingBackup.value = false;
  }
}

// 复制文本
function copyText(str) {
  if (!str) return;
  navigator.clipboard.writeText(str).then(() => {
    ElMessage.success('已复制到剪贴板');
  });
}

onMounted(() => {
  fetchData();
});
</script>

<style scoped>
.db-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--ql-text-primary, #0f172a);
}

/* 头部 */
.db-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 16px 20px;
}

.db-title-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}

.db-badge {
  background: #336791;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  padding: 4px 8px;
  border-radius: 6px;
  letter-spacing: 0.5px;
}

.db-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.db-sub {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--ql-text-secondary, #64748b);
}

.db-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* 4 大 KPI 卡片 */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.kpi-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.kpi-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ql-text-secondary, #64748b);
}

.kpi-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
}

.kpi-pill.safe { background: #dcfce7; color: #15803d; }
.kpi-pill.info { background: #e0f2fe; color: #0369a1; }
.kpi-pill.success { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
.kpi-pill.ping { background: #ecfdf5; color: #047857; }
.kpi-pill.ping.warn { background: #fef2f2; color: #b91c1c; }

.kpi-main-val {
  margin: 10px 0 6px;
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.val-num {
  font-size: 24px;
  font-weight: 800;
  color: var(--ql-text-primary, #0f172a);
  font-variant-numeric: tabular-nums;
}

.val-num.text-sm {
  font-size: 17px;
}

.val-unit {
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
}

.kpi-foot {
  font-size: 11.5px;
  color: var(--ql-text-secondary, #64748b);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.kpi-foot code {
  background: var(--ql-bg-mute, #f1f5f9);
  padding: 1px 4px;
  border-radius: 4px;
  font-family: monospace;
}

/* 数据表清单 */
.section-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 16px 20px;
}

.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
}

.filter-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.cat-tabs {
  display: inline-flex;
  background: var(--ql-bg-mute, #f1f5f9);
  padding: 3px;
  border-radius: 8px;
  gap: 2px;
}

.cat-tab {
  border: none;
  background: transparent;
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ql-text-secondary, #64748b);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s;
}

.cat-tab:hover {
  color: var(--ql-text-primary, #0f172a);
}

.cat-tab.active {
  background: var(--ql-card-bg, #ffffff);
  color: var(--ql-color-primary, #4f46e5);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.filter-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sort-tip {
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
}

/* 表格 */
.db-table-container {
  overflow-x: auto;
}

.db-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.db-table th {
  text-align: left;
  padding: 10px 12px;
  font-weight: 700;
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
  border-bottom: 1px solid var(--ql-border-default, #e2e8f0);
}

.db-table td {
  padding: 12px;
  border-bottom: 1px solid var(--ql-border-default, #f1f5f9);
  vertical-align: middle;
}

.db-table tbody tr:hover td {
  background: var(--ql-bg-mute, #f8fafc);
}

.table-name-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.t-name {
  font-family: monospace;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.t-cat {
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
}

.t-cat.core { background: #ede9fe; color: #6d28d9; }
.t-cat.finance { background: #fef3c7; color: #b45309; }
.t-cat.user { background: #dbeafe; color: #1d4ed8; }
.t-cat.marketing { background: #fce7f3; color: #be185d; }
.t-cat.system { background: #f1f5f9; color: #475569; }

.table-desc-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.t-label {
  font-weight: 600;
  color: var(--ql-text-primary, #0f172a);
}

.t-desc {
  font-size: 11.5px;
  color: var(--ql-text-secondary, #64748b);
}

.num-rows {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--ql-text-primary, #0f172a);
}

.size-bar-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.size-info {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}

.size-total {
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.size-detail {
  font-size: 11px;
  color: var(--ql-text-secondary, #64748b);
}

.progress-track {
  height: 5px;
  background: var(--ql-border-default, #e2e8f0);
  border-radius: 999px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--ql-color-primary, #4f46e5);
  border-radius: 999px;
  transition: width 0.3s;
}

.last-time {
  font-size: 11.5px;
  color: var(--ql-text-secondary, #64748b);
}

.action-btn {
  background: transparent;
  border: 1px solid var(--ql-border-default, #cbd5e1);
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ql-color-primary, #4f46e5);
  cursor: pointer;
  transition: all 0.15s;
}

.action-btn:hover:not(:disabled) {
  background: var(--ql-color-primary, #4f46e5);
  color: #fff;
  border-color: var(--ql-color-primary, #4f46e5);
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.empty-cell {
  text-align: center;
  padding: 30px;
  color: var(--ql-text-secondary, #94a3b8);
}

/* 活跃会话弹窗 */
.dialog-tip {
  margin: 0 0 12px;
  font-size: 12.5px;
  color: var(--ql-text-secondary, #64748b);
}

.activity-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 420px;
  overflow-y: auto;
}

.activity-card {
  background: var(--ql-bg-mute, #f8fafc);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 8px;
  padding: 12px;
}

.act-head {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  margin-bottom: 6px;
}

.act-state {
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
}
.act-state.active { background: #dcfce7; color: #166534; }
.act-state.idle { background: #f1f5f9; color: #64748b; }

.act-wait {
  font-size: 11.5px;
  color: #d97706;
  margin-bottom: 4px;
}

.act-sql {
  margin: 0;
  background: #0f172a;
  color: #e2e8f0;
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  overflow-x: auto;
  line-height: 1.5;
}

.empty-act {
  text-align: center;
  padding: 40px;
  color: #10b981;
  font-weight: 600;
  font-size: 13.5px;
}

/* 备份指引 */
.backup-guide {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.bg-section h4 {
  margin: 0 0 4px;
  font-size: 13.5px;
  color: var(--ql-text-primary, #0f172a);
}

.bg-desc {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
}

.code-box {
  background: #0f172a;
  color: #e2e8f0;
  padding: 10px 14px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.code-box.multi {
  flex-direction: column;
  align-items: stretch;
}

.code-box code {
  font-family: monospace;
  font-size: 12px;
  overflow-x: auto;
  white-space: pre;
}

.code-box.multi pre {
  margin: 0;
  max-height: 200px;
  overflow-y: auto;
}

.copy-btn {
  background: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #fff;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.copy-btn:hover {
  background: rgba(255, 255, 255, 0.3);
}

/* 响应式 */
@media (max-width: 1200px) {
  .kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
