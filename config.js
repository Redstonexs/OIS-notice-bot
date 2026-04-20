/**
 * 机器人配置文件
 * 可通过环境变量覆盖默认值
 */
module.exports = {
  // Web UI 服务端口
  webPort: parseInt(process.env.WEB_PORT) || 8080,

  // NapCat OneBot 11 HTTP API 配置
  napcat: {
    baseUrl: process.env.NAPCAT_URL || 'http://127.0.0.1:3000',
    token: process.env.NAPCAT_TOKEN || '',
  },

  // 目标群号（可配置多个，用逗号分隔）
  groupId: process.env.GROUP_ID || '',

  // 数据库文件路径
  dbPath: process.env.DB_PATH || './data/bot.db',
};
