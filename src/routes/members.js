const express = require('express');
const router = express.Router();
const db = require('../database');
const napcat = require('../napcat');
const config = require('../../config');

/**
 * GET /api/members
 * 获取缓存的群成员列表
 */
router.get('/', (req, res) => {
  try {
    const groupId = req.query.group_id || config.groupId;
    const members = db.getAllMembers(groupId);
    res.json({ success: true, data: members });
  } catch (err) {
    console.error('[Members] 获取成员列表失败:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/members/sync
 * 从 NapCat 同步最新群成员数据
 */
router.post('/sync', async (req, res) => {
  try {
    const groupId = req.body.group_id || config.groupId;
    if (!groupId) {
      return res.status(400).json({ success: false, error: '未配置群号' });
    }

    const memberList = await napcat.getGroupMemberList(groupId, true);
    db.upsertMembers(memberList, groupId);

    const members = db.getAllMembers(groupId);
    res.json({ success: true, data: members, count: members.length });
  } catch (err) {
    console.error('[Members] 同步成员失败:', err.message);
    res.status(500).json({ success: false, error: `同步失败: ${err.message}` });
  }
});

module.exports = router;
