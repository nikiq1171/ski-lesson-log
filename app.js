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
    renderCalendar();
  });
  $('monthFilter').addEventListener('change', (e) => {
    monthFilter = e.target.value;
    if (monthFilter !== 'all') {
      if ((selectedDay || '').slice(0, 7) !== monthFilter) selectedDay = null;
      calYM = monthFilter;
    }
    render();
  });

  function inMonth(l) {
    return monthFilter === 'all' || (l.date || '').slice(0, 7) === monthFilter;
  }

  // ---------- 渲染 ----------
  function renderMonthOptions() {
    const set = new Set(lessons.map((l) => (l.date || '').slice(0, 7)).filter(Boolean));
    if (monthFilter !== 'all') set.add(monthFilter); // 日历翻到没有课的月份也保留
    const months = [...set].sort().reverse();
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

    // 预计 = 所有未取消的（已上课 + 待上课）
    const active = scope.filter((l) => l.status !== 'cancelled');
    const expFee = active.reduce((s, l) => s + num(l.fee), 0);
    const expCost = active.reduce((s, l) => s + costOf(l), 0);
    $('expFee').textContent = money(expFee);
    $('expCost').textContent = money(expCost);
    $('expProfit').textContent = money(expFee - expCost);

    const pending = scope.filter((l) => l.status === 'pending').length;
    const cancelled = scope.filter((l) => l.status === 'cancelled').length;
    $('counts').textContent = `已上课 ${done.length} 节 · 待上课 ${pending} 节 · 已取消 ${cancelled} 节`;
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

    $('list').innerHTML = rows.length ? rows.map(itemHtml).join('') : `<div class="empty">暂无记录</div>`;
  }

  function itemHtml(l) {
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
  }

  // ---------- 日历 ----------
  let view = 'list';
  let calYM = todayStr().slice(0, 7); // 'YYYY-MM'
  let selectedDay = todayStr();

  const ymOf = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
  const dayStr = (y, m, d) => `${ymOf(y, m)}-${String(d).padStart(2, '0')}`;

  function shiftMonth(delta) {
    let [y, m] = calYM.split('-').map(Number);
    m += delta;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    setCalMonth(ymOf(y, m));
  }

  // 日历月份与顶部汇总的月份同步
  function setCalMonth(ym, keepSelected) {
    calYM = ym;
    if (!keepSelected && (selectedDay || '').slice(0, 7) !== ym) {
      selectedDay = todayStr().slice(0, 7) === ym ? todayStr() : null;
    }
    monthFilter = ym;
    render();
  }

  function renderCalendar() {
    if (view !== 'calendar') return;
    const [y, m] = calYM.split('-').map(Number);
    $('calTitle').textContent = `${y}年${m}月`;

    const byDay = {};
    lessons
      .filter((l) => statusFilter === 'all' || l.status === statusFilter)
      .forEach((l) => (byDay[l.date] = byDay[l.date] || []).push(l));
    const order = { done: 0, pending: 1, cancelled: 2 };
    Object.values(byDay).forEach((arr) => arr.sort((a, b) => order[a.status] - order[b.status]));

    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7; // 周一为第一列
    const daysInMonth = new Date(y, m, 0).getDate();
    const total = Math.ceil((lead + daysInMonth) / 7) * 7;
    const today = todayStr();

    let html = '';
    for (let i = 0; i < total; i++) {
      const dt = new Date(y, m - 1, 1 - lead + i);
      const ds = dayStr(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      const items = byDay[ds] || [];
      const cls = ['cal-cell'];
      if (dt.getMonth() !== m - 1) cls.push('other');
      if (ds === today) cls.push('today');
      if (ds === selectedDay) cls.push('selected');
      const chips = items.slice(0, 3).map((l) => `<span class="chip ${l.status}">${esc(l.student)}</span>`).join('');
      const more = items.length > 3 ? `<span class="chip-more">+${items.length - 3}</span>` : '';
      const dayFee = items.filter((l) => l.status !== 'cancelled').reduce((s, l) => s + num(l.fee), 0);
      html += `<button type="button" class="${cls.join(' ')}" data-day="${ds}">
        <span class="dnum">${dt.getDate()}</span>${chips}${more}
        ${dayFee ? `<span class="day-fee">${money(dayFee)}</span>` : ''}
      </button>`;
    }
    $('calGrid').innerHTML = html;
    renderDayDetail(byDay);
  }

  function renderDayDetail(byDay) {
    if (!selectedDay) { $('dayDetail').innerHTML = ''; return; }
    const items = byDay[selectedDay] || [];
    const [, mo, d] = selectedDay.split('-').map(Number);
    $('dayDetail').innerHTML = `
      <div class="day-detail-head">
        <h3>${mo}月${d}日 ${weekdayOf(selectedDay)} · ${items.length} 节</h3>
        <button type="button" class="btn" data-add-day="${selectedDay}">＋ 这天约课</button>
      </div>
      ${items.length ? items.map(itemHtml).join('') : '<div class="empty">这天没有课</div>'}`;
  }

  $('calGrid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-day]');
    if (!cell) return;
    const ds = cell.dataset.day;
    selectedDay = ds;
    if (ds.slice(0, 7) !== calYM) setCalMonth(ds.slice(0, 7), true);
    else renderCalendar();
  });
  $('calPrev').addEventListener('click', () => shiftMonth(-1));
  $('calNext').addEventListener('click', () => shiftMonth(1));
  $('calToday').addEventListener('click', () => { selectedDay = todayStr(); setCalMonth(todayStr().slice(0, 7), true); });

  $('viewTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (!btn) return;
    view = btn.dataset.view;
    [...$('viewTabs').children].forEach((b) => b.classList.toggle('active', b === btn));
    $('list').hidden = view !== 'list';
    $('calendarView').hidden = view !== 'calendar';
    if (view === 'calendar') {
      // 切到日历时，月份跟随当前筛选；“全部月份”则显示本月
      setCalMonth(monthFilter !== 'all' ? monthFilter : calYM, true);
    } else {
      render();
    }
  });

  $('records').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add-day]');
    if (add) {
      resetForm();
      $('date').value = add.dataset.addDay;
      updateWeekdayPreview();
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('resort').focus({ preventScroll: true });
    }
  });

  $('records').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn || !btn.closest('.item')) return;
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
    renderCalendar();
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

  // ---------- 更新弹窗 ----------
  // 发新版本时：改 APP_VERSION，并在 CHANGELOG 最前面加一条。用户下次打开会自动弹出一次。
  const APP_VERSION = '1.2.0';
  const CHANGELOG = [
    {
      version: '1.2.0',
      date: '2026-12-04',
      items: [
        '汇总新增「预计收费 / 预计成本 / 预计收入」',
        '预计 = 已上课 + 待上课，不含已取消的课',
      ],
    },
    {
      version: '1.1.0',
      date: '2026-12-04',
      items: [
        '新增「日历」月视图：在记录里切换「列表 / 日历」',
        '日历按颜色区分状态：橙色待上课、绿色已上课、灰色已取消',
        '点某一天查看当天的课，可直接「＋ 这天约课」',
        '日历翻月时，顶部汇总跟着显示当月收入',
      ],
    },
    {
      version: '1.0.0',
      date: '2026-12-04',
      items: ['约课记录、自动星期、收费与成本、状态切换、月度汇总、导出与备份'],
    },
  ];
  const SEEN_KEY = 'ski-lesson-log-seen-version';

  function showUpdate() {
    const [latest, ...older] = CHANGELOG;
    $('updateBody').innerHTML = `
      <div class="ver">v${latest.version} · ${latest.date}</div>
      <ul>${latest.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      ${older.map((c) => `<div class="old"><b>v${c.version}</b> ${c.items.map(esc).join('；')}</div>`).join('')}`;
    $('updateModal').hidden = false;
  }
  function closeUpdate() {
    $('updateModal').hidden = true;
    try { localStorage.setItem(SEEN_KEY, APP_VERSION); } catch (e) {}
  }
  $('closeUpdate').addEventListener('click', closeUpdate);
  $('updateModal').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeUpdate(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('updateModal').hidden) closeUpdate(); });
  $('showUpdate').addEventListener('click', showUpdate);
  $('versionLabel').textContent = 'v' + APP_VERSION;

  // ---------- 启动 ----------
  resetForm();
  render();

  let seen = null;
  try { seen = localStorage.getItem(SEEN_KEY); } catch (e) {}
  if (seen !== APP_VERSION) showUpdate();
})();
