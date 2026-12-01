import type { Request, Response, NextFunction } from 'express';
import { isInstalled } from '../config.js';

/**
 * 安装拦截守卫：
 * 当系统未安装（无 install.lock）时，拦截非安装接口与健康检查接口，
 * 引导用户前往 /install 页面。
 */
export function installGate(req: Request, res: Response, next: NextFunction) {
  // 允许放行的公开路径（安装向导接口、探针、静态静态媒体）
  if (
    req.path.startsWith('/api/install') ||
    req.path === '/healthz' ||
    req.path.startsWith('/install')
  ) {
    return next();
  }

  if (!isInstalled()) {
    // 若是页面访问（Accept: text/html），直接 302 重定向到 /install
    if (req.headers.accept?.includes('text/html')) {
      return res.redirect('/install');
    }
    // 接口请求返回结构化未安装提示
    return res.status(503).json({
      ok: false,
      code: 'SYSTEM_NOT_INSTALLED',
      message: '系统尚未安装，请在浏览器中访问 /install 完成系统安装向导。',
      redirect: '/install',
    });
  }

  next();
}
