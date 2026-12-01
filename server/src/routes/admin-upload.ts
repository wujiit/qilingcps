/**
 * 后台图片素材上传（多驱动适配：本地磁盘 / 阿里云 OSS / 腾讯云标准 COS）
 * 彻底解耦 CloudBase TCB，支持自由配置
 */
import { Router, Request, Response, NextFunction } from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { HttpError } from '../middleware/errors.js';
import { requireAdmin } from '../middleware/auth.js';
import { getStorageDriver, getStorageDriverForSite } from '../lib/storage/index.js';
import { pool } from '../db/client.js';

export const uploadRouter = Router();

/** 公开媒体代理挂载于 /api/media/*（本地磁盘直接发送，云存储 302 重定向） */
export const mediaRouter = Router();

const EXT_WHITELIST = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const MAX_RAW_BYTES = 3 * 1024 * 1024;

/**
 * GET /api/media/uploads|avatar/{path}
 * 前缀白名单：uploads=admin 装修图片素材 / avatar=C 端用户头像
 */
mediaRouter.get(/^\/(uploads|avatar)\/.+$/, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawPath = decodeURIComponent(req.path.slice(1));
    if (rawPath.includes('..')) throw new HttpError(400, '非法路径', 'BAD_PATH');

    const driver = getStorageDriver();

    // 1. 本地磁盘模式：直接流式发送本地文件（Nginx 生产环境通常直接在顶层拦截加速）
    if (driver.getFilePath) {
      const localPath = driver.getFilePath(rawPath);
      if (localPath && fs.existsSync(localPath)) {
        res.set('Cache-Control', 'public, max-age=86400');
        return res.sendFile(path.resolve(localPath));
      }
    }

    // 2. 云存储模式：重定向至外链或签名 URL
    if (driver.getUrl) {
      const remoteUrl = await driver.getUrl(rawPath);
      if (remoteUrl) {
        res.set('Cache-Control', 'public, max-age=600');
        return res.redirect(remoteUrl);
      }
    }

    throw new HttpError(404, '媒体文件不存在', 'MEDIA_NOT_FOUND');
  } catch (e) {
    next(e);
  }
});

/**
 * 共享：base64 → 存储上传（兼容 admin-upload 与 profile.ts 的 tcbUploadRaw 命名）
 */
export async function tcbUploadRaw(filePath: string, buf: Buffer, siteId?: string | null): Promise<{ fileID?: string; url?: string }> {
  const driver = await getStorageDriverForSite(siteId);
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const res = await driver.upload({
    filePath,
    buffer: buf,
    contentType: ext ? `image/${ext}` : undefined,
  });
  return {
    fileID: res.key,
    url: res.url,
  };
}

uploadRouter.post('/upload', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filename = String(req.body?.filename ?? '');
    const rawB64 = String(req.body?.data ?? '').replace(/^data:[^;]+;base64,/, '');
    if (!rawB64) throw new HttpError(400, '缺少图片数据（data base64）', 'NO_DATA');

    const buf = Buffer.from(rawB64, 'base64');
    if (!buf.length) throw new HttpError(400, '图片数据为空', 'EMPTY_FILE');
    if (buf.length > MAX_RAW_BYTES) throw new HttpError(413, '图片超过 3MB 上限', 'FILE_TOO_LARGE');

    const ext = path.extname(filename).slice(1).toLowerCase() || 'png';
    if (!EXT_WHITELIST.includes(ext)) {
      throw new HttpError(400, `不支持的格式：${ext}（仅 ${EXT_WHITELIST.join('/')}）`, 'BAD_EXT');
    }

    // 解析站点 ID（支持租户自定义存储配置驱动）
    const siteCode = String(req.headers['x-fyt-site'] || req.query.site || '').trim();
    let siteId: string | null = null;
    if (siteCode && siteCode !== 'all') {
      const { rows } = await pool.query(
        `SELECT site_id::text AS site_id FROM site WHERE code = $1 OR site_id::text = $1 LIMIT 1`,
        [siteCode]
      );
      siteId = rows[0]?.site_id ?? null;
    }

    const now = new Date();
    const filePath = `uploads/${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}/${crypto.randomBytes(8).toString('hex')}.${ext}`;
    const result = await tcbUploadRaw(filePath, buf, siteId);

    res.json({
      ok: true,
      data: {
        url: result.url,
        file_id: result.fileID,
        bytes: buf.length,
      },
    });
  } catch (e) {
    next(e);
  }
});
