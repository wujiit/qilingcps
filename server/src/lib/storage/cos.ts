import { createRequire } from 'node:module';
import type { StorageDriver, UploadOptions, UploadResult } from './types.js';

export interface CosConfig {
  region: string;
  secretId: string;
  secretKey: string;
  bucket: string;
  appId?: string;
  cdnDomain?: string;
}

const LEGACY_COS_REGIONS: Record<string, string> = {
  tj: 'ap-beijing-1',
  bj: 'ap-beijing',
  sh: 'ap-shanghai',
  gz: 'ap-guangzhou',
  cd: 'ap-chengdu',
  hk: 'ap-hongkong',
  sgp: 'ap-singapore',
};

function normalizeCosRegion(region?: string): string {
  const r = (region || '').trim().toLowerCase();
  return LEGACY_COS_REGIONS[r] || r || 'ap-guangzhou';
}

function buildCosBucketName(bucket: string, appId?: string): string {
  let b = (bucket || '').trim();
  const app = (appId || '').trim();
  if (!b || !app) return b;
  const suffix = `-${app}`;
  if (b.includes(suffix)) return b;
  return `${b}${suffix}`;
}

function normalizeCdnDomain(domain?: string): string {
  let d = (domain || '').trim();
  if (!d) return '';
  if (!d.startsWith('http://') && !d.startsWith('https://')) {
    d = `https://${d}`;
  }
  return d.replace(/\/+$/, '');
}

export class TencentCosStorageDriver implements StorageDriver {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private client: any = null;
  private bucket: string = '';
  private region: string = '';
  private cdnDomain: string = '';
  private initError: string = '';

  constructor(cfg?: CosConfig) {
    this.bucket = buildCosBucketName(cfg?.bucket || process.env.COS_BUCKET || '', cfg?.appId);
    this.region = normalizeCosRegion(cfg?.region || process.env.COS_REGION);
    const secretId = (cfg?.secretId || process.env.COS_SECRET_ID || '').trim();
    const secretKey = (cfg?.secretKey || process.env.COS_SECRET_KEY || '').trim();
    this.cdnDomain = normalizeCdnDomain(cfg?.cdnDomain || process.env.COS_CDN_DOMAIN);

    if (secretId && secretKey && this.bucket) {
      try {
        const require = createRequire(import.meta.url);
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const COS = require('cos-nodejs-sdk-v5');
        this.client = new COS({
          SecretId: secretId,
          SecretKey: secretKey,
        });
      } catch (err: any) {
        console.warn('[storage] 提示：启用了腾讯云 COS 驱动，但加载 cos-nodejs-sdk-v5 异常:', err.message);
        this.initError = `未正确加载 cos-nodejs-sdk-v5 模块，请在服务器执行: npm install cos-nodejs-sdk-v5（详细: ${err.message}）`;
      }
    }
  }

  async upload(options: UploadOptions): Promise<UploadResult> {
    if (!this.client) {
      throw new Error('腾讯云 COS 未配置完全（需 COS_SECRET_ID、COS_SECRET_KEY、COS_BUCKET）或缺少 cos-nodejs-sdk-v5 依赖');
    }
    const safeRelPath = options.filePath.replace(/^(\.\.(\/|\\|$))+/, '');

    await new Promise((resolve, reject) => {
      this.client.putObject(
        {
          Bucket: this.bucket,
          Region: this.region,
          Key: safeRelPath,
          Body: options.buffer,
          ContentType: options.contentType,
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (err: any, data: any) => {
          if (err) reject(err);
          else resolve(data);
        }
      );
    });

    const url = this.cdnDomain
      ? `${this.cdnDomain}/${safeRelPath}`
      : `https://${this.bucket}.cos.${this.region}.myqcloud.com/${safeRelPath}`;

    return {
      url,
      key: safeRelPath,
    };
  }

  async getUrl(filePath: string): Promise<string | null> {
    if (this.cdnDomain) {
      return `${this.cdnDomain}/${filePath}`;
    }
    if (!this.client) return null;

    return new Promise((resolve) => {
      this.client.getObjectUrl(
        {
          Bucket: this.bucket,
          Region: this.region,
          Key: filePath,
          Sign: true,
          Expires: 1800,
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (err: any, data: any) => {
          if (err || !data?.Url) resolve(null);
          else resolve(data.Url);
        }
      );
    });
  }

  async delete(filePath: string): Promise<boolean> {
    if (!this.client) return false;
    return new Promise((resolve) => {
      this.client.deleteObject(
        {
          Bucket: this.bucket,
          Region: this.region,
          Key: filePath,
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (err: any) => {
          if (err) resolve(false);
          else resolve(true);
        }
      );
    });
  }

  async testConnection(): Promise<{ ok: boolean; message: string; latency?: number }> {
    if (this.initError) {
      return { ok: false, message: this.initError };
    }
    if (!this.client) {
      return {
        ok: false,
        message: 'COS 客户端未初始化，请检查 SecretId、SecretKey、Bucket 是否完整填写，并确保服务端已运行 npm install cos-nodejs-sdk-v5',
      };
    }
    const startTime = Date.now();
    try {
      const probeKey = `.ping_test_${Date.now()}.tmp`;
      await new Promise((resolve, reject) => {
        this.client.putObject(
          {
            Bucket: this.bucket,
            Region: this.region,
            Key: probeKey,
            Body: Buffer.from('ok'),
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (err: any, data: any) => {
            if (err) reject(err);
            else resolve(data);
          }
        );
      });
      await this.delete(probeKey);
      const latency = Date.now() - startTime;
      return {
        ok: true,
        message: `成功连通腾讯云 COS Bucket: ${this.bucket} (${this.region})，读写探针验证通过！`,
        latency,
      };
    } catch (e: any) {
      return {
        ok: false,
        message: `腾讯云 COS 连通失败：${e.message || String(e)}`,
      };
    }
  }
}
