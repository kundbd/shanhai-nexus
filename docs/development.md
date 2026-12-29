# 本地开发与升级

[返回项目首页](../README.md) · [English overview](../README.en.md) · [配置示例](../.env.example) · [许可证](../LICENSE)

## 第一次运行

推荐 Node.js 24 LTS 和 npm。使用仓库的锁文件安装依赖，在仓库根目录执行以下命令。

```bash
npm ci
npm run db:migrate
npm run dev
```

1. 打开 [localhost:3000](http://localhost:3000)，阅读用户协议和隐私政策。
2. 在[本地目录](http://localhost:3000/services?group=all)搜索 `Vultr`，或在[工具页](http://localhost:3000/tools)试用订阅成本计算器。
3. 访问[健康检查](http://localhost:3000/api/health)。返回 `{"status":"ok"}` 表示应用能读取迁移表。

默认数据库是 `data/directory.sqlite`。一份新库有 25 份示例档案，其中 22 份公开、3 份归档。首页按当前可见范围统计，数量还会受到地区设置影响。样本不足时，某些图表或估算器不会显示。

- 行情分布至少需要同组 3 项报价，图中的常见区间取第 25 至第 75 百分位。点开一个价格区间最多显示 5 个商家报价样本。见[分布计算](../lib/directory/price-distribution.ts)。
- 月账单模拟器要求同一模型至少有两家服务商同时列出输入和输出单价。见[报价配对](../components/directory/relay-cost-simulator.tsx)和[月费计算](../components/directory/relay-cost-simulator-client.tsx)。

## 按需配置

浏览目录和运行本地工具可以跳过本节。需要额外功能时，将 [`.env.example`](../.env.example) 复制为 `.env`，仅填写自己的配置。开发服务器也读取 `.env.local`，迁移和备份脚本读取 `.env` 和进程环境变量。自定义 `DB_PATH` 时请确保这些命令指向同一份数据库。

| 功能 | 配置方式 |
| --- | --- |
| 本地网址 | 将 `SITE_URL` 设为 `http://localhost:3000`。使用其他端口时同步调整。更换站点地址后重新构建。 |
| [管理后台](http://localhost:3000/admin) | 配置 `ADMIN_ORIGIN`、`ADMIN_USERNAME`、`ADMIN_PASSWORD` 和 `ADMIN_SESSION_SECRET`。来源填浏览器实际访问的站点地址。密码至少 16 个字符，独立的签名密钥至少 32 个字符。 |
| 会员与社区 | `FILEBOX_ACCOUNT_ORIGIN` 填获授权的账号服务地址。`MEMBER_SESSION_KEY` 使用独立的 32 字节随机值，编码为 64 个十六进制字符。会员登录后才能申请本实例的报价 Key。 |
| 山海小助手 | 在服务端设置 `DEEPSEEK_API_KEY`。生成回复时会把近期对话、当前工具名称和相关公开资料发送给模型服务。 |
| 文字审核 | `DSH_MODERATION_ENABLED=1` 开启 DeepSeek 文字审核。优先使用 `DSH_MODERATION_API_KEY`，未填写时回退到 `DEEPSEEK_API_KEY`。用 `DSH_MODERATION_DAILY_LIMIT` 设置每日限额。 |
| 地区展示 | 默认 `GEO_IP_MODE=off`。地区未知时使用中国大陆展示规则。需要按地区展示时，先阅读[地区配置和验证说明](../deploy/geo-content.md)。 |

密钥仅保存在本机或服务端。不要向 Git 提交环境文件、SQLite 数据库、账号资料、用户附件、地理数据库或采集快照。

## 导入审核

登录管理后台后，打开[批量导入](http://localhost:3000/admin/imports?state=ready)。概览与列表使用同一套计数规则。「待审核」「待人工复核」「已暂缓」分别统计。可跨批次搜索店名、网址或店铺编号。输入 `#123` 可精确查找导入项 123。

同一平台上的店铺按平台和店铺编号区分。提交独立店铺链接，例如 `/shop/店铺编号`。平台首页和单件商品页不能代替店铺链接。遇到重复项时，可从列表打开关联档案或原导入项。

1. 点击「打开店铺核对商品」，核对店名、商品、人民币标价和计费周期。资料不足时填写暂缓理由，稍后可在「已暂缓」中恢复待审核。
2. 填写核对结果，勾选确认并批准。在「已批准」中单独发布。发布时系统会再次检查同店来源、投稿授权和重复收录情况。

### 修复历史店铺链接

旧版本可能把店铺地址截成平台首页。先按下文的升级步骤备份并迁移数据库，在副本上运行[修复脚本](../scripts/repair-storefront-imports.ts)。脚本从进程环境读取 `DB_PATH`。以下示例使用 Bash，先将路径改为已迁移的副本。

```bash
export DB_PATH="$PWD/data/review-copy.sqlite"
npx --no-install tsx scripts/repair-storefront-imports.ts --preview
```

预览只读，输出导入项编号 `id`、批次号 `batch` 及修复前后的状态。按 `id` 逐条核对投稿和原始店铺链接。确认后，用实际的导入项编号替换下面的示例编号。

```bash
npx --no-install tsx scripts/repair-storefront-imports.ts --apply 123 456
npx --no-install tsx scripts/repair-storefront-imports.ts --preview
```

脚本仅修复能通过投稿与导入来源交叉核对、尚未发布的记录。误判为重复的条目恢复待审核，已批准的条目保留批准状态。修复会写入审计日志，商品核价和发布仍由编辑完成。如果任一指定编号已不符合条件，整次操作取消，请重新预览。

## 报价接口

本机启动后可打开[本地接口文档](http://localhost:3000/docs/quotes-api)。官网和本地实例分别签发、验证 Key。不要把官网 Key 用在测试实例上。详细字段见[请求处理](../app/api/v1/quotes/route.ts)和[筛选逻辑](../lib/directory/quote-api.ts)。

网页和接口的参数名有区别。例如，同一笔 ChatGPT Plus 月付代充可以用以下两种方式查询。

| 筛选 | 首页 | `GET /api/v1/quotes` |
| --- | --- | --- |
| 分类 | `price=ai` | `category=ai` |
| 产品和等级 | `product=ChatGPT&tier=Plus` | `product=ChatGPT&tier=Plus` |
| 月付 | `billing=month` | `period=month` |
| 代充 | `delivery=topup` | `delivery=topup` |

接口默认每页 20 项，最多 100 项。用 `Authorization: Bearer <key>` 请求。参数无效返回 400，Key 缺失或无效返回 401，超出每分钟 30 次的限额返回 429。收到 429 时按照 `Retry-After` 指定的秒数等待。

## 检查与测试

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

执行生产构建后，可用 `npm start` 运行 standalone 版本。以下两类测试也需要先构建。

**浏览器测试**使用本地账号服务替身和临时 SQLite 库。默认占用回环地址的 3100、3102 端口。安装 Playwright Chromium，或设置 `PLAYWRIGHT_CHANNEL=chrome` 来使用已安装的 Chrome。分次运行各尺寸，避免评价与审核测试之间共享数据。

```bash
npx playwright install chromium
npm run test:e2e -- --project=desktop-1920
npm run test:e2e -- --project=laptop-1366
npm run test:e2e -- --project=tablet-768
npm run test:e2e -- --project=mobile-390
npm run test:e2e -- --project=mobile-375
```

需要特定收录批次或报价样本的用例会在缺少相应数据时跳过。只在隔离测试环境中运行写入类用例。不要将 `PLAYWRIGHT_BASE_URL` 或 `E2E_DB_PATH` 指向正式站。

**地区集成测试**需要 DB-IP Country Lite 数据库。准备好有权使用的文件后，将 `GEO_TEST_MMDB` 设为文件的绝对路径，或用以下命令安装到默认测试路径。将第一条命令中的输入路径替换为实际文件。

```bash
node scripts/install-geoip-db.mjs /path/to/country.mmdb.gz data/geoip/country.mmdb
npm run test:geo
```

## 升级已有实例

1. 确认当前 `DB_PATH` 和备份目录。用 `npm run db:backup -- data/before-upgrade.sqlite` 在线备份，目标文件必须尚不存在。脚本会检查备份完整性。将备份另存到安全位置，并一并备份数据库同级的 `community-media` 附件目录。
2. 在独立副本中安装新依赖，执行 `npm run db:migrate`。检查 [046-quote-api.sql](../lib/directory/migrations/046-quote-api.sql) 已应用且 `foreignKeyIssues` 为空。这次迁移增加报价 Key 的摘要、末六位和限频记录。
3. 完成构建与测试，验证目录、报价筛选、社区和健康检查。升级既有部署时一并更新目录刷新程序。回滚时保留新数据，先在副本里确认应用与数据库版本兼容。

## Docker Compose

将 [配置示例](../.env.example) 复制为 `.env`，设置自己的 `SITE_URL` 和 `ADMIN_ORIGIN`。只想浏览示例时，可单独启动 Web 服务。

```bash
docker compose config --quiet
docker compose up -d --build web
docker compose ps
```

[Compose 配置](../docker-compose.yml)使用命名卷 `directory-data`，默认仅绑定 `127.0.0.1:3000`。需要定期复查数据时再启用 `refresh` 服务。外部服务请求可能计费。面向第三方提供托管服务前须取得[许可](../LICENSE)要求的书面授权。
