import { config } from '../../config.js';
import { pool } from '../../db/client.js';
import { LocalStorageDriver } from './local.js';
import { AliyunOssStorageDriver, type OssConfig } from './oss.js';
import { TencentCosStorageDriver, type CosConfig } from './cos.js';
import type { StorageDriver } from './types.js';

let platformDriver: StorageDriver | null = null;
const tenantDrivers = new Map<string, StorageDriver>();

/** 根据类型和独立配置创建存储驱动实例 */
export function createStorageDriver(type: string, cfg?: any): StorageDriver {
  switch (type) {
    case 'aliyun_oss':
      return new AliyunOssStorageDriver(cfg as OssConfig);
    case 'tencent_cos':
      return new TencentCosStorageDriver(cfg as CosConfig);
    case 'local':
    default:
      return new LocalStorageDriver(cfg?.uploadDir);
  }
}

/** 获取平台默认存储驱动 */
export function getStorageDriver(): StorageDriver {
  if (platformDriver) return platformDriver;

  platformDriver = createStorageDriver(config.storageType);
  return platformDriver;
}

/** 获取指定站点的存储驱动（优先租户自有云存储，无则自动回退至平台默认） */
export async function getStorageDriverForSite(siteId?: string | null): Promise<StorageDriver> {
  if (!siteId || siteId === 'all') {
    return getStorageDriver();
  }

  const cached = tenantDrivers.get(siteId);
  if (cached) return cached;

  try {
    // 从 provider_config 读取该站点的 storage 专属配置
    const { rows } = await pool.query(
      `SELECT config, status FROM provider_config WHERE site_id = $1::uuid AND provider = 'storage' LIMIT 1`,
      [siteId]
    );

    if (rows[0] && rows[0].status === 'active' && rows[0].config?.type) {
      const cfg = rows[0].config;
      const driver = createStorageDriver(cfg.type, cfg);
      tenantDrivers.set(siteId, driver);
      return driver;
    }
  } catch (e) {
    console.warn(`[storage] 读取站点 ${siteId} 自定义存储配置异常，已降级回退至平台默认存储:`, e);
  }

  return getStorageDriver();
}

/** 清理存储驱动缓存（用于配置保存后实时生效） */
export function invalidateStorageCache(siteId?: string): void {
  if (!siteId || siteId === 'all') {
    platformDriver = null;
    tenantDrivers.clear();
  } else {
    tenantDrivers.delete(siteId);
  }
}

export * from './types.js';
export { LocalStorageDriver, AliyunOssStorageDriver, TencentCosStorageDriver };
