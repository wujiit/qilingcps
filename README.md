# qilingcps (启灵CPS) · 多租户全域流量变现 SaaS（私有化独立运行版）

<p align="center">
  <img src="apps/portal/assets/logo.png" alt="启灵CPS Logo" width="120" height="120" onerror="this.style.display='none'"/>
</p>

<p align="center">
  <strong>现代化 · 高并发 · 多站点物理隔离 · 私有化自建 · 独立运行</strong>
</p>

> **🔗 项目来源**：本项目源自开源项目 [FYT360](https://github.com/516600864/fyt360)。原项目依赖腾讯云 CloudBase，本项目在此基础上做了去 CloudBase 的独立化改造，并新增了一些小功能，整体没有大改。项目运行仍需要 FYT360 系列内的 API Key。感谢上游项目的开源贡献。

<p align="center">
  <a href="#-系统架构与核心特性">架构概述</a> •
  <a href="#-环境依赖与前提条件">环境准备</a> •
  <a href="#-极速安装部署指南">快速安装</a> •
  <a href="#-对象存储中心配置byos">对象存储</a> •
  <a href="#-视觉风格系统5套主题">多套风格</a> •
  <a href="#-定时任务调度crontab">自动化任务</a> •
  <a href="#-多租户与多站点运营">多租户指南</a> •
  <a href="#-源码打包与-github-发布指南-qilingcps">源码打包</a> •
  <a href="#-常用运维命令速查">常用运维</a> •
  <a href="#-常见问题与故障排查">常见问题</a>
</p>

---

## 📖 系统定位

**启灵CPS** 是一套面向全域流量商业化变现的企业级开源/私有化 SaaS 系统。系统彻底摆脱了传统第三方低代码和云托管平台的束缚，基于 **Node.js (TypeScript) + PostgreSQL + Vue3 (Element Plus) + uni-app (H5 / 微信小程序) + Nginx + PM2** 构建。

支持在一台普通云服务器或物理集群上完成全栈自建部署，用户、订单、积分、对账数据全流程私有化沉淀，具备极高的并发性能、极低的主机资源消耗与强大的扩展能力。

> **关于项目来源**：启灵CPS（`qilingcps`）源自开源项目 [FYT360](https://github.com/516600864/fyt360)，仓库内 npm 包名与数据库名仍沿用 `fyt360`。原项目依赖腾讯云 CloudBase，本项目主要做了去 CloudBase 的独立化改造，并新增了一些小功能，整体没有大改。需注意：本项目运行仍需要 FYT360 系列内的 API Key。

---

## 🌟 系统架构与核心特性

### 1. 技术栈全景
- **服务端底层**: Node.js 20+ / Express / TypeScript / pg (原生连接池驱动，无重型 ORM 性能开销)
- **底层数据库**: PostgreSQL 16+ (推荐 18 / 19，ACID 强事务保障、高效 JSONB 查询、并发锁支持)
- **管理中台 (Admin)**: Vue 3.4+ / Vite / Element Plus / 响应式中后台设计
- **移动端 (H5 / 小程序)**: uni-app 跨端框架 / Vue 3 / Pinia / Canvas 海报生成
- **运维与路由**: Nginx (反向代理、HTTP/2、Gzip、SSL、静态资源直出) + PM2 (多进程守护与热重启)

### 2. 六大核心架构特性
1. **多租户多站点物理隔离 (`site_id`)**:
   - 单套程序同时承载成百上千个独立站点；
   - 每个站点拥有专属域名、独立分销结算比例、独立站长管理权限、独立前端装修配置。
2. **双轨对象存储体系 (平台主存储 + 租户自带存储 BYOS)**:
   - **本地磁盘存储**: 零成本起步，素材直存本地 `/uploads/`，Nginx 静态极速分发。
   - **阿里云 OSS**: 原生接入 SDK，支持官方 Endpoint、自定义 CDN 加速域名、CNAME 绑定。
   - **腾讯云 COS**: 原生接入 SDK，支持自适应 AppID 解析、地域自动识别、全球加速 CDN。
   - **租户 BYOS 模式**: 允许子站点自主绑定专属云存储桶，账单与数据资产独立隔离。
3. **5 套全域行业视觉主题**:
   - 预设 **中国红**（大促促销/高转化）、**活力橙**（年轻潮流/秒杀）、**极光紫**（数码潮玩/品质）、**科技蓝**（生活出行/会员权益）、**翠竹绿**（生鲜健康/绿色生态）。
   - 支持后台一键预览、实时换肤、不同站点独立下发不同风格。
4. **百大主流平台三轨直连**:
   - 餐饮美食：麦当劳、肯德基、星巴克、瑞幸咖啡、喜茶、奈雪等；
   - 电商巨头：淘宝/天猫、京东、拼多多、唯品会等；
   - 本地生活与出行：美团外卖、饿了么、滴滴出行、高德打车、花小猪等；
   - 影音娱乐与会员：腾讯视频、爱奇艺、网易云音乐、QQ音乐、百度网盘等。
5. **AI 智能装修与可视化拖拽**:
   - 47+ 业务可视化组件（爆款秒杀、倒计时、活动楼层、券墙、拼团、热区、AI 智能助手等）；
   - Schema 协议驱动，支持小程序端与 H5 端毫秒级动态渲染，无需重复打包发布小程序。
6. **自动化多级分销结算与对账引擎**:
   - 包含自营订单链路、三方 CPS 订单自动对账同步、失效单回滚、分销层级自动结算。

---

## 🛠️ 环境依赖与前提条件

在部署启灵CPS之前，请确保您的服务器满足以下基础环境：

### 1. 服务器硬件建议
- **最低配置**: 2 核 CPU / 2GB 内存 / 20GB SSD（适合个人站长、测试体验）
- **推荐配置**: 4 核 CPU / 8GB 内存 / 50GB+ SSD（适合商业化运营、中大规模并发）
- **操作系统**: Linux（强烈推荐 Alibaba Cloud Linux 3 / Ubuntu 22.04 LTS / Debian 12 / Rocky Linux 9 / CentOS 7.9+）

### 2. 软件运行环境
| 软件名称 | 版本要求 | 作用说明 |
|:---|:---|:---|
| **Node.js** | `>= 20.0.0` (推荐 v20.x 或 v22.x LTS) | 服务端后端引擎与运行时 |
| **PostgreSQL** | `>= 16.0` (推荐 18 / 19) | 核心业务数据库 |
| **Redis** | `>= 6.0` (可选，强烈推荐) | 商品流与热词缓存加速（未启用时自动降级本地内存缓存） |
| **Nginx** | `>= 1.20` | Web 反向代理、SSL 终端、静态文件加速 |
| **PM2** | 最新稳定版 (`npm i -g pm2`) | Node.js 进程守护、负载均衡与自启 |
| **Git & unzip** | 任意版本 | 源码拉取与部署包解压 |

### 3. 域名与端口准备
- **域名解析**: 准备一个独立域名（如 `your-domain.com`），添加 A 记录解析至服务器公网 IP。
- **SSL 证书**: 免费 Let's Encrypt 证书或阿里云/腾讯云 SSL 证书（需准备 `.crt/.pem` 与 `.key` 文件）。
- **安全组/防火墙开放端口**:
  - `80` (HTTP，重定向至 HTTPS)
  - `443` (HTTPS 正常对外服务)
  - `22` (SSH 远程运维)
  - *(注: PostgreSQL 5432、Redis 6379 与 Node.js 9000 仅供内部监听，严禁对公网开放)*

---

## 🚀 极速安装部署指南

以生产服务器常见路径 `/data/wwwroot/qilingcps` 为例进行全流程讲解。

### 第一步：准备服务器运行目录并放置代码

```bash
# 1. 创建网站部署目录
mkdir -p /data/wwwroot/qilingcps
cd /data/wwwroot/qilingcps

# 2. 上传部署包 qilingcps-deploy.zip 到该目录并解压
unzip -o qilingcps-deploy.zip -d /data/wwwroot/qilingcps

# 3. 确保 uploads 目录存在并具备读写权限（若使用宝塔/OneinStack 请赋权 www）
mkdir -p /data/wwwroot/qilingcps/uploads
chmod -R 755 /data/wwwroot/qilingcps
chown -R www:www /data/wwwroot/qilingcps    # 若 Nginx 使用 nginx 用户请改为 nginx:nginx
```

### 第二步：安装 Node.js 生产运行依赖

```bash
cd /data/wwwroot/qilingcps

# 安装生产核心依赖（含 ali-oss, cos-nodejs-sdk-v5, ioredis, pg 等）
npm install --workspace=server --omit=dev
```

### 第三步：配置 Nginx 反向代理与前端静态路由

创建 Nginx 虚拟主机配置文件（例如 `/etc/nginx/conf.d/qilingcps.conf` 或在宝塔后台添加站点）：

```nginx
# ==============================================================
# qilingcps (启灵CPS) · 生产环境 Nginx 配置示例
# 域名: your-domain.com
# 根目录: /data/wwwroot/qilingcps
# ==============================================================

# 1. HTTP 80 端口服务：全站强制跳转 HTTPS
server {
    listen 80;
    server_name your-domain.com;

    location ^~ /.well-known/acme-challenge/ {
        root /data/wwwroot/qilingcps;
        try_files $uri =404;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

# 2. HTTPS 443 端口核心业务配置
server {
    listen 443 ssl http2;
    server_name your-domain.com;
    root /data/wwwroot/qilingcps/apps/portal;
    index index.html index.htm;

    # SSL 证书配置（根据您的实际证书路径修改）
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    client_max_body_size 50M; # 支持较大素材上传

    # Gzip 压缩传输加速
    gzip on;
    gzip_min_length 1k;
    gzip_types text/plain text/css application/json application/javascript text/xml image/svg+xml;

    # ---------------- 静态资源路由映射 ----------------
    # A. 官方门户首页
    location / {
        root /data/wwwroot/qilingcps/apps/portal;
        index index.html;
        try_files $uri $uri/ /index.html;
    }

    # B. 管理后台 (Vue3 SPA)
    location /admin/ {
        alias /data/wwwroot/qilingcps/apps/admin/dist/;
        index index.html;
        try_files $uri $uri/ /admin/index.html;
    }

    # C. 移动端 H5 商城
    location /h5/ {
        alias /data/wwwroot/qilingcps/apps/h5/dist/build/h5/;
        index index.html;
        try_files $uri $uri/ /h5/index.html;
    }

    # D. 本地磁盘图片素材 (Nginx 静态直出)
    location /uploads/ {
        alias /data/wwwroot/qilingcps/uploads/;
        expires 30d;
        add_header Cache-Control "public, no-transform";
        access_log off;
    }

    # 兼容历史媒体代理路径
    location /api/media/ {
        alias /data/wwwroot/qilingcps/uploads/;
        expires 30d;
    }

    # ---------------- 后端接口与安装向导反代 ----------------
    # E. 后端 API 路由 (反代至本地 9000 端口)
    location /api/ {
        proxy_pass http://127.0.0.1:9000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;

        # 核心设置：禁用缓冲，确保 SSE 流式传输正常工作
        proxy_buffering off;
        proxy_cache off;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_read_timeout 300s;
    }

    # F. 在线 Web 安装向导 (必须禁用 proxy_buffering 以保证进度条实时推送)
    location /install {
        proxy_pass http://127.0.0.1:9000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
    }

    # G. 官方在线文档与指南
    location /docs {
        proxy_pass http://127.0.0.1:9000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    # H. 健康检查接口
    location /healthz {
        proxy_pass http://127.0.0.1:9000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # 拦截敏感点文件访问
    location ~ /\.(?!well-known).* {
        deny all;
    }
}
```

测试并重载 Nginx：
```bash
nginx -t && nginx -s reload
```

### 第四步：使用 PM2 启动服务（引导安装模式）

在初次安装前，系统根目录下没有 `.env` 和 `.install.lock`，启动后端服务会自动进入 **安装引导守卫模式**：

```bash
cd /data/wwwroot/qilingcps

# 使用 PM2 启动 API 服务
pm2 start ecosystem.config.cjs

# 查看运行状态
pm2 status
```

此时控制台会输出：
```
[qiling-cps-api] 服务已启动，监听端口 :9000 (已安装=false)
[qiling-cps-api] 💡 提示：系统尚未安装，请在浏览器中打开 http://localhost:9000/install 运行安装向导。
```

### 第五步：在浏览器中打开 Web 一键安装向导

打开浏览器访问您的域名安装入口：
`https://your-domain.com/install`

---

### 可选方式：Docker Compose 部署

源码根目录提供了 `docker-compose.yml`（包含 `postgres:18-alpine` 与 `api` 容器）：
```bash
cp .env.example .env
# 编辑 .env 填写 JWT_SECRET、ADMIN_INIT_PASSWORD 等核心配置
docker compose up -d --build
```
> 若容器部署下在后台启用 Redis 缓存，Host **请勿填写 `127.0.0.1`**，应填写宿主机内网 IP 或同一 Docker 网络内的 Redis 服务名。

向导分为 4 个清晰步骤：
1. **步骤 1/4【环境自检】**: 自动检测 Node.js 版本（>= 20.x）、根目录写权限、素材目录写权限。点击「下一步」。
2. **步骤 2/4【数据库连接】**:
   - 填写 PostgreSQL 连接信息：
     - 主机：`127.0.0.1`
     - 端口：`5432`
     - 数据库名：`fyt360`（若数据库不存在，向导会自动创建）
     - 用户名与密码：您服务器上的 PostgreSQL 账号
   - 点击「测试连接并继续」，系统自动测试连通性。
3. **步骤 3/4【管理员与默认存储】**:
   - 填写超级管理员账号（如 `admin`）和登录密码。
   - 默认存储方式默认选「本地服务器磁盘存储」（极速、零成本），也可以根据需要选择阿里云 OSS 或腾讯云 COS。
4. **步骤 4/4【一键自动建表与安装】**:
   - 点击「开始一键安装」，界面通过 SSE 实时展示 46 个数据表迁移脚本与种子数据的执行过程；
   - 自动在根目录下生成 `.env` 配置文件并生成 `.install.lock` 安装锁；
   - 页面显示安装成功后，点击直接进入【管理后台】！

---

## 🗄️ 对象存储中心配置（BYOS 原生支持）

系统具备强大的素材资产分发能力，支持在管理后台随时进行热切换。

进入 **【管理后台】->【系统设置】->【对象存储中心】**：

### 1. 本地磁盘存储（默认）
- **特点**: 零第三方费用，图片保存在 `/data/wwwroot/qilingcps/uploads/`，由 Nginx 的 `location /uploads/` 静态直出，性能极高。
- **推荐场景**: 个人起步、中小规模自营团队、测试开发。

### 2. 阿里云 OSS 模式
- **前置依赖**: 系统已内置安装 `ali-oss` 官方 SDK。
- **配置项说明**:
  - `AccessKey ID` / `AccessKey Secret`: 在阿里云 RAM 控制台创建的具备 OSS 权限的子账号密钥。
  - `Bucket 存储空间名称`: 例如 `my-cps-bucket`。
  - `地域 Region`: 例如 `oss-cn-hangzhou`、`oss-cn-beijing` 等（系统支持自动去除 `aliyuncs.com` 后缀与 URL 前缀）。
  - `自定义 CDN 域名` (选填): 例如 `https://oss-img.yourdomain.com`，配置后生成的外链将全部走自定义 CDN 加速。
- **连通性测试**: 点击界面上的「测试存储连通性」，系统会上传测试文件探针并验证读写，右上方弹窗显示连接成功状态。

### 3. 腾讯云 COS 模式
- **前置依赖**: 系统已内置安装 `cos-nodejs-sdk-v5` 官方 SDK。
- **配置项说明**:
  - `SecretId` / `SecretKey`: 腾讯云 API 访问密钥。
  - `Bucket 存储桶`: 可填纯名称 `mybucket`（搭配 AppID），也可填带后缀全名 `mybucket-1250000000`（系统自动防重复拼接）。
  - `所属地域 Region`: 例如 `ap-guangzhou`、`ap-shanghai`、`ap-beijing` 等。
  - `开发者 AppID`: 腾讯云账号的数字 AppID（填入后自动规范化 Bucket 名称）。
  - `CDN 加速域名` (选填): 绑定的腾讯云 CDN 加速域名。
- **连通性测试**: 一键点击即时验证连通。

### 4. 租户自带存储（BYOS - Bring Your Own Storage）
- 进入 **【站点管理】->【站点列表】-> 点击目标站点【编辑】->【存储配置】**。
- 可为特定站点单独开启独立存储桶，该站点上传的商品图、活动海报等素材将直接流向该站长自己的阿里云 OSS 或腾讯云 COS，实现账单分离与租户资产私有化。

---

## 🎨 视觉风格系统（5 套行业预设主题）

系统内置 5 种深度打磨的高质感视觉风格，告别单调，适配各类变现场景：

| 风格名称 | 标识 Code | 主色调 | 适合场景与行业 |
|:---|:---|:---|:---|
| **中国红** | `red` (默认) | `#ff0036` (天猫大促红) | 电商全域大促、传统返利优惠券、节日年货狂欢 |
| **活力橙** | `orange` | `#ff6000` (潮流亮橙) | 爆款秒杀、吃喝玩乐抢购、年轻活力消费、高冲动下单 |
| **极光紫** | `purple` | `#722ed1` (科技炫紫) | 数码潮玩、潮牌专区、黑卡会员特权、高端轻奢变现 |
| **科技蓝** | `blue` | `#1677ff` (数字智慧蓝) | 企业员工福利、出行住宿、智慧加油、生活服务缴费 |
| **翠竹绿** | `green` | `#00b578` (清新生态绿) | 生鲜果蔬、健康低碳、户外运动、有机生活特权 |

- **换肤方式**: 管理员登录后台进入 **【AI 装修】->【主题风格】**，直接点选色板即可实时预览并一键应用至 H5 与小程序。

---

## ⏰ 定时任务调度（Crontab 独立部署）

启灵CPS 不需要依赖任何云函数或第三方云平台定时器。系统支持两种独立的任务调度方式：

### 方式一：Node.js 内置常驻任务（推荐，随 PM2 自启）
在 `ecosystem.config.cjs` 中已经配置了 `qiling-cps-cron` 进程，执行：
```bash
# 启动 cron 进程
pm2 start ecosystem.config.cjs --only qiling-cps-cron

# 查看 cron 实时日志
pm2 logs qiling-cps-cron
```
内置任务自动常驻执行：
- 每 5 分钟：扫描未支付超时订单，自动关单回补库存；
- 每 30 分钟：与品牌方上游同步最新订单状态；
- 每日早 9 点：自动推送每日签到领元宝提醒。

### 方式二：Linux 系统原生 Crontab（高可靠物理调度）
运行辅助脚本打印专属于您站点的 crontab 语句：
```bash
cd /data/wwwroot/qilingcps
node deploy/scripts/print-crontab.mjs
```
将输出的内容添加到服务器 `crontab -e` 中即可：
```cron
# 启灵CPS 订单关单扫描 (每 5 分钟)
*/5 * * * * curl -s -X POST "https://your-domain.com/api/jobs/ordersweep/cron?token=YOUR_TOKEN" > /dev/null 2>&1

# 启灵CPS 订单状态增量同步 (每 30 分钟)
*/30 * * * * curl -s -X POST "https://your-domain.com/api/jobs/ordersync/cron?token=YOUR_TOKEN" > /dev/null 2>&1

# 启灵CPS 每日早晨签到提醒 (每天 09:00)
0 9 * * * curl -s -X POST "https://your-domain.com/api/jobs/checkin-remind/cron?token=YOUR_TOKEN" > /dev/null 2>&1
```

---

## ⚡ Redis 缓存、AI 大模型与微信小程序构建

- **Redis 高速缓存服务**：在后台 **【系统设置】->【Redis 缓存】** 配置；默认连接 `db 1` 与前缀 `ql_cps:`，与同机 WordPress（`db 0`）物理隔离，未启用或异常时自动平滑降级为进程内存缓存。
- **AI 大模型与数据库运维**：后台 **【系统设置】** 同时提供平台级 **AI 大模型**（LLM 智能装修与导购）、**数据库运维监控**、**企业微信客服**（按站点隔离）、**RBAC 角色权限**与**操作审计日志**。
- **微信小程序打包**：在根目录执行 `npm run build:mini` 即可在 `apps/mini/dist/build/mp-weixin` 生成小程序包（多站点注入脚本位于 `apps/mini/scripts/`）。

---

## 🏢 多租户与多站点运营

1. **新建子站点**:
   - 登录超级管理后台进入 **【站点管理】->【站点列表】->【创建站点】**；
   - 填写站点名称（如「XX省钱福利社」）、副标题、初始管理员账号与密码；
   - 绑定站点自定义域名（如 `vip.userdomain.com`）。
2. **多域名动态识别**:
   - 用户访问 `https://vip.userdomain.com/h5/` 时，系统依据请求头 Host 毫秒级识别归属站点，自动加载该站点的专属装修组件、专属佣金比例与专属品牌商品库。
3. **分销佣金精细化配置**:
   - 可在 **【分销管理】->【佣金结算配置】** 中针对不同站点设定一级、二级分销比例以及提现门槛（微信零钱 / 支付宝转账）。

---

## 📦 源码打包与 GitHub 发布指南 (qilingcps)

本项目在 GitHub 的开源仓库名称为 **`qilingcps`**，对应源码压缩包命名为 **`qilingcps.zip`**；请与服务器生产部署包（`npm run build:all && npm run pack` 生成的 `qilingcps-deploy.zip`）区分开：

- **发布源码到 GitHub (`qilingcps.zip`)**：只打包各端源代码、数据库迁移脚本和工程配置，**严禁把 `.env`、证书私钥、`uploads/` 素材、`node_modules/` 和编译产物传到 GitHub**。

### 1. 发布源码到 GitHub：必须打包的目录与文件

| 目录 / 文件 | 用途说明 | 打包范围与注意事项 |
|:---|:---|:---|
| `apps/` | 全端前端源码 | 保留 `admin/`（管理后台）、`h5/`（H5 端）、`mini/`（微信小程序端）、`portal/`（门户页）；**排除**各端下的 `dist/`、`unpackage/`、`node_modules/` 及 `vite.config.js.timestamp-*` |
| `packages/` | Monorepo 共享包源码 | 保留 `packages/apps/`、`packages/renderer/` 等全部源码；**排除** `node_modules/`、`dist/` |
| `server/` | 后端 API 与定时任务源码 | 保留 `src/`、`package.json`、`tsconfig.json`、`Dockerfile`；**排除** `dist/`、`node_modules/`、`assets/` |
| `deploy/` | 数据库迁移与运维脚本 | 保留 `migrations/`、`seed/`、`scripts/`、`nginx/`、`functions/`、`mp-verify/`、`crontab.example`；**排除** `deploy/.pgdata-*/` |
| `docs/` | 部署文档与架构说明 | 保留 `docs/index.html` 与相关文档 |
| **根目录工程文件** | 构建与容器/进程配置 | 必含 `package.json`、`package-lock.json`、`tsconfig.base.json`、`ecosystem.config.cjs`、`docker-compose.yml`、`cloudbaserc.json`、`.env.example`、`.gitignore`、`README.md`、`LICENSE` |

### 2. 严禁打包进 GitHub 源码的内容（防泄密与防体积膨胀）

- **敏感凭据与安装锁**：`.env`、`.env.local`、`.env.production`（仅保留 `.env.example`）、`.install.lock`、`*.pem` / `*.p12` / `*.pfx`（微信支付商户证书/私钥）
- **业务数据与日志**：`uploads/`（站点上传图片素材）、`*.log`、`deploy/.pgdata-*/`
- **依赖与编译/部署产物**：所有 `node_modules/`、`dist/`、`unpackage/`、`server/assets/`、`qilingcps-deploy.zip`
- **本地环境与版本库目录**：`.git/`（打源码 zip 时排除）、`.workbuddy/`、`.DS_Store`、`Thumbs.db`

### 3. 两种打包发布实操方式

#### 方式一：通过 Git 仓库直接发布 / 导出干净源码包（推荐）
已配置 `.gitignore` 过滤规则，推送前先确认工作区无敏感文件：
```bash
# 1. 检查待提交文件，确认不含 .env / *.pem / uploads / node_modules
git status

# 2. 提交并推送至 GitHub qilingcps 仓库
git add .
git commit -m "chore: release qilingcps source"
git push origin main

# 3. 如需在 GitHub Release 上传纯源码 zip（自动排除 .git 与 .gitignore 忽略项）
git archive --format=zip --prefix=qilingcps/ --output=qilingcps.zip HEAD
```

#### 方式二：无 Git 环境下手动打包源码压缩包

**Linux / macOS：**
```bash
zip -r qilingcps.zip \
  apps packages server deploy docs \
  package.json package-lock.json tsconfig.base.json \
  ecosystem.config.cjs docker-compose.yml cloudbaserc.json \
  .env.example .gitignore README.md LICENSE \
  -x "*/node_modules/*" "*/dist/*" "*/unpackage/*" \
     "server/assets/*" "deploy/.pgdata-*/*" \
     "apps/admin/vite.config.js.timestamp-*" \
     "*.log" "*.pem" "*.p12" "*.pfx" "*.DS_Store"
```

**Windows (PowerShell)：**
```powershell
$stage = "qilingcps"
Remove-Item $stage, "qilingcps.zip" -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $stage | Out-Null

# 1. 复制根目录核心工程文件
Copy-Item package.json, package-lock.json, tsconfig.base.json, ecosystem.config.cjs, `
  docker-compose.yml, cloudbaserc.json, .env.example, .gitignore, README.md, LICENSE -Destination $stage

# 2. 复制 5 大源码/脚本/文档目录并过滤依赖、构建产物及敏感文件（仅排除 server/assets，保留前端 assets）
foreach ($dir in @("apps", "packages", "server", "deploy", "docs")) {
  $xd = @("node_modules", "dist", "unpackage", ".pgdata-*", ".git")
  if ($dir -eq "server") { $xd += "assets" }
  robocopy $dir "$stage\$dir" /E /XD $xd `
    /XF *.log *.pem *.p12 *.pfx .env .env.* vite.config.js.timestamp-* .DS_Store Thumbs.db | Out-Null
}

# 3. 生成纯源码压缩包并清理临时目录
Compress-Archive -Path $stage -DestinationPath "qilingcps.zip" -Force
Remove-Item $stage -Recurse -Force
```

> **提示**：别人从 GitHub 拉取或解压 `qilingcps.zip` 后，只需依次执行 `npm install`、`npm run build:all`、`npm run pack` 即可重新生成服务器部署包 `qilingcps-deploy.zip`。

---

## 💻 常用运维命令速查

| 运维场景 | 操作命令 |
|:---|:---|
| **启动所有服务** | `pm2 start ecosystem.config.cjs` |
| **查看服务运行状态** | `pm2 status` |
| **查看实时运行日志** | `pm2 logs qiling-cps-api` 或 `pm2 logs --lines 100` |
| **热重启 API 服务** | `pm2 reload qiling-cps-api` |
| **停止并删除进程** | `pm2 delete all` |
| **重载 Nginx 配置** | `nginx -t && nginx -s reload` |
| **修复素材目录权限** | `chmod -R 755 /data/wwwroot/qilingcps/uploads && chown -R www:www /data/wwwroot/qilingcps/uploads` |
| **重置系统并重新安装** | `rm -f /data/wwwroot/qilingcps/.install.lock`，清空数据库后访问 `/install` |
| **备份 PostgreSQL 数据** | `pg_dump -U postgres -d fyt360 -F c -f /data/backup_$(date +%F).dump` |
| **还原 PostgreSQL 数据** | `pg_restore -U postgres -d fyt360 -c /data/backup_xxxx.dump` |

---

## ❓ 常见问题与故障排查 (FAQ)

### Q1: 运行安装向导时，进度条卡在「步骤 4/4 [2/5] 正在执行数据表结构迁移」不动？
- **原因**: Nginx 默认开启了 `proxy_buffering`，导致后端实时向浏览器推送的 Server-Sent Events (SSE) 事件流被 Nginx 缓存，无法实时通知前端更新进度条。
- **解决方法**: 检查 Nginx 配置文件中 `/install` 和 `/api/` 的 location 块，确保添加了以下两行：
  ```nginx
  proxy_buffering off;
  proxy_cache off;
  ```
  然后执行 `nginx -s reload` 重载 Nginx，刷新浏览器安装页面即可恢复流畅安装。

### Q2: 对象存储连通测试报错 `存储连通测试失败 can't access property "ok", N is undefined`？
- **原因**: 旧版本 API 响应外层缺少数据包装或缺少对象存储 SDK。
- **解决方法**: 本独立版本已完成全链路防护修复。请确认在服务器上执行过 `npm install --workspace=server` 安装了 `ali-oss` 与 `cos-nodejs-sdk-v5` 依赖，并确认密钥和 Bucket 权限为「公共读」。

### Q3: 访问管理后台 `/admin/` 刷新页面报 404 错误？
- **原因**: Vue3 为单页面应用 (SPA)，刷新时需要前端路由历史模式兜底。
- **解决方法**: 在 Nginx 的 `location /admin/` 块中加入 `try_files $uri $uri/ /admin/index.html;`。

### Q4: 上传商品大图或批量素材提示 `413 Request Entity Too Large`？
- **解决方法**: 编辑 Nginx 配置文件，在 `server` 块中增大请求体上限：
  ```nginx
  client_max_body_size 50M;
  ```
  保存后 `nginx -s reload`。

### Q5: 如何访问可视化帮助手册与接口文档？
- 本系统内置可视化交互式文档页面，服务启动后直接在浏览器中打开：
  `https://your-domain.com/docs` 或 `https://your-domain.com/docs.html`

### Q6: 后台「Redis 高速缓存服务」显示连接异常 (降级运行) 怎么排查？
- 查看页面上方诊断横幅提示的具体原因：若为 `ECONNREFUSED 127.0.0.1:6379`，请检查服务器是否启动 Redis（`redis-cli ping`）；若后端运行在 Docker 容器内，Host 不要填 `127.0.0.1`，应填宿主机内网 IP 或 Redis 容器服务名；若为 `NOAUTH`/`WRONGPASS` 请核对密码后点击「测试连通性」再保存。

---

## 📄 开源许可与声明

启灵CPS 遵循商业友好许可协议发布。用户可在遵守中华人民共和国法律法规的前提下进行商业化运营与二次开发。严禁用于任何非法欺诈、传销或违反各平台开放政策的业务场景。

> 本项目源自 [FYT360](https://github.com/516600864/fyt360)，在遵循上游开源许可的基础上做了去 CloudBase 的独立化改造与少量功能新增，整体没有大改。使用或分发本项目时，请同时遵守上游项目的许可协议与声明。
