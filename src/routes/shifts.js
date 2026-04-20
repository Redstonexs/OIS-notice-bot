const express = require('express');
const router = express.Router();
const db = require('../database');
const scheduler = require('../scheduler');

/**
 * GET /api/shifts
 * 获取所有排班
 */
router.get('/', (req, res) => {
  try {
    const shifts = db.getAllShifts();
    res.json({ success: true, data: shifts });
  } catch (err) {
    console.error('[Shifts] 获取排班失败:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/shifts/:id
 * 获取单个排班
 */
router.get('/:id', (req, res) => {
  try {
    const shift = db.getShiftById(parseInt(req.params.id));
    if (!shift) {
      return res.status(404).json({ success: false, error: '排班不存在' });
    }
    res.json({ success: true, data: shift });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/shifts
 * 创建排班
 */
router.post('/', (req, res) => {
  try {
    const { name, day_of_week, start_time, end_time, remind_before, template_id, color } = req.body;

    if (!name || day_of_week === undefined || !start_time || !end_time) {
      return res.status(400).json({
        success: false,
        error: '缺少必要字段: name, day_of_week, start_time, end_time',
      });
    }

    const id = db.createShift({
      name,
      day_of_week: parseInt(day_of_week),
      start_time,
      end_time,
      remind_before: remind_before || 30,
      template_id: template_id || null,
      color: color || '#6366f1',
    });

    // 更新调度器
    scheduler.onShiftUpdated(id);

    const shift = db.getShiftById(id);
    res.status(201).json({ success: true, data: shift });
  } catch (err) {
    console.error('[Shifts] 创建排班失败:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/shifts/:id
 * 更新排班
 */
router.put('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const existing = db.getShiftById(id);
    if (!existing) {
      return res.status(404).json({ success: false, error: '排班不存在' });
    }

    db.updateShift(id, req.body);

    // 更新调度器
    scheduler.onShiftUpdated(id);

    const shift = db.getShiftById(id);
    res.json({ success: true, data: shift });
  } catch (err) {
    console.error('[Shifts] 更新排班失败:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/shifts/:id
 * 删除排班
 */
router.delete('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    db.deleteShift(id);
    scheduler.removeTaskForShift(id);
    res.json({ success: true });
  } catch (err) {
    console.error('[Shifts] 删除排班失败:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/shifts/:id/members
 * 更新排班成员（拖拽/勾选后调用）
 */
router.put('/:id/members', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { user_ids } = req.body;

    if (!Array.isArray(user_ids)) {
      return res.status(400).json({ success: false, error: 'user_ids 必须是数组' });
    }

    db.updateShiftMembers(id, user_ids);

    // 更新调度器（成员变化可能影响任务）
    scheduler.onShiftUpdated(id);

    const shift = db.getShiftById(id);
    res.json({ success: true, data: shift });
  } catch (err) {
    console.error('[Shifts] 更新班次成员失败:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
