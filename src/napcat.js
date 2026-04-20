const axios = require('axios');
const config = require('../config');

/**
 * NapCat OneBot 11 HTTP API 封装
 */
class NapCatAPI {
  constructor() {
    this.baseUrl = config.napcat.baseUrl;
    this.token = config.napcat.token;
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 10000,
      headers: this.token
        ? { Authorization: `Bearer ${this.token}` }
        : {},
    });
  }

  /**
   * 更新连接配置（运行时修改）
   */
  updateConfig(url, token) {
    this.baseUrl = url || this.baseUrl;
    this.token = token !== undefined ? token : this.token;
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 10000,
      headers: this.token
        ? { Authorization: `Bearer ${this.token}` }
        : {},
    });
  }

  /**
   * 调用 OneBot API
   */
  async callApi(action, params = {}) {
    try {
      const resp = await this.client.post(`/${action}`, params);
      if (resp.data && resp.data.status === 'ok') {
        return resp.data.data;
      }
      console.error(`[NapCat] API ${action} 返回错误:`, resp.data);
      throw new Error(resp.data?.message || `API ${action} failed`);
    } catch (err) {
      if (err.response) {
        console.error(`[NapCat] HTTP ${err.response.status}:`, err.response.data);
      } else {
        console.error(`[NapCat] 请求失败:`, err.message);
      }
      throw err;
    }
  }

  /**
   * 获取群成员列表
   */
  async getGroupMemberList(groupId, noCache = false) {
    return this.callApi('get_group_member_list', {
      group_id: parseInt(groupId),
      no_cache: noCache,
    });
  }

  /**
   * 获取群信息
   */
  async getGroupInfo(groupId) {
    return this.callApi('get_group_info', {
      group_id: parseInt(groupId),
    });
  }

  /**
   * 发送群消息
   */
  async sendGroupMessage(groupId, message) {
    return this.callApi('send_group_msg', {
      group_id: parseInt(groupId),
      message: message,
    });
  }

  /**
   * 构建 @消息段
   */
  static buildAtSegment(userId) {
    return {
      type: 'at',
      data: { qq: String(userId) },
    };
  }

  /**
   * 构建文本消息段
   */
  static buildTextSegment(text) {
    return {
      type: 'text',
      data: { text },
    };
  }

  /**
   * 构建排班提醒消息（带 @）
   * @param {string[]} userIds - 要 @ 的用户 QQ 号列表
   * @param {string} text - 消息正文
   * @returns {Array} OneBot 消息段数组
   */
  static buildReminderMessage(userIds, text) {
    const message = [];

    // 先逐个 @ 成员
    for (const uid of userIds) {
      message.push(NapCatAPI.buildAtSegment(uid));
      message.push(NapCatAPI.buildTextSegment(' '));
    }

    // 追加消息正文
    message.push(NapCatAPI.buildTextSegment('\n' + text));

    return message;
  }

  /**
   * 测试连接
   */
  async testConnection() {
    try {
      const data = await this.callApi('get_login_info');
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = new NapCatAPI();
