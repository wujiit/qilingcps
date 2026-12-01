<template>
  <div class="storage-config-card" v-loading="loading">
    <div class="sc-header">
      <div class="sc-title-row">
        <h3 class="sc-title">
          <span class="sc-idx">💾</span>
          素材与图片对象存储
        </h3>
        <span class="sc-badge" :class="isPlatformMode ? 'platform' : 'tenant'">
          {{ isPlatformMode ? '平台统管默认存储' : '租户站点存储 (BYOS)' }}
        </span>
      </div>
      <p class="sc-sub">
        {{ isPlatformMode 
            ? '配置平台级全局默认存储驱动。所有未单独配置云存储的站点将统一回退至此。' 
            : '支持站点自带对象存储（BYOS），素材文件直接上传至租户自有存储桶，彻底实现数据资产私有化。' }}
      </p>
    </div>

    <!-- 租户模式下的继承平台开关 -->
    <div v-if="!isPlatformMode" class="tenant-mode-toggle">
      <div class="tmt-info">
        <b>继承平台默认存储</b>
        <span>当前平台使用：{{ platformDriverName }}。开通后无需自行购买或配置云存储服务。</span>
      </div>
      <el-switch
        v-model="usePlatformDefault"
        active-text="使用平台默认"
        inactive-text="自带存储(BYOS)"
        @change="onUsePlatformChange"
      />
    </div>

    <!-- 驱动选择与配置（平台模式 或 租户自带存储模式） -->
    <div v-if="isPlatformMode || !usePlatformDefault" class="sc-body">
      <div class="engine-cards">
        <div
          class="engine-card"
          :class="{ active: currentType === 'local' }"
          @click="currentType = 'local'"
        >
          <div class="ec-icon local">🖥️</div>
          <div class="ec-content">
            <div class="ec-title-row">
              <span class="ec-name">本地服务器磁盘</span>
              <span v-if="currentType === 'local'" class="ec-check">✓ 当前选定</span>
            </div>
            <p class="ec-desc">零配置极速上手，图片直接存放在服务器磁盘 uploads/ 目录，支持 Nginx 静态加速。</p>
            <div class="ec-tags">
              <span class="ec-tag">零门槛</span>
              <span class="ec-tag">开发/轻量推荐</span>
            </div>
          </div>
        </div>

        <div
          class="engine-card"
          :class="{ active: currentType === 'aliyun_oss' }"
          @click="currentType = 'aliyun_oss'"
        >
          <div class="ec-icon oss">☁️</div>
          <div class="ec-content">
            <div class="ec-title-row">
              <span class="ec-name">阿里云 OSS</span>
              <span v-if="currentType === 'aliyun_oss'" class="ec-check">✓ 当前选定</span>
            </div>
            <p class="ec-desc">阿里巴巴标准对象存储，具备高并发抗压、极高可用性与海量存储能力。</p>
            <div class="ec-tags">
              <span class="ec-tag">阿里云生态</span>
              <span class="ec-tag">CDN 加速</span>
            </div>
          </div>
        </div>

        <div
          class="engine-card"
          :class="{ active: currentType === 'tencent_cos' }"
          @click="currentType = 'tencent_cos'"
        >
          <div class="ec-icon cos">⚡</div>
          <div class="ec-content">
            <div class="ec-title-row">
              <span class="ec-name">腾讯云标准 COS</span>
              <span v-if="currentType === 'tencent_cos'" class="ec-check">✓ 当前选定</span>
            </div>
            <p class="ec-desc">腾讯云高速稳定的对象存储，与微信小程序/公众号同机房内网链路加速最佳体验。</p>
            <div class="ec-tags">
              <span class="ec-tag">微信小程序首选</span>
              <span class="ec-tag">内网高速直连</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 本地磁盘参数 -->
      <div v-if="currentType === 'local'" class="engine-form-panel">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="本地服务器磁盘直存运行中"
          description="素材文件直接存放于服务器端 public/uploads/ 目录。为获得最高吞吐量，建议在 Nginx 配置中对 /uploads/ 开启静态资源缓存与直接访问映射。"
        />
      </div>

      <!-- 阿里云 OSS 参数 -->
      <div v-else-if="currentType === 'aliyun_oss'" class="engine-form-panel">
        <el-form label-position="top" class="form-grid">
          <div class="form-row col-2">
            <el-form-item label="地域节点 (Region / Endpoint)" required>
              <el-select
                v-model="form.oss.region"
                filterable
                allow-create
                default-first-option
                placeholder="选择常用地域或手动输入"
                style="width: 100%"
              >
                <el-option
                  v-for="r in aliyunRegions"
                  :key="r.value"
                  :label="r.label"
                  :value="r.value"
                />
              </el-select>
              <span class="form-tip">支持下拉选择或直接输入，系统会自动格式化</span>
            </el-form-item>
            <el-form-item label="Bucket 名称" required>
              <el-input
                v-model="form.oss.bucket"
                placeholder="输入已在阿里云控制台创建的 Bucket 桶名"
              />
            </el-form-item>
          </div>

          <div class="form-row col-2">
            <el-form-item label="AccessKey ID" required>
              <el-input
                v-model="form.oss.accessKeyId"
                placeholder="LTAI 开头的 AccessKey ID（含掩码表示沿用原值）"
              />
            </el-form-item>
            <el-form-item label="AccessKey Secret" required>
              <el-input
                v-model="form.oss.accessKeySecret"
                type="password"
                show-password
                placeholder="输入完整的 AccessKey Secret（含掩码表示沿用原值）"
              />
            </el-form-item>
          </div>

          <el-form-item label="自定义 CDN 加速域名 (可选)">
            <el-input
              v-model="form.oss.cdnDomain"
              placeholder="例如: https://media.yourdomain.com（留空则默认走阿里云官方 endpoint 链接）"
            />
          </el-form-item>
        </el-form>
      </div>

      <!-- 腾讯云 COS 参数 -->
      <div v-else-if="currentType === 'tencent_cos'" class="engine-form-panel">
        <el-form label-position="top" class="form-grid">
          <div class="form-row col-2">
            <el-form-item label="所属地域 (Region)" required>
              <el-select
                v-model="form.cos.region"
                filterable
                allow-create
                default-first-option
                placeholder="选择常用地域或手动输入"
                style="width: 100%"
              >
                <el-option
                  v-for="r in tencentRegions"
                  :key="r.value"
                  :label="r.label"
                  :value="r.value"
                />
              </el-select>
              <span class="form-tip">支持下拉选择常用地域或直接输入 ap-xxx</span>
            </el-form-item>
            <el-form-item label="Bucket 名称" required>
              <el-input
                v-model="form.cos.bucket"
                placeholder="例如: mybucket 或 mybucket-1250000000"
              />
              <span class="form-tip">可填纯桶名或带 -appid 的完整桶名</span>
            </el-form-item>
          </div>

          <div class="form-row col-2">
            <el-form-item label="APP ID (可选)">
              <el-input
                v-model="form.cos.appId"
                placeholder="例如: 1250000000（若 Bucket 已包含此数字后缀可留空）"
              />
            </el-form-item>
            <el-form-item label="SecretId" required>
              <el-input
                v-model="form.cos.secretId"
                placeholder="AKID 开头的 SecretId（含掩码表示沿用原值）"
              />
            </el-form-item>
          </div>

          <div class="form-row col-2">
            <el-form-item label="SecretKey" required>
              <el-input
                v-model="form.cos.secretKey"
                type="password"
                show-password
                placeholder="输入完整的 SecretKey（含掩码表示沿用原值）"
              />
            </el-form-item>
            <el-form-item label="自定义 CDN 加速域名 (可选)">
              <el-input
                v-model="form.cos.cdnDomain"
                placeholder="例如: https://cos-cdn.yourdomain.com（留空则默认使用腾讯云官方 COS 域名）"
              />
            </el-form-item>
          </div>
        </el-form>
      </div>

      <!-- 连通性测试报告卡片 -->
      <div v-if="testResult" class="test-feedback" :class="testResult.ok ? 'pass' : 'fail'">
        <div class="tf-icon">{{ testResult.ok ? '✅' : '❌' }}</div>
        <div class="tf-content">
          <div class="tf-title">{{ testResult.ok ? '存储连通测试通过' : '存储连通测试失败' }}</div>
          <div class="tf-msg">{{ testResult.message || (testResult.ok ? '写入探针及权限校验完全正常' : '连通失败') }}</div>
          <div v-if="testResult.latency" class="tf-latency">往返延迟: {{ testResult.latency }}ms</div>
        </div>
      </div>

      <!-- 操作按钮栏 -->
      <div class="sc-actions">
        <el-button
          :loading="testing"
          @click="onTestConnection"
        >
          🔌 测试连通性
        </el-button>

        <el-button
          type="primary"
          :loading="saving"
          @click="onSave"
        >
          💾 保存存储配置
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, onMounted, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { adminApi } from '../lib/api.js';

const props = defineProps({
  siteId: {
    type: String,
    default: null,
  },
  isPlatform: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['saved']);

const isPlatformMode = computed(() => !props.siteId || props.isPlatform);

const loading = ref(false);
const saving = ref(false);
const testing = ref(false);

const usePlatformDefault = ref(true);
const currentType = ref('local');
const testResult = ref(null);

const rawData = ref(null);

const aliyunRegions = [
  { value: 'oss-cn-hangzhou', label: '华东1 (杭州) · oss-cn-hangzhou' },
  { value: 'oss-cn-shanghai', label: '华东2 (上海) · oss-cn-shanghai' },
  { value: 'oss-cn-beijing', label: '华北2 (北京) · oss-cn-beijing' },
  { value: 'oss-cn-shenzhen', label: '华南1 (深圳) · oss-cn-shenzhen' },
  { value: 'oss-cn-guangzhou', label: '华南3 (广州) · oss-cn-guangzhou' },
  { value: 'oss-cn-chengdu', label: '西南1 (成都) · oss-cn-chengdu' },
  { value: 'oss-cn-qingdao', label: '华北1 (青岛) · oss-cn-qingdao' },
  { value: 'oss-cn-zhangjiakou', label: '华北3 (张家口) · oss-cn-zhangjiakou' },
  { value: 'oss-cn-hongkong', label: '中国香港 · oss-cn-hongkong' },
];

const tencentRegions = [
  { value: 'ap-guangzhou', label: '华南 (广州) · ap-guangzhou' },
  { value: 'ap-shanghai', label: '华东 (上海) · ap-shanghai' },
  { value: 'ap-beijing', label: '华北 (北京) · ap-beijing' },
  { value: 'ap-chengdu', label: '西南 (成都) · ap-chengdu' },
  { value: 'ap-nanjing', label: '华东 (南京) · ap-nanjing' },
  { value: 'ap-chongqing', label: '西南 (重庆) · ap-chongqing' },
  { value: 'ap-shenzhen-fsi', label: '深圳金融 · ap-shenzhen-fsi' },
  { value: 'ap-hongkong', label: '中国香港 · ap-hongkong' },
];

const form = reactive({
  oss: {
    region: 'oss-cn-hangzhou',
    accessKeyId: '',
    accessKeySecret: '',
    bucket: '',
    cdnDomain: '',
  },
  cos: {
    region: 'ap-guangzhou',
    secretId: '',
    secretKey: '',
    bucket: '',
    appId: '',
    cdnDomain: '',
  },
});

const driverNameMap = {
  local: '本地磁盘存储',
  aliyun_oss: '阿里云 OSS',
  tencent_cos: '腾讯云标准 COS',
};

const platformDriverName = computed(() => {
  const pType = rawData.value?.platform?.type || 'local';
  return driverNameMap[pType] || pType;
});

async function loadConfig() {
  loading.value = true;
  testResult.value = null;
  try {
    const data = await adminApi('/admin/storage/config');
    rawData.value = data;

    if (isPlatformMode.value) {
      // 平台模式
      const p = data.platform || {};
      currentType.value = p.type || 'local';
      if (p.oss) Object.assign(form.oss, p.oss);
      if (p.cos) Object.assign(form.cos, p.cos);
    } else {
      // 租户模式
      if (data.site && data.site.enabled) {
        usePlatformDefault.value = false;
        currentType.value = data.site.type || 'local';
        if (data.site.oss) Object.assign(form.oss, data.site.oss);
        if (data.site.cos) Object.assign(form.cos, data.site.cos);
      } else {
        usePlatformDefault.value = true;
        currentType.value = data.platform?.type || 'local';
      }
    }
  } catch (e) {
    ElMessage.error(e.message || '加载存储配置失败');
  } finally {
    loading.value = false;
  }
}

function onUsePlatformChange(val) {
  testResult.value = null;
  if (!val && !form.oss.bucket && rawData.value?.platform?.oss) {
    // 拷贝默认模板方便填报
    Object.assign(form.oss, { region: rawData.value.platform.oss.region });
  }
}

function getPayloadConfig() {
  if (currentType.value === 'aliyun_oss') {
    return { ...form.oss };
  }
  if (currentType.value === 'tencent_cos') {
    return { ...form.cos };
  }
  return {};
}

async function onTestConnection() {
  testing.value = true;
  testResult.value = null;
  try {
    const res = await adminApi('/admin/storage/test', {
      method: 'POST',
      body: JSON.stringify({
        type: currentType.value,
        config: getPayloadConfig(),
      }),
    });
    const result = res || { ok: false, message: '服务端未返回测试结果' };
    testResult.value = result;
    if (result.ok) {
      ElMessage.success(result.message || '连通性测试成功！');
    } else {
      ElMessage.warning(result.message || '连通性测试未通过，请检查参数');
    }
  } catch (e) {
    testResult.value = { ok: false, message: e.message || '网络或接口异常' };
    ElMessage.error('测试异常: ' + (e.message || '未知错误'));
  } finally {
    testing.value = false;
  }
}

async function onSave() {
  saving.value = true;
  try {
    const isPlatform = isPlatformMode.value;
    const payload = {
      scope: isPlatform ? 'platform' : 'site',
      type: currentType.value,
      config: getPayloadConfig(),
      enabled: isPlatform ? true : !usePlatformDefault.value,
    };

    await adminApi('/admin/storage/save', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    ElMessage.success('存储配置保存成功！');
    emit('saved');
    await loadConfig();
  } catch (e) {
    ElMessage.error(e.message || '保存存储配置失败');
  } finally {
    saving.value = false;
  }
}

watch(() => props.siteId, () => {
  loadConfig();
});

onMounted(() => {
  loadConfig();
});
</script>

<style scoped>
.storage-config-card {
  background: var(--ql-card-bg, #ffffff);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 12px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sc-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sc-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sc-idx {
  font-size: 20px;
}

.sc-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
  display: flex;
  align-items: center;
  gap: 8px;
}

.sc-badge {
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
}
.sc-badge.platform {
  background: rgba(79, 70, 229, 0.1);
  color: var(--ql-color-primary, #4f46e5);
}
.sc-badge.tenant {
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.sc-sub {
  margin: 0;
  font-size: 13px;
  color: var(--ql-text-secondary, #64748b);
  line-height: 1.5;
}

.tenant-mode-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  background: var(--ql-surface-bg, #f8fafc);
  border: 1px dashed var(--ql-border-default, #cbd5e1);
  border-radius: 10px;
}

.tmt-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.tmt-info b {
  font-size: 14px;
  color: var(--ql-text-primary, #0f172a);
}

.tmt-info span {
  font-size: 12.5px;
  color: var(--ql-text-muted, #94a3b8);
}

.sc-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.engine-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}

@media (max-width: 860px) {
  .engine-cards {
    grid-template-columns: 1fr;
  }
}

.engine-card {
  border: 1.5px solid var(--ql-border-default, #e2e8f0);
  border-radius: 10px;
  padding: 16px;
  cursor: pointer;
  display: flex;
  gap: 14px;
  background: var(--ql-card-bg, #ffffff);
  transition: all 0.2s ease;
}

.engine-card:hover {
  border-color: var(--ql-color-primary, #4f46e5);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
}

.engine-card.active {
  border-color: var(--ql-color-primary, #4f46e5);
  background: rgba(79, 70, 229, 0.03);
  box-shadow: 0 0 0 1px var(--ql-color-primary, #4f46e5);
}

.ec-icon {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  flex-shrink: 0;
}
.ec-icon.local { background: #f1f5f9; }
.ec-icon.oss { background: #e0f2fe; }
.ec-icon.cos { background: #eef2ff; }

.ec-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.ec-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ec-name {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--ql-text-primary, #0f172a);
}

.ec-check {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ql-color-primary, #4f46e5);
}

.ec-desc {
  margin: 0;
  font-size: 12px;
  color: var(--ql-text-secondary, #64748b);
  line-height: 1.45;
}

.ec-tags {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}

.ec-tag {
  font-size: 10.5px;
  color: var(--ql-text-muted, #94a3b8);
  background: var(--ql-surface-bg, #f1f5f9);
  padding: 2px 7px;
  border-radius: 4px;
}

.engine-form-panel {
  background: var(--ql-surface-bg, #f8fafc);
  border: 1px solid var(--ql-border-default, #e2e8f0);
  border-radius: 10px;
  padding: 20px;
}

.form-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-row.col-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

@media (max-width: 700px) {
  .form-row.col-2 {
    grid-template-columns: 1fr;
  }
}

.form-tip {
  font-size: 11.5px;
  color: var(--ql-text-muted, #94a3b8);
  margin-top: 4px;
  display: block;
}

.test-feedback {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 14px 18px;
  border-radius: 10px;
  border: 1px solid;
}
.test-feedback.pass {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #166534;
}
.test-feedback.fail {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}

.tf-icon {
  font-size: 20px;
  line-height: 1;
}

.tf-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tf-title {
  font-size: 13.5px;
  font-weight: 700;
}

.tf-msg {
  font-size: 12.5px;
  line-height: 1.5;
}

.tf-latency {
  font-size: 11px;
  opacity: 0.8;
  font-family: monospace;
}

.sc-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--ql-border-default, #f1f5f9);
}
</style>
