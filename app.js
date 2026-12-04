(() => {
  'use strict';

  const STORAGE_KEY = 'ski-lesson-log-v1';
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const STATUS_LABEL = { pending: '待上课', done: '已上课', cancelled: '已取消' };

  const $ = (id) => document.getElementById(id);
  const form = $('lessonForm');

  let lessons = load();
  let statusFilter = 'all';
  let monthFilter = 'all';

  // ---------- 存储 ----------
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data : [];
    } catch (e) {
      return [];
    }
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lessons));
    } catch (e) {
      alert('保存失败：浏览器存储不可用。请先导出备份。');
    }
  }

  // ---------- 工具 ----------
  // 用 年/月/日 构造本地日期，避免时区导致星期偏一天
  function weekdayOf(dateStr) {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return '';
    return WEEKDAYS[new Date(y, m - 1, d).getDay()];
  }
  const num = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  const money = (n) => '¥' + (Math.round(n * 100) / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  const costOf = (l) => num(l.venueCost) + num(l.ticketCost);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const todayStr = () => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  };

  // ---------- 表单 ----------
  function updateWeekdayPreview() {
    $('weekdayPreview').textContent = weekdayOf($('date').value);
  }

  function resetForm() {
    form.reset();
    $('editId').value = '';
    $('date').value = todayStr();
    $('status').value = 'pending';
    $('formTitle').textContent = '新增约课';
    $('submitBtn').textContent = '保存';
    $('cancelEdit').hidden = true;
    updateWeekdayPreview();
  }

  function startEdit(id) {
    const l = lessons.find((x) => x.id === id);
    if (!l) return;
    $('editId').value = l.id;
    $('date').value = l.date;
    $('resort').value = l.resort;
    $('student').value = l.student;
    $('fee').value = l.fee;
    $('venueCost').value = l.venueCost || '';
    $('ticketCost').value = l.ticketCost || '';
    $('status').value = l.status;
    $('note').value = l.note || '';
    $('formTitle').textContent = '编辑约课';
    $('submitBtn').textContent = '更新';
    $('cancelEdit').hidden = false;
    updateWeekdayPreview();
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = {
      date: $('date').value,
      resort: $('resort').value.trim(),
      student: $('student').value.trim(),
      fee: num($('fee').value),
      venueCost: num($('venueCost').value),
      ticketCost: num($('ticketCost').value),
      status: $('status').value,
      note: $('note').value.trim(),
    };
    if (!data.date || !data.resort || !data.student) return;

    const editId = $('editId').value;
    if (editId) {
      const i = lessons.findIndex((x) => x.id === editId);
      if (i > -1) lessons[i] = { ...lessons[i], ...data };
    } else {
      lessons.push({ id: uid(), createdAt: Date.now(), ...data });
    }
    save();
    resetForm();
    render();
  });

  $('cancelEdit').addEventListener('click', resetForm);
  $('date').addEventListener('input', updateWeekdayPreview);
  $('date').addEventListener('change', updateWeekdayPreview);

  // ---------- 筛选 ----------
  $('statusTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-status]');
    if (!btn) return;
    statusFilter = btn.dataset.status;
    [...$('statusTabs').children].forEach((b) => b.classList.toggle('active', b === btn));
    renderList();
  });
  $('monthFilter').addEventListener('change', (e) => {
    monthFilter = e.target.value;
    render();
  });

  function inMonth(l) {
    return monthFilter === 'all' || (l.date || '').slice(0, 7) === monthFilter;
  }

  // ---------- 渲染 ----------
  function renderMonthOptions() {
    const months = [...new Set(lessons.map((l) => (l.date || '').slice(0, 7)).filter(Boolean))].sort().reverse();
    if (monthFilter !== 'all' && !months.includes(monthFilter)) monthFilter = 'all';
    $('monthFilter').innerHTML =
      `<option value="all">全部月份</option>` +
      months.map((m) => {
        const [y, mo] = m.split('-');
        return `<option value="${m}" ${m === monthFilter ? 'selected' : ''}>${y}年${Number(mo)}月</option>`;
      }).join('');
  }

  function renderSummary() {
    const scope = lessons.filter(inMonth);
    const done = scope.filter((l) => l.status === 'done');
    const fee = done.reduce((s, l) => s + num(l.fee), 0);
    const cost = done.reduce((s, l) => s + costOf(l), 0);
    $('sumFee').textContent = money(fee);
    $('sumCost').textContent = money(cost);
    $('sumProfit').textContent = money(fee - cost);

    const pending = scope.filter((l) => l.status === 'pending');
    const pendingFee = pending.reduce((s, l) => s + num(l.fee), 0);
    const cancelled = scope.filter((l) => l.status === 'cancelled').length;
    $('counts').textContent =
      `已上课 ${done.length} 节 · 待上课 ${pending.length} 节（预计收费 ${money(pendingFee)}）· 已取消 ${cancelled} 节`;
  }

  function renderDatalists() {
    const uniq = (key) => [...new Set(lessons.map((l) => l[key]).filter(Boolean))];
    $('resortList').innerHTML = uniq('resort').map((v) => `<option value="${esc(v)}">`).join('');
    $('studentList').innerHTML = uniq('student').map((v) => `<option value="${esc(v)}">`).join('');
  }

  function renderList() {
    const rows = lessons
      .filter(inMonth)
      .filter((l) => statusFilter === 'all' || l.status === statusFilter)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));

    if (!rows.length) {
      $('list').innerHTML = `<div class="empty">暂无记录</div>`;
      return;
    }

    $('list').innerHTML = rows.map((l) => {
      const cost = costOf(l);
      const costParts = [];
      if (num(l.venueCost)) costParts.push(`场地费 ${money(num(l.venueCost))}`);
      if (num(l.ticketCost)) costParts.push(`雪票 ${money(num(l.ticketCost))}`);
      const statusBtns = [];
      if (l.status !== 'done') statusBtns.push(`<button class="mark-done" data-act="done">✓ 已上课</button>`);
      if (l.status !== 'cancelled') statusBtns.push(`<button class="mark-cancel" data-act="cancelled">取消</button>`);
      if (l.status !== 'pending') statusBtns.push(`<button class="mark-pending" data-act="pending">改回待上课</button>`);

      return `
      <div class="item ${l.status}" data-id="${l.id}">
        <div class="item-top">
          <span class="item-date">${esc(l.date)}<span class="wd">${weekdayOf(l.date)}</span></span>
          <span class="badge ${l.status}">${STATUS_LABEL[l.status] || ''}</span>
        </div>
        <div class="item-main"><strong>${esc(l.student)}</strong><span class="resort">📍 ${esc(l.resort)}</span></div>
        <div class="item-money">
          <span>收费 <b>${money(num(l.fee))}</b></span>
          <span>成本 <b>${money(cost)}</b>${costParts.length ? `（${costParts.join(' + ')}）` : ''}</span>
          <span class="profit">净收入 <b>${money(num(l.fee) - cost)}</b></span>
        </div>
        ${l.note ? `<div class="item-note">备注：${esc(l.note)}</div>` : ''}
        <div class="item-actions">
          ${statusBtns.join('')}
          <button data-act="edit">编辑</button>
          <button class="del" data-act="delete">删除</button>
        </div>
      </div>`;
    }).join('');
  }

  $('list').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.closest('.item').dataset.id;
    const act = btn.dataset.act;
    const l = lessons.find((x) => x.id === id);
    if (!l) return;

    if (act === 'edit') return startEdit(id);
    if (act === 'delete') {
      if (!confirm(`确定删除 ${l.date} ${l.student} 的记录吗？`)) return;
      lessons = lessons.filter((x) => x.id !== id);
      if ($('editId').value === id) resetForm();
    } else {
      l.status = act;
    }
    save();
    render();
  });

  function render() {
    renderMonthOptions();
    renderSummary();
    renderDatalists();
    renderList();
  }

  // ---------- 导出 / 导入 ----------
  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  $('exportCsv').addEventListener('click', () => {
    const header = ['日期', '星期', '雪场', '学员', '收费', '场地费', '雪票', '成本合计', '净收入', '状态', '备注'];
    const cell = (v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = lessons
      .filter(inMonth)
      .slice()
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
      .map((l) => [
        l.date, weekdayOf(l.date), l.resort, l.student,
        num(l.fee), num(l.venueCost), num(l.ticketCost), costOf(l), num(l.fee) - costOf(l),
        STATUS_LABEL[l.status], l.note,
      ].map(cell).join(','));
    // 加 BOM，Excel 打开中文不乱码
    download(`滑雪约课_${monthFilter === 'all' ? '全部' : monthFilter}.csv`, '﻿' + [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8');
  });

  $('exportJson').addEventListener('click', () => {
    download(`滑雪约课备份_${todayStr()}.json`, JSON.stringify(lessons, null, 2), 'application/json');
  });

  $('importJson').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data)) throw new Error('格式不对');
      const valid = data.filter((l) => l && l.date && l.student);
      if (!confirm(`备份里有 ${valid.length} 条记录。\n确定：合并到现有记录\n（相同的记录不会重复）`)) return;
      const map = new Map(lessons.map((l) => [l.id, l]));
      valid.forEach((l) => {
        const id = l.id || uid();
        map.set(id, { status: 'pending', ...l, id });
      });
      lessons = [...map.values()];
      save();
      render();
    } catch (err) {
      alert('导入失败：文件不是有效的备份。');
    }
  });

  // ---------- 启动 ----------
  resetForm();
  render();
})();
