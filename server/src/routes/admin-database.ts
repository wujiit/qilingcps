/**
 * 数据库运维与资产统计接口（仅平台超管）
 * 包含：数据库引擎状态、物理容量、连接池指标、核心表体量排行榜、一键碎片整理 (VACUUM)、日志安全清理与备份脚本指引
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { pool } from '../db/client.js';
import { HttpError } from '../middleware/errors.js';
import { requireAdmin } from '../middleware/auth.js';
import { config as appConfig } from '../config.js';

export const databaseRouter = Router();

// 严格限定仅平台超管可访问
databaseRouter.use(requireAdmin, (req: Request, _res: Response, next: NextFunction) => {
  if (req.admin?.role !== 'platform_admin') {
    return next(new HttpError(403, '数据库运维面板仅平台超级管理员可访问', 'PLATFORM_ADMIN_REQUIRED'));
  }
  next();
});

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0 || isNaN(bytes)) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// 核心业务表的中文注释与分类字典
const TABLE_METAS: Record<string, { label: string; category: 'core' | 'finance' | 'user' | 'marketing' | 'system'; desc: string }> = {
  order: { label: '核心订单表', category: 'core', desc: '全渠道CPS（淘宝/京东/拼多多/唯品会等）及自营团购订单' },
  member: { label: '分销会员表', category: 'user', desc: '分销层级、推荐人关系绑定、会员等级与成长值' },
  user: { label: 'C端注册用户', category: 'user', desc: '用户基础资料、手机号、微信openid/unionid' },
  site: { label: '多租户站点表', category: 'core', desc: '多租户独立站点配置、专属域名、运营状态' },
  brand: { label: '合作品牌库', category: 'core', desc: '千家直连合作品牌库及连锁分店' },
  self_goods: { label: '到店团购自营商品', category: 'core', desc: '本地生活自营商品、餐饮套餐、核销凭据' },
  group_coupon: { label: '团购券码表', category: 'core', desc: '本地团购核销券码及使用状态' },
  commission_flow: { label: '佣金对账流水', category: 'finance', desc: '每一笔订单的多级分销返佣记录' },
  withdraw: { label: '提现申请审核', category: 'finance', desc: '会员余额提现申请、审核流转与打款状态' },
  ingot_account: { label: '元宝积分账户', category: 'finance', desc: '会员积分元宝总账' },
  ingot_tx: { label: '元宝明细流水', category: 'finance', desc: '每日签到、下单奖励等元宝收支明细' },
  checkin_record: { label: '签到记录表', category: 'marketing', desc: '用户每日连续签到打卡日志' },
  coupon: { label: '平台优惠券', category: 'marketing', desc: '平台自建满减券、新人券模板' },
  user_coupon: { label: '用户卡券资产', category: 'marketing', desc: '用户已领取的优惠券与核销情况' },
  activity: { label: '营销活动配置', category: 'marketing', desc: '大促会场、专题活动规则' },
  seckill_activity: { label: '限时秒杀活动', category: 'marketing', desc: '限时限额特惠商品池' },
  page_schema: { label: 'AI装修页面Schema', category: 'marketing', desc: '微页面/首页可视化动态布局结构' },
  page_template: { label: '装修页面模板', category: 'marketing', desc: '预设官方行业装修模板' },
  component_template: { label: '组件模板库', category: 'marketing', desc: '轮播、秒杀、瀑布流等组件配置' },
  provider_config: { label: '供应商凭据配置', category: 'system', desc: '好京客/蚂蚁星球等API密钥配置（按站点隔离）' },
  admin_user: { label: '后台管理员', category: 'system', desc: '管理后台账号与加密密码' },
  admin_user_site: { label: '管理员站点权限', category: 'system', desc: '管理员关联的多租户站点权限矩阵' },
  admin_audit_log: { label: '操作审计日志', category: 'system', desc: '后台所有敏感配置与写操作安全审计流水' },
  role: { label: 'RBAC角色定义', category: 'system', desc: '超管、站点管理员、运营等角色权限定义' },
  llm_log: { label: '大模型调用日志', category: 'system', desc: 'AI 动态装修与页面生成的 Token 消耗记录' },
  track_event: { label: '用户行为埋点', category: 'system', desc: '移动端点击、浏览、加购埋点事件' },
  user_push_quota: { label: '消息推送配额', category: 'system', desc: '微信订阅消息下发额度记录' },
  verify_log: { label: '核销审计日志', category: 'core', desc: '线下到店扫码核销记录' },
  verify_agent: { label: '核销员配置', category: 'core', desc: '线下门店店长/核销员绑定' },
};

/**
 * GET /api/admin/database/overview
 * 数据库核心健康度与容量概览
 */
databaseRouter.get('/overview', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const t0 = Date.now();
    await pool.query('SELECT 1');
    const pingMs = Date.now() - t0;

    // 1. 版本与当前库名
    const { rows: verRows } = await pool.query(`SELECT version(), current_database() as db_name`);
    const fullVer = verRows[0]?.version || '';
    const dbName = verRows[0]?.db_name || 'postgres';
    const verMatch = fullVer.match(/PostgreSQL\s+([\d.]+)/i);
    const shortVer = verMatch ? `PostgreSQL ${verMatch[1]}` : fullVer.split(' ')[0] || 'PostgreSQL';

    // 2. 数据库物理大小
    let totalSizeBytes = 0;
    try {
      const { rows: sizeRows } = await pool.query(`SELECT pg_database_size(current_database()) as dbsize`);
      totalSizeBytes = parseInt(sizeRows[0]?.dbsize || '0', 10);
    } catch {
      totalSizeBytes = 0;
    }

    // 3. 连接数统计 (活跃 / 空闲 / 总数)
    let activeConns = 1;
    let idleConns = 0;
    let totalConns = 1;
    let maxConns = 100;
    try {
      const { rows: connRows } = await pool.query(`
        SELECT 
          count(*) FILTER (WHERE state = 'active') as active,
          count(*) FILTER (WHERE state = 'idle') as idle,
          count(*) as total
        FROM pg_stat_activity 
        WHERE datname = current_database()
      `);
      activeConns = parseInt(connRows[0]?.active || '1', 10);
      idleConns = parseInt(connRows[0]?.idle || '0', 10);
      totalConns = parseInt(connRows[0]?.total || '1', 10);

      const { rows: maxRows } = await pool.query(`SHOW max_connections`);
      maxConns = parseInt(maxRows[0]?.max_connections || '100', 10);
    } catch {
      // 容错
    }

    // 4. 缓存命中率
    let cacheHitRatio = 99.8;
    try {
      const { rows: hitRows } = await pool.query(`
        SELECT 
          round(sum(blks_hit) * 100.0 / nullif(sum(blks_hit + blks_read), 0), 2) as hit_ratio
        FROM pg_stat_database 
        WHERE datname = current_database()
      `);
      if (hitRows[0]?.hit_ratio !== null && hitRows[0]?.hit_ratio !== undefined) {
        cacheHitRatio = parseFloat(hitRows[0].hit_ratio);
      }
    } catch {
      cacheHitRatio = 99.8;
    }

    // 5. 核心业务表统计
    const { rows: tableRows } = await pool.query(`
      SELECT count(*) as cnt 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const tableCount = parseInt(tableRows[0]?.cnt || '0', 10);

    // 6. 估算全库记录总行数
    let totalLiveRows = 0;
    try {
      const { rows: rowStatRows } = await pool.query(`
        SELECT coalesce(sum(n_live_tup), 0) as total_rows
        FROM pg_stat_user_tables
      `);
      totalLiveRows = parseInt(rowStatRows[0]?.total_rows || '0', 10);
    } catch {
      totalLiveRows = 0;
    }

    res.json({
      ok: true,
      data: {
        engine: 'PostgreSQL',
        version: shortVer,
        fullVersion: fullVer,
        databaseName: dbName,
        totalSizeBytes,
        totalSizeFormatted: formatBytes(totalSizeBytes),
        pingMs,
        connections: {
          active: activeConns,
          idle: idleConns,
          total: totalConns,
          max: maxConns,
          poolLimit: 10, // 本系统当前 Node pg Pool 设置
        },
        cacheHitRatio,
        tableCount,
        totalLiveRows,
        isGateway: appConfig.useGateway,
      },
    });
  } catch (err: any) {
    next(err);
  }
});

/**
 * GET /api/admin/database/tables
 * 获取所有数据表的体积明细、行数与运维统计
 */
databaseRouter.get('/tables', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(`
      SELECT 
        c.relname AS table_name,
        coalesce(s.n_live_tup, 0) AS row_count,
        pg_total_relation_size(c.oid) AS total_bytes,
        pg_relation_size(c.oid) AS data_bytes,
        pg_indexes_size(c.oid) AS index_bytes,
        s.last_vacuum,
        s.last_autovacuum,
        s.last_analyze,
        s.last_autoanalyze
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
      WHERE n.nspname = 'public' 
        AND c.relkind = 'r'
      ORDER BY total_bytes DESC
    `);

    const tables = rows.map((r: any) => {
      const name = r.table_name;
      const meta = TABLE_METAS[name] || {
        label: name,
        category: 'core',
        desc: '业务扩展数据表',
      };
      const totalBytes = parseInt(r.total_bytes || '0', 10);
      const dataBytes = parseInt(r.data_bytes || '0', 10);
      const indexBytes = parseInt(r.index_bytes || '0', 10);
      const rowCount = parseInt(r.row_count || '0', 10);

      return {
        name,
        label: meta.label,
        category: meta.category,
        desc: meta.desc,
        rowCount,
        totalBytes,
        dataBytes,
        indexBytes,
        totalFormatted: formatBytes(totalBytes),
        dataFormatted: formatBytes(dataBytes),
        indexFormatted: formatBytes(indexBytes),
        lastVacuum: r.last_vacuum || r.last_autovacuum || null,
        lastAnalyze: r.last_analyze || r.last_autoanalyze || null,
      };
    });

    res.json({
      ok: true,
      data: tables,
    });
  } catch (err: any) {
    next(err);
  }
});

/**
 * GET /api/admin/database/activity
 * 查看当前正在执行的活跃查询与会话
 */
databaseRouter.get('/activity', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(`
      SELECT 
        pid,
        usename,
        client_addr::text as client_ip,
        state,
        query,
        round(extract(epoch from (clock_timestamp() - query_start)) * 1000) as duration_ms,
        wait_event_type,
        wait_event
      FROM pg_stat_activity 
      WHERE datname = current_database()
        AND pid != pg_backend_pid()
      ORDER BY query_start DESC NULLS LAST
      LIMIT 20
    `);

    const list = rows.map((r: any) => ({
      pid: r.pid,
      user: r.usename || 'postgres',
      clientIp: r.client_ip || 'local',
      state: r.state || 'idle',
      durationMs: Math.max(0, parseInt(r.duration_ms || '0', 10)),
      waitEvent: r.wait_event ? `${r.wait_event_type}: ${r.wait_event}` : '无等待',
      query: (r.query || '').slice(0, 300),
    }));

    res.json({ ok: true, data: list });
  } catch (err: any) {
    next(err);
  }
});

/**
 * POST /api/admin/database/vacuum
 * 一键安全空间回收与碎片整理 (VACUUM ANALYZE)
 */
databaseRouter.post('/vacuum', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { table } = req.body || {};
    const t0 = Date.now();

    if (table) {
      // 指定单表优化，严格校验表名防注入
      if (!/^[a-zA-Z0-9_]+$/.test(table)) {
        throw new HttpError(400, '非法的表名参数', 'INVALID_PARAM');
      }
      // 单表 VACUUM ANALYZE
      await pool.query(`VACUUM (ANALYZE) "${table}"`);
    } else {
      // 全库核心表批量执行 ANALYZE
      await pool.query(`ANALYZE`);
    }

    const elapsedMs = Date.now() - t0;
    res.json({
      ok: true,
      message: table
        ? `表 [${table}] 空间碎片整理与统计分析已完成 (耗时 ${elapsedMs}ms)`
        : `数据库全量统计信息更新与索引分析已完成 (耗时 ${elapsedMs}ms)`,
      elapsedMs,
    });
  } catch (err: any) {
    next(err);
  }
});

/**
 * POST /api/admin/database/clean-logs
 * 一键清理指定天数之前的过期历史冗余日志（审计日志、埋点事件等）
 */
databaseRouter.post('/clean-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const days = Math.max(7, parseInt(req.body?.days || '30', 10));
    let cleanedAudit = 0;
    let cleanedTracks = 0;
    let cleanedLlm = 0;

    // 1. 清理 admin_audit_log
    try {
      const resAudit = await pool.query(
        `DELETE FROM admin_audit_log WHERE created_at < NOW() - INTERVAL '1 day' * $1`,
        [days]
      );
      cleanedAudit = resAudit.rowCount || 0;
    } catch {
      // 容错
    }

    // 2. 清理 track_event
    try {
      const resTrack = await pool.query(
        `DELETE FROM track_event WHERE created_at < NOW() - INTERVAL '1 day' * $1`,
        [days]
      );
      cleanedTracks = resTrack.rowCount || 0;
    } catch {
      // 容错
    }

    // 3. 清理 llm_log
    try {
      const resLlm = await pool.query(
        `DELETE FROM llm_log WHERE created_at < NOW() - INTERVAL '1 day' * $1`,
        [days]
      );
      cleanedLlm = resLlm.rowCount || 0;
    } catch {
      // 容错
    }

    const totalCleaned = cleanedAudit + cleanedTracks + cleanedLlm;

    res.json({
      ok: true,
      message: `已成功安全清理 ${days} 天前的历史过期日志共 ${totalCleaned} 条记录`,
      details: {
        auditLogs: cleanedAudit,
        trackEvents: cleanedTracks,
        llmLogs: cleanedLlm,
        total: totalCleaned,
      },
    });
  } catch (err: any) {
    next(err);
  }
});

/**
 * GET /api/admin/database/backup-guide
 * 返回服务器自动化备份命令及 Crontab 脚本
 */
databaseRouter.get('/backup-guide', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(`SELECT current_database() as db_name, current_user as db_user`);
    const dbName = rows[0]?.db_name || 'fyt360';
    const dbUser = rows[0]?.db_user || 'postgres';

    const sampleScript = `#!/bin/bash
# -------------------------------------------------------------
# 启灵CPS 数据库每日自动备份脚本
# 建议放置在 /data/backup/db_backup.sh
# -------------------------------------------------------------
BACKUP_DIR="/data/backup/postgres"
DATE=$(date +"%Y%m%d_%H%M%S")
DB_NAME="${dbName}"
DB_USER="${dbUser}"

mkdir -p $BACKUP_DIR

# 执行压缩导出备份
pg_dump -U $DB_USER $DB_NAME | gzip > "$BACKUP_DIR/backup_\${DB_NAME}_\${DATE}.sql.gz"

# 自动删除 7 天以前的历史备份，避免占满磁盘
find $BACKUP_DIR -type f -name "backup_*.sql.gz" -mtime +7 -exec rm -f {} \\;

echo "[$(date)] 备份成功：$BACKUP_DIR/backup_\${DB_NAME}_\${DATE}.sql.gz"
`;

    const cronLine = `0 3 * * * /bin/bash /data/backup/db_backup.sh >> /data/backup/backup.log 2>&1`;

    const oneLineDump = `pg_dump -U ${dbUser} -d ${dbName} | gzip > /data/backup_${dbName}_\$(date +%Y%m%d).sql.gz`;

    res.json({
      ok: true,
      data: {
        dbName,
        dbUser,
        oneLineDump,
        cronLine,
        sampleScript,
      },
    });
  } catch (err: any) {
    next(err);
  }
});
