import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../');
const envPath = path.join(rootDir, '.env');

if (!fs.existsSync(envPath)) {
  console.error('[crontab] 尚未找到 .env 配置文件，请先完成系统安装 (/install)。');
  process.exit(1);
}

const envContent = fs.readFileSync(envPath, 'utf8');
const match = envContent.match(/^JWT_SECRET=(.+)$/m);
const jwtSecret = match ? match[1].trim() : '';

if (!jwtSecret) {
  console.error('[crontab] .env 中未找到 JWT_SECRET 密钥配置。');
  process.exit(1);
}

function getCronToken(jobName = 'ordersync') {
  return crypto.createHmac('sha256', jwtSecret).update(jobName).digest('hex').slice(0, 32);
}

const tokenOrder = getCronToken('ordersync');
const tokenCheckin = getCronToken('checkin-remind');
const tokenBrand = getCronToken('brand-sync');

console.log(`
================================================================
 FYT360 Linux Crontab 定时任务配置（带真实令牌）
 执行 crontab -e 并将以下内容复制粘贴至末尾：
================================================================

# [FYT360] 订单同步（每5分钟）
*/5 * * * * curl -s -X POST "http://127.0.0.1:9000/api/jobs/ordersync/cron?token=${tokenOrder}" > /dev/null 2>&1

# [FYT360] 每日签到提醒（每天09:30）
30 9 * * * curl -s -X POST "http://127.0.0.1:9000/api/jobs/checkin-remind/cron?token=${tokenCheckin}" > /dev/null 2>&1

# [FYT360] 品牌入口同步（每2小时）
0 */2 * * * curl -s -X POST "http://127.0.0.1:9000/api/jobs/brand-sync/cron?token=${tokenBrand}" > /dev/null 2>&1

================================================================
`);
