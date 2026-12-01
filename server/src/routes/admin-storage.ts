/**
 * 对象存储配置中心（平台级统管 + 租户级 BYOS 自带存储）
 * 支持 阿里云 OSS / 腾讯云 COS / 本地服务器磁盘自由配置与在线连通性测试
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { pool } from '../db/client.js';
import { HttpError } from '../middleware/errors.js';
import { requireAdmin, type AdminJwtPayload } from '../middleware/auth.js';
import {
  createStorageDriver,
  invalidateStorageCache,
  LocalStorageDriver,
} from '../lib/storage/index.js';
import { config as appConfig } from '../config.js';

export const storageRouter = Router();

const mask = (s: string | null | undefined): string => {
  if (!s) return '';
  if (s.length <= 6) return '••••••';
  return `${s.slice(0, 3)}•••••${s.slice(-3)}`;
};

/** 解析站点 ID */
async function resolveSiteId(req: Request): Promise<string | null> {
  const code = String(req.headers['x-fyt-site'] || '').trim();
  if (!code || code === 'all') return null;
  const { rows } = await pool.query(
    `SELECT site_id::text AS site_id FROM site WHERE code = $1 OR site_id::text = $1 LIMIT 1`,
    [code]
  );
  return rows[0]?.site_id ?? null;
}

/**
 * GET /api/admin/storage/config
 * 读取当前存储配置（平台默认与当前站点私有配置）
 */
storageRouter.get('/config', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const admin = req.admin!;
    const siteId = await resolveSiteId(req);

    // 1. 读取平台级配置（优先从 platform_config，无则从环境变量回退）
    let platformStorage = {
      type: appConfig.storageType || 'local',
      oss: {
        region: process.env.OSS_REGION || 'oss-cn-hangzhou',
        accessKeyId: mask(process.env.OSS_ACCESS_KEY_ID),
        accessKeySecret: mask(process.env.OSS_ACCESS_KEY_SECRET),
        bucket: process.env.OSS_BUCKET || '',
        cdnDomain: process.env.OSS_CDN_DOMAIN || '',
      },
      cos: {
        region: process.env.COS_REGION || 'ap-guangzhou',
        secretId: mask(process.env.COS_SECRET_ID),
        secretKey: mask(process.env.COS_SECRET_KEY),
        bucket: process.env.COS_BUCKET || '',
        appId: process.env.COS_APP_ID || '',
        cdnDomain: process.env.COS_CDN_DOMAIN || '',
      },
    };

    const { rows: platRows } = await pool.query(
      `SELECT value FROM platform_config WHERE key = 'storage_config' AND site_id IS NULL LIMIT 1`
    );
    if (platRows[0]?.value) {
      const v = platRows[0].value;
      platformStorage.type = v.type || platformStorage.type;
      if (v.oss) {
        platformStorage.oss = {
          ...platformStorage.oss,
          ...v.oss,
          accessKeyId: mask(v.oss.accessKeyId),
          accessKeySecret: mask(v.oss.accessKeySecret),
        };
      }
      if (v.cos) {
        platformStorage.cos = {
          ...platformStorage.cos,
          ...v.cos,
          secretId: mask(v.cos.secretId),
          secretKey: mask(v.cos.secretKey),
        };
      }
    }

    // 2. 读取站点级配置（租户自有存储）
    let siteStorage = null;
    if (siteId) {
      const { rows: siteRows } = await pool.query(
        `SELECT config, status FROM provider_config WHERE site_id = $1::uuid AND provider = 'storage' LIMIT 1`,
        [siteId]
      );
      if (siteRows[0]) {
        const sc = siteRows[0].config || {};
        siteStorage = {
          enabled: siteRows[0].status === 'active',
          type: sc.type || 'local',
          oss: {
            region: sc.oss?.region || 'oss-cn-hangzhou',
            accessKeyId: mask(sc.oss?.accessKeyId),
            accessKeySecret: mask(sc.oss?.accessKeySecret),
            bucket: sc.oss?.bucket || '',
            cdnDomain: sc.oss?.cdnDomain || '',
          },
          cos: {
            region: sc.cos?.region || 'ap-guangzhou',
            secretId: mask(sc.cos?.secretId),
            secretKey: mask(sc.cos?.secretKey),
            bucket: sc.cos?.bucket || '',
            appId: sc.cos?.appId || '',
            cdnDomain: sc.cos?.cdnDomain || '',
          },
        };
      }
    }

    res.json({
      ok: true,
      data: {
        is_platform_admin: admin.role === 'platform_admin',
        site_id: siteId,
        platform: platformStorage,
        site: siteStorage,
      },
    });
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/admin/storage/test
 * 测试存储连接有效性（写入探针与连通性验证）
 */
storageRouter.post('/test', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { type, config: rawCfg } = req.body;
    if (!type) throw new HttpError(400, '缺少存储类型 (type)');

    let fullCfg = { ...rawCfg };

    // 若密钥字段含掩码符号 '•'，尝试从原存储获取真值
    if (type === 'aliyun_oss') {
      if (fullCfg.accessKeySecret?.includes('•')) {
        fullCfg.accessKeySecret = process.env.OSS_ACCESS_KEY_SECRET;
      }
      if (fullCfg.accessKeyId?.includes('•')) {
        fullCfg.accessKeyId = process.env.OSS_ACCESS_KEY_ID;
      }
    } else if (type === 'tencent_cos') {
      if (fullCfg.secretKey?.includes('•')) {
        fullCfg.secretKey = process.env.COS_SECRET_KEY;
      }
      if (fullCfg.secretId?.includes('•')) {
        fullCfg.secretId = process.env.COS_SECRET_ID;
      }
    }

    const driver = createStorageDriver(type, fullCfg);
    if (!driver.testConnection) {
      return res.json({
        ok: true,
        data: { ok: true, message: '当前驱动无需远程测试，本地可用' },
      });
    }

    const testRes = await driver.testConnection();
    res.json({
      ok: true,
      data: testRes,
    });
  } catch (e: any) {
    res.json({
      ok: true,
      data: {
        ok: false,
        message: e.message || String(e),
      },
    });
  }
});

/**
 * POST /api/admin/storage/save
 * 保存存储引擎配置
 */
storageRouter.post('/save', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const admin = req.admin!;
    const { scope, type, config: rawCfg, enabled } = req.body;
    const siteId = await resolveSiteId(req);

    if (scope === 'platform') {
      if (admin.role !== 'platform_admin') {
        throw new HttpError(403, '仅平台超级管理员可修改平台级存储');
      }

      // 获取已有配置用于脱敏还原
      const { rows: oldRows } = await pool.query(
        `SELECT value FROM platform_config WHERE key = 'storage_config' AND site_id IS NULL LIMIT 1`
      );
      const oldVal = oldRows[0]?.value || {};
      const mergedCfg = { ...rawCfg };

      if (type === 'aliyun_oss') {
        if (mergedCfg.accessKeySecret?.includes('•')) {
          mergedCfg.accessKeySecret = oldVal.oss?.accessKeySecret || process.env.OSS_ACCESS_KEY_SECRET || '';
        }
        if (mergedCfg.accessKeyId?.includes('•')) {
          mergedCfg.accessKeyId = oldVal.oss?.accessKeyId || process.env.OSS_ACCESS_KEY_ID || '';
        }
      } else if (type === 'tencent_cos') {
        if (mergedCfg.secretKey?.includes('•')) {
          mergedCfg.secretKey = oldVal.cos?.secretKey || process.env.COS_SECRET_KEY || '';
        }
        if (mergedCfg.secretId?.includes('•')) {
          mergedCfg.secretId = oldVal.cos?.secretId || process.env.COS_SECRET_ID || '';
        }
      }

      const newVal = {
        type,
        [type === 'aliyun_oss' ? 'oss' : type === 'tencent_cos' ? 'cos' : 'local']: mergedCfg,
        updated_at: new Date().toISOString(),
      };

      await pool.query(
        `INSERT INTO platform_config (key, site_id, value, updated_at, updated_by)
         VALUES ('storage_config', NULL, $1::jsonb, now(), $2::bigint)
         ON CONFLICT (key, COALESCE(site_id, '00000000-0000-0000-0000-000000000000'::uuid))
         DO UPDATE SET value = $1::jsonb, updated_at = now(), updated_by = $2::bigint`,
        [JSON.stringify(newVal), admin.adminId]
      );

      invalidateStorageCache();

      return res.json({ ok: true, message: '平台默认存储配置已更新' });
    } else {
      // 租户站点级独立存储配置 (BYOS)
      if (!siteId) throw new HttpError(400, '必须先选择有效站点');

      const { rows: oldRows } = await pool.query(
        `SELECT config FROM provider_config WHERE site_id = $1::uuid AND provider = 'storage' LIMIT 1`,
        [siteId]
      );
      const oldCfg = oldRows[0]?.config || {};
      const mergedCfg = { ...rawCfg };

      if (type === 'aliyun_oss') {
        if (mergedCfg.accessKeySecret?.includes('•')) {
          mergedCfg.accessKeySecret = oldCfg.accessKeySecret || '';
        }
        if (mergedCfg.accessKeyId?.includes('•')) {
          mergedCfg.accessKeyId = oldCfg.accessKeyId || '';
        }
      } else if (type === 'tencent_cos') {
        if (mergedCfg.secretKey?.includes('•')) {
          mergedCfg.secretKey = oldCfg.secretKey || '';
        }
        if (mergedCfg.secretId?.includes('•')) {
          mergedCfg.secretId = oldCfg.secretId || '';
        }
      }

      const status = enabled === false ? 'disabled' : 'active';
      const storePayload = {
        type,
        ...mergedCfg,
      };

      await pool.query(
        `INSERT INTO provider_config (site_id, provider, config, status, created_at)
         VALUES ($1::uuid, 'storage', $2::jsonb, $3::varchar, now())
         ON CONFLICT (site_id, provider)
         DO UPDATE SET config = $2::jsonb, status = $3::varchar`,
        [siteId, JSON.stringify(storePayload), status]
      );

      invalidateStorageCache(siteId);

      return res.json({ ok: true, message: '站点独立存储配置已保存' });
    }
  } catch (e) {
    next(e);
  }
});
