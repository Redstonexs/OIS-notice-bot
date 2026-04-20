const express = require('express');
const router = express.Router();
const db = require('../database');
const scheduler = require('../scheduler');

/**
 * GET /api/templates
 * 获取所有模板
 */
router.get('/', (req, res) => {
  try {
    const templates = db.getAllTemplates();
    res.json({ success: true, data: templates });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/templates/:id
 * 获取单个模板
 */
router.get('/:id', (req, res) => {
  try {
    const tpl = db.getTemplateById(parseInt(req.params.id));
    if (!tpl) {
      return res.status(404).json({ success: false, error: '模板不存在' });
    }
    res.json({ success: true, data: tpl });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/templates
 * 创建模板
 */
router.post('/', (req, res) => {
  try {
    const { name, content } = req.body;
    if (!name || !content) {
      return res.status(400).json({ success: false, error: '缺少 name 或 content' });
    }

    const id = db.createTemplate({ name, content });
    const tpl = db.getTemplateById(id);
    res.status(201).json({ success: true, data: tpl });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/templates/:id
 * 更新模板
 */
router.put('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const existing = db.getTemplateById(id);
    if (!existing) {
      return res.status(404).json({ success: false, error: '模板不存在' });
    }

    db.updateTemplate(id, req.body);
    const tpl = db.getTemplateById(id);
    res.json({ success: true, data: tpl });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/templates/:id
 * 删除模板
 */
router.delete('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    db.deleteTemplate(id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/templates/:id/preview
 * 预览模板渲染效果
 */
router.post('/:id/preview', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const tpl = db.getTemplateById(id);
    if (!tpl) {
      return res.status(404).json({ success: false, error: '模板不存在' });
    }

    const rendered = scheduler.renderTemplate(tpl.content, {
      member: '张三, 李四',
      shift_name: '早班',
      start_time: '08:00',
      end_time: '12:00',
      date: '2025-01-01 周一',
    });

    res.json({ success: true, data: { rendered } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
