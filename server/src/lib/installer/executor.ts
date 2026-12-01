import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import { ROOT_DIR, INSTALL_LOCK_FILE, isInstalled } from '../../config.js';
import { initPool } from '../../db/client.js';
import type { InstallPayload } from './types.js';

export interface ProgressCallback {
  (step: number, total: number, message: string): void;
}

export async function executeInstall(
  payload: InstallPayload,
  onProgress?: ProgressCallback
): Promise<{ success: boolean; message: string; databaseUrl: string }> {
  if (isInstalled()) {
    throw new Error('系统已安装，禁止重复安装。如需重新安装，请先删除根目录下的 install.lock 文件。');
  }

  const { db: dbCfg, admin, storage, llm } = payload;
  const totalSteps = 6;
  const notify = (step: number, msg: string) => {
    if (onProgress) onProgress(step, totalSteps, msg);
    console.log(`[installer] [${step}/${totalSteps}] ${msg}`);
  };

  // 1. 构建连接串
  const encPass = encodeURIComponent(dbCfg.password);
  const databaseUrl = `postgresql://${dbCfg.user}:${encPass}@${dbCfg.host}:${dbCfg.port}/${dbCfg.database}${
    dbCfg.ssl ? '?sslmode=require' : ''
  }`;

  notify(1, '正在连接 PostgreSQL 数据库并检查状态...');
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    const migrationsDir = path.join(ROOT_DIR, 'deploy', 'migrations');
    if (!fs.existsSync(migrationsDir)) {
      throw new Error(`找不到数据库迁移目录：${migrationsDir}`);
    }

    // 2. 首先执行 001_init.sql 初始化 31 张核心数据表
    notify(2, '正在初始化基础表结构（001_init.sql，31 张核心业务表）...');
    const initSqlPath = path.join(migrationsDir, '001_init.sql');
    if (!fs.existsSync(initSqlPath)) {
      throw new Error(`找不到初始建表脚本：${initSqlPath}`);
    }
    const initSql = fs.readFileSync(initSqlPath, 'utf8');
    try {
      await client.query(initSql);
    } catch (initErr: any) {
      throw new Error(`初始化基础表结构失败 (001_init.sql): ${initErr.message}`);
    }

    // 3. 灌入 Seed 基础数据（分类、入口、组件、等级、站点），供后续增量迁移脚本依赖
    notify(3, '正在写入初始系统数据（100+ 品牌分类、159 业务入口、组件模板、会员等级）...');
    const seedDir = path.join(ROOT_DIR, 'deploy', 'seed');
    const { categories } = await import(pathToFileURL(path.join(seedDir, 'data-entries.mjs')).href);
    const { components } = await import(pathToFileURL(path.join(seedDir, 'data-components.mjs')).href);
    const { memberLevels, roles, sampleSite } = await import(pathToFileURL(path.join(seedDir, 'data-system.mjs')).href);

    await client.query('BEGIN');
    try {
      // 3.1 品牌分类
      for (const c of categories) {
        await client.query(
          `INSERT INTO brand_category (code, name, sort) VALUES ($1,$2,$3)
           ON CONFLICT (code) DO NOTHING`,
          [c.code, c.name, c.sort]
        );
      }

      // 3.2 159 业务入口
      for (const c of categories) {
        for (let i = 0; i < c.entries.length; i++) {
          await client.query(
            `INSERT INTO brand_action_cfg (site_scope, category, brand_code, name, action_type, enabled)
             VALUES ('all', $1, $2, $3, 'launch', TRUE)
             ON CONFLICT (site_scope, category, brand_code) DO NOTHING`,
            [c.code, `${c.code}_${String(i + 1).padStart(2, '0')}`, c.entries[i]]
          );
        }
      }

      // 3.3 组件模板
      for (const comp of components) {
        await client.query(
          `INSERT INTO component_template (code, name, category, schema_tpl)
           VALUES ($1,$2,$3,$4::jsonb)
           ON CONFLICT (code) DO NOTHING`,
          [comp.code, comp.name, comp.category, JSON.stringify(comp.schema_tpl)]
        );
      }

      // 3.4 初始角色
      for (const r of roles) {
        await client.query(
          `INSERT INTO role (role_code, name, permissions) VALUES ($1,$2,$3::jsonb)
           ON CONFLICT (role_code) DO NOTHING`,
          [r.role_code, r.name, JSON.stringify(r.permissions)]
        );
      }

      // 3.5 默认站点 A
      await client.query(
        `INSERT INTO site (code, name, theme, status) VALUES ($1,$2,$3::jsonb,'active')
         ON CONFLICT (code) DO NOTHING`,
        [sampleSite.code, sampleSite.name, JSON.stringify(sampleSite.theme)]
      );

      // 获取 site-a 的 site_id
      const { rows: siteRows } = await client.query(`SELECT site_id FROM site WHERE code = $1 LIMIT 1`, [sampleSite.code]);
      const sampleSiteId = siteRows[0]?.site_id;

      // 3.6 会员等级（兼容 045 迁移前后的约束差异）
      const hasSiteIdRes = await client.query(`
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'member_level' AND column_name = 'site_id'
      `);
      const hasSiteId = hasSiteIdRes.rowCount ? hasSiteIdRes.rowCount > 0 : false;

      for (const lv of memberLevels) {
        if (hasSiteId && sampleSiteId) {
          await client.query(
            `INSERT INTO member_level (site_id, code, name, sort, ingot_price, self_rate, direct_rate, team_rate, team2_rate, "desc", status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'active')
             ON CONFLICT (site_id, code) DO NOTHING`,
            [sampleSiteId, lv.code, lv.name, lv.sort, lv.ingot_price, lv.self_rate, lv.direct_rate, lv.team_rate, lv.team2_rate, lv.desc]
          );
        } else {
          await client.query(
            `INSERT INTO member_level (code, name, sort, ingot_price, self_rate, direct_rate, team_rate, team2_rate, "desc", status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'active')
             ON CONFLICT (code) DO NOTHING`,
            [lv.code, lv.name, lv.sort, lv.ingot_price, lv.self_rate, lv.direct_rate, lv.team_rate, lv.team2_rate, lv.desc]
          );
        }
      }

      // 3.7 默认站点 A 首页 Schema
      if (sampleSiteId) {
        const homeSchema = [
          { component_id: 'c1', floor_id: 'f_hero', type: 'swiper', props: { items: [], autoplay: true } },
          { component_id: 'c2', floor_id: 'f_search', type: 'search-bar', props: { sticky: true } },
          { component_id: 'c3', floor_id: 'f_nav', type: 'nav', props: { columns: 5, items: [] } },
          { component_id: 'c4', floor_id: 'f_feed', type: 'goods-feed', props: { source: 'haojingke', tabSwitch: ['jd', 'tb', 'pdd', 'vip', 'self'] } },
        ];
        await client.query(
          `INSERT INTO page_schema (site_id, page, schema_json, version, status, source)
           SELECT $1, 'home', $2::jsonb, 1, 'published', 'manual'
           WHERE NOT EXISTS (
             SELECT 1 FROM page_schema WHERE site_id = $1 AND page = 'home' AND status = 'published'
           )`,
          [sampleSiteId, JSON.stringify(homeSchema)]
        );
      }

      await client.query('COMMIT');
    } catch (seedErr: any) {
      await client.query('ROLLBACK');
      throw new Error(`写入初始系统数据失败: ${seedErr.message}`);
    }

    // 4. 依次执行后续增量迁移脚本 (002_ordersync.sql 到 047_pay_fee_rate.sql)
    const incrementalSqlFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql') && f !== '001_init.sql')
      .sort();

    notify(4, `正在执行数据结构增量迁移（共 ${incrementalSqlFiles.length} 个迁移脚本）...`);
    for (let i = 0; i < incrementalSqlFiles.length; i++) {
      const file = incrementalSqlFiles[i];
      notify(4, `正在执行表结构迁移 (${i + 1}/${incrementalSqlFiles.length}): ${file}...`);
      const sqlContent = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      try {
        await client.query(sqlContent);
      } catch (migErr: any) {
        throw new Error(`迁移脚本 ${file} 执行失败: ${migErr.message}`);
      }
    }

    // 5. 创建超级管理员账号
    notify(5, '正在创建超级管理员账号与安全凭证...');
    const adminUser = admin.username.trim() || 'admin';
    const adminPass = admin.password.trim();
    if (!adminPass) {
      throw new Error('管理员密码不能为空');
    }
    const hash = bcrypt.hashSync(adminPass, 10);
    const adminRes = await client.query(
      `INSERT INTO admin_user (username, password_hash, role, must_change_password)
       VALUES ($1, $2, 'platform_admin', FALSE)
       ON CONFLICT (username) DO UPDATE SET password_hash = $2, must_change_password = FALSE
       RETURNING admin_id`,
      [adminUser, hash]
    );
    const adminId = adminRes.rows[0]?.admin_id;

    // 绑定为 site-a 的负责人
    const { rows: siteRowsFinal } = await client.query(`SELECT site_id FROM site WHERE code = $1 LIMIT 1`, [sampleSite.code]);
    if (adminId && siteRowsFinal[0]) {
      await client.query(
        `INSERT INTO admin_user_site (admin_id, site_id, site_role, is_owner)
         VALUES ($1, $2, 'platform_admin', TRUE)
         ON CONFLICT (admin_id, site_id) DO UPDATE SET site_role = 'platform_admin', is_owner = TRUE`,
        [adminId, siteRowsFinal[0].site_id]
      ).catch(() => {});
    }

    // 6. 生成配置文件与安装锁
    notify(6, '正在写入 .env 配置文件与生成安装锁...');
    const jwtSecret = crypto.randomBytes(32).toString('hex');
    const storageType = storage?.type || 'local';
    const llmBase = llm?.baseUrl || 'https://api.deepseek.com/v1';
    const llmKey = llm?.apiKey || '';
    const llmMod = llm?.model || 'deepseek-chat';

    const envContent = [
      `# 启灵CPS 生产环境变量配置`,
      `# 生成时间: ${new Date().toISOString()}`,
      `NODE_ENV=production`,
      `PORT=9000`,
      ``,
      `# 数据库连接`,
      `DATABASE_URL=${databaseUrl}`,
      ``,
      `# 鉴权密钥 (高强度随机生成)`,
      `JWT_SECRET=${jwtSecret}`,
      `ADMIN_INIT_PASSWORD=${adminPass}`,
      ``,
      `# 对象存储 (local=本地磁盘，生产由 Nginx 静态加速)`,
      `STORAGE_TYPE=${storageType}`,
      `UPLOAD_DIR=uploads`,
      ``,
      `# 通用大模型引擎 (支持任何 OpenAI 兼容 API: DeepSeek / 通义千问 / Kimi 等)`,
      `LLM_BASE_URL=${llmBase}`,
      `LLM_API_KEY=${llmKey}`,
      `LLM_MODEL=${llmMod}`,
      ``,
      `# 定时任务 (true=开启 Node.js 内置调度器；false=使用 Linux 系统 Crontab)`,
      `ENABLE_EMBEDDED_CRON=false`,
      ``,
    ].join('\n');

    fs.writeFileSync(path.join(ROOT_DIR, '.env'), envContent, 'utf8');

    // 生成安装锁
    const lockInfo = JSON.stringify(
      {
        appName: '启灵CPS',
        installedAt: new Date().toISOString(),
        version: '1.0.0',
        database: dbCfg.database,
        host: dbCfg.host,
      },
      null,
      2
    );
    fs.writeFileSync(INSTALL_LOCK_FILE, lockInfo, 'utf8');

    // 重新让服务端池直连正式数据库
    initPool(databaseUrl);

    return {
      success: true,
      message: '安装成功！请妥善保管管理员账号密码。',
      databaseUrl,
    };
  } finally {
    await client.end().catch(() => {});
  }
}
