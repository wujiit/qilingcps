/**
 * 统一对象存储接口
 */
export interface UploadOptions {
  /** 相对路径，如 uploads/202611/abc.png 或 avatar/u1/def.jpg */
  filePath: string;
  /** 文件字节缓冲 */
  buffer: Buffer;
  /** 文件 MIME 类型（可选） */
  contentType?: string;
}

export interface UploadResult {
  /** 可直接访问的 URL（相对或绝对） */
  url: string;
  /** 存储键/标识 */
  key: string;
}

export interface StorageDriver {
  /** 上传文件 */
  upload(options: UploadOptions): Promise<UploadResult>;
  /** 读取/获取文件流或路径（供 media 代理使用） */
  getFilePath?(filePath: string): string | null;
  /** 获取外链或重定向 URL（针对云存储） */
  getUrl?(filePath: string): Promise<string | null>;
  /** 删除文件 */
  delete(filePath: string): Promise<boolean>;
  /** 在线连通性测试（用于凭据验证） */
  testConnection?(): Promise<{ ok: boolean; message: string }>;
}
