import { createRequire } from 'node:module';
import type { StorageDriver, UploadOptions, UploadResult } from './types.js';

export interface OssConfig {
  region: string;
  accessKeyId: string;
  accessKeySecret: string;
  bucket: string;
  cdnDomain?: string;
}

/** 规范化阿里云 Region 与 Endpoint，自动兼容各种输入格式（参考 qilingstorage 规范） */
function normalizeOssRegion(input?: string): string {
  let raw = (input || '').trim().toLowerCase();
  raw = raw.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (raw.includes('.aliyuncs.com')) {
    const match = raw.match(/(?:^|\.)oss-([a-z0-9-]+?)(?:-internal)?\.aliyuncs\.com$/);
    if (match && match[1]) {
      return `oss-${match[1].replace(/^oss-/, '')}`;
    }
    return raw.split('.')[0];
  }
  if (raw.startsWith('cn-')) {
    return `oss-${raw}`;
  }
  return raw || 'oss-cn-hangzhou';
}

function normalizeCdnDomain(domain?: string): string {
  let d = (domain || '').trim();
  if (!d) return '';
  if (!d.startsWith('http://') && !d.startsWith('https://')) {
    d = `https://${d}`;
  }
  return d.replace(/\/+$/, '');
}

export class AliyunOssStorageDriver implements StorageDriver {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private client: any = null;
  private bucket: string = '';
  private cdnDomain: string = '';
  private region: string = '';
  private initError: string = '';

  constructor(cfg?: OssConfig) {
    this.region = normalizeOssRegion(cfg?.region || process.env.OSS_REGION);
    const accessKeyId = (cfg?.accessKeyId || process.env.OSS_ACCESS_KEY_ID || '').trim();
    const accessKeySecret = (cfg?.accessKeySecret || process.env.OSS_ACCESS_KEY_SECRET || '').trim();
    this.bucket = (cfg?.bucket || process.env.OSS_BUCKET || '').trim();
    this.cdnDomain = normalizeCdnDomain(cfg?.cdnDomain || process.env.OSS_CDN_DOMAIN);

    if (accessKeyId && accessKeySecret && this.bucket) {
      try {
        const require = createRequire(import.meta.url);
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const OSS = require('ali-oss');
        this.client = new OSS({
          region: this.region,
          accessKeyId,
          accessKeySecret,
          bucket: this.bucket,
          secure: true,
        });
      } catch (err: any) {
        console.warn('[storage] 提示：启用了阿里云 OSS 驱动，但加载 ali-oss 异常:', err.message);
        this.initError = `未正确加载 ali-oss 模块，请在服务器执行: npm install ali-oss（详细: ${err.message}）`;
      }
    }
  }

  async upload(options: UploadOptions): Promise<UploadResult> {
    if (!this.client) {
      throw new Error('阿里云 OSS 未配置完全（需 OSS_ACCESS_KEY_ID、OSS_ACCESS_KEY_SECRET、OSS_BUCKET）或缺少 ali-oss 依赖');
    }
    const safeRelPath = options.filePath.replace(/^(\.\.(\/|\\|$))+/, '');
    const res = await this.client.put(safeRelPath, options.buffer);
    const url = this.cdnDomain ? `${this.cdnDomain}/${safeRelPath}` : res.url;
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
    return this.client.signatureUrl(filePath, { expires: 1800 });
  }

  async delete(filePath: string): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.delete(filePath);
      return true;
    } catch {
      return false;
    }
  }

  async testConnection(): Promise<{ ok: boolean; message: string; latency?: number }> {
    if (this.initError) {
      return { ok: false, message: this.initError };
    }
    if (!this.client) {
      return {
        ok: false,
        message: 'OSS 客户端未初始化，请检查 AccessKeyId、AccessKeySecret、Bucket 是否完整填写，并确保服务端已运行 npm install ali-oss',
      };
    }
    const startTime = Date.now();
    try {
      const probeKey = `.ping_test_${Date.now()}.tmp`;
      await this.client.put(probeKey, Buffer.from('ok'));
      await this.client.delete(probeKey);
      const latency = Date.now() - startTime;
      return {
        ok: true,
        message: `成功连通阿里云 OSS Bucket: ${this.bucket} (${this.region})，读写探针验证通过！`,
        latency,
      };
    } catch (e: any) {
      return {
        ok: false,
        message: `阿里云 OSS 连通失败：${e.message || String(e)}`,
      };
    }
  }
}
