# tony2100.xyz

個人網站與部落格，全部跑在 **Cloudflare Workers** 上，分成兩個站：

| 站台 | 網域 | Worker | 說明 |
| --- | --- | --- | --- |
| 使用者站 | `tony2100.xyz` | `tony2100-web` | About 個人頁 |
| 使用者站 | `blog.tony2100.xyz` | `tony2100-web` | 部落格（文章、筆記、RSS、sitemap） |
| 管理員站 | `admin.tony2100.xyz` | `tony2100-admin` | 線上編輯器，**Cloudflare Access（Zero Trust）** 登入 |

## 架構

```
                      ┌──────────────────────────────┐
 讀者 ───────────────▶│ tony2100-web（使用者站）      │── 讀 ──┐
 tony2100.xyz         │  · About 頁 / 部落格 SPA       │        │
 blog.tony2100.xyz    │  · 每頁 SEO meta + 資料注入     │        ▼
                      │  · /api/*、sitemap、RSS        │   ┌─────────┐   ┌──────────┐
                      └──────────────────────────────┘   │ D1      │   │ R2       │
                                                          │ entries │   │ 圖片/檔案 │
                      ┌──────────────────────────────┐   └─────────┘   └──────────┘
 管理員 ─▶ Cloudflare │ tony2100-admin（管理員站）    │        ▲             ▲
 Access 登入 ────────▶│  · 驗證 Access JWT             │── 寫 ──┴─────────────┘
 admin.tony2100.xyz   │  · 編輯器 SPA + 內容/媒體 API   │
                      └──────────────────────────────┘
```

- **內容在 D1**（`entries` 資料表：文章＋筆記），管理員存檔時用共用的渲染器把
  Markdown 轉成 HTML 一起存起來，使用者站只負責讀，**存檔即發佈，不用重新 build**。
- **媒體在 R2**，網址與以前相同（`/imgs/covers/*`、`/imgs/posts/*`、`/files/*`），
  由 worker 直接從 R2 串流（支援 ETag、Range、邊緣快取）。
- 使用者站的每個頁面都由 worker 產生：拿 SPA 的 `index.html`，用 HTMLRewriter 注入該頁
  的 title／description／canonical／Open Graph／JSON-LD，並把頁面需要的資料放進
  `<script id="__BOOT__">`，首屏不用再打 API。之後的站內換頁走 `/api/*`。
- 管理員站前面有 Cloudflare Access 擋；worker 內再驗證一次 `Cf-Access-Jwt-Assertion`
  （簽章、issuer、audience），而且關閉 `*.workers.dev` 與 preview URL，避免繞過登入。
- 草稿（`draft`）不會出現在部落格、API、sitemap、RSS。

## 目錄結構

```
apps/
  web/                使用者站 worker
    worker/           Hono：頁面 shell、API、R2 媒體、sitemap/robots/RSS
    src/blog/         部落格 SPA（React + React Router + framer-motion）
    src/about/        About 頁的樣式與腳本
    index.html        部落格 SPA 入口
    about.html        About 頁入口
    public/           靜態檔（icon、預設封面、_headers）
    wrangler.jsonc
  admin/              管理員站 worker
    worker/           Hono：Access 驗證、內容 API、媒體 API
    src/              編輯器 SPA（React）
    test/             Access JWT 驗證測試
    wrangler.jsonc
packages/
  shared/             兩站共用：Markdown 渲染＋自訂區塊、entry 模型、R2 媒體、站台常數
db/migrations/        D1 schema（wrangler d1 migrations）
content/              初始內容（Markdown＋圖片），用 seed 匯入 D1/R2；也是 export 備份的位置
scripts/              dev / setup / seed / export 腳本
```

## 本機開發

需要 Node.js 20 以上。

```bash
npm install
npm run seed:local   # 第一次：建立本機 D1 資料表，匯入 content/ 到本機 D1 與 R2
npm run dev          # 同時啟動兩站
```

- 使用者站：http://localhost:5188（About 頁在 `/about`）
- 管理員站：http://localhost:5199（本機自動略過 Access 驗證，只在 localhost 有效）
- 兩站共用同一份本機 D1／R2（`.wrangler/state`），在管理員站存檔、使用者站重新整理即可看到。
- `vite dev` 會在 workerd 裡跑真正的 worker，行為與線上一致。

```bash
npm test             # 渲染器、資料模型、Access JWT 驗證的單元測試
npm run build        # 兩站正式 build
```

## 部署

### 1. 建立 Cloudflare 資源（只需一次）

```bash
npx wrangler login
npm run cf:setup      # 建立 D1「tony2100-blog」與 R2「tony2100-media」，並把 database_id 寫回兩個 wrangler.jsonc
npm run seed:remote   # 建立資料表，並把 content/ 匯入線上 D1 與 R2
```

`seed` 預設**不會覆蓋**已存在的文章（避免蓋掉在管理員站的修改）；確定要用 `content/`
覆蓋線上內容時才加 `--force`：`npm run db:migrate:remote && node scripts/seed.mjs --remote --force`。

### 2. 網域

兩個 worker 都用 Custom Domain（`wrangler.jsonc` 的 `routes`），`tony2100.xyz` 這個 zone
必須在同一個 Cloudflare 帳號。部署前請先刪除這三個名稱上**原本的 DNS 記錄**
（例如指向 GitHub Pages 的 CNAME／A 記錄），否則 custom domain 會綁定失敗：

- `tony2100.xyz`、`blog.tony2100.xyz` → `tony2100-web`
- `admin.tony2100.xyz` → `tony2100-admin`

網域不同的話，改 `apps/web/wrangler.jsonc`（`routes`、`BLOG_ORIGIN`、`ABOUT_ORIGIN`）、
`apps/admin/wrangler.jsonc`（`routes`、`BLOG_ORIGIN`）以及 `apps/web/about.html` 的 canonical。

### 3. Zero Trust（管理員站登入）

1. 開啟 Cloudflare 控制台的 **Zero Trust（Cloudflare One）**。第一次使用會要求建立
   team name（例如 `tony2100` → team domain 為 `https://tony2100.cloudflareaccess.com`），
   免費方案（50 人以下）即可。
2. **Access → Applications → Add an application → Self-hosted**
   - Application domain：`admin.tony2100.xyz`（整個網域，不填 path）
   - Session duration：依喜好（例如 24 小時）
3. 新增 **Access policy**：Action = **Allow**，Include → **Emails** = 你自己的 email
   （或 Emails ending in 你的網域）。
4. **Login methods**：預設的 One-time PIN（寄驗證碼到信箱）就能用；也可以接 GitHub／Google。
5. 儲存後在該 application 的頁面複製 **Application Audience (AUD) Tag**。
6. 填入 `apps/admin/wrangler.jsonc` 的 `vars`：
   ```jsonc
   "ACCESS_TEAM_DOMAIN": "https://<team>.cloudflareaccess.com",
   "ACCESS_AUD": "<AUD Tag>",
   "ADMIN_EMAILS": ""   // 選填：worker 端再加一層 email 白名單（逗號分隔）
   ```
   沒有設定這兩個值時，管理員站會一律拒絕存取（fail closed）。

### 4. 部署

```bash
npm run deploy        # build + wrangler deploy 兩站（也可以 deploy:web / deploy:admin 分開）
```

要從 GitHub 自動部署，可以在 Cloudflare 控制台的 Worker → Settings → Builds 連結這個 repo：
兩個 worker 各建一個，Root directory 分別填 `apps/web`、`apps/admin`，
Build command 填 `npm run build`，Deploy command 用預設的 `npx wrangler deploy`。

## 內容管理

- 日常寫作都在 **admin.tony2100.xyz** 完成，使用說明與自訂區塊語法見
  [apps/admin/README.md](apps/admin/README.md)。
- **備份**：`npm run export` 會把線上 D1 的所有文章與筆記匯出成 `content/**/*.md`
  （加 `--local` 匯出本機資料、`--out <dir>` 指定位置）。D1 也有 Time Travel 可還原到過去的時間點。
- **更新渲染器**（改了 `packages/shared` 的 Markdown 或自訂區塊）：部署後在管理員站列表頁
  按「重新渲染全部內容」，所有文章的 HTML 會用新渲染器重新產生。
- **資料表變更**：在 `db/migrations/` 新增 `000X_xxx.sql`，再 `npm run db:migrate:local` /
  `npm run db:migrate:remote`。
- **投票**：票數存在 D1 的 `poll_votes`，以「投票 ID＋IP」的雜湊去重（不存原始 IP），瀏覽器也會記住已投過，
  投票後無法更改。可用 `wrangler secret put POLL_SALT` 設定自己的雜湊鹽值（`apps/web`）。

## 指令一覽

| 指令 | 說明 |
| --- | --- |
| `npm run dev` | 同時啟動兩站（`dev:web` / `dev:admin` 可分開跑） |
| `npm test` | 單元測試 |
| `npm run build` | 兩站正式 build |
| `npm run deploy` | build 並部署兩站（`deploy:web` / `deploy:admin`） |
| `npm run cf:setup` | 建立 D1 / R2 並寫入 database_id |
| `npm run seed:local` / `seed:remote` | 套用 migration 並匯入 `content/` |
| `npm run db:migrate:local` / `db:migrate:remote` | 只套用 D1 migration |
| `npm run export` | 線上 D1 → `content/*.md` 備份 |
