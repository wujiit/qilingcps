import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

/** 查找项目根目录（含 package.json 与 deploy/server 目录） */
export const findRoot = (): string => {
  let cur = process.cwd();
  for (let i = 0; i < 4; i++) {
    if (
      fs.existsSync(path.join(cur, 'package.json')) &&
      (fs.existsSync(path.join(cur, 'deploy')) || fs.existsSync(path.join(cur, 'server')))
    ) {
      return cur;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return process.cwd();
};

export const ROOT_DIR = findRoot();
export const INSTALL_LOCK_FILE = path.join(ROOT_DIR, 'install.lock');
export const isInstalled = (): boolean => fs.existsSync(INSTALL_LOCK_FILE);

/**
 * 校验 PostgreSQL 连接串（支持 postgres:// 或 postgresql://）
 */
export const isRealDatabaseUrl = (url: string | undefined): boolean =>
  !!url && /^postgres(ql)?:\/\//.test(url) && !/user:password@host/.test(url);

const installed = isInstalled();
const hasDatabaseUrl = isRealDatabaseUrl(process.env.DATABASE_URL);
const hasGatewayKey = !!process.env.TCB_API_KEY?.trim();

// 若已生成 install.lock 锁定，但缺少数据库配置，明示报错
if (installed && !hasDatabaseUrl && !hasGatewayKey) {
  console.error(
    `[config] 缺少必填数据库环境变量 DATABASE_URL，请在 .env 中配置。\n` +
      `如需重新安装，请删除根目录下的 install.lock 文件后重试。`
  );
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isInstalled: installed,
  rootDir: ROOT_DIR,
  installLockFile: INSTALL_LOCK_FILE,

  // 基础身份安全（未安装状态下提供临时随机占位，安装后使用 .env 正式值）
  jwtSecret: process.env.JWT_SECRET || 'fyt360-default-install-secret-key-change-me',
  tcbEnv: process.env.TCB_ENV || 'self-hosted',

  // 数据库连接串
  databaseUrl: process.env.DATABASE_URL ?? '',
  tcbApiKey: process.env.TCB_API_KEY?.trim() ?? '',
  useGateway: !hasDatabaseUrl && hasGatewayKey,

  // 管理员初始密码（安装时指定或由环境变量注入）
  adminInitPassword: process.env.ADMIN_INIT_PASSWORD ?? '',
  port: Number(process.env.PORT ?? 9000),

  // 存储模式：local（本地磁盘，默认推荐）| aliyun_oss | tencent_cos
  storageType: (process.env.STORAGE_TYPE ?? 'local') as 'local' | 'aliyun_oss' | 'tencent_cos',
  uploadDir: path.resolve(ROOT_DIR, process.env.UPLOAD_DIR || 'uploads'),

  // 通用 OpenAI 兼容大模型客户端配置
  llmBaseUrl: (process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
  llmApiKey: process.env.LLM_API_KEY || process.env.TCB_API_KEY || '',
  llmModel: process.env.LLM_MODEL || 'deepseek-chat',

  // 任务调度：是否开启内置轻量 node-cron 调度器（默认 false，推荐系统 crontab）
  enableEmbeddedCron: process.env.ENABLE_EMBEDDED_CRON === 'true',
} as const;
