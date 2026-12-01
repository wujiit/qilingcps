/**
 * 数据层：
 * - TCP 直连（自建 PostgreSQL）：pg Pool + drizzle/node-postgres
 * - HTTP 网关（历史兼容，CloudBase PG）：pg-proxy + 假 Pool
 * - 未安装状态：提供 Stub 保护，避免服务未配置前崩溃
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { drizzle as drizzleProxy } from 'drizzle-orm/pg-proxy';
import { Pool } from 'pg';
import { config, isRealDatabaseUrl } from '../config.js';
import { execSql } from './gateway.js';

export interface QueryablePool {
  query: (
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: any[]; rowCount: number }>;
  end: () => Promise<void>;
}

let realPool: Pool | null = null;
let activePool: QueryablePool;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let activeDb: any = null;

export function initPool(url?: string) {
  const dbUrl = url || config.databaseUrl;
  if (config.useGateway) {
    console.log('[db] mode = HTTP gateway (exec-pgsql, SHARED tenant PG)');
    activePool = {
      query: async (sql, params = []) => {
        const res = await execSql(sql, params);
        return { rows: res.rows as any[], rowCount: res.rowCount };
      },
      end: async () => {},
    };
    activeDb = drizzleProxy(async (sql, params) => {
      const res = await execSql(sql, params);
      return { rows: res.rows as any[], rowCount: res.rowCount };
    });
  } else if (isRealDatabaseUrl(dbUrl)) {
    console.log('[db] mode = TCP (pg Pool)');
    if (realPool) {
      realPool.end().catch(() => {});
    }
    realPool = new Pool({
      connectionString: dbUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    activePool = realPool;
    activeDb = drizzle(realPool);
  } else {
    console.log('[db] mode = uninitialized (待安装向导 /install 初始化)');
    activePool = {
      query: async () => {
        throw new Error('SYSTEM_NOT_INSTALLED: 数据库尚未配置，请先访问 /install 完成安装。');
      },
      end: async () => {},
    };
    activeDb = null;
  }
}

initPool();

/** 对外暴露的 pool 代理对象（路由调用无需改动） */
export const pool: QueryablePool = {
  query: (sql: string, params?: unknown[]) => activePool.query(sql, params),
  end: () => activePool.end(),
};

/** 对外暴露的 drizzle db 代理对象 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db: any = new Proxy({} as any, {
  get(_target, prop) {
    if (!activeDb) {
      throw new Error('SYSTEM_NOT_INSTALLED: 数据库未初始化，请先在 /install 完成安装。');
    }
    return (activeDb as any)[prop];
  },
});
