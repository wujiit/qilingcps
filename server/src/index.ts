import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pool } from './db/client.js';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { installGate } from './middleware/install-gate.js';
import { installRouter } from './routes/install.js';
import { authRouter } from './routes/auth.js';
import { siteRouter } from './routes/site.js';
import { goodsRouter } from './routes/goods.js';
import { linkRouter } from './routes/link.js';
import { jobsRouter } from './routes/jobs.js';
import { ingotRouter } from './routes/ingot.js';
import { dashboardRouter } from './routes/dashboard.js';
import { ordersRouter } from './routes/orders.js';
import { sitesRouter } from './routes/sites.js';
import { adminGoodsRouter } from './routes/admin-goods.js';
import { distributionRouter } from './routes/distribution.js';
import { aiRouter } from './routes/ai.js';
import { withdrawRouter } from './routes/withdraw.js';
import { commissionRouter } from './routes/commission.js';
import { verifyRouter } from './routes/verify.js';
import { marketingRouter } from './routes/marketing.js';
import { schemaRouter } from './routes/schema.js';
import { uploadRouter, mediaRouter } from './routes/admin-upload.js';
import { tabbarRouter } from './routes/admin-tabbar.js';
import { paymentRouter } from './routes/admin-payment.js';
import { settingsRouter } from './routes/admin-settings.js';
import { meRouter } from './routes/me.js';
import { profileRouter } from './routes/profile.js';
import { tradeRouter } from './routes/trade.js';
import { memberRouter } from './routes/member.js';
import { rightsRouter } from './routes/rights.js';
import { chatRouter } from './routes/chat.js';
import { checkinRouter } from './routes/checkin.js';
import { favoriteRouter } from './routes/favorite.js';
import { provisionRouter } from './routes/site-provision.js';
import { provisionGate } from './middleware/provision-gate.js';
import { checkinAdminRouter } from './routes/admin-checkin.js';
import { hotwordAdminRouter } from './routes/admin-hotword.js';
import { accountAdminRouter } from './routes/admin-account.js';
import { membersRouter } from './routes/members.js';
import { storageRouter } from './routes/admin-storage.js';
import { databaseRouter } from './routes/admin-database.js';
import { cacheRouter } from './routes/admin-cache.js';
import { loadRedisConfig } from './lib/cache/redis.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '6mb' })); // 装修素材 base64 上传（≤3MB 原图）

// 本地静态图片托管（Nginx 优先命中，若无 Nginx 直接由 Express 兜底）
if (fs.existsSync(config.uploadDir)) {
  app.use('/uploads', express.static(config.uploadDir));
}

// 启灵CPS 官方文档与使用指南页面 (/docs)
app.get(['/docs', '/docs/', '/docs.html'], (_req, res) => {
  const candidatePaths = [
    path.resolve(__dirname, 'public', 'docs.html'),
    path.resolve(__dirname, '../src/public/docs.html'),
    path.resolve(config.rootDir, 'apps/portal/docs.html'),
    path.resolve(config.rootDir, 'docs/index.html'),
  ];
  const found = candidatePaths.find((p) => fs.existsSync(p));
  if (found) {
    return res.sendFile(found);
  }
  res.status(404).send('<h1>启灵CPS 使用与部署文档丢失，请检查 docs/index.html</h1>');
});

// Web 安装向导界面路由 (/install)
app.get(['/install', '/install/'], (_req, res) => {
  const candidatePaths = [
    path.resolve(__dirname, 'public', 'install.html'),
    path.resolve(__dirname, '../src/public/install.html'),
    path.resolve(config.rootDir, 'server/src/public/install.html'),
  ];
  const found = candidatePaths.find((p) => fs.existsSync(p));
  if (found) {
    return res.sendFile(found);
  }
  res.status(404).send('<h1>启灵CPS 安装向导文件丢失，请检查 server/src/public/install.html</h1>');
});

// 安装前置守卫（未安装时拦截业务请求，引导至 /install）
app.use(installGate);

// 安装向导专用 API 路由
app.use('/api/install', installRouter);

// 健康探针（探活）
app.get('/healthz', async (_req, res) => {
  let dbOk = false;
  try {
    await pool.query('SELECT 1');
    dbOk = true;
  } catch {
    dbOk = false;
  }
  const isOk = dbOk && config.isInstalled;
  res.status(isOk ? 200 : 503).json({
    ok: isOk,
    installed: config.isInstalled,
    service: 'qiling-cps-api',
    env: config.tcbEnv,
    db: dbOk,
    time: new Date().toISOString(),
  });
});

// API 响应一律 no-store，避免浏览器启发式缓存
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.use('/api/auth', authRouter);
app.use('/api/site', siteRouter);
app.use('/api/admin', provisionGate);
app.use('/api/link', linkRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/admin/ingot', ingotRouter);
app.use('/api/admin/dashboard', dashboardRouter);
app.use('/api/admin/orders', ordersRouter);
app.use('/api/admin/members', membersRouter);
app.use('/api/admin/sites/provision', provisionRouter);
app.use('/api/admin/sites', sitesRouter);
app.use('/api/admin', adminGoodsRouter);
app.use('/api/admin/distribution', distributionRouter);
app.use('/api/admin/ai', aiRouter);
app.use('/api/admin/withdraw', withdrawRouter);
app.use('/api/admin/commission', commissionRouter);
app.use('/api/admin/verify', verifyRouter);
app.use('/api/admin/marketing', marketingRouter);
app.use('/api/admin/schema', schemaRouter);
app.use('/api/admin', uploadRouter);
app.use('/api/admin/tabbar', tabbarRouter);
app.use('/api/admin/payment', paymentRouter);
app.use('/api/admin/storage', storageRouter);
app.use('/api/admin/cache', cacheRouter);
app.use('/api/admin/database', databaseRouter);
app.use('/api/admin/settings', settingsRouter);
app.use('/api/me', meRouter);
app.use('/api/profile', profileRouter);
app.use('/api/trade', tradeRouter);
app.use('/api/me/member', memberRouter);
app.use('/api/me/checkin', checkinRouter);
app.use('/api/me', favoriteRouter);
app.use('/api/admin/checkin', checkinAdminRouter);
app.use('/api/admin/hotwords', hotwordAdminRouter);
app.use('/api/admin/account', accountAdminRouter);
app.use('/api/rights', rightsRouter);
app.use('/api/chat', chatRouter);
app.use('/api/media', mediaRouter);
app.use('/api', goodsRouter);

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(config.port, () => {
  console.log(`[qiling-cps-api] 服务已启动，监听端口 :${config.port} (已安装=${config.isInstalled})`);
  if (!config.isInstalled) {
    console.log(`[qiling-cps-api] 💡 提示：系统尚未安装，请在浏览器中打开 http://localhost:${config.port}/install 运行安装向导。`);
  } else {
    loadRedisConfig().catch((e) => console.warn('[cache] Redis 初始化异常:', e.message));
  }
});

// 优雅退出
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
