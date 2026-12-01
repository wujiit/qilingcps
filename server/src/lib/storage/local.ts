import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../config.js';
import type { StorageDriver, UploadOptions, UploadResult } from './types.js';

export class LocalStorageDriver implements StorageDriver {
  private baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir || config.uploadDir;
    if (!fs.existsSync(this.baseDir)) {
      try {
        fs.mkdirSync(this.baseDir, { recursive: true });
      } catch (e) {
        console.error(`[storage] 创建上传目录失败：${this.baseDir}`, e);
      }
    }
  }

  async upload(options: UploadOptions): Promise<UploadResult> {
    const safeRelPath = options.filePath.replace(/^(\.\.(\/|\\|$))+/, '');
    const destPath = path.join(this.baseDir, safeRelPath);
    const destDir = path.dirname(destPath);

    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    await fs.promises.writeFile(destPath, options.buffer);

    const publicBase = process.env.PUBLIC_BASE_URL ? process.env.PUBLIC_BASE_URL.replace(/\/+$/, '') : '';
    const url = `${publicBase}/api/media/${safeRelPath}`;

    return {
      url,
      key: safeRelPath,
    };
  }

  getFilePath(filePath: string): string | null {
    const safeRelPath = filePath.replace(/^(\.\.(\/|\\|$))+/, '');
    const destPath = path.join(this.baseDir, safeRelPath);
    return fs.existsSync(destPath) ? destPath : null;
  }

  async getUrl(filePath: string): Promise<string | null> {
    const p = this.getFilePath(filePath);
    if (!p) return null;
    const publicBase = process.env.PUBLIC_BASE_URL ? process.env.PUBLIC_BASE_URL.replace(/\/+$/, '') : '';
    return `${publicBase}/api/media/${filePath}`;
  }

  async delete(filePath: string): Promise<boolean> {
    const p = this.getFilePath(filePath);
    if (!p) return false;
    try {
      await fs.promises.unlink(p);
      return true;
    } catch {
      return false;
    }
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    try {
      const testFile = path.join(this.baseDir, `.test_write_${Date.now()}.tmp`);
      await fs.promises.writeFile(testFile, 'ok', 'utf8');
      await fs.promises.unlink(testFile);
      return {
        ok: true,
        message: `本地存储正常，目录 ${this.baseDir} 具备完整的读写权限。`,
      };
    } catch (e: any) {
      return {
        ok: false,
        message: `本地存储目录写入失败：${e.message}`,
      };
    }
  }
}
