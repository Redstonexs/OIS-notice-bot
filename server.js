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
    /**
     * 计算字符串在终端的显示宽度
     * CJK 字符和 Emoji 占 2 列，ASCII 占 1 列
     */
    function displayWidth(str) {
      let w = 0;
      for (const ch of str) {
        const cp = ch.codePointAt(0);
        if (
          (cp >= 0x4e00 && cp <= 0x9fff) ||   // CJK 统一汉字
          (cp >= 0x3400 && cp <= 0x4dbf) ||   // CJK 扩展 A
          (cp >= 0x3000 && cp <= 0x303f) ||   // CJK 符号
          (cp >= 0xff01 && cp <= 0xff60) ||   // 全角字符
          (cp >= 0x20000 && cp <= 0x2a6df) || // CJK 扩展 B
          (cp >= 0x1f300 && cp <= 0x1f9ff) || // Emoji 杂项符号
          (cp >= 0x1f600 && cp <= 0x1f64f) || // 表情符号
          (cp >= 0x1f680 && cp <= 0x1f6ff) || // 交通与地图
          (cp >= 0x1f1e0 && cp <= 0x1f1ff) || // 旗帜
          (cp >= 0x2600 && cp <= 0x27bf) ||   // 杂项符号
          (cp >= 0x1f900 && cp <= 0x1f9ff) || // 补充符号
          (cp >= 0x1fa00 && cp <= 0x1faff) || // 扩展符号
          (cp >= 0xfe30 && cp <= 0xfe6f)      // CJK 兼容
        ) {
          w += 2;
        } else if (
          (cp >= 0xfe00 && cp <= 0xfe0f) ||   // 变体选择器
          cp === 0x200d ||                    // 零宽连接符
          cp === 0x200b                       // 零宽空格
        ) {
          // 零宽字符，不计宽度
        } else {
          w += 1;
        }
      }
      return w;
    }

    function padRight(str, width) {
      const dw = displayWidth(str);
      const pad = width - dw;
      return pad > 0 ? str + ' '.repeat(pad) : str;
    }

    const W = 46; // 边框内部宽度
    const border = '═'.repeat(W);

    const rows = [
      '  OIS 排班提醒机器人 已启动',
      null, // 分隔线
      `  🌐 Web UI:  http://localhost:${config.webPort}`,
      `  🤖 NapCat:  ${config.napcat.baseUrl}`,
      `  📦 群号:    ${config.groupId || '未配置'}`,
    ];

    console.log('');
    console.log(`╔${border}╗`);
    for (const row of rows) {
      if (row === null) {
        console.log(`╠${border}╣`);
      } else {
        console.log(`║${padRight(row, W)}║`);
      }
    }
    console.log(`╚${border}╝`);
    console.log('');
  });
}

start();
