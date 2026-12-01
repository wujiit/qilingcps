import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { ROOT_DIR } from '../../config.js';
import type { DbConfig, EnvCheckItem } from './types.js';

export function checkEnvironment(): { allPassed: boolean; items: EnvCheckItem[] } {
  const items: EnvCheckItem[] = [];

  // 1. Node.js 版本检测 (>= 18.0.0)
  const nodeVer = process.version;
  const major = parseInt(nodeVer.replace(/^v/, '').split('.')[0], 10);
  const nodePassed = major >= 18;
  items.push({
    key: 'node',
    name: 'Node.js 运行环境',
    passed: nodePassed,
    current: nodeVer,
    required: '>= v18.0.0 (推荐 v20+)',
    message: nodePassed ? '环境版本正常' : 'Node.js 版本过低，部分 ES 模块与加密函数可能不受支持',
    fixCommand: nodePassed ? undefined : '请升级 Node.js 至 20.x 或更高版本',
  });

  // 2. 项目根目录写权限（生成 .env 与 install.lock 必备）
  let rootWritable = false;
  const testRootFile = path.join(ROOT_DIR, `.perm-test-${Date.now()}.tmp`);
  try {
    fs.writeFileSync(testRootFile, 'ok', 'utf8');
    fs.unlinkSync(testRootFile);
    rootWritable = true;
  } catch {
    rootWritable = false;
  }
  items.push({
    key: 'root_dir',
    name: '项目根目录写权限',
    passed: rootWritable,
    current: rootWritable ? '可写' : '只读 / 拒绝访问',
    required: '可写（用于生成 .env 与安装锁）',
    message: rootWritable ? '根目录权限正常' : 'Web 进程无权在根目录写入配置文件',
    fixCommand: rootWritable ? undefined : `chmod -R 775 "${ROOT_DIR}" 或 chown -R $(whoami) "${ROOT_DIR}"`,
  });

  // 3. 上传目录写权限（图片素材存放）
  const uploadsDir = path.join(ROOT_DIR, 'uploads');
  let uploadWritable = false;
  try {
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const testUploadFile = path.join(uploadsDir, `.perm-test-${Date.now()}.tmp`);
    fs.writeFileSync(testUploadFile, 'ok', 'utf8');
    fs.unlinkSync(testUploadFile);
    uploadWritable = true;
  } catch {
    uploadWritable = false;
  }
  items.push({
    key: 'upload_dir',
    name: '图片素材目录 (uploads/)',
    passed: uploadWritable,
    current: uploadWritable ? '可写' : '无法创建或写入',
    required: '可写（用于存放轮播图、商品素材与头像）',
    message: uploadWritable ? '目录读写权限正常' : '无法在 uploads 目录中落盘文件',
    fixCommand: uploadWritable ? undefined : `mkdir -p "${uploadsDir}" && chmod -R 775 "${uploadsDir}"`,
  });

  const allPassed = items.every((i) => i.passed);
  return { allPassed, items };
}

export async function checkDatabase(config: DbConfig): Promise<{
  ok: boolean;
  version?: string;
  autoCreated?: boolean;
  error?: string;
  hint?: string;
}> {
  const { host, port, database, user, password, ssl } = config;

  let client: pg.Client | null = null;
  let autoCreated = false;

  const tryConnect = async (dbName: string): Promise<pg.Client> => {
    const c = new pg.Client({
      host,
      port,
      database: dbName,
      user,
      password,
      ssl: ssl ? { rejectUnauthorized: false } : undefined,
      connectionTimeoutMillis: 8000,
    });
    await c.connect();
    return c;
  };

  try {
    // 1. 尝试直接连接目标数据库
    try {
      client = await tryConnect(database);
    } catch (e: any) {
      // 错误码 3D000 表示 database 不存在，尝试连接默认 postgres 库自动建库
      if (e?.code === '3D000') {
        let adminClient: pg.Client | null = null;
        try {
          adminClient = await tryConnect('postgres');
        } catch {
          try {
            adminClient = await tryConnect('template1');
          } catch {
            // 连不上默认管理库
          }
        }

        if (adminClient) {
          try {
            // 防注入校验合法数据库名标识符
            if (/^[a-zA-Z0-9_]+$/.test(database)) {
              await adminClient.query(`CREATE DATABASE "${database}"`);
              autoCreated = true;
              await adminClient.end();
              // 建好后再连入目标库
              client = await tryConnect(database);
            } else {
              throw new Error('数据库名称仅允许字母、数字和下划线');
            }
          } catch (err: any) {
            if (adminClient) await adminClient.end().catch(() => {});
            throw new Error(`目标数据库 ${database} 不存在，且自动创建失败：${err.message}`);
          }
        } else {
          throw new Error(`目标数据库 ${database} 不存在。请在 PostgreSQL 中先执行 CREATE DATABASE ${database};`);
        }
      } else {
        throw e;
      }
    }

    // 2. 检测 PostgreSQL 版本
    const verRes = await client.query('SELECT version()');
    const versionStr = verRes.rows[0]?.version || '';

    // 3. 校验 UUID 扩展函数支持
    try {
      await client.query('SELECT gen_random_uuid()');
    } catch {
      // 若不支持 gen_random_uuid，尝试开启 pgcrypto
      try {
        await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
        await client.query('SELECT gen_random_uuid()');
      } catch (err: any) {
        throw new Error(`PostgreSQL 缺少 gen_random_uuid() 函数支持，请安装或开启 pgcrypto 扩展：${err.message}`);
      }
    }

    // 4. 权限沙盒检测（建表、写、读、删）
    const testTable = `_fyt_perm_test_${Date.now().toString(36)}`;
    try {
      await client.query(`CREATE TABLE "${testTable}" (id INT PRIMARY KEY, txt TEXT)`);
      await client.query(`INSERT INTO "${testTable}" (id, txt) VALUES (1, 'ok')`);
      await client.query(`SELECT txt FROM "${testTable}" WHERE id = 1`);
      await client.query(`UPDATE "${testTable}" SET txt = 'upd' WHERE id = 1`);
      await client.query(`DELETE FROM "${testTable}" WHERE id = 1`);
      await client.query(`DROP TABLE "${testTable}"`);
    } catch (permErr: any) {
      throw new Error(`数据库操作权限不足（无法创建或操作数据表）：${permErr.message}`);
    }

    await client.end();

    return {
      ok: true,
      version: versionStr.split(' on ')[0],
      autoCreated,
    };
  } catch (err: any) {
    if (client) await client.end().catch(() => {});
    const msg = err.message || String(err);
    let hint = '请检查主机地址、端口、用户名和密码是否正确。';

    if (err.code === 'ECONNREFUSED') {
      hint = `无法连接至 ${host}:${port}，请确保 PostgreSQL 服务已启动并监听该端口。`;
    } else if (err.code === '28P01') {
      hint = '密码身份验证失败，请确认数据库用户名与密码是否匹配。';
    } else if (err.code === '28000') {
      hint = '无此数据库角色，请检查用户名是否正确。';
    }

    return {
      ok: false,
      error: msg,
      hint,
    };
  }
}
