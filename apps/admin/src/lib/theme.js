/**
 * 启灵CPS · 电商全域专属多主题系统控制器 (Impeccable E-Commerce Standard)
 * 严格按照电商各主流生态平台官方视觉体系设计，彻底消除“多重红色分不清”的冗余，
 * 覆盖：淘宝橙、京东红、美团黄、饿了么蓝、生鲜绿、唯品紫、商务黑金
 */

export const THEME_OPTIONS = [
  {
    key: 'taobao-orange',
    name: '淘宝橙 (Taobao Orange)',
    desc: '淘系与阿里妈妈官方活力橙，淘宝客核心变现必选，活跃度与转化率拔群',
    primary: '#ff5000',
    sidebar: '#141210',
    surface: '#faf8f6',
  },
  {
    key: 'jd-red',
    name: '京东红 (JD Prestige Red)',
    desc: '京东联盟旗舰大促红，权威端庄，大宗家电、数码 3C 与平台大促首选',
    primary: '#e1251b',
    sidebar: '#131114',
    surface: '#fafaf9',
  },
  {
    key: 'meituan-yellow',
    name: '美团黄 (Meituan Warm Gold)',
    desc: '美团到店团购与外卖专属高能暖黄，本地生活消费高唤醒首选',
    primary: '#d97706',
    sidebar: '#141310',
    surface: '#faf9f5',
  },
  {
    key: 'eleme-blue',
    name: '饿了么蓝 (Eleme & SaaS Blue)',
    desc: '饿了么外卖与高质感科技靛蓝，清晰克制、久看不累，适合长时间对账',
    primary: '#0284c7',
    sidebar: '#090e17',
    surface: '#f8fafc',
  },
  {
    key: 'fresh-green',
    name: '生鲜绿 (Fresh & Organic)',
    desc: '盒马与生鲜到家生机绿，适合生鲜买菜、有机果蔬与本地社区零售',
    primary: '#00b578',
    sidebar: '#091110',
    surface: '#f5faf7',
  },
  {
    key: 'vip-purple',
    name: '唯品紫 (VIP & Beauty)',
    desc: '唯品会大牌特卖与潮流美妆紫，适合服饰鞋包、大牌特卖与个护美妆',
    primary: '#7c3aed',
    sidebar: '#0d0b14',
    surface: '#f8f8fc',
  },
  {
    key: 'zinc-gold',
    name: '商务黑金 (Titanium & Champagne Gold)',
    desc: '黑曜钛金与香槟琥珀，私域高净值合伙人与企业级商务大盘质感',
    primary: '#b45309',
    sidebar: '#111113',
    surface: '#fafaf9',
  },
];

const STORAGE_KEY = 'qiling_admin_theme';

export function getSavedTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'crimson-red' || saved === 'pdd-coral') return 'jd-red';
    if (saved === 'obsidian-coral') return 'taobao-orange';
    if (saved === 'slate-indigo') return 'eleme-blue';
    if (saved === 'emerald-mint') return 'fresh-green';
    if (saved === 'violet-iris') return 'vip-purple';
    const valid = THEME_OPTIONS.some((t) => t.key === saved);
    return valid ? saved : 'taobao-orange';
  } catch {
    return 'taobao-orange';
  }
}

export function applyTheme(themeKey) {
  let finalKey = themeKey;
  if (finalKey === 'crimson-red' || finalKey === 'pdd-coral') finalKey = 'jd-red';
  if (finalKey === 'obsidian-coral') finalKey = 'taobao-orange';
  if (finalKey === 'slate-indigo') finalKey = 'eleme-blue';
  if (finalKey === 'emerald-mint') finalKey = 'fresh-green';
  if (finalKey === 'violet-iris') finalKey = 'vip-purple';
  const valid = THEME_OPTIONS.some((t) => t.key === finalKey);
  const targetKey = valid ? finalKey : 'taobao-orange';
  document.documentElement.setAttribute('data-theme', targetKey);
  try {
    localStorage.setItem(STORAGE_KEY, targetKey);
  } catch {}
}

export function initTheme() {
  const current = getSavedTheme();
  applyTheme(current);
}
