<template>
  <div class="llm-panel">
    <!-- 头部横幅 -->
    <div class="llm-header">
      <div class="lh-left">
        <div class="lh-icon">
          <el-icon :size="24"><Cpu /></el-icon>
        </div>
        <div class="lh-info">
          <div class="lh-title-row">
            <h3 class="lh-title">AI 大模型服务配置 (LLM Agent)</h3>
            <span class="lh-badge" :class="status.ready ? 'online' : status.hasKey ? 'error' : 'offline'">
              <i class="dot" />
              {{ status.ready ? '模型已就绪 (在线)' : status.hasKey ? '连接异常' : '未配置 API Key' }}
            </span>
          </div>
          <p class="lh-desc">
            驱动全站「一句话 AI 动态建页」、「全站主题智能换肤」与 AI 智能选品引擎。采用通用 OpenAI 兼容协议，支持 DeepSeek、通义千问、Kimi、GLM 等。
          </p>
        </div>
      </div>
      <div class="lh-actions">
        <el-button size="default" :loading="probing" @click="probeStatus(true)">
          <el-icon><Refresh /></el-icon>
          <span>刷新探活</span>
        </el-button>
      </div>
    </div>

    <!-- 快捷预设厂商选择器 -->
    <div class="preset-card">
      <div class="pc-title">快速预设厂商</div>
      <div class="preset-buttons">
        <button
          v-for="p in PRESETS"
          :key="p.key"
          class="preset-btn"
          :class="{ active: currentPreset === p.key }"
          @click="applyPreset(p)"
        >
          <span class="p-icon">{{ p.icon }}</span>
          <span class="p-name">{{ p.name }}</span>
          <span v-if="p.recommended" class="p-tag">推荐</span>
        </button>
      </div>
    </div>

    <!-- 参数配置表单 -->
    <div class="config-card">
      <div class="cc-header">
        <span class="cc-title">接口连接参数</span>
        <span class="cc-sub">配置保存后即时入库生效，无须重启后端服务</span>
      </div>

      <!-- 后端路由未就绪提示（防御性容错指引） -->
      <div v-if="status.error && status.error.includes('接口不存在')" class="backend-tip">
        <div class="bt-title">⚠️ 后端进程未加载新路由 (404 接口不存在)</div>
        <div class="bt-desc">
          检测到当前运行的 Node.js 后端尚未加载 <code>/api/admin/ai/config</code> 接口。
          <br><b>快捷生效方案（二选一）：</b>
          <br><b>方案 A（最简单 · 免更新代码）：</b>直接在服务器 <code>.env</code> 文件中添加如下 3 行并重启服务：
          <pre class="env-code">LLM_BASE_URL={{ form.baseUrl || 'https://dashscope.aliyuncs.com/compatible-mode/v1' }}
LLM_API_KEY=你的阿里千问Key(sk-...)
LLM_MODEL={{ form.model || 'qwen3.8-flash' }}</pre>
          <b>方案 B：</b>将部署包中的 <code>server/dist</code> 覆盖至服务器并执行 <code>pm2 restart all</code>。
        </div>
      </div>

      <el-form :model="form" label-width="120px" class="llm-form">
        <el-form-item label="接口地址 (Base URL)">
          <el-input
            v-model="form.baseUrl"
            placeholder="例如 https://api.deepseek.com/v1"
            clearable
          >
            <template #prepend>
              <el-icon><Link /></el-icon>
            </template>
          </el-input>
          <div class="form-tip">兼容 OpenAI /v1 格式端点，系统会自动追加 /chat/completions</div>
        </el-form-item>

        <el-form-item label="API Key (密钥)">
          <el-input
            v-model="form.apiKey"
            :placeholder="status.hasKey ? `当前已配置：${status.apiKeyMasked}（输入新 Key 将覆盖）` : '请输入大模型 API 密钥 (sk-...)'"
            :type="showKey ? 'text' : 'password'"
            clearable
          >
            <template #prepend>
              <el-icon><Key /></el-icon>
            </template>
            <template #append>
              <el-button @click="toggleShowKey">
                {{ showKey ? '隐藏' : '显示' }}
              </el-button>
            </template>
          </el-input>
          <div class="form-tip">支持平台级安全加密存储；若未输入新 Key，则保持当前数据库或 .env 中的既有凭据</div>
        </el-form-item>

        <el-form-item label="模型名称 (Model)">
          <el-input
            v-model="form.model"
            placeholder="例如 deepseek-chat 或 qwen-plus"
            clearable
          >
            <template #prepend>
              <el-icon><Compass /></el-icon>
            </template>
          </el-input>
          <div class="form-tip">DeepSeek 推荐使用 <code>deepseek-chat</code>，具备极高推理效率与高性价比</div>
        </el-form-item>

        <div class="btn-group">
          <el-button type="default" :loading="testing" @click="onTest">
            <el-icon><Connection /></el-icon>
            <span>测试连接</span>
          </el-button>
          <el-button type="primary" :loading="saving" @click="onSave">
            <el-icon><Check /></el-icon>
            <span>保存并应用</span>
          </el-button>
        </div>
      </el-form>

      <!-- 测试结果指示卡片 -->
      <div v-if="testResult" class="test-result-box" :class="testResult.success ? 'ok' : 'fail'">
        <div class="tr-head">
          <el-icon :size="18"><component :is="testResult.success ? 'CircleCheck' : 'CircleClose'" /></el-icon>
          <span class="tr-msg">{{ testResult.success ? '模型通信成功！' : '连接失败' }}</span>
          <span v-if="testResult.durationMs" class="tr-lat">耗时 {{ testResult.durationMs }} ms</span>
        </div>
        <div class="tr-detail">
          <template v-if="testResult.success">
            模型回复验证：<code>{{ testResult.reply }}</code>
          </template>
          <template v-else>
            {{ testResult.error }}
          </template>
        </div>
      </div>
    </div>

    <!-- 常见问题与接入指引 -->
    <div class="guide-card">
      <div class="gc-title">💡 快速获取大模型 API Key 指引</div>
      <div class="gc-grid">
        <div class="gc-item">
          <div class="gc-item-title">1. DeepSeek 官方（强烈推荐）</div>
          <div class="gc-item-desc">
            国内极速响应，代码与 Schema 生成准确率极高，百万 Token 仅需几毛钱。<br />
            访问 <a href="https://platform.deepseek.com" target="_blank">platform.deepseek.com</a> 注册并创建 API Key，新注册通常赠送体验额度。
          </div>
        </div>
        <div class="gc-item">
          <div class="gc-item-title">2. 阿里云通义千问 (DashScope)</div>
          <div class="gc-item-desc">
            企业级稳定性，访问阿里云控制台「百炼平台」开通并获取 API Key，模型选择 <code>qwen-plus</code> 或 <code>qwen-turbo</code>。
          </div>
        </div>
        <div class="gc-item">
          <div class="gc-item-title">3. 月之暗面 Kimi 或 智谱 GLM</div>
          <div class="gc-item-desc">
            登录各自开发者开放平台获取 Key，填入对应 Base URL 即可零代码接入。
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import {
  Cpu,
  Refresh,
  Link,
  Key,
  Compass,
  Connection,
  Check,
  CircleCheck,
  CircleClose,
} from '@element-plus/icons-vue';

const PRESETS = [
  {
    key: 'deepseek',
    name: 'DeepSeek',
    icon: '🐳',
    recommended: true,
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    key: 'qwen',
    name: '阿里云通义千问',
    icon: '☁️',
    recommended: false,
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  {
    key: 'kimi',
    name: '月之暗面 Kimi',
    icon: '🌙',
    recommended: false,
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
  },
  {
    key: 'glm',
    name: '智谱 GLM',
    icon: '✨',
    recommended: false,
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
  },
  {
    key: 'custom',
    name: '自定义 / OpenAI',
    icon: '⚙️',
    recommended: false,
    baseUrl: '',
    model: '',
  },
];

const currentPreset = ref('deepseek');
const showKey = ref(false);
const probing = ref(false);
const testing = ref(false);
const saving = ref(false);

async function toggleShowKey() {
  if (showKey.value) {
    showKey.value = false;
    return;
  }
  // 若输入框为空但库里已存过 Key，则向后端请求明文回填，真正让用户看到 Key
  if (!form.value.apiKey && status.value.hasKey) {
    try {
      const d = await api('/admin/settings/llm?reveal=1');
      if (d?.apiKey) {
        form.value.apiKey = d.apiKey;
      }
    } catch {
      // ignore
    }
  }
  showKey.value = true;
}

const status = ref({
  ready: false,
  hasKey: false,
  apiKeyMasked: '',
  error: null,
});

const form = ref({
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
});

const testResult = ref(null);

async function api(path, opt = {}) {
  // 智能双路径容错：优先访问 /admin/settings/llm*（跟系统设置统一），若 404 则自动回退 /admin/ai/*
  const paths = [path];
  if (path === '/admin/ai/config') paths.unshift('/admin/settings/llm');
  if (path === '/admin/ai/test') paths.unshift('/admin/settings/llm/test');

  let lastErr = null;
  for (const p of paths) {
    try {
      const r = await fetch('/api' + p, {
        ...opt,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + localStorage.getItem('fyt_admin_token'),
          ...(opt.headers ?? {}),
        },
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 404 && p !== paths[paths.length - 1]) {
        continue; // 自动尝试备选路由
      }
      if (!j.ok) throw new Error(j.message || `请求失败 (${r.status})`);
      return j.data;
    } catch (e) {
      lastErr = e;
      if (p !== paths[paths.length - 1] && (e.message?.includes('不存在') || e.message?.includes('404'))) {
        continue;
      }
      throw e;
    }
  }
  throw lastErr || new Error('请求失败');
}

function applyPreset(p) {
  currentPreset.value = p.key;
  if (p.baseUrl) form.value.baseUrl = p.baseUrl;
  if (p.model) form.value.model = p.model;
}

async function probeStatus(isManual = false) {
  probing.value = true;
  try {
    const d = await api('/admin/ai/config');
    status.value = {
      ready: d.ready,
      hasKey: d.hasKey,
      apiKeyMasked: d.apiKeyMasked,
      error: d.error,
    };
    if (d.baseUrl) form.value.baseUrl = d.baseUrl;
    if (d.model) form.value.model = d.model;
    // 匹配预设厂商高亮
    const match = PRESETS.find((p) => p.baseUrl && p.baseUrl === d.baseUrl);
    if (match) currentPreset.value = match.key;
    else currentPreset.value = 'custom';
    if (isManual) {
      ElMessage.success('探活完成：' + (d.ready ? '大模型在线' : (d.error || '未就绪')));
    }
  } catch (e) {
    status.value = {
      ready: false,
      hasKey: false,
      apiKeyMasked: '',
      error: e.message || '后端配置服务未就绪',
    };
    // 仅用户手动点击「刷新探活」时才弹错误提示，避免进页面自动报错打扰用户
    if (isManual) {
      ElMessage.error(e.message || '探活失败');
    }
  } finally {
    probing.value = false;
  }
}

async function onTest() {
  testing.value = true;
  testResult.value = null;
  try {
    const res = await api('/admin/ai/test', {
      method: 'POST',
      body: JSON.stringify({
        baseUrl: form.value.baseUrl,
        apiKey: form.value.apiKey,
        model: form.value.model,
      }),
    });
    testResult.value = res;
    if (res.success) {
      ElMessage.success('模型连接成功！');
    }
  } catch (e) {
    testResult.value = { success: false, error: e.message };
    ElMessage.error(`连接失败：${e.message}`);
  } finally {
    testing.value = false;
  }
}

async function onSave() {
  saving.value = true;
  try {
    const res = await api('/admin/ai/config', {
      method: 'POST',
      body: JSON.stringify({
        baseUrl: form.value.baseUrl,
        apiKey: form.value.apiKey,
        model: form.value.model,
      }),
    });
    ElMessage.success('大模型配置保存成功！');
    form.value.apiKey = ''; // 保存后清空输入框，显示掩码
    await probeStatus();
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  probeStatus(false);
});
</script>

<style scoped>
.llm-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.llm-header {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 20px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.lh-left {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}
.lh-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  flex-shrink: 0;
}
.lh-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lh-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.lh-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}
.lh-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
}
.lh-badge.online {
  background: #ecfdf5;
  color: #059669;
  border: 1px solid #a7f3d0;
}
.lh-badge.offline {
  background: #f1f5f9;
  color: #64748b;
  border: 1px solid #e2e8f0;
}
.lh-badge.error {
  background: #fef2f2;
  color: #dc2626;
  border: 1px solid #fecaca;
}
.lh-badge .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.lh-desc {
  margin: 0;
  font-size: 13px;
  color: var(--ql-text-secondary, #475569);
  line-height: 1.5;
}

.preset-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 16px 20px;
}
.pc-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
  margin-bottom: 12px;
}
.preset-buttons {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.preset-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 8px;
  border: 1px solid var(--ql-border-default, #e2e8f0);
  background: #f8fafc;
  cursor: pointer;
  transition: all 0.15s ease;
  font-size: 13px;
  color: var(--ql-text-primary, #0f172a);
}
.preset-btn:hover {
  background: #f1f5f9;
  border-color: #cbd5e1;
}
.preset-btn.active {
  background: var(--ql-color-primary-light, #eef2ff);
  border-color: var(--ql-color-primary, #4f46e5);
  color: var(--ql-color-primary, #4f46e5);
  font-weight: 600;
}
.p-tag {
  font-size: 10px;
  background: #ff2442;
  color: #ffffff;
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 700;
}

.config-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 20px 24px;
}
.cc-header {
  margin-bottom: 20px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--ql-border-light, #f1f5f9);
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.cc-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}
.cc-sub {
  font-size: 12px;
  color: var(--ql-text-muted, #94a3b8);
}
.llm-form {
  max-width: 720px;
}
.form-tip {
  font-size: 12px;
  color: var(--ql-text-muted, #94a3b8);
  margin-top: 4px;
}
.btn-group {
  margin-top: 24px;
  margin-left: 120px;
  display: flex;
  gap: 12px;
}

.test-result-box {
  margin-top: 20px;
  border-radius: 8px;
  padding: 14px 18px;
  border: 1px solid transparent;
}
.test-result-box.ok {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #166534;
}
.test-result-box.fail {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}
.tr-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 14px;
}
.tr-lat {
  margin-left: auto;
  font-size: 12px;
  font-weight: 500;
  opacity: 0.85;
}
.tr-detail {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.5;
}

.guide-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 18px 24px;
}
.gc-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
  margin-bottom: 14px;
}
.gc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}
.gc-item {
  background: #f8fafc;
  border-radius: 8px;
  padding: 14px;
  border: 1px solid #f1f5f9;
}
.gc-item-title {
  font-size: 13px;
  font-weight: 700;
  color: #1e293b;
  margin-bottom: 6px;
}
.gc-item-desc {
  font-size: 12px;
  color: #64748b;
  line-height: 1.6;
}
.gc-item-desc a {
  color: var(--ql-color-primary, #4f46e5);
  font-weight: 600;
  text-decoration: underline;
}

.backend-tip {
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
  padding: 14px 16px;
  color: #92400e;
  font-size: 13px;
  line-height: 1.6;
}
.bt-title {
  font-weight: 700;
  margin-bottom: 6px;
  color: #b45309;
}
.bt-desc {
  color: #78350f;
}
.env-code {
  background: #1e293b;
  color: #38bdf8;
  padding: 8px 12px;
  border-radius: 6px;
  margin: 6px 0;
  font-family: Consolas, monospace;
  font-size: 12px;
  user-select: all;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>