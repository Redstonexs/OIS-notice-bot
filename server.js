const express = require('express');
const path = require('path');
const config = require('./config');
const db = require('./src/database');
const napcat = require('./src/napcat');
const scheduler = require('./src/scheduler');

const app = express();

// ==================== 中间件 ====================
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ==================== API 路由 ====================
app.use('/api/members', require('./src/routes/members'));
app.use('/api/shifts', require('./src/routes/shifts'));
app.use('/api/templates', require('./src/routes/templates'));

// 设置相关 API
app.get('/api/settings', (req, res) => {
  res.json({
    success: true,
    data: {
      groupId: config.groupId || db.getSetting('group_id') || '',
      napcatUrl: config.napcat.baseUrl,
      napcatToken: config.napcat.token ? '******' : '',
      webPort: config.webPort,
    },
  });
});

app.put('/api/settings', (req, res) => {
  try {
    const { groupId, napcatUrl, napcatToken } = req.body;

    if (groupId !== undefined) {
      config.groupId = groupId;
      db.setSetting('group_id', groupId);
    }
    if (napcatUrl !== undefined) {
      config.napcat.baseUrl = napcatUrl;
      db.setSetting('napcat_url', napcatUrl);
    }
    if (napcatToken !== undefined) {
      config.napcat.token = napcatToken;
      db.setSetting('napcat_token', napcatToken);
    }

    // 更新 napcat 客户端配置
    napcat.updateConfig(config.napcat.baseUrl, config.napcat.token);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 测试 NapCat 连接
app.post('/api/settings/test-connection', async (req, res) => {
  try {
    const result = await napcat.testConnection();
    res.json({ success: true, data: result });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ==================== 启动 ====================
function start() {
  // 初始化数据库
  db.init();

  // 从数据库恢复设置
  const savedGroupId = db.getSetting('group_id');
  const savedNapcatUrl = db.getSetting('napcat_url');
  const savedNapcatToken = db.getSetting('napcat_token');

  if (savedGroupId && !process.env.GROUP_ID) config.groupId = savedGroupId;
  if (savedNapcatUrl && !process.env.NAPCAT_URL) config.napcat.baseUrl = savedNapcatUrl;
  if (savedNapcatToken && !process.env.NAPCAT_TOKEN) config.napcat.token = savedNapcatToken;

  napcat.updateConfig(config.napcat.baseUrl, config.napcat.token);

  // 初始化定时任务
  scheduler.init();

  // 启动 Web 服务
  app.listen(config.webPort, () => {
    console.log('');
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║     OIS 排班提醒机器人 已启动                ║');
    console.log('╠══════════════════════════════════════════════╣');
    console.log(`║  🌐 Web UI: http://localhost:${config.webPort}             ║`);
    console.log(`║  🤖 NapCat: ${config.napcat.baseUrl}       ║`);
    console.log(`║  📦 群号:   ${config.groupId || '未配置'}                    ║`);
    console.log('╚══════════════════════════════════════════════╝');
    console.log('');
  });
}

start();
