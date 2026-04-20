const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('../config');

let db;

/**
 * 初始化数据库，创建表结构
 */
function init() {
  const dbDir = path.dirname(config.dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  db = new Database(config.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      user_id TEXT PRIMARY KEY,
      nickname TEXT,
      card TEXT,
      role TEXT,
      group_id TEXT,
      avatar_url TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      day_of_week INTEGER NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      remind_before INTEGER DEFAULT 30,
      template_id INTEGER,
      color TEXT DEFAULT '#6366f1',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS shift_members (
      shift_id INTEGER,
      user_id TEXT,
      PRIMARY KEY (shift_id, user_id),
      FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES members(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // 插入默认模板（如果没有）
  const count = db.prepare('SELECT COUNT(*) as cnt FROM templates').get();
  if (count.cnt === 0) {
    db.prepare(`
      INSERT INTO templates (name, content) VALUES (?, ?)
    `).run(
      '默认提醒模板',
      '📢 值班提醒\n\n{member}\n\n您的「{shift_name}」班次即将开始！\n⏰ 时间：{start_time} - {end_time}\n📅 日期：{date}\n\n请做好准备，准时上线！'
    );
  }

  console.log('✅ 数据库初始化完成');
  return db;
}

function getDb() {
  if (!db) init();
  return db;
}

// ==================== 成员操作 ====================

function upsertMembers(members, groupId) {
  const stmt = db.prepare(`
    INSERT INTO members (user_id, nickname, card, role, group_id, avatar_url, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      nickname = excluded.nickname,
      card = excluded.card,
      role = excluded.role,
      group_id = excluded.group_id,
      avatar_url = excluded.avatar_url,
      updated_at = CURRENT_TIMESTAMP
  `);

  const transaction = db.transaction((memberList) => {
    for (const m of memberList) {
      stmt.run(
        String(m.user_id),
        m.nickname || '',
        m.card || '',
        m.role || 'member',
        String(groupId),
        `https://q1.qlogo.cn/g?b=qq&nk=${m.user_id}&s=100`
      );
    }
  });

  transaction(members);
}

function getAllMembers(groupId) {
  if (groupId) {
    return db.prepare('SELECT * FROM members WHERE group_id = ? ORDER BY role DESC, card ASC, nickname ASC').all(String(groupId));
  }
  return db.prepare('SELECT * FROM members ORDER BY role DESC, card ASC, nickname ASC').all();
}

// ==================== 班次操作 ====================

function getAllShifts() {
  const shifts = db.prepare(`
    SELECT s.*, t.name as template_name, t.content as template_content
    FROM shifts s
    LEFT JOIN templates t ON s.template_id = t.id
    ORDER BY s.day_of_week, s.start_time
  `).all();

  // 获取每个班次的成员
  const memberStmt = db.prepare(`
    SELECT m.* FROM shift_members sm
    JOIN members m ON sm.user_id = m.user_id
    WHERE sm.shift_id = ?
  `);

  for (const shift of shifts) {
    shift.members = memberStmt.all(shift.id);
  }

  return shifts;
}

function getShiftById(id) {
  const shift = db.prepare(`
    SELECT s.*, t.name as template_name, t.content as template_content
    FROM shifts s
    LEFT JOIN templates t ON s.template_id = t.id
    WHERE s.id = ?
  `).get(id);

  if (shift) {
    shift.members = db.prepare(`
      SELECT m.* FROM shift_members sm
      JOIN members m ON sm.user_id = m.user_id
      WHERE sm.shift_id = ?
    `).all(id);
  }

  return shift;
}

function createShift(data) {
  const result = db.prepare(`
    INSERT INTO shifts (name, day_of_week, start_time, end_time, remind_before, template_id, color)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.name,
    data.day_of_week,
    data.start_time,
    data.end_time,
    data.remind_before || 30,
    data.template_id || null,
    data.color || '#6366f1'
  );
  return result.lastInsertRowid;
}

function updateShift(id, data) {
  db.prepare(`
    UPDATE shifts SET
      name = COALESCE(?, name),
      day_of_week = COALESCE(?, day_of_week),
      start_time = COALESCE(?, start_time),
      end_time = COALESCE(?, end_time),
      remind_before = COALESCE(?, remind_before),
      template_id = ?,
      color = COALESCE(?, color)
    WHERE id = ?
  `).run(
    data.name,
    data.day_of_week,
    data.start_time,
    data.end_time,
    data.remind_before,
    data.template_id !== undefined ? data.template_id : null,
    data.color,
    id
  );
}

function deleteShift(id) {
  db.prepare('DELETE FROM shifts WHERE id = ?').run(id);
}

function updateShiftMembers(shiftId, userIds) {
  const transaction = db.transaction((ids) => {
    db.prepare('DELETE FROM shift_members WHERE shift_id = ?').run(shiftId);
    const insert = db.prepare('INSERT INTO shift_members (shift_id, user_id) VALUES (?, ?)');
    for (const uid of ids) {
      insert.run(shiftId, String(uid));
    }
  });
  transaction(userIds);
}

// ==================== 模板操作 ====================

function getAllTemplates() {
  return db.prepare('SELECT * FROM templates ORDER BY created_at DESC').all();
}

function getTemplateById(id) {
  return db.prepare('SELECT * FROM templates WHERE id = ?').get(id);
}

function createTemplate(data) {
  const result = db.prepare(`
    INSERT INTO templates (name, content) VALUES (?, ?)
  `).run(data.name, data.content);
  return result.lastInsertRowid;
}

function updateTemplate(id, data) {
  db.prepare(`
    UPDATE templates SET
      name = COALESCE(?, name),
      content = COALESCE(?, content),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(data.name, data.content, id);
}

function deleteTemplate(id) {
  db.prepare('DELETE FROM templates WHERE id = ?').run(id);
}

// ==================== 设置操作 ====================

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setSetting(key, value) {
  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

module.exports = {
  init,
  getDb,
  upsertMembers,
  getAllMembers,
  getAllShifts,
  getShiftById,
  createShift,
  updateShift,
  deleteShift,
  updateShiftMembers,
  getAllTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  getSetting,
  setSetting,
};
