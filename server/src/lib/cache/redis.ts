/**
 * Redis 统一缓存服务（即插即用 · 优雅容灾 · 防多应用冲突）
 * 1. 默认连接 db 1，使用专属 keyPrefix 'ql_cps:'，绝对不与 WordPress（db 0）混用
 * 2. 支持后台可视化配置与连通性测试
 * 3. Redis 未启用或连接异常时，自动平滑降级为进程内内存缓存，业务接口绝不崩溃
 */
import { Redis } from 'ioredis';
import { pool } from '../../db/client.js';

export interface RedisConfig {
  enabled: boolean;
  host: string;
  port: number;
  password?: string;
  db: number;
  keyPrefix: string;
  timeoutMs?: number;
}

const DEFAULT_CONFIG: RedisConfig = {
  enabled: false,
  host: '127.0.0.1',
  port: 6379,
  password: '',
  db: 1,
  keyPrefix: 'ql_cps:',
  timeoutMs: 3000,
};

let currentConfig: RedisConfig = { ...DEFAULT_CONFIG };
let redisClient: Redis | null = null;
let isConnected = false;
let lastError: string | null = null;
let lastLoggedError: string | null = null;
let pendingInitPromise: Promise<void> | null = null;

function isSameConfig(a: RedisConfig, b: RedisConfig): boolean {
  return (
    a.enabled === b.enabled &&
    a.host === b.host &&
    a.port === b.port &&
    (a.password || '') === (b.password || '') &&
    a.db === b.db &&
    a.keyPrefix === b.keyPrefix
  );
}

// 进程内备用缓存（当 Redis 未开启或故障时代替，容量上限 1000 条）
interface MemoryItem {
  val: string;
  exp: number;
}
const memoryCache = new Map<string, MemoryItem>();

function cleanMemoryCache() {
  const now = Date.now();
  for (const [k, v] of memoryCache.entries()) {
    if (v.exp > 0 && v.exp < now) {
      memoryCache.delete(k);
    }
  }
}
setInterval(cleanMemoryCache, 60_000).unref();

/**
 * 从数据库载入 Redis 配置并初始化
 */
export async function loadRedisConfig(): Promise<RedisConfig> {
  let nextConfig: RedisConfig = { ...currentConfig };
  try {
    const { rows } = await pool.query(
      `SELECT value FROM platform_config WHERE key = 'redis_config' AND site_id IS NULL LIMIT 1`
    );
    if (rows[0]?.value) {
      const saved = rows[0].value;
      const parsedPort = parseInt(String(saved.port ?? 6379), 10);
      const parsedDb = parseInt(String(saved.db ?? 1), 10);
      nextConfig = {
        enabled: Boolean(saved.enabled),
        host: String(saved.host || '127.0.0.1').trim(),
        port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 6379,
        password: saved.password ? String(saved.password) : '',
        db: Number.isFinite(parsedDb) && parsedDb >= 0 ? parsedDb : 1,
        keyPrefix: String(saved.keyPrefix || 'ql_cps:').trim() || 'ql_cps:',
        timeoutMs: 3000,
      };
    } else {
      // 从环境变量回退（如 REDIS_HOST）
      const parsedPort = parseInt(process.env.REDIS_PORT || '6379', 10);
      const parsedDb = parseInt(process.env.REDIS_DB || '1', 10);
      nextConfig = {
        enabled: Boolean(process.env.REDIS_ENABLED === 'true'),
        host: (process.env.REDIS_HOST || '127.0.0.1').trim(),
        port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 6379,
        password: process.env.REDIS_PASSWORD || '',
        db: Number.isFinite(parsedDb) && parsedDb >= 0 ? parsedDb : 1,
        keyPrefix: (process.env.REDIS_PREFIX || 'ql_cps:').trim() || 'ql_cps:',
        timeoutMs: 3000,
      };
    }
  } catch (err: any) {
    console.warn('[cache] 读取 platform_config.redis_config 失败，使用默认配置:', err.message);
  }

  if (!nextConfig.enabled) {
    currentConfig = nextConfig;
    closeRedisClient();
    lastError = null;
    lastLoggedError = null;
    return currentConfig;
  }

  // 若已有相同配置且健康就绪的客户端，直接复用，避免每次查询配置都销毁连接导致状态闪烁/降级
  if (redisClient && isSameConfig(currentConfig, nextConfig) && isConnected && redisClient.status === 'ready') {
    return currentConfig;
  }

  // 若正在初始化连接中且配置相同，等待初始化完成即可
  if (redisClient && isSameConfig(currentConfig, nextConfig) && pendingInitPromise && redisClient.status !== 'end') {
    await pendingInitPromise;
    return currentConfig;
  }

  await initRedisClient(nextConfig);
  return currentConfig;
}

/**
 * 初始化 Redis 客户端连接并等待首次握手结果（成功 ready 或失败/超时降级）
 */
export async function initRedisClient(cfg: RedisConfig): Promise<void> {
  closeRedisClient();
  currentConfig = { ...cfg };

  if (!cfg.enabled) {
    isConnected = false;
    lastError = null;
    lastLoggedError = null;
    return;
  }

  const timeoutMs = cfg.timeoutMs || 3000;

  try {
    const client = new Redis({
      host: cfg.host,
      port: cfg.port,
      password: cfg.password || undefined,
      db: cfg.db,
      keyPrefix: cfg.keyPrefix,
      connectTimeout: timeoutMs,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false, // 离线不堆积请求，迅速降级
      retryStrategy(times: number) {
        // 温和退避重连（最长 60s），避免 Redis 短暂重启后永久失联，同时不刷屏
        return Math.min(times * 2000, 60_000);
      },
    });

    redisClient = client;

    pendingInitPromise = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          if (pendingInitPromise) pendingInitPromise = null;
          resolve();
        }
      };

      const timer = setTimeout(() => {
        if (redisClient === client && !isConnected && !lastError) {
          lastError = `连接 Redis 超时 (${timeoutMs}ms)`;
        }
        done();
      }, timeoutMs + 200);
      timer.unref();

      // 必须监听 ready（AUTH + SELECT db 均完成）而非仅 connect
      client.on('ready', () => {
        if (redisClient !== client) return;
        isConnected = true;
        lastError = null;
        lastLoggedError = null;
        console.log(`[cache] Redis 已连接至 ${cfg.host}:${cfg.port} (db: ${cfg.db}, prefix: '${cfg.keyPrefix}')`);
        done();
      });

      client.on('error', (err: any) => {
        if (redisClient !== client) return;
        isConnected = false;
        const msg = err?.message || 'Redis 连接异常';
        lastError = msg;
        if (lastLoggedError !== msg) {
          lastLoggedError = msg;
          console.warn(`[cache] Redis 连通异常（自动降级为本地内存缓存）: ${msg}`);
        }
        done();
      });

      client.on('close', () => {
        if (redisClient !== client) return;
        isConnected = false;
      });

      client.on('end', () => {
        if (redisClient !== client) return;
        isConnected = false;
        done();
      });
    });

    await pendingInitPromise;
  } catch (err: any) {
    isConnected = false;
    lastError = err.message;
    console.warn(`[cache] Redis 客户端构建失败: ${err.message}`);
  }
}

export function closeRedisClient() {
  pendingInitPromise = null;
  if (redisClient) {
    const old = redisClient;
    redisClient = null;
    try {
      old.disconnect();
    } catch {
      // 静默
    }
  }
  isConnected = false;
}

/**
 * 测试给定配置的 Redis 连通性
 */
export async function testRedisConnection(cfg: Partial<RedisConfig>): Promise<{
  ok: boolean;
  pingMs: number;
  version?: string;
  usedMemory?: string;
  error?: string;
}> {
  const host = cfg.host || '127.0.0.1';
  const port = cfg.port || 6379;
  const password = cfg.password || undefined;
  const db = cfg.db ?? 1;
  const timeout = cfg.timeoutMs || 3000;

  const testClient = new Redis({
    host,
    port,
    password,
    db,
    connectTimeout: timeout,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    lazyConnect: true,
  });

  let socketError: string | undefined;
  testClient.on('error', (err: any) => {
    if (!socketError && err?.message) {
      socketError = err.message;
    }
  });

  const t0 = Date.now();
  try {
    await testClient.connect();
    const pong = await testClient.ping();
    const pingMs = Date.now() - t0;
    if (pong !== 'PONG') {
      throw new Error(`Ping 响应异常: ${pong}`);
    }

    let version = 'Redis';
    let usedMemory = '未知';
    try {
      const info = await testClient.info('server');
      const memInfo = await testClient.info('memory');
      const vMatch = info.match(/redis_version:([^\r\n]+)/);
      if (vMatch) version = `Redis ${vMatch[1]}`;
      const mMatch = memInfo.match(/used_memory_human:([^\r\n]+)/);
      if (mMatch) usedMemory = mMatch[1];
    } catch {
      // 容错
    }

    return { ok: true, pingMs, version, usedMemory };
  } catch (err: any) {
    return {
      ok: false,
      pingMs: Date.now() - t0,
      error: err?.message || socketError || '连接超时或认证失败',
    };
  } finally {
    try {
      testClient.disconnect();
    } catch {
      // 静默
    }
  }
}

/**
 * 通用缓存读取 (泛型，带自动 JSON 反序列化)
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  // 1. 优先使用 Redis
  if (currentConfig.enabled && isConnected && redisClient) {
    try {
      const data = await redisClient.get(key);
      if (!data) return null;
      return JSON.parse(data) as T;
    } catch (err: any) {
      console.warn(`[cache] Redis get 失败: ${err.message}，降级读内存`);
    }
  }

  // 2. 降级读内存缓存
  const m = memoryCache.get(key);
  if (m) {
    if (m.exp > 0 && m.exp < Date.now()) {
      memoryCache.delete(key);
      return null;
    }
    try {
      return JSON.parse(m.val) as T;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * 通用缓存写入
 * @param ttlSeconds 缓存过期时间（秒），默认 300 秒（5分钟）
 */
export async function cacheSet(key: string, value: any, ttlSeconds = 300): Promise<boolean> {
  const jsonStr = JSON.stringify(value);

  // 1. 优先写 Redis
  if (currentConfig.enabled && isConnected && redisClient) {
    try {
      if (ttlSeconds > 0) {
        await redisClient.set(key, jsonStr, 'EX', ttlSeconds);
      } else {
        await redisClient.set(key, jsonStr);
      }
      return true;
    } catch (err: any) {
      console.warn(`[cache] Redis set 失败: ${err.message}，降级写内存`);
    }
  }

  // 2. 降级写内存缓存（防止无界膨胀，限制 1000 条）
  if (memoryCache.size > 1000) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, {
    val: jsonStr,
    exp: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0,
  });
  return true;
}

/**
 * 通用删除单个缓存 Key
 */
export async function cacheDel(key: string): Promise<boolean> {
  if (currentConfig.enabled && isConnected && redisClient) {
    try {
      await redisClient.del(key);
    } catch {
      // 容错
    }
  }
  memoryCache.delete(key);
  return true;
}

/**
 * 安全清理系统缓存：
 * 绝不使用 FLUSHDB（避免清空 WordPress 数据）！
 * 仅安全扫描并删除当前 keyPrefix 匹配的键，如 'ql_cps:*'
 */
export async function cacheFlushSystemKeys(): Promise<{ deleted: number }> {
  let count = 0;

  // 1. 清理内存缓存
  count += memoryCache.size;
  memoryCache.clear();

  // 2. 安全扫描清理 Redis
  if (currentConfig.enabled && isConnected && redisClient) {
    try {
      // 匹配 keyPrefix + '*'
      const prefix = currentConfig.keyPrefix || '';
      const pattern = `${prefix}*`;
      let cursor = '0';
      do {
        // 使用原生无前缀指令安全 scan
        const res = await redisClient.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = res[0];
        const keys = res[1];
        if (keys.length > 0) {
          // unlink 是异步非阻塞删除
          const pipeline = redisClient.pipeline();
          for (const k of keys) {
            // ioredis keyPrefix 会自动拼，但 scan 吐出来的是全名，剥离前缀后由 pipeline 统一拼接
            pipeline.unlink(prefix && k.startsWith(prefix) ? k.slice(prefix.length) : k);
          }
          await pipeline.exec();
          count += keys.length;
        }
      } while (cursor !== '0');
    } catch (err: any) {
      console.warn(`[cache] 安全扫描清理 Redis 异常: ${err.message}`);
    }
  }

  return { deleted: count };
}

/**
 * 获取当前缓存运行状态
 */
export async function getCacheStatus(): Promise<{
  enabled: boolean;
  connected: boolean;
  driver: 'redis' | 'memory';
  host: string;
  port: number;
  db: number;
  keyPrefix: string;
  lastError: string | null;
  pingMs?: number;
  version?: string;
  usedMemory?: string;
  totalKeys?: number;
}> {
  if (pendingInitPromise) {
    await pendingInitPromise;
  }

  if (!currentConfig.enabled || !redisClient || !isConnected || redisClient.status !== 'ready') {
    return {
      enabled: currentConfig.enabled,
      connected: false,
      driver: 'memory',
      host: currentConfig.host,
      port: currentConfig.port,
      db: currentConfig.db,
      keyPrefix: currentConfig.keyPrefix,
      lastError,
      totalKeys: memoryCache.size,
    };
  }

  try {
    const t0 = Date.now();
    await redisClient.ping();
    const pingMs = Date.now() - t0;

    let version = 'Redis';
    let usedMemory = '未知';
    let totalKeys = 0;

    try {
      const sInfo = await redisClient.info('server');
      const mInfo = await redisClient.info('memory');
      const vMatch = sInfo.match(/redis_version:([^\r\n]+)/);
      if (vMatch) version = `Redis ${vMatch[1]}`;
      const mMatch = mInfo.match(/used_memory_human:([^\r\n]+)/);
      if (mMatch) usedMemory = mMatch[1];

      // 统计当前 DB 键数量
      const kInfo = await redisClient.info('keyspace');
      const dbMatch = kInfo.match(new RegExp(`db${currentConfig.db}:keys=(\\d+)`));
      if (dbMatch) totalKeys = parseInt(dbMatch[1], 10);
    } catch {
      // 容错
    }

    return {
      enabled: true,
      connected: true,
      driver: 'redis',
      host: currentConfig.host,
      port: currentConfig.port,
      db: currentConfig.db,
      keyPrefix: currentConfig.keyPrefix,
      lastError: null,
      pingMs,
      version,
      usedMemory,
      totalKeys,
    };
  } catch (err: any) {
    isConnected = false;
    lastError = err.message;
    return {
      enabled: true,
      connected: false,
      driver: 'memory',
      host: currentConfig.host,
      port: currentConfig.port,
      db: currentConfig.db,
      keyPrefix: currentConfig.keyPrefix,
      lastError: err.message,
      totalKeys: memoryCache.size,
    };
  }
}
