import { Router, Request, Response, NextFunction } from 'express';
import { isInstalled } from '../config.js';
import { checkEnvironment, checkDatabase } from '../lib/installer/checker.js';
import { executeInstall } from '../lib/installer/executor.js';
import type { InstallPayload } from '../lib/installer/types.js';

export const installRouter = Router();

/**
 * GET /api/install/status
 * 查询当前系统安装状态
 */
installRouter.get('/status', (_req: Request, res: Response) => {
  const installed = isInstalled();
  res.json({
    ok: true,
    installed,
    message: installed ? '系统已安装完成' : '系统尚未安装，请前往 /install 运行安装向导',
  });
});

/**
 * GET /api/install/check-env
 * 检查服务器环境与目录读写权限
 */
installRouter.get('/check-env', (_req: Request, res: Response) => {
  const report = checkEnvironment();
  res.json({
    ok: true,
    data: report,
  });
});

/**
 * POST /api/install/test-db
 * 验证 PostgreSQL 数据库连接、权限与自动建库
 */
installRouter.post('/test-db', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { host, port, database, user, password, ssl } = req.body;
    if (!host || !port || !database || !user) {
      return res.status(400).json({ ok: false, error: '请完整填写数据库主机、端口、数据库名及用户名' });
    }

    const result = await checkDatabase({
      host: String(host).trim(),
      port: Number(port) || 5432,
      database: String(database).trim(),
      user: String(user).trim(),
      password: String(password ?? ''),
      ssl: Boolean(ssl),
    });

    res.json(result);
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/install/execute
 * 执行一键安装（支持 SSE 实时进度输出与普通 JSON 返回）
 */
installRouter.post('/execute', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (isInstalled()) {
      return res.status(403).json({ ok: false, error: '系统已安装，请勿重复操作' });
    }

    const payload = req.body as InstallPayload;
    if (!payload?.db || !payload?.admin?.password) {
      return res.status(400).json({ ok: false, error: '缺少数据库配置或管理员密码' });
    }

    // 检查客户端是否希望通过 SSE 获取流式进度
    const acceptsSse = req.headers.accept?.includes('text/event-stream');

    if (acceptsSse) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }

      const sendSse = (data: Record<string, unknown>) => {
        res.write(`data: ${JSON.stringify(data)}\n\n`);
        if (typeof (res as any).flush === 'function') {
          (res as any).flush();
        }
      };

      try {
        const result = await executeInstall(payload, (step, total, msg) => {
          sendSse({ event: 'progress', step, total, message: msg });
        });
        sendSse({ event: 'complete', ok: true, data: result });
        res.end();
      } catch (err: any) {
        console.error('[installer] 执行安装失败:', err);
        sendSse({ event: 'error', ok: false, error: err.message || String(err) });
        res.end();
      }
    } else {
      const result = await executeInstall(payload);
      res.json({
        ok: true,
        data: result,
      });
    }
  } catch (e) {
    next(e);
  }
});
