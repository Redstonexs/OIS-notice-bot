/**
 * OIS 排班提醒机器人 - 排班表交互逻辑
 * 周视图网格、班次 CRUD、拖拽分配、勾选分配
 */

// ==================== 排班网格渲染 ====================

const DAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // 显示顺序：周一到周日

function renderScheduleGrid() {
  const gridBody = document.getElementById('grid-body');
  const shifts = AppState.shifts;

  // 按时间段分组
  const timeGroups = groupShiftsByTime(shifts);
  const timeSlots = Object.keys(timeGroups).sort();

  if (timeSlots.length === 0) {
    // 显示空状态 + 每天一个添加入口
    gridBody.innerHTML = `
      <div class="schedule-empty-row">
        <div class="grid-time-label" style="opacity:0">-</div>
        ${DAY_ORDER.map(
          (day) => `
          <div class="grid-cell" data-day="${day}"
               ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)"
               ondrop="handleDrop(event, ${day})">
            <button class="grid-cell-add" onclick="openShiftModal(${day})" style="opacity:1" title="添加班次">
              +
            </button>
          </div>
        `
        ).join('')}
      </div>
    `;
    return;
  }

  gridBody.innerHTML = timeSlots
    .map((time) => {
      return `
      <div class="grid-row">
        <div class="grid-time-label">${time}</div>
        ${DAY_ORDER.map((day) => {
          const cellShifts = (timeGroups[time] || []).filter(
            (s) => s.day_of_week === day
          );
          return `
          <div class="grid-cell" data-day="${day}" data-time="${time}"
               ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)"
               ondrop="handleDrop(event, ${day})">
            ${cellShifts.map((s) => renderShiftCard(s)).join('')}
            <button class="grid-cell-add" onclick="openShiftModal(${day}, '${time}')" title="添加班次">
              +
            </button>
          </div>
        `;
        }).join('')}
      </div>
    `;
    })
    .join('');
}

/**
 * 按时间段分组（使用 start_time 作为 key）
 */
function groupShiftsByTime(shifts) {
  const groups = {};
  for (const shift of shifts) {
    const key = `${shift.start_time}-${shift.end_time}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(shift);
  }
  return groups;
}

/**
 * 渲染班次卡片
 */
function renderShiftCard(shift) {
  const membersHtml = (shift.members || [])
    .map(
      (m) => `
    <span class="shift-member-chip">
      ${m.card || m.nickname}
      <button class="remove-member" onclick="event.stopPropagation(); removeMemberFromShift(${shift.id}, '${m.user_id}')" title="移除">×</button>
    </span>
  `
    )
    .join('');

  return `
    <div class="shift-card" style="border-left-color: ${shift.color || '#6366f1'}"
         data-shift-id="${shift.id}" onclick="openAssignModal(${shift.id})">
      <div class="shift-card-header">
        <span class="shift-card-name">${shift.name}</span>
        <div class="shift-card-actions">
          <button onclick="event.stopPropagation(); openEditShiftModal(${shift.id})" title="编辑">✏️</button>
          <button onclick="event.stopPropagation(); deleteShift(${shift.id})" title="删除">🗑️</button>
        </div>
      </div>
      <div class="shift-card-time">⏰ ${shift.start_time} - ${shift.end_time}</div>
      <div class="shift-card-remind">🔔 提前 ${shift.remind_before} 分钟提醒 · ${shift.template_name || '默认模板'}</div>
      <div class="shift-card-members">
        ${membersHtml}
        <button class="shift-add-member-btn" onclick="event.stopPropagation(); openAssignModal(${shift.id})" title="分配成员">+</button>
      </div>
    </div>
  `;
}

// ==================== 拖拽处理 ====================

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  e.currentTarget.classList.add('drag-over');
}

function handleDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}

async function handleDrop(e, day) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');

  const userId = e.dataTransfer.getData('text/plain');
  if (!userId) return;

  // 找到这个格子里的班次
  const cell = e.currentTarget;
  const shiftCards = cell.querySelectorAll('.shift-card');

  if (shiftCards.length === 0) {
    // 没有班次，先创建一个
    showToast('请先创建班次再拖拽成员', 'info');
    return;
  }

  if (shiftCards.length === 1) {
    // 只有一个班次，直接添加
    const shiftId = parseInt(shiftCards[0].dataset.shiftId);
    await addMemberToShift(shiftId, userId);
  } else {
    // 多个班次，让用户选择（添加到第一个)
    const shiftId = parseInt(shiftCards[0].dataset.shiftId);
    await addMemberToShift(shiftId, userId);
  }
}

async function addMemberToShift(shiftId, userId) {
  try {
    const shift = AppState.shifts.find((s) => s.id === shiftId);
    if (!shift) return;

    // 检查是否已分配
    if (shift.members && shift.members.some((m) => m.user_id === userId)) {
      showToast('该成员已在此班次中', 'info');
      return;
    }

    const currentIds = (shift.members || []).map((m) => m.user_id);
    currentIds.push(userId);

    await API.updateShiftMembers(shiftId, currentIds);

    // 刷新数据
    const resp = await API.getShifts();
    AppState.shifts = resp.data;
    renderScheduleGrid();

    const member = AppState.members.find((m) => m.user_id === userId);
    showToast(`已将 ${member?.card || member?.nickname || userId} 添加到班次`, 'success');
  } catch (err) {
    showToast(`添加失败: ${err.message}`, 'error');
  }
}

async function removeMemberFromShift(shiftId, userId) {
  try {
    const shift = AppState.shifts.find((s) => s.id === shiftId);
    if (!shift) return;

    const currentIds = (shift.members || [])
      .map((m) => m.user_id)
      .filter((id) => id !== userId);

    await API.updateShiftMembers(shiftId, currentIds);

    // 刷新
    const resp = await API.getShifts();
    AppState.shifts = resp.data;
    renderScheduleGrid();

    showToast('已移除成员', 'success');
  } catch (err) {
    showToast(`移除失败: ${err.message}`, 'error');
  }
}

// ==================== 班次弹窗（新建/编辑） ====================

function openShiftModal(day, time) {
  const modal = document.getElementById('modal-shift');
  document.getElementById('modal-shift-title').textContent = '新建班次';
  document.getElementById('shift-edit-id').value = '';
  document.getElementById('shift-name').value = '';
  document.getElementById('shift-day').value = day !== undefined ? day : 1;
  document.getElementById('shift-color').value = '#6366f1';
  document.getElementById('shift-remind').value = 30;

  if (time) {
    const [start, end] = time.split('-');
    document.getElementById('shift-start').value = start || '08:00';
    document.getElementById('shift-end').value = end || '12:00';
  } else {
    document.getElementById('shift-start').value = '08:00';
    document.getElementById('shift-end').value = '12:00';
  }

  // 加载模板选项
  loadTemplateOptions();

  modal.classList.add('show');
}

function openEditShiftModal(shiftId) {
  const shift = AppState.shifts.find((s) => s.id === shiftId);
  if (!shift) return;

  const modal = document.getElementById('modal-shift');
  document.getElementById('modal-shift-title').textContent = '编辑班次';
  document.getElementById('shift-edit-id').value = shift.id;
  document.getElementById('shift-name').value = shift.name;
  document.getElementById('shift-day').value = shift.day_of_week;
  document.getElementById('shift-start').value = shift.start_time;
  document.getElementById('shift-end').value = shift.end_time;
  document.getElementById('shift-remind').value = shift.remind_before;
  document.getElementById('shift-color').value = shift.color || '#6366f1';

  loadTemplateOptions(shift.template_id);

  modal.classList.add('show');
}

function loadTemplateOptions(selectedId) {
  const select = document.getElementById('shift-template');
  select.innerHTML = '<option value="">使用默认模板</option>';

  for (const tpl of AppState.templates) {
    const opt = document.createElement('option');
    opt.value = tpl.id;
    opt.textContent = tpl.name;
    if (selectedId && tpl.id === selectedId) opt.selected = true;
    select.appendChild(opt);
  }
}

function closeShiftModal() {
  document.getElementById('modal-shift').classList.remove('show');
}

async function saveShift() {
  const editId = document.getElementById('shift-edit-id').value;
  const data = {
    name: document.getElementById('shift-name').value.trim(),
    day_of_week: parseInt(document.getElementById('shift-day').value),
    start_time: document.getElementById('shift-start').value,
    end_time: document.getElementById('shift-end').value,
    remind_before: parseInt(document.getElementById('shift-remind').value),
    template_id: document.getElementById('shift-template').value || null,
    color: document.getElementById('shift-color').value,
  };

  if (!data.name) {
    showToast('请输入班次名称', 'error');
    return;
  }

  try {
    if (editId) {
      await API.updateShift(editId, data);
      showToast('班次已更新', 'success');
    } else {
      await API.createShift(data);
      showToast('班次已创建', 'success');
    }

    closeShiftModal();

    // 刷新
    const resp = await API.getShifts();
    AppState.shifts = resp.data;
    renderScheduleGrid();
  } catch (err) {
    showToast(`保存失败: ${err.message}`, 'error');
  }
}

async function deleteShift(shiftId) {
  if (!confirm('确定要删除此班次吗？')) return;

  try {
    await API.deleteShift(shiftId);

    const resp = await API.getShifts();
    AppState.shifts = resp.data;
    renderScheduleGrid();

    showToast('班次已删除', 'success');
  } catch (err) {
    showToast(`删除失败: ${err.message}`, 'error');
  }
}

// ==================== 成员分配弹窗 ====================

function openAssignModal(shiftId) {
  const shift = AppState.shifts.find((s) => s.id === shiftId);
  if (!shift) return;

  const modal = document.getElementById('modal-assign');
  document.getElementById('modal-assign-title').textContent = `分配成员 - ${shift.name}`;
  document.getElementById('assign-shift-id').value = shiftId;

  const assignedIds = new Set((shift.members || []).map((m) => m.user_id));

  const grid = document.getElementById('assign-members-grid');
  grid.innerHTML = AppState.members
    .map(
      (m) => `
    <div class="assign-member-card ${assignedIds.has(m.user_id) ? 'selected' : ''}"
         data-user-id="${m.user_id}" onclick="toggleAssignMember(this)">
      <div class="assign-checkbox">${assignedIds.has(m.user_id) ? '✓' : ''}</div>
      <div class="member-avatar" style="width:28px;height:28px;font-size:0.65rem;">
        <img src="${m.avatar_url || ''}" alt="" onerror="this.parentElement.textContent='${(m.card || m.nickname || '?').charAt(0)}'">
      </div>
      <span class="assign-member-name">${m.card || m.nickname}</span>
    </div>
  `
    )
    .join('');

  // 搜索
  const searchInput = document.getElementById('assign-search');
  searchInput.value = '';
  searchInput.oninput = () => {
    const query = searchInput.value.toLowerCase();
    grid.querySelectorAll('.assign-member-card').forEach((card) => {
      const name = card.querySelector('.assign-member-name').textContent.toLowerCase();
      card.style.display = name.includes(query) ? '' : 'none';
    });
  };

  modal.classList.add('show');
}

function toggleAssignMember(cardEl) {
  cardEl.classList.toggle('selected');
  const checkbox = cardEl.querySelector('.assign-checkbox');
  checkbox.textContent = cardEl.classList.contains('selected') ? '✓' : '';
}

function closeAssignModal() {
  document.getElementById('modal-assign').classList.remove('show');
}

async function saveAssignment() {
  const shiftId = document.getElementById('assign-shift-id').value;
  const selectedCards = document.querySelectorAll('#assign-members-grid .assign-member-card.selected');
  const userIds = Array.from(selectedCards).map((c) => c.dataset.userId);

  try {
    await API.updateShiftMembers(shiftId, userIds);

    closeAssignModal();

    // 刷新
    const resp = await API.getShifts();
    AppState.shifts = resp.data;
    renderScheduleGrid();

    showToast('成员分配已更新', 'success');
  } catch (err) {
    showToast(`分配失败: ${err.message}`, 'error');
  }
}

// ==================== 事件绑定 ====================

document.addEventListener('DOMContentLoaded', () => {
  // 新建班次按钮
  document.getElementById('btn-add-shift').addEventListener('click', () => openShiftModal());

  // 班次弹窗
  document.getElementById('modal-shift-close').addEventListener('click', closeShiftModal);
  document.getElementById('modal-shift-cancel').addEventListener('click', closeShiftModal);
  document.getElementById('modal-shift-save').addEventListener('click', saveShift);
  document.getElementById('modal-shift').addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-overlay')) closeShiftModal();
  });

  // 分配弹窗
  document.getElementById('modal-assign-close').addEventListener('click', closeAssignModal);
  document.getElementById('modal-assign-cancel').addEventListener('click', closeAssignModal);
  document.getElementById('modal-assign-save').addEventListener('click', saveAssignment);
  document.getElementById('modal-assign').addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-overlay')) closeAssignModal();
  });
});
