/**
 * FYT360 独立定时任务工作进程（自建服务器推荐与 PM2 配合运行）
 * 包含：
 * - 订单同步 (ordersync)：每 5 分钟轮询各站点订单
 * - 未支付订单清理 (ordersweep)：每 10 分钟清理超期订单
 * - 品牌变现入口同步 (brand-sync)：每 2 小时全量对齐
 * - 每日签到提醒推送 (checkin-remind)：每天上午 09:30 触发
 */
import { pool } from './db/client.js';
import { runOrdersync } from './jobs/ordersync.js';
import { runOrdersweep } from './jobs/ordersweep.js';
import { runBrandSync } from './jobs/brand-sync.js';
import { runCheckinRemind } from './jobs/checkin-remind.js';

console.log('[fyt360-cron] 独立的后台调度 Worker 已启动');

async function syncAllSitesOrders() {
  try {
    const { rows } = await pool.query(`SELECT code FROM site WHERE status = 'active'`);
    for (const site of rows) {
      console.log(`[fyt360-cron] 执行站点 ${site.code} 订单同步...`);
      await runOrdersync(site.code);
    }
  } catch (err: any) {
    console.error('[fyt360-cron] 订单同步任务异常：', err.message);
  }
}

async function sweepOrders() {
  try {
    console.log('[fyt360-cron] 执行超时订单扫描清理...');
    await runOrdersweep();
  } catch (err: any) {
    console.error('[fyt360-cron] 订单清理任务异常：', err.message);
  }
}

async function syncBrands() {
  try {
    console.log('[fyt360-cron] 执行品牌与入口列表同步...');
    await runBrandSync();
  } catch (err: any) {
    console.error('[fyt360-cron] 品牌同步任务异常：', err.message);
  }
}

// 1. 每 5 分钟执行一次订单同步
setInterval(syncAllSitesOrders, 5 * 60 * 1000);
// 启动 10 秒后先跑一次初次同步
setTimeout(syncAllSitesOrders, 10_000);

// 2. 每 10 分钟执行一次超时订单扫描
setInterval(sweepOrders, 10 * 60 * 1000);

// 3. 每 2 小时执行一次品牌入口同步
setInterval(syncBrands, 2 * 60 * 60 * 1000);

// 4. 每分钟检查是否到达 09:30 执行签到提醒
let lastCheckinDate = '';
setInterval(async () => {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hours = now.getHours();
  const mins = now.getMinutes();

  if (hours === 9 && mins >= 30 && lastCheckinDate !== dateStr) {
    lastCheckinDate = dateStr;
    try {
      console.log('[fyt360-cron] 触发每日签到提醒推送...');
      await runCheckinRemind();
    } catch (err: any) {
      console.error('[fyt360-cron] 签到提醒任务异常：', err.message);
    }
  }
}, 60 * 1000);
