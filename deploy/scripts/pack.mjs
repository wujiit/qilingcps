import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../');
const releaseDir = path.join(rootDir, 'release-build');
const zipFile = path.join(rootDir, 'qilingcps-deploy.zip');

console.log('[pack] 开始制作 qilingcps 服务器生产轻量部署包...');

// 1. 清理旧目录
if (fs.existsSync(releaseDir)) {
  fs.rmSync(releaseDir, { recursive: true, force: true });
}
if (fs.existsSync(zipFile)) {
  fs.unlinkSync(zipFile);
}
fs.mkdirSync(releaseDir, { recursive: true });

// 复制工具函数
function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const child of fs.readdirSync(src)) {
      copyRecursive(path.join(src, child), path.join(dest, child));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

// 2. 需要打包的文件清单
const MANIFEST = [
  // 根目录控制与说明文档
  { src: 'package.json', dest: 'package.json' },
  { src: 'ecosystem.config.cjs', dest: 'ecosystem.config.cjs' },
  { src: 'README.md', dest: 'README.md' },
  { src: 'docs/index.html', dest: 'docs/index.html' },
  { src: 'one.jingxialai.com.conf', dest: 'one.jingxialai.com.conf' },

  // 服务端生产产物
  { src: 'server/package.json', dest: 'server/package.json' },
  { src: 'server/dist', dest: 'server/dist' },
  { src: 'server/src/public', dest: 'server/src/public' },
  { src: 'server/src/public', dest: 'server/dist/public' },

  // 前端生产静态产物
  { src: 'apps/admin/dist', dest: 'apps/admin/dist' },
  { src: 'apps/h5/dist/build/h5', dest: 'apps/h5/dist/build/h5' },
  { src: 'apps/portal', dest: 'apps/portal' },

  // 安装向导所需的建表 SQL 与种子数据
  { src: 'deploy/migrations', dest: 'deploy/migrations' },
  { src: 'deploy/seed', dest: 'deploy/seed' },
  { src: 'deploy/nginx/fyt360.conf', dest: 'deploy/nginx/fyt360.conf' },
  { src: 'deploy/scripts/print-crontab.mjs', dest: 'deploy/scripts/print-crontab.mjs' },
];

for (const item of MANIFEST) {
  const srcPath = path.join(rootDir, item.src);
  const destPath = path.join(releaseDir, item.dest);
  if (!fs.existsSync(srcPath)) {
    console.warn(`[pack] 警告：源文件/目录未找到: ${item.src} (如为前端产物请先执行编译)`);
  } else {
    copyRecursive(srcPath, destPath);
    console.log(`[pack] 已收录: ${item.src}`);
  }
}

// 创建 uploads 占位目录
fs.mkdirSync(path.join(releaseDir, 'uploads'), { recursive: true });

// 3. 压缩为 zip
console.log('[pack] 正在压缩为 zip 归档包...');
try {
  // Windows 使用 PowerShell Compress-Archive，Linux 使用 zip 命令
  if (process.platform === 'win32') {
    execSync(
      `powershell -Command "Compress-Archive -Path '${releaseDir}\\*' -DestinationPath '${zipFile}' -Force"`,
      { stdio: 'inherit' }
    );
  } else {
    execSync(`cd "${releaseDir}" && zip -r "${zipFile}" .`, { stdio: 'inherit' });
  }

  const stat = fs.statSync(zipFile);
  const sizeMb = (stat.size / 1024 / 1024).toFixed(2);
  console.log(`
================================================================
 🎉 打包完成！
 部署包路径 : ${zipFile}
 压缩包大小 : ${sizeMb} MB
================================================================
使用指南：
1. 将 ${sizeMb} MB 的 qilingcps-deploy.zip 上传到服务器部署目录（如 /data/wwwroot/qilingcps）并解压；
2. 在服务器上运行: npm install --workspace=server --omit=dev
3. 运行: pm2 start ecosystem.config.cjs
4. 打开 https://your-domain.com/install 完成安装向导！
`);
} catch (e) {
  console.error('[pack] 压缩失败：', e.message);
} finally {
  // 清理临时构建目录
  fs.rmSync(releaseDir, { recursive: true, force: true });
}
