# OIS 排班提醒机器人

基于 [NapCat](https://github.com/NapNeko/NapCatQQ)（OneBot 11）的 QQ 群值班排班管理与自动提醒机器人。

提供可视化 Web 管理面板，支持拖拽分配成员、自定义消息模板和 Cron 定时提醒。

## ✨ 功能特性

- 📅 **周视图排班管理** — 直观的周历视图，一目了然查看所有班次安排
- 👥 **群成员同步** — 从 NapCat 一键同步 QQ 群成员列表，支持搜索与拖拽分配
- ⏰ **定时自动提醒** — 基于 Cron 的定时任务，在班次开始前自动发送 @提醒消息至群聊
- 📝 **消息模板引擎** — 自定义提醒消息模板，支持变量替换和实时预览
- 🎨 **现代化暗色 UI** — 使用 Glassmorphism 设计风格的 Web 管理面板
- 💾 **SQLite 持久化** — 轻量级本地数据库，零配置开箱即用

## 📋 前置要求

- [Node.js](https://nodejs.org/) >= 16
- [NapCatQQ](https://github.com/NapNeko/NapCatQQ) 已运行并开启 HTTP API

## 🚀 快速开始

### 1. 克隆项目

```bash
git clone https://github.com/Redstonexs/OIS-notice-bot.git
cd OIS-notice-bot
```

### 2. 安装依赖

```bash
npm install
```

### 3. 配置

可通过环境变量或直接修改 `config.js` 进行配置：

| 环境变量 | 默认值 | 说明 |
|---|---|---|
| `WEB_PORT` | `8080` | Web UI 服务端口 |
| `NAPCAT_URL` | `http://127.0.0.1:3000` | NapCat OneBot 11 HTTP API 地址 |
| `NAPCAT_TOKEN` | *(空)* | NapCat Access Token（可选） |
| `GROUP_ID` | *(空)* | 目标 QQ 群号 |
| `DB_PATH` | `./data/bot.db` | SQLite 数据库文件路径 |

也可在启动后通过 Web UI 的 **系统设置** 页面进行配置。

### 4. 启动

```bash
npm start
```

启动成功后，在浏览器中访问 `http://localhost:8080` 打开管理面板。

## 📖 使用指南

### 排班管理

1. 在 **系统设置** 中配置群号和 NapCat 连接信息
2. 点击侧边栏的 🔄 按钮 **同步群成员**
3. 点击 **新建班次**，设置班次名称、星期、时间和提前提醒分钟数
4. 在班次卡片上点击 **分配成员**，勾选值班人员
5. 系统将自动创建 Cron 定时任务，在班次开始前发送提醒

### 消息模板

在 **消息模板** 页面创建自定义提醒模板，支持以下变量：

| 变量 | 说明 |
|---|---|
| `{member}` | 值班成员名称列表 |
| `{shift_name}` | 班次名称 |
| `{start_time}` | 班次开始时间 |
| `{end_time}` | 班次结束时间 |
| `{date}` | 当前日期（含星期） |

## 🏗️ 项目结构

```
OIS-notice-bot/
├── server.js              # 入口文件，Express 服务与路由注册
├── config.js              # 配置文件（环境变量 / 默认值）
├── src/
│   ├── database.js        # SQLite 数据库封装（better-sqlite3）
│   ├── napcat.js          # NapCat OneBot 11 HTTP API 客户端
│   ├── scheduler.js       # Cron 定时任务调度器
│   └── routes/
│       ├── members.js     # 群成员 API 路由
│       ├── shifts.js      # 排班 API 路由
│       └── templates.js   # 消息模板 API 路由
├── public/
│   ├── index.html         # SPA 单页面
│   ├── css/style.css      # 样式表
│   └── js/
│       ├── app.js         # 通用逻辑与导航
│       ├── schedule.js    # 排班管理逻辑
│       └── templates.js   # 模板管理逻辑
├── data/                  # SQLite 数据库存储目录（自动创建）
├── package.json
└── LICENSE                # LGPL-2.1
```

## 🔌 API 接口

### 成员

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/members` | 获取群成员列表 |
| `POST` | `/api/members/sync` | 从 NapCat 同步群成员 |

### 排班

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/shifts` | 获取所有排班 |
| `GET` | `/api/shifts/:id` | 获取单个排班详情 |
| `POST` | `/api/shifts` | 创建排班 |
| `PUT` | `/api/shifts/:id` | 更新排班 |
| `DELETE` | `/api/shifts/:id` | 删除排班 |
| `PUT` | `/api/shifts/:id/members` | 更新排班成员 |

### 模板

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/templates` | 获取所有模板 |
| `GET` | `/api/templates/:id` | 获取单个模板 |
| `POST` | `/api/templates` | 创建模板 |
| `PUT` | `/api/templates/:id` | 更新模板 |
| `DELETE` | `/api/templates/:id` | 删除模板 |
| `POST` | `/api/templates/:id/preview` | 预览模板渲染效果 |

### 设置

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/settings` | 获取当前设置 |
| `PUT` | `/api/settings` | 更新设置 |
| `POST` | `/api/settings/test-connection` | 测试 NapCat 连接 |

## 🛠️ 技术栈

- **后端**: [Express](https://expressjs.com/) + [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) + [node-cron](https://github.com/node-cron/node-cron)
- **前端**: 原生 HTML / CSS / JavaScript（SPA 单页应用）
- **通信**: [Axios](https://axios-http.com/) → NapCat OneBot 11 HTTP API
- **数据库**: SQLite（WAL 模式）

## 📄 许可证

本项目采用 [LGPL-2.1](LICENSE) 许可证。
