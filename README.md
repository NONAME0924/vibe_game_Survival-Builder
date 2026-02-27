# 3D Survival Builder

## Vibe Trash

[中文](#中文) | [English](#english)

---

## 中文

一款使用 Three.js 打造的 3D 生存建設遊戲。砍伐樹木、收集資源、擴建營地、開採礦石、雇用工人，探索無盡的森林世界！

### 🎮 遊戲玩法

| 操作 | 說明 |
|------|------|
| **WASD / 方向鍵** | 移動角色 |
| **手機觸控搖桿** | 行動裝置移動 |
| **靠近樹木** | 自動砍伐 |
| **走近擴建站 🏗️** | 自動投入木頭，升級圍牆 |
| **走近售賣站 💰** | 自動賣出木頭換金幣 |
| **營地內按升級按鈕 🛠️** | 開啟升級面板 |

### 📦 資源系統

- **🪵 木材** — 砍樹獲得，背包有上限（初始 10）
- **🪨 石頭** — 在礦坑開採獲得
- **💰 金幣** — 在售賣站賣木頭獲得

### ⬆️ 升級項目

- **⚡ 砍伐速度** — 每級提升 20% 砍伐速度（花費金幣）
- **🏗️ 圍牆擴建** — 搬運木頭到擴建站，擴大營地範圍
- **👷 雇用工人** — 工人自動砍樹並運送資源
- **🔧 工人模式** — 可切換工人為「換金幣」或「擴建」模式

### 🗺️ 區域探索

每次擴建圍牆都會解鎖新的森林區域，遊戲支援**無盡擴展** — 區域會以螺旋方式自動生成。

### ⛏️ 礦坑系統

向下探索礦井隧道，從岩壁中開採石頭資源，隧道可向上擴展。

---

### 🚀 啟動方式

#### 方法一：雙擊啟動（推薦）

直接雙擊 `start.bat`，會自動偵測可用的伺服器：
1. Python HTTP Server（優先）
2. Node.js `npx serve`（次選）
3. PowerShell 內建 HTTP Server（兜底）

啟動後會自動開啟瀏覽器 `http://localhost:8080`。

#### 方法二：手動 PowerShell

```powershell
cd game
powershell -ExecutionPolicy Bypass -File server.ps1
```

然後開啟瀏覽器前往 `http://localhost:8080`。

#### 方法三：使用任何靜態伺服器

```bash
# Python
python -m http.server 8080

# Node.js
npx serve -l 8080
```

---

### 📁 專案結構

```
game/
├── index.html          # 主頁面 (含 HUD、UI 元件)
├── start.bat           # 啟動腳本 (自動偵測伺服器)
├── server.ps1          # PowerShell HTTP 伺服器 (備用)
├── README.md           # 本文件
├── css/
│   └── style.css       # 遊戲樣式 (HUD、動畫、RWD)
└── js/
    ├── main.js         # 遊戲主迴圈、入口
    ├── scene.js        # Three.js 場景、相機、光源
    ├── controls.js     # 鍵盤 + 觸控搖桿輸入
    ├── player.js       # 玩家角色、背包、動畫
    ├── terrain.js      # 地形、區域管理、無盡生成
    ├── resources.js    # 樹木系統 (粗細變化、重生)
    ├── camp.js         # 營地、圍牆、營火
    ├── stations.js     # 擴建站、售賣站
    ├── workers.js      # 工人 AI (自動砍伐 / 運送)
    ├── progression.js  # 進度系統 (區域解鎖)
    └── ui.js           # HUD 更新、升級面板
```

### 🛠️ 技術架構

- **渲染引擎**：[Three.js](https://threejs.org/) v0.160（CDN import map）
- **模組系統**：ES Modules（`type="module"`）
- **伺服器**：純靜態檔案伺服（不需後端）
- **響應式**：支援桌面與行動裝置

### 📌 注意事項

- 此遊戲為純前端應用，**需要 HTTP 伺服器**運行（不能直接開啟 `index.html`），因為使用了 ES Modules。
- 預設埠號為 `8080`，如果被佔用，請修改 `start.bat` 和 `server.ps1` 中的埠號。
- Three.js 從 CDN 載入，首次開啟需要網路連線。

---

## English

A 3D survival building game built with Three.js. Chop trees, collect resources, expand your camp, mine stones, hire workers, and explore an endless forest world!

### 🎮 Gameplay

| Control | Description |
|---------|-------------|
| **WASD / Arrow Keys** | Move character |
| **Touch Joystick** | Movement on mobile devices |
| **Walk near trees** | Auto-chop |
| **Walk to Build Station 🏗️** | Auto-deliver wood to expand walls |
| **Walk to Sell Station 💰** | Auto-sell wood for gold coins |
| **Upgrade Button 🛠️ (in camp)** | Open upgrade panel |

### 📦 Resources

- **🪵 Wood** — Obtained by chopping trees, limited by backpack capacity (starts at 10)
- **🪨 Stone** — Mined from the mine tunnel walls
- **💰 Gold** — Earned by selling wood at the sell station

### ⬆️ Upgrades

- **⚡ Chopping Speed** — +20% per level (costs gold)
- **🏗️ Wall Expansion** — Deliver wood to the build station to expand camp borders
- **👷 Hire Workers** — Workers auto-chop trees and deliver resources
- **🔧 Worker Mode** — Switch workers between "sell for gold" and "expand camp" modes

### 🗺️ Exploration

Each wall expansion unlocks new forest areas. The game supports **infinite expansion** — areas are procedurally generated in a spiral pattern.

### ⛏️ Mine System

Explore underground mine tunnels, mine stone resources from rock walls, and expand tunnels upward.

---

### 🚀 Getting Started

#### Option 1: Double-click to Start (Recommended)

Double-click `start.bat` — it automatically detects an available server:
1. Python HTTP Server (preferred)
2. Node.js `npx serve` (fallback)
3. PowerShell built-in HTTP Server (last resort)

The browser will open automatically at `http://localhost:8080`.

#### Option 2: Manual PowerShell

```powershell
cd game
powershell -ExecutionPolicy Bypass -File server.ps1
```

Then navigate to `http://localhost:8080` in your browser.

#### Option 3: Any Static Server

```bash
# Python
python -m http.server 8080

# Node.js
npx serve -l 8080
```

---

### 📁 Project Structure

```
game/
├── index.html          # Main page (HUD & UI components)
├── start.bat           # Launch script (auto-detects server)
├── server.ps1          # PowerShell HTTP server (fallback)
├── README.md           # This file
├── css/
│   └── style.css       # Game styles (HUD, animations, RWD)
└── js/
    ├── main.js         # Game loop & entry point
    ├── scene.js        # Three.js scene, camera, lighting
    ├── controls.js     # Keyboard + touch joystick input
    ├── player.js       # Player character, inventory, animations
    ├── terrain.js      # Terrain, zone management, infinite generation
    ├── resources.js    # Tree system (size variation, respawn)
    ├── camp.js         # Camp, fences, campfire
    ├── stations.js     # Build station, sell station
    ├── workers.js      # Worker AI (auto-chop / deliver)
    ├── progression.js  # Progression system (zone unlocks)
    └── ui.js           # HUD updates, upgrade panel
```

### 🛠️ Tech Stack

- **Rendering Engine**: [Three.js](https://threejs.org/) v0.160 (CDN import map)
- **Module System**: ES Modules (`type="module"`)
- **Server**: Static file server only (no backend required)
- **Responsive**: Supports desktop and mobile devices

### 📌 Notes

- This is a purely front-end game. It **requires an HTTP server** to run (you cannot open `index.html` directly) because it uses ES Modules.
- Default port is `8080`. If it's occupied, change the port in `start.bat` and `server.ps1`.
- Three.js is loaded from a CDN — an internet connection is needed on first load.

---

## 📄 License

MIT
