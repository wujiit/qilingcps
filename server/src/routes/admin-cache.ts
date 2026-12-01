/**
 * Redis 缓存配置与运维管理接口（仅平台超管）
 * 提供：配置查看/保存、实时连通性测试、运行状态监控、安全清空缓存
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { pool } from '../db/client.js';
import { HttpError } from '../middleware/errors.js';
import { requireAdmin } from '../middleware/auth.js';
import {
  loadRedisConfig,
  initRedisClient,
  testRedisConnection,
  getCacheStatus,
  cacheFlushSystemKeys,
  type RedisConfig,
} from '../lib/cache/redis.js';

export const cacheRouter = Router();

// 仅平台超管可管理缓存配置
cacheRouter.use(requireAdmin, (req: Request, _res: Response, next: NextFunction) => {
  if (req.admin?.role !== 'platform_admin') {
    return next(new HttpError(403, 'Redis 缓存配置仅平台超级管理员可操作', 'PLATFORM_ADMIN_REQUIRED'));
  }
  next();
});

const mask = (s?: string): string => {
  if (!s) return '';
  return '••••••••';
};

/**
 * GET /api/admin/cache/config
 * 读取 Redis 配置及当前运行状态
 */
cacheRouter.get('/config', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const cfg = await loadRedisConfig();
    const status = await getCacheStatus();

    res.json({
      ok: true,
      data: {
        config: {
          enabled: cfg.enabled,
          host: cfg.host,
          port: cfg.port,
          password: mask(cfg.password),
          hasPassword: Boolean(cfg.password),
          db: cfg.db,
          keyPrefix: cfg.keyPrefix,
        },
        status,
      },
    });
  } catch (err: any) {
    next(err);
  }
});

/**
 * POST /api/admin/cache/config
 * 保存 Redis 配置并实时热重载
 */
cacheRouter.post('/config', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const admin = req.admin!;
    const body = req.body || {};

    const { rows: oldRows } = await pool.query(
      `SELECT value FROM platform_config WHERE key = 'redis_config' AND site_id IS NULL LIMIT 1`
    );
    const oldVal = oldRows[0]?.value || {};

    let password = body.password;
    // 如果提交的是掩码，还原旧密码
    if (password === '••••••••' || !password) {
      password = oldVal.password || '';
    }

    const parsedPort = parseInt(String(body.port ?? 6379), 10);
    const parsedDb = parseInt(String(body.db ?? 1), 10);
    if (!Number.isFinite(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      throw new HttpError(400, 'Redis 端口号必须在 1~65535 之间', 'INVALID_REDIS_PORT');
    }
    if (!Number.isFinite(parsedDb) || parsedDb < 0 || parsedDb > 15) {
      throw new HttpError(400, 'Redis 数据库编号必须在 0~15 之间', 'INVALID_REDIS_DB');
    }

    const newCfg: RedisConfig = {
      enabled: Boolean(body.enabled),
      host: String(body.host || '127.0.0.1').trim(),
      port: parsedPort,
      password,
      db: parsedDb,
      keyPrefix: String(body.keyPrefix || 'ql_cps:').trim() || 'ql_cps:',
      timeoutMs: 3000,
    };

    // 写入 platform_config
    await pool.query(
      `INSERT INTO platform_config (key, site_id, value, updated_at, updated_by)
       VALUES ('redis_config', NULL, $1::jsonb, now(), $2::bigint)
       ON CONFLICT (key, COALESCE(site_id, '00000000-0000-0000-0000-000000000000'::uuid))
       DO UPDATE SET value = $1::jsonb, updated_at = now(), updated_by = $2::bigint`,
      [JSON.stringify(newCfg), admin.adminId]
    );

    // 实时热重载生效并等待首次握手结果
    await initRedisClient(newCfg);

    // 获取最新状态返回
    const status = await getCacheStatus();

    const message = !newCfg.enabled
      ? 'Redis 缓存已停用（已自动切换为内置内存缓存）'
      : status.connected
        ? 'Redis 缓存配置已保存并成功连接'
        : `配置已保存，但 Redis 连接失败（当前已降级为内存缓存）：${status.lastError || '请检查主机、端口与密码'}`;

    res.json({
      ok: true,
      message,
      data: {
        config: {
          ...newCfg,
          password: mask(newCfg.password),
          hasPassword: Boolean(newCfg.password),
        },
        status,
      },
    });
  } catch (err: any) {
    next(err);
  }
});

/**
 * POST /api/admin/cache/test
 * 在线测试 Redis 连通性（不保存即可测试）
 */
cacheRouter.post('/test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body || {};

    let password = body.password;
    if (password === '••••••••' || (!password && body.useSavedPassword)) {
      const { rows } = await pool.query(
        `SELECT value FROM platform_config WHERE key = 'redis_config' AND site_id IS NULL LIMIT 1`
      );
      password = rows[0]?.value?.password || '';
    }

    const parsedPort = parseInt(String(body.port ?? 6379), 10);
    const parsedDb = parseInt(String(body.db ?? 1), 10);

    const testCfg: Partial<RedisConfig> = {
      host: String(body.host || '127.0.0.1').trim(),
      port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 6379,
      password,
      db: Number.isFinite(parsedDb) && parsedDb >= 0 ? parsedDb : 1,
      timeoutMs: 3000,
    };

    const result = await testRedisConnection(testCfg);
    if (!result.ok) {
      return res.status(400).json({
        ok: false,
        message: `Redis 连通测试失败: ${result.error}`,
        data: result,
      });
    }

    res.json({
      ok: true,
      message: `连通测试成功！响应延迟 ${result.pingMs}ms (${result.version || 'Redis'}, 内存: ${result.usedMemory || '正常'})`,
      data: result,
    });
  } catch (err: any) {
    next(err);
  }
});

/**
 * POST /api/admin/cache/flush
 * 安全清空系统业务缓存（仅清理 ql_cps:* 前缀，绝不影响 WordPress）
 */
cacheRouter.post('/flush', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await cacheFlushSystemKeys();
    res.json({
      ok: true,
      message: `系统缓存已安全清除，共释放 ${result.deleted} 个业务缓存键（未触碰 WordPress 或其他应用数据）`,
      data: result,
    });
  } catch (err: any) {
    next(err);
  }
});
