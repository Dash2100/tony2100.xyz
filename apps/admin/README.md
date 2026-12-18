# Life Log 管理後台（admin.tony2100.xyz）

部落格的線上管理介面——在漂亮的 UI 裡寫文章、管理筆記與媒體。前面由
**Cloudflare Access（Zero Trust）** 把關，worker 內也會再驗證一次 Access JWT。
存檔會直接寫入 D1／R2，**未勾選「草稿」的內容存檔即發佈**，部落格立即更新，
不需要重新 build。

架構、部署與 Zero Trust 設定請看根目錄的 [README](../../README.md)。

## 本機開發

```bash
npm install          # 在 repo 根目錄
npm run seed:local   # 第一次：建立本機 D1 資料表並匯入 content/
npm run dev:admin    # http://localhost:5199
```

本機開發時 worker 會自動略過 Access 驗證（只在 `localhost` 生效，正式 build 不含此設定），
並與使用者站共用同一份本機 D1／R2（`.wrangler/state`），在這裡存檔、
`npm run dev:web` 那邊重新整理就看得到。

## 功能

- 文章／筆記／媒體庫 三區管理：搜尋、建立、刪除；網址即狀態（重新整理不會跳回列表）
- **草稿**：新建立的內容預設為草稿，不會出現在部落格、sitemap 與 RSS
- 完整文章資訊表單：標題、副標、日期、標籤、封面（可直接上傳）、置頂、摘要、草稿
- Markdown 工具列（粗體、標題、清單、引言、程式碼、連結、圖片、附件）
- **圖片直接插入**：工具列選檔、貼上剪貼簿截圖、拖入檔案，自動上傳到 R2
  `imgs/posts/` 並插入 `![](…)`
- **附件**：PDF、音訊、影片、壓縮檔上傳到 R2 `files/`，自動插入下載卡、音訊或影片播放器
- **媒體庫**：瀏覽／上傳／複製路徑／刪除所有已上傳的圖片與檔案
- **插入物件選單**（＋插入物件）：投票、提示框、YouTube、評分條、時間軸…
  ——部落格端會渲染成互動元件（投票存在 D1，每個 IP／瀏覽器限投一次，投票後無法更改）
- 即時預覽與部落格**使用同一套渲染器**（`packages/shared`），預覽即成品
- 多分頁同時編輯保護：若文章在別處被存過，存檔前會詢問是否覆蓋
- 「重新渲染全部內容」：更新自訂區塊或 Markdown 設定後，一鍵重新產生所有 HTML
- Tab 鍵縮排、`Ctrl / Cmd + S` 儲存；未儲存變更有標記與離開提醒（含瀏覽器返回鍵）
- 淺色／深色模式切換（記住偏好、無閃爍）
- 手機版：資訊／撰寫／預覽 三分頁、工具列橫向捲動、插入選單為底部抽屜
- 右上角可看到目前登入的帳號並登出（Cloudflare Access session）

## 自訂區塊語法

````markdown
```poll
question: 你比較喜歡哪一個？
options: 選項一 | 選項二 | 選項三
```

```callout
type: tip        ← info / tip / warning / danger / success
title: 小提示

內容寫在這裡。
```

```youtube
id: dQw4w9WgXcQ
```

```rating
label: 整體評價
score: 8.5
max: 10
```

```timeline
2024-01: 開始學前端
2025-03: 部落格上線
```

```quote
text: 種一棵樹最好的時間是十年前，其次是現在。
author: 諺語
```

```linkcard
title: MDN Web Docs
desc: Web 開發者的百科全書
url: https://developer.mozilla.org
```

```progress
JavaScript: 85
CSS: 70
```

```countdown
title: 距離新年
date: 2027-01-01
```

```compare
before: /imgs/posts/before.png
after: /imgs/posts/after.png
```

```steps
安裝環境: 下載並安裝 Node.js LTS
啟動開發: npm run dev
```

```faq
這是免費的嗎？: 是的，完全免費。
```

```spec
處理器: Apple M3
記憶體: 16GB
```

```keys
儲存: Cmd + S
```

```file
name: 簡報檔案.pdf
url: /files/slides.pdf
size: 2.4 MB
```

```map
query: 台北 101
```

```audio
title: 錄音檔
src: /files/audio.mp3
```
````

## 備註

- 內容存在 D1 的 `entries` 資料表（Markdown 原文＋渲染後的 HTML），媒體在 R2。
- 備份：根目錄 `npm run export` 會把線上 D1 的所有文章匯出成 `content/**/*.md`；
  D1 本身也有 Time Travel 可還原到過去的時間點。
