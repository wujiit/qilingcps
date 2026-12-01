// 请求封装（H5）：uni.request 走 XHR；token 用 window.localStorage 原生 API
// 动态取当前访问域名（例如 https://one.jingxialai.com），避免写死第三方云托管域名
export const API_BASE = (typeof window !== 'undefined' && window.location && window.location.origin)
  ? window.location.origin
  : '';

// 支持从 URL 参数 ?site=xxx 动态读取当前站点，若未提供则回退默认当前站 site-a
export const SITE_CODE = (() => {
  if (typeof window !== 'undefined' && window.location) {
    try {
      const sp = new URLSearchParams(window.location.search);
      const s = sp.get('site');
      if (s) return s;
      if (window.location.hash && window.location.hash.includes('?')) {
        const hsp = new URLSearchParams(window.location.hash.split('?')[1]);
        const hs = hsp.get('site');
        if (hs) return hs;
      }
    } catch (e) {}
  }
  return 'site-a';
})();

const TOKEN_KEY = 'fyt_token_' + SITE_CODE;

export function getToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch (e) {
    // storage 异常不阻塞主流程
  }
}

export function request(path, options = {}) {
  const token = getToken();
  const header = options.header ?? {};
  if (token) header.Authorization = 'Bearer ' + token;
  return new Promise((resolve, reject) => {
    uni.request({
      url: API_BASE + path,
      method: options.method ?? 'GET',
      data: options.data ?? {},
      header,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data?.ok) {
          resolve(res.data.data);
        } else {
          reject(new Error(res.data?.message ?? `HTTP ${res.statusCode}`));
        }
      },
      fail: (err) => reject(new Error(err.errMsg ?? '网络错误')),
    });
  });
}
