<template>
  <div class="cache-panel">
    <!-- 头部横幅 -->
    <div class="cache-header">
      <div class="ch-left">
        <div class="ch-icon">
          <el-icon :size="24"><Coin /></el-icon>
        </div>
        <div class="ch-info">
          <div class="ch-title-row">
            <h3 class="ch-title">Redis 高速缓存服务</h3>
            <span class="ch-badge" :class="status.connected ? 'online' : status.enabled ? 'error' : 'offline'">
              <i class="dot" />
              {{ status.connected ? 'Redis 已连接' : status.enabled ? '连接异常 (降级运行)' : '未启用 (内存兜底)' }}
            </span>
          </div>
          <p class="ch-desc">
            为好京客全渠道商品流、爆款秒杀及搜索热词提供毫秒级加速，节约 70%~90% 的上游 API 消耗；
            未配置或故障时自动平滑降级，系统业务零中断。
          </p>
        </div>
      </div>
      <div class="ch-actions">
        <el-button size="default" :loading="loading" @click="fetchConfig">
          <el-icon><Refresh /></el-icon>
          <span>刷新状态</span>
        </el-button>
        <el-button type="danger" plain size="default" :loading="flushing" @click="onFlushCache">
          <el-icon><Delete /></el-icon>
          <span>清空系统业务缓存</span>
        </el-button>
      </div>
    </div>

    <!-- 异常诊断横幅（仅在开启 Redis 但连接异常时显示具体原因） -->
    <div v-if="status.enabled && !status.connected" class="error-banner" role="alert">
      <div class="eb-title">
        <span>Redis 连接失败，系统已自动降级为本地内存缓存</span>
      </div>
      <div class="eb-detail">
        <span>目标地址：<code>{{ status.host }}:{{ status.port }}</code> (db {{ status.db }})</span>
        <span v-if="status.lastError"> · 错误原因：<code>{{ status.lastError }}</code></span>
      </div>
      <div class="eb-hint">
        排查建议：1) 确认服务器或容器内已安装并启动 Redis 服务；2) 若后端运行在 Docker 容器内，请勿填 <code>127.0.0.1</code>（应填宿主机内网 IP 或 Redis 容器服务名）；3) 核对端口、防火墙放行与连接密码后点击「测试连通性」。
      </div>
    </div>

    <!-- 运行指标与防冲突隔离卡片 -->
    <div class="status-grid">
      <div class="sg-card">
        <div class="sg-label">当前运行驱动</div>
        <div class="sg-val">
          <span class="driver-tag" :class="status.driver">
            {{ status.driver === 'redis' ? (status.version || 'Redis 独立实例') : '系统内置内存 (兜底)' }}
          </span>
        </div>
        <div class="sg-sub">
          {{ status.connected ? '已启用 TCP 独立连接' : '未连接 Redis，当前由本地进程内存支撑' }}
        </div>
      </div>

      <div class="sg-card">
        <div class="sg-label">响应延迟 (Ping)</div>
        <div class="sg-val">
          <span class="num">{{ status.pingMs !== undefined ? status.pingMs : '—' }}</span>
          <span class="unit" v-if="status.pingMs !== undefined">ms</span>
        </div>
        <div class="sg-sub">
          {{ status.pingMs !== undefined && status.pingMs < 10 ? '极速内网直连' : '内存/网络正常' }}
        </div>
      </div>

      <div class="sg-card">
        <div class="sg-label">独立库号与前缀隔离</div>
        <div class="sg-val text-sm">
          <code>db {{ form.db ?? 1 }}</code> · <code>{{ form.keyPrefix || 'ql_cps:' }}</code>
        </div>
        <div class="sg-sub success-tip">
          <b>已物理隔离：</b>绝对不触碰 WordPress (db 0) 数据
        </div>
      </div>

      <div class="sg-card">
        <div class="sg-label">本系统缓存占用</div>
        <div class="sg-val text-sm">
          <span>{{ status.totalKeys || 0 }} 个键</span>
          <span v-if="status.usedMemory" class="mem-tag">({{ status.usedMemory }})</span>
        </div>
        <div class="sg-sub">
          仅统计当前 DB 下匹配 <code>{{ form.keyPrefix || 'ql_cps:' }}</code> 的业务数据
        </div>
      </div>
    </div>

    <!-- 配置表单 -->
    <div class="config-card">
      <div class="card-head">
        <h4 class="card-title">连接与隔离参数配置</h4>
        <span class="card-tip">支持本机 127.0.0.1、内网或云托管 Redis 实例</span>
      </div>

      <el-form label-position="top" class="cfg-form">
        <!-- 总开关 -->
        <div class="form-switch-row">
          <div class="fsr-text">
            <span class="fsr-title">启用 Redis 高速缓存</span>
            <span class="fsr-desc">开启后，商品列表与详情将优先写入 Redis，大幅降低好京客 API 每日消耗；关闭则自动无缝降级回退。</span>
          </div>
          <el-switch v-model="form.enabled" size="large" />
        </div>

        <el-divider style="margin: 16px 0;" />

        <div class="form-row-2">
          <el-form-item label="Redis 主机地址 (Host)">
            <el-input
              v-model="form.host"
              placeholder="例如：127.0.0.1"
              :disabled="!form.enabled"
            >
              <template #prefix><el-icon><Monitor /></el-icon></template>
            </el-input>
          </el-form-item>

          <el-form-item label="Redis 端口号 (Port)">
            <el-input-number
              v-model="form.port"
              :min="1"
              :max="65535"
              style="width: 100%;"
              :disabled="!form.enabled"
            />
          </el-form-item>
        </div>

        <div class="form-row-2">
          <el-form-item label="连接密码 (Password)">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              :placeholder="form.hasPassword ? '已配置密码（留空保持不变）' : '无密码可留空'"
              :disabled="!form.enabled"
            >
              <template #prefix><el-icon><Lock /></el-icon></template>
            </el-input>
          </el-form-item>

          <el-form-item label="数据库编号 (Database Index)">
            <el-input-number
              v-model="form.db"
              :min="0"
              :max="15"
              style="width: 100%;"
              :disabled="!form.enabled"
            />
            <div class="input-hint warn">
              <b>重要建议：</b>WordPress 默认占用 <code>db 0</code>。请务必保持此处为 <code>1</code>（或 2~15），以彻底避免两套系统发生键名覆盖或清库误伤！
            </div>
          </el-form-item>
        </div>

        <el-form-item label="键名前缀 (Key Prefix)">
          <el-input
            v-model="form.keyPrefix"
            placeholder="默认 ql_cps:"
            style="max-width: 380px;"
            :disabled="!form.enabled"
          />
          <div class="input-hint">
            系统所有缓存键会自动带上该前缀（例如 <code>ql_cps:goods:list:jd:...</code>），后续点「清空缓存」时也只会清除此命名空间下的键。
          </div>
        </el-form-item>

        <div class="form-footer">
          <el-button
            size="default"
            :loading="testing"
            :disabled="!form.enabled"
            @click="onTestConnection"
          >
            <el-icon><Connection /></el-icon>
            <span>测试连通性</span>
          </el-button>
          <el-button
            type="primary"
            size="default"
            :loading="saving"
            @click="onSaveConfig"
          >
            <el-icon><Check /></el-icon>
            <span>保存并应用</span>
          </el-button>
        </div>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Coin,
  Refresh,
  Delete,
  Monitor,
  Lock,
  Connection,
  Check,
} from '@element-plus/icons-vue';
import { adminApi } from '../lib/api.js';

const loading = ref(false);
const saving = ref(false);
const testing = ref(false);
const flushing = ref(false);

const form = reactive({
  enabled: false,
  host: '127.0.0.1',
  port: 6379,
  password: '',
  hasPassword: false,
  db: 1,
  keyPrefix: 'ql_cps:',
});

const status = ref({
  enabled: false,
  connected: false,
  driver: 'memory',
  host: '127.0.0.1',
  port: 6379,
  db: 1,
  keyPrefix: 'ql_cps:',
  lastError: null,
  pingMs: undefined,
  version: '',
  usedMemory: '',
  totalKeys: 0,
});

async function fetchConfig() {
  loading.value = true;
  try {
    const res = await adminApi('/admin/cache/config');
    if (res?.config) {
      form.enabled = Boolean(res.config.enabled);
      form.host = res.config.host || '127.0.0.1';
      form.port = res.config.port || 6379;
      form.hasPassword = Boolean(res.config.hasPassword);
      form.password = '';
      form.db = res.config.db ?? 1;
      form.keyPrefix = res.config.keyPrefix || 'ql_cps:';
    }
    if (res?.status) {
      status.value = res.status;
    }
  } catch (err) {
    ElMessage.error(err.message || '获取 Redis 缓存配置失败');
  } finally {
    loading.value = false;
  }
}

async function onTestConnection() {
  testing.value = true;
  try {
    const res = await adminApi('/admin/cache/test', {
      method: 'POST',
      body: JSON.stringify({
        host: form.host,
        port: form.port,
        password: form.password || undefined,
        useSavedPassword: !form.password && form.hasPassword,
        db: form.db,
      }),
    });
    ElMessage.success(
      `测试成功！延迟 ${res.pingMs}ms (${res.version || 'Redis'}, 内存: ${res.usedMemory || '正常'})`
    );
  } catch (err) {
    ElMessage.error(err.message || 'Redis 连通测试失败，请检查主机、端口与密码');
  } finally {
    testing.value = false;
  }
}

async function onSaveConfig() {
  saving.value = true;
  try {
    const res = await adminApi('/admin/cache/config', {
      method: 'POST',
      body: JSON.stringify({
        enabled: form.enabled,
        host: form.host,
        port: form.port,
        password: form.password,
        db: form.db,
        keyPrefix: form.keyPrefix,
      }),
    });
    if (res?.status) {
      status.value = res.status;
    }
    if (res?.config) {
      form.hasPassword = Boolean(res.config.hasPassword);
      form.password = '';
    }
    if (form.enabled && res?.status && !res.status.connected) {
      ElMessage.warning(
        `配置已保存，但 Redis 连接失败（已降级运行）：${res.status.lastError || '请检查主机、端口与密码'}`
      );
    } else if (form.enabled) {
      ElMessage.success('Redis 缓存配置已保存并连接成功');
    } else {
      ElMessage.success('Redis 缓存已停用（已切换为内存兜底）');
    }
  } catch (err) {
    ElMessage.error(err.message || '保存 Redis 配置失败');
  } finally {
    saving.value = false;
  }
}

async function onFlushCache() {
  try {
    await ElMessageBox.confirm(
      '确定要清空本系统的高速缓存吗？系统将仅清理带有前缀（' +
        form.keyPrefix +
        '*）的业务键，绝不会影响 WordPress 或其他应用的数据。',
      '清空系统业务缓存',
      {
        confirmButtonText: '确认清空',
        cancelButtonText: '取消',
        type: 'warning',
      }
    );
    flushing.value = true;
    const res = await adminApi('/admin/cache/flush', { method: 'POST' });
    ElMessage.success(`系统业务缓存已安全清空，共释放 ${res?.deleted ?? 0} 个缓存键`);
    await fetchConfig();
  } catch (e) {
    if (e !== 'cancel') {
      ElMessage.error(e.message || '清空缓存失败');
    }
  } finally {
    flushing.value = false;
  }
}

onMounted(() => {
  fetchConfig();
});
</script>

<style scoped>
.cache-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--ql-text-primary, #0f172a);
}

/* 头部横幅 */
.cache-header {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 18px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
}

.ch-left {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.ch-icon {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #dc2626;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ch-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ch-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.ch-badge {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.ch-badge .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.ch-badge.online {
  background: #dcfce7;
  color: #15803d;
}
.ch-badge.online .dot {
  background: #22c55e;
}

.ch-badge.error {
  background: #fef2f2;
  color: #b91c1c;
}
.ch-badge.error .dot {
  background: #ef4444;
}

.ch-badge.offline {
  background: #f1f5f9;
  color: #64748b;
}
.ch-badge.offline .dot {
  background: #94a3b8;
}

.ch-desc {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--ql-text-secondary, #64748b);
  max-width: 680px;
  line-height: 1.5;
}

.ch-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

/* 连接异常诊断横幅 */
.error-banner {
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-left: 4px solid #dc2626;
  border-radius: 10px;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.eb-title {
  font-size: 13.5px;
  font-weight: 700;
  color: #991b1b;
}

.eb-detail {
  font-size: 12.5px;
  color: #b91c1c;
  line-height: 1.5;
  word-break: break-all;
}

.eb-detail code,
.eb-hint code {
  background: rgba(220, 38, 38, 0.1);
  color: #7f1d1d;
  padding: 1px 5px;
  border-radius: 4px;
  font-family: monospace;
  font-size: 12px;
}

.eb-hint {
  font-size: 12px;
  color: #7f1d1d;
  line-height: 1.55;
}

/* 4 大状态卡片 */
.status-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.sg-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.sg-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ql-text-secondary, #64748b);
}

.sg-val {
  margin: 8px 0 4px;
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.sg-val .num {
  font-size: 24px;
  font-weight: 800;
  color: var(--ql-text-primary, #0f172a);
  font-variant-numeric: tabular-nums;
}

.sg-val .unit {
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
}

.sg-val.text-sm {
  font-size: 14px;
  font-weight: 700;
}

.sg-val code {
  background: var(--ql-bg-mute, #f1f5f9);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: monospace;
  font-size: 12px;
}

.driver-tag {
  font-size: 13px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
}
.driver-tag.redis { background: #fee2e2; color: #dc2626; }
.driver-tag.memory { background: #f1f5f9; color: #475569; }

.mem-tag {
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
  margin-left: 4px;
}

.sg-sub {
  font-size: 11.5px;
  color: var(--ql-text-secondary, #64748b);
}

.sg-sub.success-tip {
  color: #059669;
}

/* 配置卡片 */
.config-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 20px;
}

.card-head {
  margin-bottom: 16px;
}

.card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.card-tip {
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
}

.form-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
}

.fsr-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.fsr-title {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.fsr-desc {
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.input-hint {
  font-size: 11.5px;
  color: var(--ql-text-secondary, #64748b);
  margin-top: 4px;
  line-height: 1.5;
}

.input-hint.warn {
  color: #b45309;
}

.input-hint code {
  background: var(--ql-bg-mute, #f1f5f9);
  padding: 1px 4px;
  border-radius: 4px;
  font-family: monospace;
}

.form-footer {
  margin-top: 24px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--ql-border-default, #f1f5f9);
}

@media (max-width: 1200px) {
  .status-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .form-row-2 {
    grid-template-columns: 1fr;
  }
}
</style>
