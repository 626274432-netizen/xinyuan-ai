/* 氯碱能源化工数据集 · 四维数据工作台 —— 核心框架 */
const App = {
  pages: {}, charts: [], overview: null, settings: null, scene: null,
  route: { page: 'dashboard', param: '' }, ai: { open: false, msgs: [], busy: false },
};
window.App = App;

App.ICONS = {
  sodium: '<path d="M3 20h18M5 16V9h3v7zM11 16V4h3v12zM17 16v-6h3v6z"/>',
  dashboard: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="M12 15l3.5-4.5"/><path d="M3 19.5h18"/>',
  devices: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  compliance: '<path d="M5 21V4"/><path d="M5 4.5h12L14.5 8 17 11.5H5"/>',
  instruments: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  changes: '<path d="M4 7h13M13.5 3.8L16.8 7l-3.3 3.2"/><path d="M20 17H7M10.5 13.8L7.2 17l3.3 3.2"/>',
  warnings: '<path d="M12 3.8L21.5 20h-19L12 3.8z"/><path d="M12 10v4.2"/><circle cx="12" cy="17.1" r="0.7" fill="currentColor" stroke="none"/>',
  import: '<path d="M12 15.5V4M7.2 8.3L12 3.5l4.8 4.8"/><path d="M4 15.5v3A1.5 1.5 0 0 0 5.5 20h13A1.5 1.5 0 0 0 20 18.5v-3"/>',
  settings: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="16" cy="7" r="2.1"/><circle cx="9" cy="12" r="2.1"/><circle cx="14" cy="17" r="2.1"/>',
};
App.icon = function (key) {
  return `<svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${App.ICONS[key] || ''}</svg>`;
};
App.navGroups = [
  { group: '总览', items: [
    { key: 'dashboard', label: '数据驾驶舱', dim: '' },
    { key: 'sodium', label: '金属钠生产日报', dim: 'D4' },
    { key: 'warnings', label: '四维预警', dim: 'D4' }] },
  { group: '台账', items: [
    { key: 'devices', label: '设备全生命周期', dim: 'D1' },
    { key: 'instruments', label: '仪表安全', dim: 'D3' }] },
  { group: '合规', items: [
    { key: 'compliance', label: '履职与红线', dim: 'D2' },
    { key: 'changes', label: '变更与合规图谱', dim: '' }] },
  { group: '数据与配置', bottom: true, items: [
    { key: 'import', label: '台账导入', dim: '' },
    { key: 'settings', label: '设置 · 接口通道', dim: '' }] },
];
App.nav = App.navGroups.flatMap(g => g.items);

App.esc = function (s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
};
// 事件参数需同时转义 JS 字符串和 HTML 属性。
App.arg = value => App.esc(JSON.stringify(String(value)));
App.fmt = function (n, d) { if (n === null || n === undefined || isNaN(n)) return '—'; return Number(n).toFixed(d === undefined ? 1 : d); };

App.goto = function (hash) { location.hash = hash; };

App.toast = function (msg, ms) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(App._toastT);
  App._toastT = setTimeout(() => el.classList.remove('show'), ms || 2400);
};

App.modal = function (html) {
  const mask = document.getElementById('modalMask');
  document.getElementById('modalBox').innerHTML = '<span class="x" onclick="App.closeModal()">×</span>' + html;
  mask.classList.add('open');
  mask.onclick = e => { if (e.target === mask) App.closeModal(); };
};
App.closeModal = function () { document.getElementById('modalMask').classList.remove('open'); };

App.levelChip = function (lv) { return `<span class="level ${lv}">${lv}</span>`; };
App.toneClass = { green: 'tone-green', orange: 'tone-orange', gold: 'tone-gold', red: 'tone-red', teal: 'tone-teal', purple: 'tone-purple', blue: 'tone-blue' };

/* 卡片底色和提醒分开。只为需要关注的状态开启呼吸，设备分类、图例等仅着色。 */
App.glass = function (tone, attention = false) {
  if (!tone) return '';
  const pulse = attention && ['gold', 'orange', 'red', 'critical'].includes(tone);
  return `data-tone="${App.esc(tone)}"${pulse ? ' data-pulse' : ''}`;
};
App.levelTone = { L1: 'gold', L2: 'orange', L3: 'red', L4: 'critical' };
App.alertGlass = a => App.glass(App.levelTone[a.level], ['待确认', '已确认'].includes(a.status));
App.dueTone = days => days == null ? 'gray' : days <= 7 ? 'red' : days <= 30 ? 'orange' : days <= 90 ? 'gold' : 'green';
App.daysPill = function (days) {
  const label = days == null ? '—' : days < 0 ? `超期 ${Math.abs(days)} 天` : `${days} 天后`;
  return `<span class="pill ${App.dueTone(days)}">${label}</span>`;
};

App.chart = function (id, option) {
  const el = typeof id === 'string' ? document.getElementById(id) : id;
  if (!el || !window.echarts) return null;
  const c = echarts.init(el);
  c.setOption(option);
  App.charts.push(c);
  return c;
};
App.disposeCharts = function () { App.charts.forEach(c => { try { c.dispose(); } catch (e) {} }); App.charts = []; };
if (window.ResizeObserver) {
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => App.charts.forEach(c => { try { c.resize(); } catch (e) {} }), 120); });
}

/* ---------- overview（顶栏 / 侧栏共享） ---------- */
App.refreshOverview = async function () {
  const ov = await App.api('/api/overview');
  App.overview = ov;
  const k = ov.kpis;
  const pill = document.getElementById('redlinePill');
  if (k.compliance.triggered > 0) {
    pill.className = 'pill red'; pill.textContent = `● 红线熔断 ${k.compliance.triggered} 项`;
  } else {
    pill.className = 'pill green'; pill.textContent = '● 红线 0 触发';
  }
  App.renderNav(App.route.page);
  return ov;
};

App.positionNavIndicator = function () {
  const indicator = document.getElementById('navInd');
  const current = document.querySelector('#nav .nav-item.active');
  if (!indicator || !current) return;
  indicator.style.top = current.offsetTop + 'px';
  indicator.style.height = current.offsetHeight + 'px';
};
window.addEventListener('resize', App.positionNavIndicator);

App.renderNav = function (active) {
  const _oldInd = document.getElementById('navInd');
  const _oldTop = _oldInd ? _oldInd.style.top : null;
  const _oldH = _oldInd ? _oldInd.style.height : null;
  const ov = App.overview;
  const cnt = {};
  if (ov) {
    cnt.warnings = ov.kpis.alerts_total;
    cnt.compliance = ov.kpis.redline_triggered;
    cnt.changes = ov.kpis.changes_open;
    cnt.devices = ov.kpis.due30;
  }
  const highest = ['L4', 'L3', 'L2', 'L1'].find(level => ov?.kpis.alerts_by_level?.[level] > 0);
  const badgeTone = { warnings: App.levelTone[highest], compliance: 'critical', devices: 'orange' };
  const cntTitle = {
    devices: c => `30 天内到期 ${c} 项`,
    warnings: c => `待处理预警 ${c} 条`,
    changes: c => `待闭环变更 ${c} 项`,
    compliance: c => `红线触发 ${c} 项`,
  };
  document.getElementById('nav').innerHTML = App.navGroups.map(g => `
    <div class="nav-group" aria-hidden="true">${g.group}</div>
    ${g.items.map(n => {
      const c = cnt[n.key];
      const isActive = n.key === active;
      return `<button type="button" class="nav-item ${isActive ? 'active' : ''}" ${isActive ? 'aria-current="page"' : ''} aria-label="${App.esc(n.label)}${n.dim ? '（' + n.dim + '）' : ''}${c ? '，' + App.esc((cntTitle[n.key] || (() => c + ' 项待办'))(c)) : ''}" onclick="App.goto('#/${n.key}')">
        ${App.icon(n.key)}<span class="lb">${n.label}</span>
        ${c ? `<span class="cnt" ${App.glass(badgeTone[n.key], true)} title="${App.esc((cntTitle[n.key] || (() => c + ' 项待办'))(c))}">${c}</span>` : ''}</button>`;
    }).join('')}`).join('');
  const _nb = document.getElementById('navBottom');
  if (_nb) {
    const _bg = App.navGroups.find(g => g.bottom);
    if (_bg) {
      const _navEl = document.getElementById('nav');
      const _html = _navEl.innerHTML;
      const _marker = '<div class="nav-group" aria-hidden="true">' + _bg.group + '</div>';
      const _idx = _html.indexOf(_marker);
      if (_idx >= 0) { _nb.innerHTML = _html.slice(_idx); _navEl.innerHTML = _html.slice(0, _idx); }
    }
  }
  try {
    const _navEl2 = document.getElementById('nav');
    const _act = _navEl2 && _navEl2.querySelector('.nav-item.active');
    if (_navEl2 && _act) {
      let _ind = document.getElementById('navInd');
      if (!_ind) { _ind = document.createElement('span'); _ind.id = 'navInd'; _ind.className = 'nav-ind'; _navEl2.appendChild(_ind); }
      if (_oldTop) { _ind.style.top = _oldTop; _ind.style.height = _oldH || (_act.offsetHeight + 'px'); void _ind.offsetHeight; }
      App.positionNavIndicator();
    }
  } catch (e) {}
};

/* ---------- 路由 ---------- */
App.parseHash = function () {
  const h = (location.hash || '#/dashboard').replace(/^#\/?/, '');
  const parts = h.split('/');
  return { page: parts[0] || 'dashboard', param: parts.slice(1).join('/') };
};

App.render = async function () {
  const r = App.parseHash();
  const _prevPage = App.route.page;
  const previous = App.pages[_prevPage] || App.pages.dashboard;
  if (previous.leave) {
    previous.leave();
    previous.leave = null;
  }
  App.route = r;
  document.querySelector('.app').classList.toggle('dashboard-page', r.page === 'dashboard');
  document.querySelector('.app').classList.toggle('sodium-page', r.page === 'sodium');
  document.querySelector('.app').classList.toggle('ledger-page', App.isLedger());
  clearTimeout(App.lcTimer);

  const page = App.pages[r.page] || App.pages.dashboard;
  App.disposeCharts();
  if (App.scene && App.scene.dispose) { try { App.scene.dispose(); } catch (e) {} App.scene = null; }
  App.renderNav(page.navKey || r.page);
  document.getElementById('pageTitle').textContent = page.title;
  document.getElementById('pageSub').textContent = page.sub || '';
  const view = document.getElementById('view');
  const _keepScroll = _prevPage === r.page ? view.scrollTop : 0;
  view.innerHTML = '<div class="loading">正在加载本页演示数据…</div>';
  view.scrollTop = 0;
  try {
    await page.render(view, r.param);
    if (_keepScroll) view.scrollTop = _keepScroll;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><h3>页面加载失败</h3><p class="muted">${App.esc(e.message || e)}</p></div>`;
  }
};

window.addEventListener('hashchange', App.render);

App.isLedger = () => ['devices','instruments'].includes(App.route.page);
/* ---------- 预警详情弹窗 ---------- */
App._alertTarget = function (a) {
  if (!a) return null;
  const txt = (a.title || '') + ' ' + (a.detail || '');
  let m = txt.match(/EQ-[A-Z0-9-]+/);
  if (m) return { kind: 'device', code: m[0] };
  m = txt.match(/SIF-\d+/);
  if (m) return { kind: 'loop', code: m[0] };
  m = txt.match(/\b(FT|PT|TT|LT|AT|GD)-\d+/);
  if (m) return { kind: 'ins', code: m[0] };
  return null;
};
App.gotoAlertTarget = function (a) {
  const t = App._alertTarget(a);
  if (!t) return;
  if (t.kind === 'device') App.goto('#/devices/' + encodeURIComponent(t.code));
  else if (t.kind === 'loop') { App.insTab = 'sif'; App.insFocus = t.code; App.goto('#/instruments'); }
  else { App.insTab = 'ins'; App.insFocus = t.code; App.goto('#/instruments'); }
};
App.showAlert = function (a) {
  App._curAlert = a;
  const dimName = { D1: '设备全生命周期', D2: '履职与合规红线', D3: '仪表安全', D4: '消耗·原料·产能' };
  const html = `
    <h3>${App.levelChip(a.level)} <span style="font-size:13px;color:#7b8798;font-weight:600">${dimName[a.dim] || a.dim} · ${App.esc(a.area)}</span><br/>${App.esc(a.title)}</h3>
    <p style="margin:8px 0 10px;font-size:13px;color:#334155;line-height:1.7">${App.esc(a.detail)}</p>
    <div class="two-col">
      <div class="box"><div class="bt">候选原因（按核查优先级）</div><ol>${a.causes.map(c => `<li>${App.esc(c)}</li>`).join('')}</ol></div>
      <div class="box"><div class="bt">建议核查步骤</div><ol>${a.steps.map(c => `<li>${App.esc(c)}</li>`).join('')}</ol></div>
    </div>
    <div class="box" style="margin-top:10px"><div class="bt">判定依据</div><div style="font-size:12.4px">${App.esc(a.basis)}</div></div>
    <div class="row" style="margin-top:8px;font-size:12px;color:#7b8798">
      <span>触发时间：${App.esc(a.ts)}</span><span>·</span><span>责任岗位：${App.esc(a.assignee)}</span><span>·</span><span>当前状态：<b style="color:#1f3864">${App.esc(a.status)}</b></span>
    </div>
    <div class="row" style="margin-top:14px">
      <button class="btn primary" onclick="App.feedback('${a.uid}','已确认')">已确认</button>
      <button class="btn teal" onclick="App.feedback('${a.uid}','已处置')">已处置</button>
      <button class="btn" onclick="App.feedback('${a.uid}','误报')">误报</button>
      <span class="spacer"></span>
      ${App._alertTarget(a) ? `<button class="btn teal" onclick="App.gotoAlertTarget(App._curAlert)">定位证据档案</button>` : ''}
    </div>
    <div id="explainBox" style="margin-top:10px"></div>`;
  App.modal(html);
};

App.feedback = async function (uid, action) {
  try {
    await App.api(`/api/alerts/${encodeURIComponent(uid)}/feedback`, { method: 'POST', body: { action: action, note: '' } });
    App.toast(`预警已标记为「${action}」`);
    App.closeModal();
    await App.refreshOverview();
    App.render();
  } catch (e) { App.toast('操作失败：' + e.message); }
};

