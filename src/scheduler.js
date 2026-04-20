const cron = require('node-cron');
const db = require('./database');
const napcat = require('./napcat');
const config = require('../config');

// 存储活跃的 cron 任务 { shiftId: cronTask }
const activeTasks = new Map();

/**
 * 渲染模板，替换变量
 */
function renderTemplate(template, variables) {
  let result = template;
  for (const [key, value] of Object.entries(variables)) {
    result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
  }
  return result;
}

/**
 * 计算提醒时间（班次开始时间减去 remind_before 分钟）
 * @returns {{ hour: number, minute: number }}
 */
function calcRemindTime(startTime, remindBefore) {
  const [h, m] = startTime.split(':').map(Number);
  let totalMinutes = h * 60 + m - remindBefore;

  // 处理跨天（提醒时间在前一天）
  if (totalMinutes < 0) totalMinutes += 24 * 60;

  return {
    hour: Math.floor(totalMinutes / 60) % 24,
    minute: totalMinutes % 60,
  };
}

/**
 * 将 day_of_week (0=周日, 1=周一...6=周六) 转为 cron 的星期格式
 * cron 中 0=周日, 1=周一...6=周六，一致！
 */
function dayToCron(dayOfWeek) {
  return dayOfWeek;
}

/**
 * 为单个班次创建 cron 任务
 */
function createTaskForShift(shift) {
  // 先清除旧任务
  removeTaskForShift(shift.id);

  if (!shift.members || shift.members.length === 0) {
    console.log(`[Scheduler] 班次 "${shift.name}" (ID:${shift.id}) 无成员，跳过创建任务`);
    return;
  }

  const { hour, minute } = calcRemindTime(shift.start_time, shift.remind_before);
  const cronDay = dayToCron(shift.day_of_week);

  // cron 表达式：秒 分 时 日 月 星期
  const cronExpr = `0 ${minute} ${hour} * * ${cronDay}`;

  console.log(`[Scheduler] 创建任务: 班次 "${shift.name}" → cron: ${cronExpr}`);

  const task = cron.schedule(cronExpr, async () => {
    try {
      await sendReminder(shift);
    } catch (err) {
      console.error(`[Scheduler] 发送提醒失败 (班次 ${shift.id}):`, err.message);
    }
  }, {
    timezone: 'Asia/Shanghai',
  });

  activeTasks.set(shift.id, task);
}

/**
 * 发送提醒消息
 */
async function sendReminder(shift) {
  const groupId = config.groupId;
  if (!groupId) {
    console.error('[Scheduler] 未配置群号，无法发送提醒');
    return;
  }

  // 重新获取最新班次数据
  const latestShift = db.getShiftById(shift.id);
  if (!latestShift || !latestShift.members || latestShift.members.length === 0) {
    console.log(`[Scheduler] 班次 ${shift.id} 无成员，跳过提醒`);
    return;
  }

  // 获取模板
  let templateContent = '📢 值班提醒\n\n{member}\n\n您的「{shift_name}」班次即将开始！\n⏰ 时间：{start_time} - {end_time}\n📅 日期：{date}\n\n请做好准备！';
  if (latestShift.template_id) {
    const tpl = db.getTemplateById(latestShift.template_id);
    if (tpl) templateContent = tpl.content;
  }

  // 构建 @列表文本
  const memberNames = latestShift.members.map(m => m.card || m.nickname).join(', ');
  const userIds = latestShift.members.map(m => m.user_id);

  const now = new Date();
  const dayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  // 渲染模板
  const renderedText = renderTemplate(templateContent, {
    member: memberNames,
    shift_name: latestShift.name,
    start_time: latestShift.start_time,
    end_time: latestShift.end_time,
    date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${dayNames[now.getDay()]}`,
  });

  // 构建消息并发送
  const message = napcat.constructor.buildReminderMessage(userIds, renderedText);
  await napcat.sendGroupMessage(groupId, message);

  console.log(`[Scheduler] ✅ 已发送提醒: 班次 "${latestShift.name}" → ${memberNames}`);
}

/**
 * 移除班次的 cron 任务
 */
function removeTaskForShift(shiftId) {
  const task = activeTasks.get(shiftId);
  if (task) {
    task.stop();
    activeTasks.delete(shiftId);
    console.log(`[Scheduler] 已移除任务: 班次 ID ${shiftId}`);
  }
}

/**
 * 重新加载所有任务
 */
function reloadAll() {
  // 停止所有现有任务
  for (const [id, task] of activeTasks) {
    task.stop();
  }
  activeTasks.clear();

  // 从数据库加载所有班次
  const shifts = db.getAllShifts();
  console.log(`[Scheduler] 加载 ${shifts.length} 个班次...`);

  for (const shift of shifts) {
    createTaskForShift(shift);
  }

  console.log(`[Scheduler] ✅ 已创建 ${activeTasks.size} 个定时任务`);
}

/**
 * 当班次更新时调用
 */
function onShiftUpdated(shiftId) {
  const shift = db.getShiftById(shiftId);
  if (shift) {
    createTaskForShift(shift);
  } else {
    removeTaskForShift(shiftId);
  }
}

/**
 * 初始化调度器
 */
function init() {
  reloadAll();
}

module.exports = {
  init,
  reloadAll,
  onShiftUpdated,
  removeTaskForShift,
  renderTemplate,
};
