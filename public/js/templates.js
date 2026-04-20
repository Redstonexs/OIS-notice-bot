/**
 * OIS 排班提醒机器人 - 模板管理 UI
 * 模板 CRUD、变量插入、实时预览
 */

// ==================== 模板列表渲染 ====================

function renderTemplatesList() {
  const grid = document.getElementById('templates-grid');
  const templates = AppState.templates;

  if (templates.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1">
        <span class="empty-icon">📝</span>
        <p>暂无消息模板</p>
        <p class="empty-hint">点击上方「新建模板」创建第一个提醒模板</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = templates
    .map(
      (tpl) => `
    <div class="template-card" data-template-id="${tpl.id}">
      <div class="template-card-header">
        <span class="template-card-name">${escapeHtml(tpl.name)}</span>
        <div class="template-card-actions">
          <button class="btn btn-sm btn-secondary" onclick="openEditTemplateModal(${tpl.id})" title="编辑">✏️ 编辑</button>
          <button class="btn btn-sm btn-danger" onclick="deleteTemplate(${tpl.id})" title="删除">🗑️</button>
        </div>
      </div>
      <div class="template-card-content">${escapeHtml(tpl.content)}</div>
      <div class="template-card-meta">
        创建于 ${formatDate(tpl.created_at)}
      </div>
    </div>
  `
    )
    .join('');
}

// ==================== 模板弹窗（新建/编辑） ====================

function openTemplateModal() {
  const modal = document.getElementById('modal-template');
  document.getElementById('modal-template-title').textContent = '新建模板';
  document.getElementById('template-edit-id').value = '';
  document.getElementById('template-name').value = '';
  document.getElementById('template-content').value = '';
  document.getElementById('template-preview').innerHTML =
    '<p class="empty-hint">编辑内容后将在此显示预览</p>';

  modal.classList.add('show');
}

function openEditTemplateModal(templateId) {
  const tpl = AppState.templates.find((t) => t.id === templateId);
  if (!tpl) return;

  const modal = document.getElementById('modal-template');
  document.getElementById('modal-template-title').textContent = '编辑模板';
  document.getElementById('template-edit-id').value = tpl.id;
  document.getElementById('template-name').value = tpl.name;
  document.getElementById('template-content').value = tpl.content;

  // 渲染预览
  updateTemplatePreview(tpl.content);

  modal.classList.add('show');
}

function closeTemplateModal() {
  document.getElementById('modal-template').classList.remove('show');
}

async function saveTemplate() {
  const editId = document.getElementById('template-edit-id').value;
  const name = document.getElementById('template-name').value.trim();
  const content = document.getElementById('template-content').value.trim();

  if (!name) {
    showToast('请输入模板名称', 'error');
    return;
  }
  if (!content) {
    showToast('请输入模板内容', 'error');
    return;
  }

  try {
    if (editId) {
      await API.updateTemplate(editId, { name, content });
      showToast('模板已更新', 'success');
    } else {
      await API.createTemplate({ name, content });
      showToast('模板已创建', 'success');
    }

    closeTemplateModal();

    // 刷新
    const resp = await API.getTemplates();
    AppState.templates = resp.data;
    renderTemplatesList();
  } catch (err) {
    showToast(`保存失败: ${err.message}`, 'error');
  }
}

async function deleteTemplate(templateId) {
  if (!confirm('确定要删除此模板吗？')) return;

  try {
    await API.deleteTemplate(templateId);

    const resp = await API.getTemplates();
    AppState.templates = resp.data;
    renderTemplatesList();

    showToast('模板已删除', 'success');
  } catch (err) {
    showToast(`删除失败: ${err.message}`, 'error');
  }
}

// ==================== 模板预览 ====================

function updateTemplatePreview(content) {
  const previewEl = document.getElementById('template-preview');
  if (!content) {
    previewEl.innerHTML = '<p class="empty-hint">编辑内容后将在此显示预览</p>';
    return;
  }

  // 用示例数据替换变量
  let rendered = content;
  const sampleData = {
    member: '张三, 李四',
    shift_name: '早班',
    start_time: '08:00',
    end_time: '12:00',
    date: '2025-01-01 周三',
  };

  for (const [key, value] of Object.entries(sampleData)) {
    rendered = rendered.replace(
      new RegExp(`\\{${key}\\}`, 'g'),
      `<span style="color: var(--primary-light); font-weight: 600">${value}</span>`
    );
  }

  previewEl.innerHTML = rendered.replace(/\n/g, '<br>');
}

// ==================== 变量点击插入 ====================

function initVariableTags() {
  document.querySelectorAll('.variable-tags .tag').forEach((tag) => {
    tag.addEventListener('click', () => {
      const varText = tag.dataset.var;
      const textarea = document.getElementById('template-content');

      // 只在模板编辑弹窗打开时插入
      const modal = document.getElementById('modal-template');
      if (!modal.classList.contains('show')) return;

      // 在光标位置插入
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;
      textarea.value = text.substring(0, start) + varText + text.substring(end);
      textarea.selectionStart = textarea.selectionEnd = start + varText.length;
      textarea.focus();

      // 更新预览
      updateTemplatePreview(textarea.value);
    });
  });
}

// ==================== 工具函数 ====================

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ==================== 事件绑定 ====================

document.addEventListener('DOMContentLoaded', () => {
  // 新建模板
  document.getElementById('btn-add-template').addEventListener('click', openTemplateModal);

  // 模板弹窗
  document.getElementById('modal-template-close').addEventListener('click', closeTemplateModal);
  document.getElementById('modal-template-cancel').addEventListener('click', closeTemplateModal);
  document.getElementById('modal-template-save').addEventListener('click', saveTemplate);
  document.getElementById('modal-template').addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-overlay')) closeTemplateModal();
  });

  // 实时预览
  document.getElementById('template-content').addEventListener('input', (e) => {
    updateTemplatePreview(e.target.value);
  });

  // 变量标签点击
  initVariableTags();
});
