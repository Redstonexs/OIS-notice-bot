/**
 * OIS 排班提醒机器人 - 主应用逻辑
 * 处理 Tab 切换、全局状态、API 请求封装、群成员侧边栏
 */

// ==================== 全局状态 ====================
const AppState = {
  members: [],
  shifts: [],
  templates: [],
  settings: {},
  currentTab: 'schedule',
};

// ==================== API 封装 ====================
const API = {
  async request(url, options = {}) {
    try {
      const resp = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
      });
      const data = await resp.json();
      if (!data.success) {
        throw new Error(data.error || '请求失败');
      }
      return data;
    } catch (err) {
      console.error(`[API] ${url} 错误:`, err);
      throw err;
    }
  },

  // 成员
  getMembers: () => API.request('/api/members'),
  syncMembers: (groupId) =>
    API.request('/api/members/sync', {
      method: 'POST',
      body: JSON.stringify({ group_id: groupId }),
    }),

  // 排班
  getShifts: () => API.request('/api/shifts'),
  createShift: (data) =>
    API.request('/api/shifts', { method: 'POST', body: JSON.stringify(data) }),
  updateShift: (id, data) =>
    API.request(`/api/shifts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteShift: (id) =>
    API.request(`/api/shifts/${id}`, { method: 'DELETE' }),
  updateShiftMembers: (id, userIds) =>
    API.request(`/api/shifts/${id}/members`, {
      method: 'PUT',
      body: JSON.stringify({ user_ids: userIds }),
    }),

  // 模板
  getTemplates: () => API.request('/api/templates'),
  createTemplate: (data) =>
    API.request('/api/templates', { method: 'POST', body: JSON.stringify(data) }),
  updateTemplate: (id, data) =>
    API.request(`/api/templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteTemplate: (id) =>
    API.request(`/api/templates/${id}`, { method: 'DELETE' }),
  previewTemplate: (id) =>
    API.request(`/api/templates/${id}/preview`, { method: 'POST' }),

  // 设置
  getSettings: () => API.request('/api/settings'),
  saveSettings: (data) =>
    API.request('/api/settings', { method: 'PUT', body: JSON.stringify(data) }),
  testConnection: () =>
    API.request('/api/settings/test-connection', { method: 'POST' }),
};

// ==================== Toast 通知 ====================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ==================== Tab 切换 ====================
function initTabs() {
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const tab = item.dataset.tab;
      switchTab(tab);
    });
  });
}

function switchTab(tab) {
  AppState.currentTab = tab;

  // 更新导航高亮
  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.tab === tab);
  });

  // 切换内容面板
  document.querySelectorAll('.tab-content').forEach((el) => {
    el.classList.toggle('active', el.id === `tab-${tab}`);
  });

  // 切换时显示/隐藏成员侧边栏
  const membersPanel = document.getElementById('sidebar-members');
  membersPanel.style.display = tab === 'schedule' ? 'flex' : 'none';
}

// ==================== 群成员侧边栏 ====================
function renderMembersList() {
  const list = document.getElementById('members-list');
  const members = AppState.members;

  if (members.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">👥</span>
        <p>暂无成员数据</p>
        <p class="empty-hint">请先在设置中配置群号<br>然后点击上方刷新按钮同步</p>
      </div>
    `;
    return;
  }

  list.innerHTML = members
    .map(
      (m) => `
    <div class="member-card" draggable="true" data-user-id="${m.user_id}"
         data-name="${m.card || m.nickname}">
      <div class="member-avatar">
        <img src="${m.avatar_url || ''}" alt="" onerror="this.parentElement.textContent='${(m.card || m.nickname || '?').charAt(0)}'">
      </div>
      <div class="member-info">
        <div class="member-name">${m.card || m.nickname}</div>
        <div class="member-role ${m.role}">${
        m.role === 'owner' ? '👑 群主' : m.role === 'admin' ? '🛡️ 管理员' : '成员'
      }</div>
      </div>
    </div>
  `
    )
    .join('');

  // 添加拖拽事件
  initMemberDragEvents();
}

function initMemberDragEvents() {
  document.querySelectorAll('.member-card').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', card.dataset.userId);
      e.dataTransfer.setData('member-name', card.dataset.name);
      e.dataTransfer.effectAllowed = 'copy';
      card.classList.add('dragging');
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      // 清除所有 drag-over 状态
      document.querySelectorAll('.grid-cell.drag-over').forEach((cell) => {
        cell.classList.remove('drag-over');
      });
    });
  });
}

function initMemberSearch() {
  const searchInput = document.getElementById('member-search');
  searchInput.addEventListener('input', () => {
    const query = searchInput.value.toLowerCase();
    document.querySelectorAll('.member-card').forEach((card) => {
      const name = card.dataset.name.toLowerCase();
      card.style.display = name.includes(query) ? '' : 'none';
    });
  });
}

async function syncMembers() {
  try {
    const groupId = AppState.settings.groupId;
    if (!groupId) {
      showToast('请先在设置中配置群号', 'error');
      return;
    }

    showToast('正在同步群成员...', 'info');
    const resp = await API.syncMembers(groupId);
    AppState.members = resp.data;
    renderMembersList();
    showToast(`同步完成，共 ${resp.data.length} 名成员`, 'success');
  } catch (err) {
    showToast(`同步失败: ${err.message}`, 'error');
  }
}

// ==================== 设置页面 ====================
async function loadSettings() {
  try {
    const resp = await API.getSettings();
    AppState.settings = resp.data;

    document.getElementById('setting-napcat-url').value = resp.data.napcatUrl || '';
    document.getElementById('setting-napcat-token').value = '';
    document.getElementById('setting-group-id').value = resp.data.groupId || '';
  } catch (err) {
    console.error('加载设置失败:', err);
  }
}

function initSettingsEvents() {
  // 保存设置
  document.getElementById('btn-save-settings').addEventListener('click', async () => {
    try {
      const napcatUrl = document.getElementById('setting-napcat-url').value.trim();
      const napcatToken = document.getElementById('setting-napcat-token').value.trim();
      const groupId = document.getElementById('setting-group-id').value.trim();

      const payload = { groupId };
      if (napcatUrl) payload.napcatUrl = napcatUrl;
      if (napcatToken) payload.napcatToken = napcatToken;

      await API.saveSettings(payload);
      AppState.settings.groupId = groupId;
      showToast('设置已保存', 'success');
    } catch (err) {
      showToast(`保存失败: ${err.message}`, 'error');
    }
  });

  // 测试连接
  document.getElementById('btn-test-connection').addEventListener('click', async () => {
    const resultEl = document.getElementById('test-result');
    resultEl.textContent = '测试中...';
    resultEl.className = 'test-result';

    try {
      const resp = await API.testConnection();
      if (resp.data.success) {
        resultEl.textContent = `✅ 连接成功 (${resp.data.data.nickname})`;
        resultEl.className = 'test-result success';

        // 更新连接状态
        updateConnectionStatus(true, resp.data.data.nickname);
      } else {
        resultEl.textContent = `❌ 连接失败: ${resp.data.error}`;
        resultEl.className = 'test-result error';
        updateConnectionStatus(false);
      }
    } catch (err) {
      resultEl.textContent = `❌ 连接失败: ${err.message}`;
      resultEl.className = 'test-result error';
      updateConnectionStatus(false);
    }
  });

  // 同步成员
  document.getElementById('btn-sync-members').addEventListener('click', syncMembers);
}

function updateConnectionStatus(online, nickname = '') {
  const statusEl = document.getElementById('connection-status');
  statusEl.innerHTML = `
    <span class="status-dot ${online ? 'online' : 'offline'}"></span>
    <span class="status-text">${online ? `已连接 ${nickname}` : '未连接'}</span>
  `;
}

// ==================== 高亮当天 ====================
function highlightToday() {
  const today = new Date().getDay(); // 0=日, 1=一, 6=六
  document.querySelectorAll('.grid-day').forEach((el) => {
    if (parseInt(el.dataset.day) === today) {
      el.classList.add('today');
    }
  });
}

// ==================== 初始化 ====================
async function initApp() {
  initTabs();
  initMemberSearch();
  initSettingsEvents();
  highlightToday();

  // 加载所有数据
  try {
    await loadSettings();

    const [membersResp, shiftsResp, templatesResp] = await Promise.all([
      API.getMembers(),
      API.getShifts(),
      API.getTemplates(),
    ]);

    AppState.members = membersResp.data;
    AppState.shifts = shiftsResp.data;
    AppState.templates = templatesResp.data;

    renderMembersList();
    renderScheduleGrid();
    renderTemplatesList();

    // 测试连接
    try {
      const connResp = await API.testConnection();
      if (connResp.data.success) {
        updateConnectionStatus(true, connResp.data.data.nickname);
      }
    } catch (e) {
      // 连接失败没关系
    }
  } catch (err) {
    console.error('初始化失败:', err);
    showToast('部分数据加载失败，请刷新重试', 'error');
  }
}

// DOM 就绪后启动
document.addEventListener('DOMContentLoaded', initApp);
