<template>
  <!-- admin-42 AI 动态装修 + admin-30 DIY 编辑器：单菜单双视图（设计稿：菜单=AI 装修 ×1，两屏按钮互跳） -->
  <DiyEditor v-if="view === 'editor'" :initial-base="editorBase" @regen-ai="view = 'generate'" />
  <div v-else class="ai-page">
    <div class="head-row">
      <div>
        <h2 class="title">AI 动态装修 · 一句话建页</h2>
        <p class="subtitle">自然语言描述 → cloudbase-agent 生成页面 Schema → 预览微调 → 一键发布（小程序 / H5 同步生效）</p>
      </div>
      <div class="head-right">
        <span class="view-tabs">
          <button class="view-tab on">AI 建页</button>
          <button class="view-tab" @click="openEditor">页面装修</button>
        </span>
        <span class="site-chip">站点：{{ siteLabel }} · 小程序首页</span>
      </div>
    </div>

    <div class="flow-strip">① 自然语言描述 → ② LLM 生成页面 Schema → ③ JSON Schema 校验（不合格自动重试） → ④ 可视化预览 / 人工微调 → ⑤ 发布站点（即时回滚）</div>

    <div class="ai-grid">
      <!-- 左：生成需求 -->
      <div class="card">
        <div class="card-cap">
          生成需求
          <span class="mode-tabs">
            <button class="mode-tab" :class="{ on: genMode === 'page' }" @click="genMode = 'page'">装修页</button>
            <button class="mode-tab" :class="{ on: genMode === 'theme' }" @click="genMode = 'theme'">换肤</button>
          </span>
        </div>
        <textarea class="prompt-box" v-if="genMode === 'page'" v-model="prompt" placeholder="给中秋节做一个页面：顶部中秋氛围轮播，中间放电影和月饼团购模块，底部引流到京东商品。"></textarea>
        <textarea class="prompt-box" v-else v-model="prompt" placeholder="描述配色主题：例：海洋蓝主题，清爽夏天感觉，主色用深海蓝，辅助色用青绿。"></textarea>
        <div class="target-row" v-if="genMode === 'page'">
          <label class="radio"><input type="radio" value="existing" v-model="genTarget" /> 修改所选页面（{{ pageLabel(curPage) }}）</label>
          <label class="radio"><input type="radio" value="new" v-model="genTarget" /> 新增页面</label>
          <input v-if="genTarget === 'new'" class="new-title" v-model="newPageTitle" maxlength="30" placeholder="页面名称，如：中秋活动页" />
        </div>
        <div class="chip-row"><span class="chip" v-for="c in chips" :key="c">{{ c }}</span></div>
        <!-- 决策#34：换肤两步制——预览色板 → 确认应用（旧值存档可回滚） -->
        <div v-if="genMode === 'theme' && themePreview" class="theme-preview">
          <div class="tp-cap">配色预览 · 尚未生效</div>
          <div class="tp-grid">
            <div v-for="(v, k) in themePreview" :key="k" class="tp-item">
              <span class="tp-swatch" :style="{ background: v }"></span>
              <span class="tp-key">{{ k }}</span>
            </div>
          </div>
          <div class="tp-actions">
            <button class="primary-btn" :disabled="busy" @click="applyTheme">✓ 应用到全站</button>
            <button class="tp-ghost" @click="themePreview = null">放弃</button>
          </div>
        </div>
        <div v-if="genMode === 'theme'" class="tp-current">
          <span>当前主题：{{ curThemeKeys ? `${curThemeKeys} 项 token 已生效` : '默认波普（未自定义）' }}</span>
          <button class="tp-ghost" :disabled="busy" @click="rollbackTheme">回滚上一版</button>
          <button class="tp-ghost" :disabled="busy" @click="resetTheme">恢复默认波普</button>
        </div>
        <button class="primary-btn wide" :disabled="busy || !agentReady || prompt.trim().length < 4" @click="onGenerate">{{ busy ? '生成中…（约 10-30 秒）' : (genMode === 'theme' ? '生成配色预览' : '生成页面 Schema') }}</button>
        <div class="agent-alert" v-if="agentReady === false">
          <span class="aa-icon">⚠️</span>
          <div class="aa-content">
            <span class="aa-title">AI 大模型通道未就绪</span>
            <span class="aa-desc">{{ agentError || '未配置大模型 API Key（支持 DeepSeek / 通义千问 / Kimi / GLM 等）' }}</span>
            <div class="aa-btns">
              <button class="aa-btn primary" @click="openQuickConfig">立即配置 API Key (快捷弹窗)</button>
              <button class="aa-btn ghost" @click="goToSettings">前往系统设置面板 →</button>
            </div>
          </div>
        </div>
        <div class="agent-note" v-else-if="genMode === 'theme'">换肤 = 全站配色（与上方所选页面无关）：AI 产 12 项色板 → 预览确认后才生效；可回滚上一版 / 一键恢复默认波普。要改单个页面请用「装修页」模式。</div>
        <div class="agent-note" v-else>AI 只产出受约束的页面 Schema（27 种已实现组件、非法输出自动重试 ≤2 次），生成结果存为 AI 草稿 → 去「页面装修」微调后发布。</div>
      </div>

      <!-- 中：实时预览（全尺寸手机视口） -->
      <div class="card preview-card">
        <div class="card-cap">
          <div class="cap-left">
            <span>实时预览 · {{ pageLabel(curPage) }}</span>
            <span class="gen-badge" v-if="curPage">已生成 ↑ v{{ curPage.version }}</span>
          </div>
          <div class="size-toggles">
            <button class="size-btn" :class="{ on: phoneWidth === 375 }" @click="phoneWidth = 375">标准 375</button>
            <button class="size-btn" :class="{ on: phoneWidth === 414 }" @click="phoneWidth = 414">大屏 414</button>
            <button class="size-btn" :class="{ on: phoneWidth === 460 }" @click="phoneWidth = 460">超大 460</button>
          </div>
        </div>
        <div class="page-tabs">
          <button v-for="p in pageRows" :key="p.page" class="pill" :class="{ active: (curPage?.page) === p.page }" @click="selPage = p.page">{{ pageLabel(p) }}</button>
        </div>
        <div v-if="pageLoading" class="muted pad">加载中…</div>
        <div v-else-if="curPage" class="phone-wrap">
          <div class="phone" :style="{ width: phoneWidth + 'px' }">
            <div class="phone-status">
              <span>16:30</span>
              <span class="phone-island"></span>
              <span>5G ▮</span>
            </div>
            <div class="phone-body">
              <template v-for="(f, i) in curFloors" :key="f.floor_id ?? i">
                <FloorPreview :floor="f" />
              </template>
              <div v-if="!curFloors.length" class="muted pad">published schema 无楼层</div>
            </div>
            <div class="phone-tabbar"><span class="on">🏠 首页</span><span>📋 订单</span><span>👤 我的</span></div>
          </div>
        </div>
        <div v-else class="muted pad">该站点暂无 published 首页 schema</div>
        <div class="src-line" v-if="curPage">
          <span class="src-tag">{{ curPage.source === 'ai' ? 'source: ai' : 'source: manual' }}</span>
          <span class="ver-meta">{{ curPage.status }} · v{{ curPage.version }}</span>
        </div>
      </div>

      <!-- 右：Schema 结构 + 版本历史 -->
      <div class="col-right">
        <div class="card">
          <div class="card-cap">
            Schema 结构
            <span class="src-badge" v-if="curPage">{{ curPage.source === 'ai' ? 'source: ai' : 'source: manual' }}</span>
          </div>
          <div v-if="pageLoading" class="muted pad">加载中…</div>
          <template v-else-if="curPage">
            <div class="schema-tree">
              <div class="tree-root">· page: {{ curPage.page }}</div>
              <div v-for="(f, i) in curFloors" :key="i" class="tree-node">
                <span class="tree-dot">├</span> {{ floorSummary(f) }}
              </div>
              <div v-if="!curFloors.length" class="muted pad">无楼层</div>
            </div>
            <div class="validate-line" :class="curPage.status === 'published' ? 'ok' : 'draft'">
              {{ curPage.status === 'published' ? '✓ JSON Schema 校验通过 · 不合格自动重试' : '草稿 · 发布时执行 Schema 白名单校验' }}
            </div>
          </template>
          <div v-else class="muted pad">暂无 schema</div>
        </div>

        <div class="card ver-card">
          <div class="card-cap">版本历史 · llm_log 留痕</div>
          <div class="diff-bar">
            <div class="diff-selects">
              <el-select v-model="diffA" size="small" placeholder="版本 A" class="diff-sel">
                <el-option v-for="p in selPageVersions" :key="p.version" :label="`v${p.version} ${p.status}`" :value="p.version" />
              </el-select>
              <span class="diff-arrow">→</span>
              <el-select v-model="diffB" size="small" placeholder="版本 B" class="diff-sel">
                <el-option v-for="p in selPageVersions" :key="p.version" :label="`v${p.version} ${p.status}`" :value="p.version" />
              </el-select>
            </div>
            <el-button class="diff-btn" size="small" type="primary" plain :disabled="!diffA || !diffB || diffA === diffB || diffLoading" :loading="diffLoading" @click="onDiff">对比版本差异</el-button>
          </div>
          <div class="ver-scroll">
            <div v-for="p in selPageVersions" :key="p.id" class="ver-item">
              <div class="ver-head">
                <b>{{ p.page === 'home' ? '小程序首页' : 'H5 首页' }} v{{ p.version }}</b>
                <span class="ver-meta">{{ p.status }} · {{ p.source }} · {{ (p.updated_at ?? '').slice(0, 16).replace('T', ' ') }}</span>
              </div>
              <div class="ver-floors">{{ p.floors.join(' → ') || '（无楼层）' }}</div>
              <div class="ver-actions">
                <el-button v-if="p.status === 'published'" size="small" plain @click="onRollback(p)">回滚到此版</el-button>
              </div>
            </div>
            <div v-if="!pageLoading && !pages.length" class="muted pad">暂无版本记录</div>
            <div class="log-cap">llm_log（生成留痕）</div>
            <div v-for="l in logs" :key="l.id" class="log-item">
              <span class="log-prompt">{{ l.prompt.slice(0, 40) }}{{ l.prompt.length > 40 ? '…' : '' }}</span>
              <span class="log-meta">
                v{{ l.version }} · {{ l.floor_cnt }} 楼层 · {{ l.status === 'failed' ? '❌失败' : `${l.duration_ms ?? 0}ms` }} · {{ (l.created_at ?? '').slice(0, 10) }}
                <el-button v-if="l.status === 'failed'" size="small" type="warning" plain :loading="retryingId === l.id" @click="onRetry(l)">重试</el-button>
              </span>
            </div>
            <div v-if="!pageLoading && !logs.length" class="muted pad">暂无生成留痕</div>
          </div>
        </div>
      </div>
    </div>

    <el-dialog v-model="diffOpen" :title="`版本对比 · ${pageLabel(curPage)} v${diffA} → v${diffB}`" width="560px">
      <div class="diff-stats" v-if="diffData">
        <span class="ds same">同 {{ diffData.stats.same }}</span>
        <span class="ds changed">改 {{ diffData.stats.changed }}</span>
        <span class="ds added">增 {{ diffData.stats.added }}</span>
        <span class="ds removed">删 {{ diffData.stats.removed }}</span>
        <span class="ds meta">{{ diffData.a.source }}·{{ diffData.a.status }} → {{ diffData.b.source }}·{{ diffData.b.status }}</span>
      </div>
      <div class="diff-list" v-if="diffData">
        <div v-for="d in diffData.diff" :key="d.index" class="diff-row" :class="d.status">
          <span class="d-idx">#{{ d.index + 1 }}</span>
          <span class="d-badge">{{ { same: '同', changed: '改', added: '增', removed: '删' }[d.status] }}</span>
          <span class="d-body">
            <template v-if="d.status === 'added'"><b class="nb">{{ d.b }}</b></template>
            <template v-else-if="d.status === 'removed'"><s class="ns">{{ d.a }}</s></template>
            <template v-else-if="d.status === 'changed'"><s class="ns">{{ d.a }}</s> → <b class="nb">{{ d.b }}</b></template>
            <template v-else>{{ d.a }}</template>
          </span>
        </div>
      </div>
    </el-dialog>

    <!-- 快速配置大模型弹窗 -->
    <el-dialog v-model="quickConfigOpen" title="AI 大模型快捷接入配置" width="540px" destroy-on-close>
      <div class="quick-config-body">
        <div class="qc-tip">
          为系统接入 OpenAI 兼容格式大模型。推荐使用 <b>DeepSeek</b>（极速低延迟，高精度生成 Schema，性价比极高）。
        </div>
        <div class="qc-presets">
          <button class="qc-preset-btn" :class="{ active: quickForm.baseUrl.includes('deepseek') }" @click="applyQuickPreset('deepseek')">
            <span>🐳 DeepSeek (推荐)</span>
          </button>
          <button class="qc-preset-btn" :class="{ active: quickForm.baseUrl.includes('dashscope') }" @click="applyQuickPreset('qwen')">
            <span>☁️ 阿里通义千问</span>
          </button>
          <button class="qc-preset-btn" :class="{ active: quickForm.baseUrl.includes('moonshot') }" @click="applyQuickPreset('kimi')">
            <span>🌙 Kimi</span>
          </button>
        </div>
        <el-form label-width="110px" style="margin-top: 16px;">
          <el-form-item label="接口 Base URL">
            <el-input v-model="quickForm.baseUrl" placeholder="https://api.deepseek.com/v1" />
          </el-form-item>
          <el-form-item label="API Key">
            <el-input v-model="quickForm.apiKey" type="password" show-password placeholder="请输入 sk-..." />
          </el-form-item>
          <el-form-item label="模型名称">
            <el-input v-model="quickForm.model" placeholder="deepseek-chat" />
          </el-form-item>
        </el-form>
        <div v-if="quickTestMsg" class="qc-msg" :class="quickTestMsg.startsWith('✓') ? 'ok' : 'fail'">
          {{ quickTestMsg }}
        </div>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <el-button :loading="quickTesting" @click="onQuickTest">测试连通性</el-button>
          <el-button type="primary" :loading="quickSaving" @click="onQuickSave">保存并立即生效</el-button>
        </div>
      </template>
    </el-dialog>

    <div class="notice notice-pink">AI 只产出受约束的页面 Schema，不直接产出代码；发布后小程序 / H5 同步生效，llm_log 全程留痕可回滚</div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import DiyEditor from '../diy/index.vue';
import FloorPreview from '../../components/FloorPreview.js';

const emit = defineEmits(['navigate']);
const router = useRouter();

const phoneWidth = ref(414); // 默认 414px 大屏展示，居中更清晰宽敞

function goToSettings() {
  emit('navigate', { menu: 'settings', section: 'llm' });
  router.replace({ path: '/settings', query: { section: 'llm' } });
}

// 快速配置弹窗
const quickConfigOpen = ref(false);
const quickForm = ref({
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
});
const quickSaving = ref(false);
const quickTesting = ref(false);
const quickTestMsg = ref('');

function openQuickConfig() {
  quickConfigOpen.value = true;
  quickTestMsg.value = '';
}

function applyQuickPreset(type) {
  if (type === 'deepseek') {
    quickForm.value.baseUrl = 'https://api.deepseek.com/v1';
    quickForm.value.model = 'deepseek-chat';
  } else if (type === 'qwen') {
    quickForm.value.baseUrl = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
    quickForm.value.model = 'qwen-plus';
  } else if (type === 'kimi') {
    quickForm.value.baseUrl = 'https://api.moonshot.cn/v1';
    quickForm.value.model = 'moonshot-v1-8k';
  }
}

async function onQuickTest() {
  quickTesting.value = true;
  quickTestMsg.value = '';
  try {
    const res = await api('/admin/ai/test', {
      method: 'POST',
      body: JSON.stringify(quickForm.value),
    });
    if (res.success) {
      quickTestMsg.value = `✓ 测试成功！延迟 ${res.durationMs}ms，回复：${res.reply}`;
      ElMessage.success('模型通信测试成功！');
    } else {
      quickTestMsg.value = `❌ ${res.error || '连接失败'}`;
    }
  } catch (e) {
    quickTestMsg.value = `❌ ${e.message}`;
    ElMessage.error(e.message);
  } finally {
    quickTesting.value = false;
  }
}

async function onQuickSave() {
  quickSaving.value = true;
  try {
    await api('/admin/ai/config', {
      method: 'POST',
      body: JSON.stringify(quickForm.value),
    });
    ElMessage.success('AI 大模型配置已保存并即时生效！');
    quickConfigOpen.value = false;
    await load();
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    quickSaving.value = false;
  }
}

// 单菜单双视图（设计稿 30/42）：generate=AI 建页（42）/ editor=页面装修（30）
const view = ref('generate');
/** 编辑器加载基线：直接进装修=发布版；AI 生成后带草稿进编辑器 */
const editorBase = ref('published');
function openEditor() {
  editorBase.value = 'published';
  view.value = 'editor';
}

async function api(path, opt = {}) {
  const paths = [path];
  if (path === '/admin/ai/config') paths.unshift('/admin/settings/llm');
  if (path === '/admin/ai/test') paths.unshift('/admin/settings/llm/test');

  let lastErr = null;
  for (const p of paths) {
    try {
      const r = await fetch('/api' + p, {
        ...opt,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('fyt_admin_token'), ...(opt.headers ?? {}) },
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 404 && p !== paths[paths.length - 1]) continue;
      if (!j.ok) throw new Error(j.message || '请求失败');
      return j.data;
    } catch (e) {
      lastErr = e;
      if (p !== paths[paths.length - 1] && (e.message?.includes('不存在') || e.message?.includes('404'))) continue;
      throw e;
    }
  }
  throw lastErr || new Error('请求失败');
}

const admin = JSON.parse(localStorage.getItem('fyt_admin_info') ?? 'null');
// 站点徽标读会话真值源（决策#27 localStorage.fyt_admin_site，select-site 写入）；
// 禁用 admin.sites[0]——多站账号永远显示登录首站（2026-10-09 真实事故：新建站后徽标谎报）
const siteLabel = (() => {
  try {
    const s = JSON.parse(localStorage.getItem('fyt_admin_site') ?? 'null');
    if (s?.scope === 'site' && s.name) return s.name;
    if (s?.scope === 'all') return `平台工作台 · ${s.name ?? '全局'}`;
  } catch { /* ignore */ }
  return '未选站点';
})();

const prompt = ref('');
const chips = ['中秋大促', '年货节', '会员日'];
const pages = ref([]);
const logs = ref([]);
const selPage = ref('home');
const pageLoading = ref(false);
const agentReady = ref(null);
const agentError = ref('');
const busy = ref(false);
const genMode = ref('page'); // page=装修页 / theme=L1 换肤
const genTarget = ref('existing'); // existing=修改所选页面 / new=新增页面（B 方案多页面）
const newPageTitle = ref('');
const pageLabel = (p) => !p ? '' : p.title || (p.page === 'home' ? '小程序首页' : p.page === 'home_h5' ? 'H5 首页' : `${p.title ?? ''} ${p.page}`.trim());

// 按 page 去重（overview 返回全部版本行）：published 优先，否则取最新版本；每页仅一个代表行
const pageRows = computed(() => {
  const m = new Map();
  for (const p of pages.value) {
    const cur = m.get(p.page);
    if (!cur) { m.set(p.page, p); continue; }
    if (p.status === 'published' && cur.status !== 'published') m.set(p.page, p);
  }
  return [...m.values()];
});
const curPage = computed(() => pageRows.value.find((p) => p.page === selPage.value) ?? pageRows.value[0] ?? null);
const curFloors = computed(() => {
  const doc = curPage.value?.schema_json;
  return doc && typeof doc === 'object' && Array.isArray(doc.floors) ? doc.floors : [];
});

// Schema 结构树摘要（楼层 type + 关键 props）
function floorSummary(f) {
  const pr = f.props ?? {};
  const t = f.type;
  if (t === 'swiper') {
    const it = (pr.items ?? [])[0] ?? {};
    return `swiper楼层 · ${it.title ?? ''}${it.emphasize ? ' · ' + it.emphasize : ''}`;
  }
  if (t === 'nav') return `nav · ${(pr.items ?? []).length} 入口`;
  if (t === 'coupon-strip') return `coupon-strip · ${pr.amount ?? ''} ${pr.note_top ?? ''}`.trim();
  if (t === 'goods-feed') {
    const mode = f.data_source?.mode ?? 'platform_tab';
    return `goods-feed · ${mode === 'self' ? '到店团购选品' : (pr.title ?? '商品流')}`;
  }
  if (t === 'search-bar') return `search-bar · ${pr.placeholder ?? ''}`.trim();
  if (t === 'brand-chips') return `brand-chips · ${(pr.chips ?? []).length} 品牌`;
  if (t === 'notice') return `notice · ${(pr.texts ?? [])[0] ?? ''}`.trim();
  if (t === 'divider') return `divider · ${pr.title ?? ''}`.trim();
  if (t === 'rich-text') return `rich-text · ${pr.title ?? ''}`.trim();
  if (t === 'blank') return `blank · 间距 ${(pr.height ?? 24)}px`;
  if (t === 'ingot-entry') return `ingot-entry · ${pr.title ?? ''}`.trim();
  if (t === 'floor') return `floor · ${pr.title ?? '通用容器'}`;
  if (t === 'category-nav') return `category-nav · ${(pr.items ?? []).length} 分类`;
  if (t === 'seckill') return `seckill · ${(pr.items ?? []).length} 商品${pr.deadline ? ' · 倒计时' : ''}`;
  if (t === 'group-buy-floor') return `group-buy · ${(pr.items ?? []).length} 商品`;
  if (t === 'coupon-wall') return `coupon-wall · ${(pr.coupons ?? []).length} 券`;
  if (t === 'brand-matrix') return `brand-matrix · ${(pr.items ?? []).length} 品牌`;
  if (t === 'invite-floor') return `invite · ${pr.title ?? ''}`.trim();
  if (t === 'member-card') return `member-card · ${pr.title ?? ''}`.trim();
  if (t === 'activity-floor') return `activity · ${pr.title ?? ''}`.trim();
  if (t === 'image-hotzone') return `hotzone · ${(pr.zones ?? []).length} 热区`;
  if (t === 'video-floor') return `video · ${pr.title ?? '视频楼层'}`;
  if (t === 'countdown') return `countdown · ${pr.title ?? ''}`.trim();
  if (t === 'popup-modal') return `popup · ${pr.title ?? ''}`.trim();
  if (t === 'float-btn') return `float-btn · ${pr.text ?? ''}`.trim();
  return t;
}

async function load() {
  pageLoading.value = true;
  try {
    const d = await api('/admin/ai/overview');
    pages.value = d.pages;
    logs.value = d.logs;
    agentReady.value = !!d.agent_ready;
    agentError.value = d.agent_error ?? '';
  } catch (e) { ElMessage.error(e.message); } finally { pageLoading.value = false; }
}

/* ---- 异步生成轮询（2026-10-09 504 实锤：接入层 ~30s 掐同步连接，/generate 改秒回 job_id 后台跑） ---- */
async function pollJob(jobId, { timeoutMs = 180000, stepMs = 2000 } = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await new Promise((r) => setTimeout(r, stepMs));
    let d;
    try {
      d = await api(`/admin/ai/generate/status/${jobId}`);
    } catch (e) {
      if (/任务不存在/.test(e.message)) throw e; // 404（过期/重启）直接失败
      continue; // 单次轮询网络抖动 → 吞掉继续，靠总超时兜底
    }
    if (d.status === 'ok') return d.result;
    if (d.status === 'failed') throw new Error(d.error || 'AI 生成失败');
  }
  throw new Error('AI 生成超时（3 分钟）——后台可能仍在跑，稍后刷新草稿列表查看结果');
}

async function onGenerate() {
  busy.value = true;
  try {
    if (genMode.value === 'theme') {
      // 决策#34 两步制：只出预览，不落 site.theme；确认生效走 applyTheme
      const d = await api('/admin/ai/theme/preview', { method: 'POST', body: JSON.stringify({ brief: prompt.value }) });
      themePreview.value = d.tokens ?? {};
      ElMessage.success(`配色预览已生成（${(d.duration_ms / 1000).toFixed(1)}s）——确认无误后点「应用到全站」`);
      return;
    }
    if (genTarget.value === 'new') {
      const title = newPageTitle.value.trim();
      if (title.length < 2) { ElMessage.warning('请先填写新页面名称（2~30 字）'); return; }
      const s = await api('/admin/ai/generate', { method: 'POST', body: JSON.stringify({ target: 'new', title, brief: prompt.value }) });
      ElMessage.info('AI 生成中（约 30~60 秒），请勿关闭页面…');
      const d = await pollJob(s.job_id);
      await load();
      selPage.value = d.page;
      ElMessage.success(`新页面「${title}」已生成（${d.page} · v${d.version} · ${d.floors} 层），已带入编辑器微调`);
      editorBase.value = 'draft';
      view.value = 'editor';
      return;
    }
    const page = curPage.value?.page ?? selPage.value;
    const s = await api('/admin/ai/generate', { method: 'POST', body: JSON.stringify({ page, brief: prompt.value }) });
    ElMessage.info('AI 生成中（约 30~60 秒），请勿关闭页面…');
    const d = await pollJob(s.job_id);
    ElMessage.success(`AI 已生成 ${d.floors} 层草稿（v${d.version}），已带入编辑器微调`);
    await load();
    // 设计稿流程：生成 → 在 DIY 编辑器微调 → 发布（base=draft 显式带草稿进编辑器）
    editorBase.value = 'draft';
    view.value = 'editor';
  } catch (e) { ElMessage.error(e.message); } finally { busy.value = false; }
}

async function onRollback(p) {
  try {
    await api('/admin/ai/rollback', { method: 'POST', body: JSON.stringify({ page: p.page, from_version: p.version }) });
    ElMessage.success(`已回滚：${p.page} 发布版本已恢复为 v${p.version} 内容`);
    load();
  } catch (e) { ElMessage.error(e.message); }
}

/* ---- 换肤两步制（决策#34）：预览 → 应用 / 恢复默认 ---- */
const themePreview = ref(null);
const curTheme = ref({});
const curThemeKeys = computed(() => Object.keys(curTheme.value ?? {}).length);
async function loadTheme() {
  try { const d = await api('/admin/ai/theme'); curTheme.value = d.theme ?? {}; } catch { /* 静默 */ }
}
async function applyTheme() {
  busy.value = true;
  try {
    const d = await api('/admin/ai/theme/apply', { method: 'POST', body: JSON.stringify({ tokens: themePreview.value, brief: prompt.value }) });
    themePreview.value = null;
    curTheme.value = d.theme ?? {};
    ElMessage.success(`配色已应用到全站（${d.merged_keys} 项 token）——小程序 / H5 重新进入即生效；旧配色已存档`);
  } catch (e) { ElMessage.error(e.message); } finally { busy.value = false; }
}
async function resetTheme() {
  try {
    await ElMessageBox.confirm('将恢复出厂默认波普配色（玫红/鎏金/奶油白），当前自定义配色会被覆盖。确定？', '恢复默认', { type: 'warning' });
  } catch { return; }
  busy.value = true;
  try {
    const d = await api('/admin/ai/theme/reset', { method: 'POST', body: JSON.stringify({}) });
    themePreview.value = null;
    curTheme.value = d.theme ?? {};
    ElMessage.success('已恢复默认波普配色');
  } catch (e) { ElMessage.error(e.message); } finally { busy.value = false; }
}
async function rollbackTheme() {
  busy.value = true;
  try {
    const d = await api('/admin/ai/theme/rollback', { method: 'POST', body: JSON.stringify({}) });
    curTheme.value = d.theme ?? {};
    ElMessage.success('已回滚到上一版配色——小程序 / H5 重新进入即生效');
  } catch (e) {
    ElMessage.warning(e?.message?.includes('ROLLBACK_NOT_FOUND') || e?.message?.includes('没有可回滚') ? '没有可回滚的上一版（未曾应用过换肤）' : e.message);
  } finally { busy.value = false; }
}

/* ---- 版本 diff 对比（#1）---- */
const diffA = ref(null);
const diffB = ref(null);
const diffLoading = ref(false);
const diffOpen = ref(false);
const diffData = ref(null);
const selPageVersions = computed(() =>
  pages.value.filter((p) => p.page === (curPage.value?.page ?? selPage.value))
    .sort((x, y) => y.version - x.version));

async function onDiff() {
  const page = curPage.value?.page ?? selPage.value;
  diffLoading.value = true;
  try {
    const d = await api(`/admin/ai/diff?page=${page}&a=${diffA.value}&b=${diffB.value}`);
    diffData.value = d;
    diffOpen.value = true;
  } catch (e) { ElMessage.error(e.message); } finally { diffLoading.value = false; }
}

/* ---- 失败留痕一键重试（#2）---- */
const retryingId = ref(null);
async function onRetry(l) {
  retryingId.value = l.id;
  try {
    const d0 = await api('/admin/ai/retry', { method: 'POST', body: JSON.stringify({ log_id: l.id }) });
    if (d0.job_id) {
      // 页面重试已异步化（同 /generate）：轮询拿结果
      ElMessage.info('AI 重试生成中（约 30~60 秒）…');
      const d = await pollJob(d0.job_id);
      ElMessage.success(`重试成功：AI 已生成 ${d.floors} 层草稿（v${d.version}），已带入编辑器微调`);
      view.value = 'editor';
    } else {
      const tk = d0.tokens ?? {};
      ElMessage.success(`重试成功：配色已生成并保存（${d0.merged_keys} 项 token，${(d0.duration_ms / 1000).toFixed(1)}s）：主色 ${tk.primary ?? '保持'} · 辅助 ${tk.secondary ?? '保持'}`);
    }
    load();
  } catch (e) { ElMessage.error(e.message); } finally { retryingId.value = null; }
}

onMounted(() => { load(); loadTheme(); });
</script>

<style scoped>
.ai-page { display: flex; flex-direction: column; gap: 16px; height: 100%; overflow: hidden; }
.head-row { display: flex; align-items: flex-start; }
.head-right { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.view-tabs { display: flex; background: var(--ql-card-bg, #ffffff); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 999px; padding: 3px; }
.view-tab { border: none; background: transparent; color: var(--ql-text-secondary, #64748b); font-size: 12.5px; font-weight: 500; border-radius: 999px; padding: 6px 16px; cursor: pointer; transition: all 0.15s ease; }
.view-tab.on { background: var(--ql-color-primary, #4f46e5); color: #fff; font-weight: 600; }
.title { margin: 0; font-size: 22px; font-weight: 700; color: var(--ql-text-primary, #0f172a); }
.subtitle { margin: 6px 0 0; font-size: 13px; color: var(--ql-text-muted, #94a3b8); }
.site-chip { margin-left: auto; background: var(--ql-surface-bg, #f1f5f9); color: var(--ql-color-primary, #4f46e5); font-size: 12px; font-weight: 600; border-radius: 999px; padding: 6px 14px; border: 1px solid var(--ql-border-default, #e2e8f0); }

.flow-strip { background: var(--ql-card-bg, #ffffff); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 10px; padding: 10px 16px; font-size: 12.5px; font-weight: 600; color: var(--ql-text-secondary, #64748b); }

.ai-grid { display: grid; grid-template-columns: 310px minmax(440px, 1fr) 300px; gap: 16px; flex: 1; min-height: 0; align-items: stretch; }
.ai-grid > .card { min-height: 0; overflow: auto; }
.ai-grid > .col-right { min-height: 0; }
.col-right > .card { min-height: 0; overflow: auto; }
.ver-card { flex: 1; }
.col-right { display: flex; flex-direction: column; gap: 14px; min-height: 0; width: 300px; flex-shrink: 0; }
.card { background: var(--ql-card-bg, #ffffff); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
.card-cap { font-weight: 700; color: var(--ql-text-primary, #0f172a); padding: 4px 0; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.cap-left { display: flex; align-items: center; gap: 8px; }
.size-toggles { display: flex; gap: 4px; background: #f1f5f9; border-radius: 6px; padding: 2px; }
.size-btn { border: none; background: transparent; font-size: 11px; padding: 2px 8px; border-radius: 4px; cursor: pointer; color: #64748b; font-weight: 500; transition: all 0.15s ease; }
.size-btn.on { background: #ffffff; color: var(--ql-color-primary, #4f46e5); font-weight: 700; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
.mode-tabs { margin-left: auto; display: flex; background: var(--ql-surface-bg, #f1f5f9); border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 999px; padding: 2px; }
.mode-tab { border: none; background: transparent; color: var(--ql-text-secondary, #64748b); font-size: 12px; font-weight: 500; border-radius: 999px; padding: 4px 12px; cursor: pointer; transition: all 0.15s ease; }
.mode-tab.on { background: var(--ql-color-primary, #4f46e5); color: #fff; font-weight: 600; }
.pad { padding: 10px 4px; }
.muted { color: var(--ql-text-muted, #94a3b8); font-size: 13px; }

.prompt-box { width: 100%; min-height: 130px; resize: vertical; border: 1px solid var(--ql-border-default, #cbd5e1); border-radius: 8px; padding: 12px; font-size: 13px; color: var(--ql-text-primary, #0f172a); box-sizing: border-box; background: var(--ql-card-bg, #ffffff); }
.target-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.radio { display: flex; align-items: center; gap: 4px; font-size: 12.5px; color: var(--ql-text-primary, #0f172a); font-weight: 500; cursor: pointer; }
.radio input { accent-color: var(--ql-color-primary, #4f46e5); }
.new-title { flex: 1; min-width: 140px; border: 1px solid var(--ql-border-default, #cbd5e1); border-radius: 999px; padding: 6px 14px; font-size: 12.5px; color: var(--ql-text-primary, #0f172a); box-sizing: border-box; }
.chip-row { display: flex; gap: 8px; flex-wrap: wrap; }
.chip { background: var(--ql-surface-bg, #f1f5f9); color: var(--ql-text-secondary, #64748b); font-size: 12px; font-weight: 500; border-radius: 999px; padding: 4px 12px; border: 1px solid var(--ql-border-default, #e2e8f0); }
.primary-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  background: var(--ql-color-primary, #4f46e5); color: #fff; border: none; cursor: pointer;
  font-size: 13px; font-weight: 600; border-radius: 8px; padding: 9px 18px;
  transition: opacity 0.15s;
}
.primary-btn:hover { opacity: 0.9; }
.primary-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.primary-btn.wide { width: 100%; }
.agent-note { font-size: 12px; color: var(--ql-text-muted, #94a3b8); line-height: 1.6; }
.agent-alert {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 12px 14px;
}
.aa-icon { font-size: 20px; line-height: 1.2; flex-shrink: 0; }
.aa-content { display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
.aa-title { font-weight: 700; color: #991b1b; }
.aa-desc { color: #b91c1c; line-height: 1.4; }
.aa-btns { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
.aa-btn { border: none; font-size: 11.5px; font-weight: 600; border-radius: 6px; padding: 5px 12px; cursor: pointer; transition: opacity 0.15s; }
.aa-btn:hover { opacity: 0.88; }
.aa-btn.primary { background: #dc2626; color: #ffffff; }
.aa-btn.ghost { background: #ffffff; color: var(--ql-color-primary, #4f46e5); border: 1px solid #cbd5e1; }
/* 换肤两步制 */
.theme-preview { margin-top: 10px; padding: 12px; border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 8px; background: var(--ql-surface-bg, #f8fafc); }
.tp-cap { font-size: 12px; font-weight: 600; color: var(--ql-text-primary, #0f172a); margin-bottom: 8px; }
.tp-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.tp-item { display: flex; align-items: center; gap: 5px; min-width: 0; }
.tp-swatch { width: 22px; height: 22px; border-radius: 6px; border: 1px solid rgba(0,0,0,0.1); flex-shrink: 0; }
.tp-key { font-size: 10px; color: var(--ql-text-muted, #94a3b8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tp-actions { display: flex; gap: 8px; margin-top: 10px; }
.tp-ghost { padding: 6px 12px; border: 1px solid var(--ql-border-default, #cbd5e1); border-radius: 6px; background: var(--ql-card-bg, #ffffff); font-size: 12px; font-weight: 500; cursor: pointer; }
.tp-ghost:hover { background: var(--ql-surface-bg, #f1f5f9); }
.tp-current { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; font-size: 12px; color: var(--ql-text-muted, #94a3b8); }

/* 中卡：实时预览 */
.preview-card { gap: 8px; }
.gen-badge { background: var(--ql-color-primary, #4f46e5); color: #ffffff; font-size: 10px; font-weight: 600; border-radius: 999px; padding: 2px 9px; }
.page-tabs { display: flex; gap: 8px; }
.pill { border: 1px solid var(--ql-border-default, #cbd5e1); background: var(--ql-card-bg, #ffffff); color: var(--ql-text-secondary, #64748b); border-radius: 999px; padding: 5px 12px; font-size: 12px; font-weight: 500; cursor: pointer; }
.pill.active { background: var(--ql-color-primary, #4f46e5); border-color: var(--ql-color-primary, #4f46e5); color: #fff; }
.phone-wrap { display: flex; justify-content: center; align-items: flex-start; width: 100%; flex: 1; min-height: 0; overflow: auto; padding: 6px 0; }
.phone {
  margin: 0 auto;
  background: #ffffff;
  border: 4px solid #1e293b;
  border-radius: 40px;
  padding: 10px 10px 14px;
  box-shadow: 0 16px 44px -10px rgba(15, 23, 42, 0.18), 0 0 0 1px rgba(0, 0, 0, 0.05);
  box-sizing: border-box;
  transition: width 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}
.phone-status { display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #334155; padding: 2px 14px 8px; font-weight: 600; }
.phone-island { width: 68px; height: 12px; background: #0f172a; border-radius: 8px; }
.phone-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #f6f7fb;
  border-radius: 24px;
  padding: 12px 10px;
  min-height: 560px;
  height: calc(100vh - 290px);
  max-height: 780px;
  overflow-y: auto;
  box-sizing: border-box;
}
.phone-tabbar { display: flex; justify-content: space-around; padding: 10px 4px 2px; font-size: 11px; color: var(--ql-text-muted, #94a3b8); }
.phone-tabbar .on { color: var(--ql-color-primary, #4f46e5); font-weight: 600; }
.src-line { display: flex; align-items: center; gap: 10px; padding: 0 4px; }
.src-tag { font-size: 11.5px; color: var(--ql-color-primary, #4f46e5); font-weight: 600; }
.ver-meta { font-size: 11.5px; color: var(--ql-text-muted, #94a3b8); }

/* 快速配置弹窗 */
.quick-config-body { display: flex; flex-direction: column; gap: 10px; }
.qc-tip { font-size: 12.5px; color: #475569; background: #f8fafc; padding: 10px 14px; border-radius: 8px; border: 1px solid #e2e8f0; line-height: 1.5; }
.qc-presets { display: flex; gap: 8px; margin-top: 6px; }
.qc-preset-btn { flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #e2e8f0; background: #ffffff; cursor: pointer; font-size: 12px; color: #1e293b; transition: all 0.15s ease; }
.qc-preset-btn:hover { background: #f1f5f9; }
.qc-preset-btn.active { border-color: #4f46e5; color: #4f46e5; background: #eef2ff; font-weight: 600; }
.qc-msg { font-size: 12px; padding: 8px 12px; border-radius: 6px; margin-top: 8px; line-height: 1.4; }
.qc-msg.ok { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
.qc-msg.fail { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

/* 右卡：Schema 结构 */
.src-badge { background: #e8f7ee; color: #16a34a; font-size: 10.5px; font-weight: 600; border-radius: 999px; padding: 2px 9px; }
.schema-tree { font-family: Consolas, 'Courier New', monospace; font-size: 12px; color: var(--ql-text-secondary, #64748b); line-height: 1.9; }
.tree-root { font-weight: 700; color: var(--ql-text-primary, #0f172a); }
.tree-node { padding-left: 8px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tree-dot { color: var(--ql-text-muted, #94a3b8); margin-right: 4px; }
.validate-line { border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 600; }
.validate-line.ok { background: #e8f7ee; color: #16a34a; }
.validate-line.draft { background: #fffbeb; color: #b45309; }

/* 版本历史 */
.ver-item { border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.ver-head { display: flex; align-items: baseline; gap: 10px; }
.ver-head b { color: var(--ql-text-primary, #0f172a); font-size: 13.5px; }
.ver-meta { font-size: 11.5px; color: var(--ql-text-muted, #94a3b8); }
.ver-floors { font-size: 12px; color: var(--ql-text-secondary, #64748b); font-family: Consolas, monospace; }
.ver-actions { display: flex; justify-content: flex-end; }
.log-cap { font-weight: 700; color: var(--ql-text-primary, #0f172a); font-size: 13px; border-top: 1px dashed var(--ql-border-default, #e2e8f0); padding-top: 10px; }
.log-item { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.log-prompt { color: var(--ql-text-secondary, #64748b); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.log-meta { color: var(--ql-text-muted, #94a3b8); flex: none; }
.ver-scroll { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 4px; }
.ver-scroll::-webkit-scrollbar { width: 6px; }
.ver-scroll::-webkit-scrollbar-thumb { background: var(--ql-border-default, #cbd5e1); border-radius: 3px; }

/* 版本 diff 对比 */
.diff-bar { display: flex; flex-direction: column; gap: 8px; }
.diff-selects { display: flex; align-items: center; gap: 6px; width: 100%; }
.diff-sel { flex: 1; min-width: 0; }
.diff-btn { width: 100%; margin-left: 0 !important; }
.diff-arrow { color: var(--ql-text-muted, #94a3b8); font-weight: 700; }
.diff-stats { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
.ds { font-size: 12px; font-weight: 600; border-radius: 999px; padding: 3px 10px; }
.ds.same { background: var(--ql-surface-bg, #f1f5f9); color: var(--ql-text-secondary, #64748b); }
.ds.changed { background: #fef3c7; color: #92400e; }
.ds.added { background: #e5f6ec; color: #16a34a; }
.ds.removed { background: #fee2e2; color: #dc2626; }
.ds.meta { background: var(--ql-surface-bg, #f8fafc); color: var(--ql-text-secondary, #64748b); font-weight: 600; }
.diff-list { max-height: 52vh; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
.diff-row { display: flex; align-items: baseline; gap: 8px; font-size: 12.5px; border: 1px solid var(--ql-border-default, #e2e8f0); border-radius: 8px; padding: 7px 10px; }
.diff-row.same { opacity: 0.55; }
.diff-row.added { border-color: #bbf7d0; background: #f0fdf4; }
.diff-row.removed { border-color: #fecaca; background: #fef2f2; }
.diff-row.changed { border-color: #fde68a; background: #fffbeb; }
.d-idx { color: var(--ql-text-muted, #94a3b8); font-family: Consolas, monospace; flex: none; }
.d-badge { flex: none; font-weight: 600; font-size: 11px; border-radius: 6px; padding: 1px 7px; background: var(--ql-surface-bg, #f1f5f9); color: var(--ql-text-secondary, #64748b); }
.diff-row.added .d-badge { background: #dcfce7; color: #166534; }
.diff-row.removed .d-badge { background: #fee2e2; color: #991b1b; }
.diff-row.changed .d-badge { background: #fef3c7; color: #92400e; }
.d-body { color: var(--ql-text-primary, #0f172a); font-family: Consolas, monospace; }
.nb { color: #16a34a; }
.ns { color: var(--ql-text-muted, #94a3b8); }

.notice { border-radius: 8px; padding: 10px 16px; font-size: 12.5px; }
.notice-pink { background: #eef2ff; color: #4338ca; border: 1px solid #e0e7ff; }
</style>
