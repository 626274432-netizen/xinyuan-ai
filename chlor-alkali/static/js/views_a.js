/* 页面：数据驾驶舱 / 设备全生命周期 / 履职与红线 */

/* 驾驶舱预警按接口的 L4→L1 顺序逐条上移。只把当前可见的卡片放进焦点顺序。 */
function mountAlertCarousel(panel, alerts) {
  const viewport = panel.querySelector('#dashAlerts');
  const track = panel.querySelector('.alert-track');
  const controls = panel.querySelector('.alert-controls');
  const toggle = controls.querySelector('[data-action="play"]');
  const counter = controls.querySelector('.alert-position');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const cards = alerts.map((a, i) => {
    const button = document.createElement('button');
    const urgent = (a.level === 'L3' || a.level === 'L4') && ['待确认', '已确认'].includes(a.status);
    button.type = 'button';
    button.className = 'alert-item';
    button.dataset.tone = App.levelTone[a.level] || 'gray';
    if (urgent) button.dataset.pulse = '';
    button.innerHTML = `${App.levelChip(a.level)}
      <span class="alert-copy"><span class="ttl">${App.esc(a.title)}</span>
      <span class="meta">${App.esc(a.ts)} · 责任：${App.esc(a.assignee)} · ${App.esc(a.status)}</span></span>`;
    button.setAttribute('aria-label', `第 ${i + 1} 条，${a.level}，${a.title}，${a.ts}，责任：${a.assignee}，${a.status}`);
    button.onclick = () => App.showAlert(a);
    return button;
  });
  const total = cards.length;
  if (!total) {
    viewport.innerHTML = '<div class="empty">当前没有待处理预警</div>';
    return () => {};
  }

  let first = 0, count = 0, pitch = 0, timer, slide, hovered = false;
  let paused = motion.matches;
  const at = i => cards[(i + total) % total];
  function schedule() {
    clearTimeout(timer);
    if (paused || count >= total || document.hidden) return;
    timer = setTimeout(() => {
      if (hovered || panel.querySelector(':focus-visible') || document.querySelector('#modalMask.open')) {
        schedule();
      } else {
        move(1);
      }
    }, 4000);
  }
  function move(direction) {
    // 快速连按或改变窗口尺寸时，从已经选中的首条重新排布，不累积动画。
    slide?.cancel();
    first = (first + direction + total) % total;
    const animate = direction && count < total && !motion.matches;
    const visible = Array.from({length: count}, (_, i) => at(first + i));
    for (const card of visible) card.inert = false;
    track.replaceChildren(...visible);
    if (animate) {
      const up = direction > 0;
      const outgoing = at(up ? first - 1 : first + count);
      outgoing.inert = true;
      if (up) track.prepend(outgoing);
      else track.append(outgoing);
      const frames = [{transform:'translateY(0)'}, {transform:`translateY(-${pitch}px)`}];
      slide = track.animate(up ? frames : frames.reverse(), {duration:380, easing:'cubic-bezier(.22,.7,.26,1)'});
      slide.onfinish = () => outgoing.remove();
    }
    counter.textContent = `${first + 1} / ${total}`;
    schedule();
  }
  function resize() {
    const {width, height} = track.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(track).rowGap);
    const minHeight = width < 345 ? 92 : 77;
    count = Math.min(total, Math.max(1, Math.floor((height + gap) / (minHeight + gap))));
    pitch = Math.min(144, (height + gap) / count);
    track.style.setProperty('--row-height', `${pitch - gap}px`);
    track.classList.toggle('roomy', pitch - gap >= 102);
    track.classList.toggle('compact', pitch - gap < 88);
    controls.hidden = count === total;
    if (controls.hidden) first = 0;
    move(0);
  }
  function setPaused(value) {
    paused = value;
    toggle.setAttribute('aria-label', paused ? '开始轮播' : '暂停轮播');
    toggle.title = toggle.getAttribute('aria-label');
    toggle.classList.toggle('paused', paused);
    schedule();
  }
  const preference = () => setPaused(motion.matches);
  controls.querySelector('[data-action="prev"]').onclick = () => move(-1);
  controls.querySelector('[data-action="next"]').onclick = () => move(1);
  toggle.onclick = () => setPaused(!paused);
  panel.onpointerenter = e => { hovered = e.pointerType === 'mouse'; };
  panel.onpointerleave = () => { hovered = false; schedule(); };
  panel.onfocusout = schedule;
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', preference);
  preference();
  resize();
  return () => {
    observer.disconnect();
    clearTimeout(timer);
    slide?.cancel();
    panel.onfocusout = panel.onpointerleave = panel.onpointerenter = null;
    document.removeEventListener('visibilitychange', schedule);
    motion.removeEventListener('change', preference);
  };
}


/* ============================================================ 数据驾驶舱 */
const productionFields=[
  ['output_t','产量','吨'],['power_pt','吨碱电耗','kWh/t'],['steam_pt','吨碱蒸汽耗','t/t'],
  ['salt_pt','吨碱盐耗','t/t'],['eff','电流效率','%'],['volt','单槽槽压','V']
];
function dailyProductionHTML(row) {
  if (!row) return '<div class="prod-empty">暂无班次记录。</div>';
  const cards = productionFields.map(([key, label, unit]) => {
    const value = row[key];
    const missing = !Number.isFinite(value);
    const text = missing ? '—' : value.toLocaleString('zh-CN', {maximumFractionDigits: 3});
    const note = missing ? `<small>${key in row ? '未填报' : '未接入'}</small>` : '';
    return `<div class="prod-card${missing ? ' is-empty' : ''}">
      <dt class="pl">${label}<span>（${unit}）</span></dt>
      <dd class="pv">${text}${note}</dd></div>`;
  }).join('');
  return `<dl class="prod-row">${cards}</dl>`;
}

App.pages.dashboard = {
  title: '数据驾驶舱',
  sub: '生产日报 · 四维状态 · 厂区风险与待办',
  async render(view) {
    const route = App.route;
    const ov = await App.refreshOverview();
    if (App.route !== route) return;
    const k = ov.kpis, c = k.compliance;
    const dem = k.alerts_by_level;
    const dueTypes = {};
    k.due_items.forEach(i => { dueTypes[i.type] = (dueTypes[i.type] || 0) + 1; });
    const datesPending = k.known_dates === 0 && k.missing_dates > 0;
    const noDates = datesPending ? '检验、检定及测试日期待补' :
      (k.missing_dates ? '已填日期中暂无到期项，另有 ' + k.missing_dates + ' 项待补' : '暂无 30 天内到期项');
    const dueSub = Object.entries(dueTypes).map(([t, n]) => `${t.replace('检验/校验', '设备').replace('仪表检定', '检定').replace('GDS 检定', 'GDS').replace('SIF 检验测试', 'SIF')} ${n}`).join(' · ') + (k.due_overdue ? ` · 已超期 ${k.due_overdue} 项` : '');
    const stateTone = c.triggered > 0 ? 'red' : 'green';
    const _dimN = {}; (ov.alerts || []).forEach(a => { _dimN[a.dim] = (_dimN[a.dim] || 0) + 1; });
    // 驾驶舱汇总里橙色表示预警，红色表示红线。单条预警保持原 L1–L4 色阶。
    const deviceTone = k.due_overdue > 0 ? 'red' : datesPending || k.due30 > 0 ? 'gold' : 'blue';
    const warningTone = dem.L4 > 0 ? 'critical' : dem.L3 > 0 || dem.L2 > 0 ? 'orange' : k.alerts_total > 0 ? 'gold' : 'blue';
    const _lockRate = k.lock_rate;
    const dimSquare = `<div class="card dim-wrap">
          <div class="head"><div><h3>四维状态</h3><div class="hint">点击进入对应台账</div></div></div>
          <div class="dim-square">
            <div class="dim-cell" ${App.glass(deviceTone, true)} tabindex="0" role="button" onclick="App.goto('#/devices')" onkeydown="if(event.key==='Enter')App.goto('#/devices')"><div class="dn">D1 设备全生命周期</div><div class="dv">${datesPending ? '—' : k.due30}</div><div class="ds" title="${App.esc(dueSub || noDates)}">${datesPending ? '检验日期待补' : (dueSub || '暂无到期项')}</div></div>
            <div class="dim-cell" ${App.glass(c.triggered > 0 ? 'red' : 'green', true)} tabindex="0" role="button" onclick="App.goto('#/compliance')" onkeydown="if(event.key==='Enter')App.goto('#/compliance')"><div class="dn">D2 履职与红线</div><div class="dv">${c.index_display}</div><div class="ds">红线 ${c.triggered}/${k.redline_total} · 扣分 ${(100 - c.index).toFixed(1)}</div></div>
            <div class="dim-cell" ${App.glass(_lockRate == null ? 'gold' : _lockRate >= 95 ? 'blue' : 'orange', true)} tabindex="0" role="button" onclick="App.goto('#/instruments')" onkeydown="if(event.key==='Enter')App.goto('#/instruments')"><div class="dn">D3 仪表安全</div><div class="dv">${_lockRate == null ? '待核实' : _lockRate + '%'}</div><div class="ds">联锁投用率 · 预警 ${_dimN.D3 || 0} 条</div></div>
            <div class="dim-cell" ${App.glass(warningTone, true)} tabindex="0" role="button" onclick="App.goto('#/warnings')" onkeydown="if(event.key==='Enter')App.goto('#/warnings')"><div class="dn">D4 四维预警</div><div class="dv">${k.alerts_total}</div><div class="ds">${dem.L4 ? `L4×${dem.L4} · ` : ''}L3×${dem.L3} · L2×${dem.L2} · L1×${dem.L1}${ov.d4_第三方 ? ' <span>最新 ' + App.esc(ov.d4_第三方.latest_date || '') + '</span>' : ''}</div></div>
          </div>
        </div>`;
    view.innerHTML = `
      ${c.triggered > 0 ? `<div class="banner" data-tone="critical" data-pulse><b>红线熔断</b><span>${c.triggered} 项否定项已触发（重大事故隐患 / 法定停产停业整顿情形），合规状态：<b>不合规</b>，合规指数已熔断。请立即启动整改并报告主要负责人。</span>
        <span class="spacer"></span><button class="btn" onclick="App.goto('#/compliance')">查看红线清单</button></div>` : ''}

      <section id="dashboardProduction" aria-label="最新班次示例">
        <div class="prod-head">
          <h2>氯碱生产动态</h2>
          <span class="prod-date">${App.esc(ov.recent_reports[0]?.date)} · ${App.esc(ov.recent_reports[0]?.shift)}班</span>
          <span class="prod-status">示例班次</span>
          <div class="prod-actions">
            <button type="button" class="btn sm" onclick="App.exportXlsx('daily')">导出日报</button>
            <button type="button" class="btn sm" onclick="App.goto('#/warnings')">查看消耗分析 ›</button>
          </div>
        </div>
        <div class="prod-values">${dailyProductionHTML(ov.recent_reports[0])}</div>
      </section>

      <div class="dash-main dash-primary">
        <div class="card">
          <div class="head">
            <div><h3>厂区 3D 总布置 · 风险示意图</h3><div class="hint">点击装置查看设备台账。底图及风险分级为示例，灰色工段待核实。</div></div>
            <button class="btn sm" onclick="if(App.scene)App.scene.reset()">重置视角</button>
          </div>
          <div class="scene-wrap">
            <div id="scene3d"></div>
            <div class="scene-hint">拖拽旋转 · 滚轮缩放 · 点击装置</div>
            <div class="scene-info" id="sceneInfo" style="display:none"></div>
            <div class="scene-footer">
              <div class="scene-legend">
                <span class="lg-chip"><i style="background:#e05a5a"></i>重大风险</span>
                <span class="lg-chip"><i style="background:#f0a35e"></i>较大风险</span>
                <span class="lg-chip"><i style="background:#f1cf63"></i>一般风险</span>
                <span class="lg-chip"><i style="background:#7ea6e0"></i>低风险</span>
              </div>
              <div class="scene-note">风险色 ≠ GB 2894 安全色 · 安全标志按 GB 2894-2025 贴图</div>
            </div>
          </div>
        </div>

        <div class="dash-side">
          ${dimSquare}
          <section class="card alert-carousel" aria-label="预警与待办" aria-roledescription="轮播">
            <div class="head">
              <h3>预警与待办（含示例）</h3>
              <button class="btn sm ghost" onclick="App.goto('#/warnings')">全部 ›</button>
              <div class="hint">L4 → L1 · 点击查看详情</div>
              <div class="alert-controls" hidden>
                <span class="alert-position" aria-label="首条序号与总数"></span>
                <button type="button" data-action="prev" title="上一条" aria-label="上一条" aria-controls="dashAlerts">
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 10 4-4 4 4"/></svg>
                </button>
                <button type="button" data-action="play" aria-label="暂停轮播" aria-controls="dashAlerts">
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 4v8M10.5 4v8"/><path d="M5 3.5 12 8l-7 4.5z"/></svg>
                </button>
                <button type="button" data-action="next" title="下一条" aria-label="下一条" aria-controls="dashAlerts">
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
                </button>
              </div>
            </div>
            <div class="alert-list" id="dashAlerts"><div class="alert-track"></div></div>
          </section>
        </div>
      </div>

      <div class="dash-main">
        <div class="card">
          <div class="head">
            <div><h3>${ov.trend.label} · 近 30 日（${ov.trend.unit}）</h3><div class="hint">同工况基线带（中位数 ± 2.5σ）· 双向判偏离：显著升高与显著下降都要查 · 红点为越出基线带的异常点</div></div>
            <span class="pill orange">${ov.trend.anomalies.length} 个异常点</span>
          </div>
          <div id="trendChart" class="chart" style="height:236px"></div>
        </div>
        <div class="card">
          <div class="head"><div><h3>30 日内到期清单</h3><div class="hint">按剩余天数排序 · 点击进入对应台账</div></div></div>
          <table class="tbl">
            <tbody>
            ${k.due_items.slice(0, 7).map(i => `
              <tr class="click" onclick="App.goto('${i.page}')">
                <td><span class="tag ${i.type.indexOf('设备') >= 0 ? 'blue' : i.type.indexOf('SIF') >= 0 ? 'purple' : 'teal'}">${App.esc(i.type)}</span><span style="font-size:12.4px">${App.esc(i.obj)}</span></td>
                <td class="num" style="width:104px">${App.daysPill(i.days)}</td>
              </tr>`).join('') || `<tr><td class="empty">${noDates}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

    `;

    const stopCarousel = mountAlertCarousel(view.querySelector('.alert-carousel'), ov.alerts);
    this.leave = () => { stopCarousel(); };

    /* --- 趋势图 --- */
    const tr = ov.trend;
    const anomalyByDate = {};
    tr.anomalies.forEach(a => { anomalyByDate[a.date] = a; });
    const anomData = tr.dates.map((d, i) => anomalyByDate[d] ? { value: tr.values[i], itemStyle: { color: '#c00000' }, z: anomalyByDate[d].z } : null);
    App.chart('trendChart', {
      animationDuration: 500,
      grid: { left: 52, right: 18, top: 18, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        formatter: p => {
          const i = p[0].dataIndex; const d = tr.dates[i]; const a = anomalyByDate[d];
          return `${d}　<b>${tr.values[i]}</b> ${tr.unit}<br/>同工况基线 ${tr.median}（带 ${tr.band[0]} ~ ${tr.band[1]}）` + (a ? `<br/><span style="color:#c00">异常：${a.z > 0 ? '↑' : '↓'} Z = ${a.z}</span>` : '');
        }
      },
      xAxis: { type: 'category', data: tr.dates, axisLine: { lineStyle: { color: '#c9d4e6' } }, axisLabel: { color: '#7b8798', fontSize: 10.5, interval: 2 }, axisTick: { show: false } },
      yAxis: { type: 'value', scale: true, min: Math.floor(Math.min.apply(null, tr.values.concat([tr.band[0]])) - 25), max: Math.ceil(Math.max.apply(null, tr.values.concat([tr.band[1]])) + 25), axisLabel: { color: '#7b8798', fontSize: 10.5 }, splitLine: { lineStyle: { color: '#eef2f8' } } },
      series: [{
        type: 'line', data: tr.values, smooth: 0.25, symbol: 'none',
        lineStyle: { color: '#2e75b6', width: 2.2 },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(46,117,182,.18)' }, { offset: 1, color: 'rgba(46,117,182,0)' }]) },
        markArea: { silent: true, itemStyle: { color: 'rgba(78,122,40,.08)' }, data: [[{ yAxis: tr.band[0] }, { yAxis: tr.band[1] }]] },
        markLine: { silent: true, symbol: 'none', lineStyle: { color: '#4e7a28', type: 'dashed', width: 1.2 }, label: { formatter: '同工况基线 ' + tr.median, color: '#4e7a28', fontSize: 10.5, position: 'insideEndTop' }, data: [{ yAxis: tr.median }] },
      }, {
        type: 'scatter', data: anomData, symbolSize: 10, itemStyle: { color: '#c00000', borderColor: '#fff', borderWidth: 2 },
        label: { show: true, formatter: p => p.value ? (p.data.z > 0 ? '↑' : '↓') + ' 显著偏离' : '', position: 'bottom', color: '#c00000', fontSize: 10.5, fontWeight: 600 },
        z: 5,
      }]
    });

    /* --- 3D 场景 --- */
    const info = document.getElementById('sceneInfo');
    const showArea = (a) => {
      const related = ov.alerts.filter(x => x.area === a.code);
      const lvName = { 0: '待核实', 1: '重大风险', 2: '较大风险', 3: '一般风险', 4: '低风险' };
      const lvPill = { 0: 'gray', 1: 'red', 2: 'orange', 3: 'gold', 4: 'blue' };
      info.style.display = 'block';
      info.innerHTML = `<div class="row"><h4 style="flex:1">${App.esc(a.name)}</h4><span class="pill ${lvPill[a.level]}">${lvName[a.level]}</span></div>
        <div class="muted" style="font-size:11.5px;margin-top:2px">${App.esc(a.note)}</div>
        ${a.static_level && a.static_level !== a.level ? `<div style="font-size:11.5px;margin-top:3px">静态风险 ${lvName[a.static_level]} → 当前 <b>${lvName[a.level]}</b>（实时预警修正）</div>` : ''}
        <ul>${a.reasons.map(r => `<li>${App.esc(r)}</li>`).join('')}</ul>
        ${a.assets && a.assets.length ? `<div class="chips" style="margin-top:6px">${a.assets.map(x => `<span class="chip" title="${App.esc(x.name)} · 健康 ${x.health}" onclick="App.goto(${App.arg('#/devices/' + encodeURIComponent(x.code))})">${App.esc(x.tag)}</span>`).join('')}</div>` : ''}
        <div class="row" style="margin-top:8px">
          <span class="tag ${related.length ? 'orange' : ''}">该区域预警 ${related.length} 条</span>
          ${related.length ? `<button class="btn sm" onclick="App.goto('#/warnings')">查看预警</button>` : ''}
          <button class="btn sm" onclick="App.devFilter.area='${a.code}';App.goto('#/devices')">进入装置台账</button>
          <button class="btn sm ghost" onclick="document.getElementById('sceneInfo').style.display='none'">收起</button>
        </div>`;
    };
    const box = document.getElementById('scene3d');
    if (box) {
      import('./scene3d.js?v=ledger1217').then(mod => {
        if (!document.body.contains(box)) return;
        try {
          App.scene = mod.createScene(box, ov.areas, showArea, (asset) => App.goto('#/devices/' + encodeURIComponent(asset.code)));
          if (ov.model_url && App.scene.loadModel) App.scene.loadModel(ov.model_url);
        } catch (e) {
          box.innerHTML = `<div class="empty">当前环境不支持 WebGL，已降级为平面分区视图：<div class="row" style="justify-content:center;margin-top:10px">${ov.areas.map(a => `<span class="lg-chip"><i style="background:${['#e05a5a', '#f0a35e', '#f1cf63', '#7ea6e0'][a.level - 1]}"></i>${a.name}</span>`).join('')}</div></div>`;
        }
      }).catch(e => { console.error('scene load fail', e); box.innerHTML = '<div class="empty">3D 模块加载失败</div>'; });
    }
  }
};

/* ============================================================ 设备全生命周期 */
App.devFilter = { level: '', cat: '', q: '', area: '' };

App.AREA_NAMES = { DJ: '电解厂房', CL: '氯气处理', LQ: '液氯储罐区', CK: '成品仓库', GF: '公辅站', ZH: '综合楼 / 中控室', YS: '干燥盐工段', JZ: '精制工段', ZN: '铸钠工段', DD: '断电工段', CZ: '充装工段' };
App.AREA_ORDER = ['YS', 'DJ', 'JZ', 'ZN', 'DD', 'CL', 'LQ', 'CZ', 'GF', 'CK', 'ZH'];
App.CAT_ORDER = { '动设备': 0, '静设备': 1, '特种设备': 2, '安全附件': 3, '电气': 4 };
/* 按装置区域分组；组内按 类别序(动→静→特种→安全附件→电气) → 等级 → 到期临近 排序，保证每次打开排布一致 */
App.groupDevicesByArea = function (items) {
  const lvl = { A: 0, B: 1, C: 2 };
  const dl = d => (d.days_left === null || d.days_left === undefined ? 99999 : d.days_left);
  const sorted = items.slice().sort((a, b) => {
    const ca = App.CAT_ORDER[a.category] !== undefined ? App.CAT_ORDER[a.category] : 9;
    const cb = App.CAT_ORDER[b.category] !== undefined ? App.CAT_ORDER[b.category] : 9;
    if (ca !== cb) return ca - cb;
    const la = lvl[a.level] !== undefined ? lvl[a.level] : 9;
    const lb = lvl[b.level] !== undefined ? lvl[b.level] : 9;
    if (la !== lb) return la - lb;
    if (dl(a) !== dl(b)) return dl(a) - dl(b);
    return String(a.code).localeCompare(String(b.code));
  });
  const groups = [];
  App.AREA_ORDER.forEach(code => {
    const its = sorted.filter(d => d.area === code);
    if (its.length) groups.push({ code, name: App.AREA_NAMES[code] || code, items: its });
  });
  const rest = sorted.filter(d => App.AREA_ORDER.indexOf(d.area) < 0);
  if (rest.length) groups.push({ code: '', name: '其他区域', items: rest });
  return groups;
};

App.pages.devices = {
  title: '设备全生命周期管理',
  sub: '一机一档 · 八阶段证据链 · 到期引擎 · 缺陷闭环 · 备品备件',
  async render(view, param) {
    if (param) return App.renderDeviceDetail(view, decodeURIComponent(param));
    const f = App.devFilter;
    const data = await App.api(`/api/devices?area=${encodeURIComponent(f.area || '')}`);
    const master = data.items;
    const byCode = Object.create(null); master.forEach(d => { byCode[d.code] = d; });
    const attByHost = Object.create(null); master.forEach(d => { if (d.host_code) { (attByHost[d.host_code] = attByHost[d.host_code] || []).push(d); } });
    const q = (f.q || '').trim().toLowerCase();
    const visible = master.filter(d => (!f.level || d.level === f.level) && (!f.cat || d.category === f.cat) && (!q || (d.code + ' ' + d.name + ' ' + d.tag + ' ' + d.sub).toLowerCase().includes(q)));
    const groups = App.groupDevicesByArea(visible);
    const _filtered = !!(q || f.level || f.cat);
    const _sec = (!_filtered && (App.devView || 'sections') === 'sections') ? (App.devSection || '') : '';
    const _secGroup = _sec ? (groups.find(g => g.code === _sec) || (_sec === '__other__' ? groups.find(g => g.code === '') : null)) : null;
    const total = master.length;
    const aClass = master.filter(d => d.level === 'A').length;
    const avgComp = total ? Math.round(master.reduce((s2, d) => s2 + d.completeness, 0) / total) : 0;
    const due30 = master.filter(d => d.days_left !== null && d.days_left <= 30).length;
    const missingDates = master.filter(d => d.days_left == null).length;
    const viewMode = App.devView || 'sections';
    const hColor = h => h >= 92 ? '#4e7a28' : h >= 88 ? '#93750b' : '#c55a11';
    const attLine = d => {
      if (d.category === '安全附件') {
        return d.host_code && byCode[d.host_code]
          ? `<div class="dev-att">宿主设备 <b class="mono">${App.esc(byCode[d.host_code].tag)}</b> ${App.esc(byCode[d.host_code].name)}</div>`
          : '<div class="dev-att muted">示例档案未填写宿主设备编码</div>';
      }
      const atts = attByHost[d.code] || [];
      return atts.length
        ? `<div class="dev-att">安全附件 ${atts.length} 个：${atts.map(a => `<span class="tag purple">${App.esc(a.tag)}</span>`).join(' ')}</div>`
        : '<div class="dev-att muted">无独立安全附件</div>';
    };
    const cardHtml = d => `<div class="dev-card" ${App.glass(d.defects_open && (d.days_left == null || d.days_left > 90) ? 'gold' : App.dueTone(d.days_left), true)} tabindex="0" role="button" aria-label="${App.esc(d.name)}档案" onclick="App.goto(${App.arg('#/devices/' + encodeURIComponent(d.code))})" onkeydown="if(event.key==='Enter')App.goto(${App.arg('#/devices/' + encodeURIComponent(d.code))})">
      <div class="row" style="justify-content:space-between"><span class="mono dev-code">${App.esc(d.code)}</span><span class="pill ${d.level === 'A' ? 'red' : d.level === 'B' ? 'orange' : 'gray'}">${App.esc(d.level)} 类</span></div>
      <div class="dev-name">${App.esc(d.name)} <span class="muted mono" style="font-size:12px">${App.esc(d.tag)}</span></div>
      <div class="muted small">${App.esc(d.category)} · ${App.esc(d.sub)}${d.is_special ? ' · 特种设备' : ''}${d.is_major ? ' · 重大危险源' : ''}${d.is_chlorine ? ' · 涉氯' : ''}</div>
      ${attLine(d)}
      <div class="dev-metrics">
        <div><span class="muted">健康分 </span><b style="color:${hColor(d.health)}">${d.health}</b><div class="bar" style="margin-top:3px"><i style="width:${d.health}%;background:${hColor(d.health)}"></i></div></div>
        <div><span class="muted">档案完整度 </span><b>${d.completeness}%</b><div class="bar" style="margin-top:3px"><i style="width:${d.completeness}%;background:${d.completeness === 100 ? '#4e7a28' : '#c55a11'}"></i></div></div>
      </div>
      <div class="row" style="justify-content:space-between;margin-top:7px"><span class="muted small">下次检验 / 校验</span>${App.daysPill(d.days_left)}</div>
      <div class="row" style="margin-top:5px">${d.defects_open ? `<span class="tag gold">未闭环缺陷 ${d.defects_open}</span>` : ''}${d.defects_total > 1 ? `<span class="tag orange">累计缺陷 ${d.defects_total} 次</span>` : ''}<span style="margin-left:auto" class="pill ${d.status === '在用' ? 'green' : 'gray'}">${App.esc(d.status)}</span></div>
    </div>`;
    const _catColors = {'动设备': '#2E75B6', '静设备': '#5B9BD5', '特种设备': '#ED7D31', '安全附件': '#53438C', '电气': '#7B8798'};
    const sectionCard = g => {
      const its = g.items;
      const attN = its.filter(d => d.category === '安全附件').length;
      const missN = its.filter(d => d.days_left == null).length;
      const dueN = its.filter(d => d.days_left != null && d.days_left <= 30).length;
      const defN = its.reduce((s2, d) => s2 + (d.defects_open || 0), 0);
      const worst = its.slice().sort((a, b) => (a.health || 0) - (b.health || 0))[0];
      const sectionTone = defN > 0 ? 'orange' : (dueN || (missN === its.length && missN)) ? 'gold' : 'blue';
      const catCounts = {};
      its.forEach(d => { catCounts[d.category] = (catCounts[d.category] || 0) + 1; });
      const catBar = Object.entries(catCounts).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<i style="flex:${n};background:${_catColors[c] || '#7B8798'}" title="${App.esc(c)} ${n}"></i>`).join('');
      const secKey = g.code || '__other__';
      return `<div class="sec-card" ${App.glass(sectionTone, true)} tabindex="0" role="button" aria-label="${App.esc(g.name)}工段" onclick="App.devSection='${secKey}';App.render()" onkeydown="if(event.key==='Enter'){App.devSection='${secKey}';App.render();}">
        <div class="sec-bar"></div>
        <div class="sec-name">${App.esc(g.name)}</div>
        <div class="sec-nums"><span>设备 <b>${its.length}</b></span><span>A类 <b>${its.filter(d => d.level === 'A').length}</b></span><span>附件 <b>${attN}</b></span></div>
        <div class="sec-warns"><span class="${missN ? 'sec-warn' : ''}">待补检验日期 ${missN}</span><span>30天内到期 ${dueN}</span><span>未闭环缺陷 ${defN}</span></div>
        <div class="sec-catbar">${catBar}</div>
        ${worst ? `<div class="sec-worst muted">最低健康：${App.esc(worst.name)}（${App.esc(worst.tag)}）<b style="color:${hColor(worst.health)}">${worst.health}</b></div>` : ''}
        <div class="muted small">点击查看本工段设备 ›</div>
      </div>`;
    };
    const tableRows = visible.map(d => `
            <tr class="click" onclick="App.goto(${App.arg('#/devices/' + encodeURIComponent(d.code))})">
              <td><span class="mono" style="font-weight:700;color:#1f3864">${App.esc(d.code)}</span></td>
              <td><b>${App.esc(d.name)}</b> <span class="muted mono">${App.esc(d.tag)}</span></td>
              <td>${App.esc(d.category)}<span class="muted"> · ${App.esc(d.sub)}</span></td>
              <td>${App.esc(App.AREA_NAMES[d.area] || d.area)}</td>
              <td class="c"><span class="pill ${d.level === 'A' ? 'red' : d.level === 'B' ? 'orange' : 'gray'}">${App.esc(d.level)}</span></td>
              <td class="c"><span class="pill ${d.status === '在用' ? 'green' : 'gray'}">${App.esc(d.status)}</span></td>
              <td><div class="row" style="gap:6px"><span class="mono" style="width:26px;font-weight:700;color:${hColor(d.health)}">${d.health}</span><div class="bar" style="flex:1"><i style="width:${d.health}%;background:${hColor(d.health)}"></i></div></div></td>
              <td><div class="row" style="gap:6px"><span class="mono" style="width:32px">${d.completeness}%</span><div class="bar" style="flex:1"><i style="width:${d.completeness}%;background:${d.completeness === 100 ? '#4e7a28' : '#c55a11'}"></i></div></div></td>
              <td>${App.daysPill(d.days_left)}</td>
              <td>${d.is_special ? '<span class="tag red">特种设备</span>' : ''}${d.is_major ? '<span class="tag orange">重大危险源</span>' : ''}${d.is_chlorine ? '<span class="tag teal">涉氯</span>' : ''}${d.defects_open ? `<span class="tag gold">缺陷 ${d.defects_open}</span>` : ''}</td>
            </tr>`).join('');

    view.innerHTML = `
      ${App.lifecycleToolbar(false)}
      <div class="row lc-filters" style="margin-bottom:12px">
        <div class="chips" id="catChips">
          <span class="chip ${f.cat === '' ? 'active' : ''}" onclick="App.setDevFilter({cat:''})">全部 ${total}</span>
          ${data.categories.map(c => `<span class="chip ${f.cat === c ? 'active' : ''}" onclick="App.setDevFilter({cat:${App.arg(c)}})">${App.esc(c)} ${data.counts[c] || 0}</span>`).join('')}
        </div>
        ${f.area ? `<span class="chip active" title="点击清除区域筛选" onclick="App.setDevFilter({area:''})">区域 ${App.esc(App.AREA_NAMES[f.area] || f.area)} ×</span>` : ''}
        <span class="spacer"></span>
        <div class="chips">
          ${['', 'A', 'B', 'C'].map(l => `<span class="chip ${f.level === l ? 'active' : ''}" onclick="App.setDevFilter({level:'${l}'})">${l ? l + ' 类' : '全部等级'}</span>`).join('')}
        </div>
        <div class="chips">
          <span class="chip ${viewMode === 'sections' ? 'active' : ''}" onclick="App.devView='sections';App.devSection='';App.render()">工段总览</span><span class="chip ${viewMode === 'cards' ? 'active' : ''}" onclick="App.devView='cards';App.devSection='';App.render()">卡片视图</span>
          <span class="chip ${viewMode === 'table' ? 'active' : ''}" onclick="App.devView='table';App.render()">台账表格</span>
        </div>
        <input id="devSearch" placeholder="搜索编码 / 名称 / 位号" value="${App.esc(f.q)}" style="width:190px;padding:6px 10px;border:1px solid #cfdaea;border-radius:8px;font-size:12.5px;outline:none" oninput="clearTimeout(window._devSearchT);window._devSearchT=setTimeout(()=>{App.devFilter.q=this.value;App.render().then(()=>{const el=document.getElementById('devSearch');if(el){el.focus();try{el.setSelectionRange(el.value.length,el.value.length);}catch(e){}}});},320)" onkeydown="if(event.key==='Enter'){App.devFilter.q=this.value;App.render();}"/>
      </div>
      <div class="grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">
        <div class="card glass-stat" ${App.glass('blue')} style="padding:12px 15px"><div class="muted small">设备总数</div><div class="lc-kpi">${total}</div><div class="muted" style="font-size:11.5px">含 ${master.filter(d => d.category === '安全附件').length} 条安全附件</div></div>
        <div class="card glass-stat" ${App.glass('orange')} style="padding:12px 15px"><div class="muted small">A 类关键设备</div><div class="lc-kpi">${aClass}</div><div class="muted" style="font-size:11.5px">按设备主档等级统计</div></div>
        <div class="card glass-stat" ${App.glass('teal')} style="padding:12px 15px"><div class="muted small">档案平均完整度</div><div class="lc-kpi">${avgComp}%</div><div class="muted" style="font-size:11.5px">八阶段证据齐全率 · 缺一即扣</div></div>
        <div class="card glass-stat" ${App.glass(due30 || missingDates ? 'gold' : 'blue', true)} style="padding:12px 15px"><div class="muted small">30 日内到期</div><div class="lc-kpi">${total && missingDates === total ? '—' : due30}</div><div class="muted" style="font-size:11.5px">${missingDates ? missingDates + ' 条待补检验或校验日期' : '检验 / 校验 · 点卡片进档案'}</div></div>
      </div>
      ${viewMode === 'table' ? `<div class="card">
        <div class="head"><div><h3>设备台账（一机一档）</h3><div class="hint">台账核对视图 · 点击任意行进入档案</div></div></div>
        <div class="tbl-wrap" style="max-height:calc(100vh - 350px)">
        <table class="tbl">
          <thead><tr><th>设备编码</th><th>名称 / 位号</th><th>类别</th><th>区域</th><th class="c">等级</th><th class="c">状态</th><th>健康分</th><th>档案完整度</th><th>下次检验 / 校验</th><th>标记</th></tr></thead>
          <tbody>
          ${tableRows || '<tr><td colspan="10" class="empty">没有符合条件的设备</td></tr>'}
          </tbody>
        </table>
        </div>
      </div>` : (_sec ? (
        _secGroup ? `<button class="btn sm" onclick="App.devSection='';App.render()">‹ 返回工段总览</button>
        <div class="area-group" style="margin-top:10px"><div class="area-group-head"><h3>${App.esc(_secGroup.name)}</h3><span class="muted small">设备 ${_secGroup.items.length} · A类 ${_secGroup.items.filter(d => d.level === 'A').length} · 未闭环缺陷 ${_secGroup.items.reduce((s2, d) => s2 + (d.defects_open || 0), 0)}</span></div>
        <div class="dev-grid">${_secGroup.items.map(cardHtml).join('')}</div></div>` : '<div class="empty">该工段暂无设备</div>'
      ) : (viewMode === 'sections' && !_filtered ? `<div class="sec-grid">${groups.map(sectionCard).join('')}</div>` : (groups.map(g => `<div class="area-group">
        <div class="area-group-head"><h3>${App.esc(g.name)}</h3><span class="muted small">设备 ${g.items.length} · A类 ${g.items.filter(d => d.level === 'A').length} · ${g.items.every(d => d.days_left == null) ? '检验日期待补' : '30 天内到期 ' + g.items.filter(d => d.days_left != null && d.days_left <= 30).length} · 未闭环缺陷 ${g.items.reduce((s2, d) => s2 + (d.defects_open || 0), 0)}</span></div>
        <div class="dev-grid">${g.items.map(cardHtml).join('')}</div>
      </div>`).join('') || '<div class="card"><div class="empty">没有符合条件的设备</div></div>')))}
    `;
  }
};

App.setDevFilter = function (patch) {
  Object.assign(App.devFilter, patch);
  App.render();
};

App.renderDeviceDetail = async function (view, code) {
  const d = await App.api(`/api/devices/${encodeURIComponent(code)}`);
  const healthTone = d.health >= 92 ? '#4e7a28' : d.health >= 88 ? '#93750b' : '#c55a11';
  const doneN = d.stages.filter(s => s.done).length;
  App._devAlerts = d.alerts;
  const _todayISO = new Date().toISOString().slice(0, 10);
  const _missingStages = d.stages.filter(s => !s.done);

  view.innerHTML = `
    <span class="back" onclick="App.goto('#/devices')">‹ 返回设备台账</span>
    <div class="card">
      <div class="detail-head">
        <div style="flex:1;min-width:280px">
          <h2>${App.esc(d.name)} <span class="mono" style="font-size:14px;color:#52617a;font-weight:600">${App.esc(d.code)} · ${App.esc(d.tag)}</span></h2>
          <div class="row" style="margin-top:7px">
            <span class="pill ${d.level === 'A' ? 'red' : d.level === 'B' ? 'orange' : 'gray'}">${App.esc(d.level)} 类关键设备</span>
            <span class="pill ${d.status === '在用' ? 'green' : 'gray'}">${App.esc(d.status)}</span>
            ${d.is_special ? '<span class="pill red">特种设备</span>' : ''}
            ${d.is_major ? '<span class="pill orange">重大危险源关联</span>' : ''}
            ${d.is_chlorine ? '<span class="pill teal">涉氯</span>' : ''}
            <span class="pill blue">区域 ${App.esc(App.AREA_NAMES[d.area] || d.area)}</span>
            <span class="pill ${d.days_left === null || d.days_left === undefined ? 'gray' : d.days_left < 0 ? 'red' : d.days_left <= 30 ? 'orange' : 'green'}">${d.next_inspect ? `下次检验 / 校验 ${App.esc(d.next_inspect)}（${d.days_left} 天）` : '下次检验日期未载明'}</span>
          </div>
        </div>
        <div class="gauge"><div class="n" style="color:${healthTone}">${d.health}</div><div class="t">设备健康分</div></div>
        <div class="gauge"><div class="n" style="color:${doneN === 8 ? '#4e7a28' : '#c55a11'}">${doneN}<span style="font-size:15px;color:#98a3b5">/8</span></div><div class="t">档案完整度 ${Math.round(doneN / 8 * 100)}%</div></div>
      </div>
      <div class="kv" style="margin-top:14px;grid-template-columns:repeat(4,1fr)">
        <div><div class="k">规格型号</div><div class="v">${App.esc(d.model)}</div></div>
        <div><div class="k">制造单位</div><div class="v">${App.esc(d.maker)}</div></div>
        <div><div class="k">出厂编号</div><div class="v mono">${App.esc(d.serial)}</div></div>
        <div><div class="k">投用日期</div><div class="v">${App.esc(d.install_date || "—")}</div></div>
        <div><div class="k">上次检验 / 校验</div><div class="v">${App.esc(d.last_inspect || '—')}${d.inspect_cycle_days ? '（周期 ' + d.inspect_cycle_days + ' 天）' : ''}</div></div>
        <div><div class="k">累计运行</div><div class="v">${d.run_hours ? d.run_hours + ' h' : '—'}</div></div>
        <div><div class="k">易损件 / 密封运行</div><div class="v">${d.seal_limit ? `${App.esc(d.spare_name)} ${d.seal_hours} h / 建议 ${d.seal_limit} h` : '—'}</div></div>
        <div><div class="k">备品备件</div><div class="v">${App.esc(d.spare_name)} 库存 ${d.spare_stock}（安全库存 ${d.spare_safe}）${d.spare_safe && d.spare_stock < d.spare_safe ? ' <span class="pill red">缺料</span>' : ''}</div></div>
        ${Object.entries(d.attachment || {}).filter(([,v]) => v).map(([k,v]) => `<div><div class="k">${App.esc(k)}</div><div class="v">${App.esc(v)}</div></div>`).join('')}
      </div>
      ${d.defect_note ? `<div class="conclusion" ${App.glass(d.defects_open ? 'orange' : 'gray', !!d.defects_open)} style="margin-top:12px">${d.defects_open ? '未闭环缺陷 ' + d.defects_open + ' 项' : '台账备注'} · ${App.esc(d.defect_note)}</div>` : ''}
      ${d.health_breakdown ? `<div class="box" style="margin-top:12px"><div class="bt">健康分构成 · ${App.esc(d.health_breakdown.source)}：${d.health_breakdown.value} 分</div><div class="chips" style="margin-top:4px">${(d.health_breakdown.deductions || []).map(x => `<span class="tag red">${App.esc(x.item)} −${x.pts}</span>`).join('')}${(d.health_breakdown.factors || []).map(f => `<span class="tag gold">${App.esc(f)}</span>`).join('')}${!(d.health_breakdown.deductions || []).length && !(d.health_breakdown.factors || []).length ? '<span class="muted small">暂无扣分因子</span>' : ''}</div><div class="muted" style="font-size:11.5px;margin-top:4px">${App.esc(d.health_breakdown.note || '')}</div></div>` : ''}
    </div>

    <div class="grid" style="grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);margin-top:14px">
      <div class="card">
        <div class="head"><div><h3>全生命周期八阶段证据链</h3><div class="hint">依据 AQ/T 3034-2022 4.10 与鄂尔多斯条例 §24：文件、档案、信息、数据纳入设备设施数据库集中管理</div></div></div>
        <div class="life-timeline">
          ${d.stages.map(s => `<div class="life-node ${s.done ? 'done' : 'miss'}" title="${App.esc(s.evidence)}"><span class="dot">${s.done ? '✓' : '!'}</span><div class="nm">${s.idx + 1}. ${App.esc(s.name)}</div><div class="ev">${s.done ? `${App.esc(s.date || '已标完成')}${s.doc ? '<br/>' + App.esc(s.doc) : ''}` : '证据缺失'}</div></div>`).join('')}
        </div>
        ${d.stages.some(s => !s.done) ? `<div class="muted small" style="margin-top:2px">缺失阶段的证据要求：${d.stages.filter(s => !s.done).map(s => `${s.idx + 1}. ${App.esc(s.name)}（${App.esc(s.evidence)}）`).join('；')}</div>` : '<div class="muted small" style="margin-top:2px">八阶段证据齐全。</div>'}
      </div>
      <div>
        <div class="card">
          <div class="head"><div><h3>安全附件</h3><div class="hint">挂靠在本设备名下的安全附件及其校验到期；本设备为安全附件时显示其宿主设备</div></div></div>
          ${d.safety_attachments && d.safety_attachments.length ? d.safety_attachments.map(a => `<div class="alert-item" onclick="App.goto(${App.arg('#/devices/' + encodeURIComponent(a.code))})"><div style="flex:1"><div class="ttl"><b class="mono">${App.esc(a.tag)}</b> ${App.esc(a.name)} <span class="muted">${App.esc(a.sub || '')}</span></div><div class="meta">健康 ${a.health} · ${App.esc(a.status)}</div></div>${App.daysPill(a.days_left)}</div>`).join('') : (d.host ? `<div class="muted small" style="margin-bottom:4px">本设备为安全附件，宿主设备：</div><div class="alert-item" onclick="App.goto(${App.arg('#/devices/' + encodeURIComponent(d.host.code))})"><div><div class="ttl"><b class="mono">${App.esc(d.host.tag)}</b> ${App.esc(d.host.name)}</div><div class="meta mono">${App.esc(d.host.code)}</div></div></div>` : `<div class="empty">${d.category === "安全附件" ? "示例档案未填写宿主设备编码" : "本设备无独立安全附件"}</div>`)}
        </div>
        <div class="card" style="margin-top:14px">
          <div class="head"><div><h3>关联仪表（同区域 / 同回路）</h3><div class="hint">与仪表台账双向关联，联动联锁旁路与检定到期</div></div></div>
          <table class="tbl"><tbody>
            ${d.instruments.map(i => `<tr class="click" onclick="App.insTab='ins';App.insFocus=${App.arg(i.tag)};App.goto('#/instruments')"><td><b class="mono">${App.esc(i.tag)}</b> ${App.esc(i.name)}</td><td>${App.esc(i.loop)} · <span class="tag ${i.system === 'SIS' ? 'purple' : 'blue'}">${App.esc(i.system)}</span></td><td class="num">${App.esc(i.next_cal)}</td></tr>`).join('') || '<tr><td class="empty">无关联仪表</td></tr>'}
          </tbody></table>
        </div>
        <div class="card" style="margin-top:14px">
          <div class="head"><div><h3>相关预警（${d.alerts.length}）</h3></div></div>
          ${d.alerts.map((a, i) => `<div class="alert-item" ${App.alertGlass(a)} onclick="App.showAlert(App._devAlerts[${i}])">${App.levelChip(a.level)}<div><div class="ttl">${App.esc(a.title)}</div><div class="meta">${App.esc(a.ts)} · ${App.esc(a.status)}</div></div></div>`).join('') || '<div class="empty">该设备当前没有关联预警</div>'}
        </div>
        <div class="card" style="margin-top:14px">
          <div class="head"><div><h3>事件与备件履历</h3><div class="hint">累计缺陷 ${d.defects_total || 0} 次 · 未闭环 ${d.defects_open || 0} 项；只按设备编码关联，最新在前</div></div></div>
          ${(d.history || []).map(h => `<div class="hist-item"><span class="tag blue">${App.esc(h.action)}</span><span style="flex:1">${App.esc(h.detail)}</span><span class="muted" style="white-space:nowrap">${App.esc(h.ts)}</span></div>`).join('') || '<div class="empty">尚无与本设备编码匹配的记录</div>'}
        </div>
      </div>
    </div>
    `;
};

App._val = function (id) { const e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
App.regInspect = async function (code) {
  try {
    const r = await App.api('/api/devices/' + encodeURIComponent(code) + '/inspections', { method: 'POST', body: { inspect_date: App._val('inspDate'), result: App._val('inspResult') || '合格', cert_no: App._val('inspCert') } });
    App.toast('已登记检验：下次检验 ' + r.next_inspect + '，健康分 ' + r.health);
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('登记失败：' + e.message); }
};
App.addEvidence = async function (code) {
  const st = App._val('evidStage');
  if (st === '') { App.toast('没有缺失阶段可补录'); return; }
  try {
    const r = await App.api('/api/devices/' + encodeURIComponent(code) + '/stages/' + st + '/evidence', { method: 'POST', body: { evidence_date: App._val('evidDate'), doc_no: App._val('evidDoc'), handler: App._val('evidHandler') } });
    App.toast('证据已补录：档案完整度 ' + r.completeness + '%');
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('补录失败：' + e.message); }
};
App.closeDefect = async function (code) {
  try {
    const r = await App.api('/api/devices/' + encodeURIComponent(code) + '/defects/close', { method: 'POST', body: { measure: App._val('defectMeasure'), acceptor: App._val('defectAcceptor'), close_date: App._val('defectDate') } });
    App.toast('缺陷已关闭，剩余未闭环 ' + r.defects_open + ' 项');
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('关闭失败：' + e.message); }
};
App.updateDevice = async function (code) {
  const body = { status: App._val('updStatus'), change_id: App._val('updChange') };
  if (App._val('updRun') !== '') body.run_hours = Number(App._val('updRun'));
  if (App._val('updSeal') !== '') body.seal_hours = Number(App._val('updSeal'));
  if (App._val('updStock') !== '') body.spare_stock = Number(App._val('updStock'));
  try {
    await App.api('/api/devices/' + encodeURIComponent(code) + '/update', { method: 'POST', body });
    App.toast('运行状态已更新');
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('更新失败：' + e.message); }
};

/* ============================================================ 履职与合规红线 */
App.pages.compliance = {
  title: '履职与合规红线',
  sub: '否定项一票否决 · 20 条重大隐患判定 · 重大危险源档案 11 项 · 履职清单 · 罚则映射',
  async render(view) {
    const data = await App.api('/api/compliance');
    await App.refreshOverview();
    const k = data.kpis, c = k.compliance;
    const rl = data.redlines;
    const auto = rl.filter(r => r.mode === '自动').length, semi = rl.filter(r => r.mode === '半自动').length, manual = rl.filter(r => r.mode === '人工').length;
    view.innerHTML = `
      ${c.triggered > 0 ? `<div class="banner" data-tone="critical" data-pulse><b>红线熔断</b><span>${c.triggered} 项否定项已触发 → 合规状态：<b>不合规（重大隐患 / 停产整改风险）</b>。依据《安全生产法》第 114 条等，重大隐患拒不整改可责令停产停业整顿。</span>
        <span class="spacer"></span></div>` : ''}

      <div class="grid" style="grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)">
        <div class="card">
          <div class="head">
            <div><h3>合规状态与合规指数</h3><div class="hint">状态为二值（合规 / 不合规），指数仅表达红线之外的合规健康度；红线触发即熔断，不显示分数</div></div>
            <span class="pill ${c.triggered > 0 ? 'red' : 'green'}" style="font-size:13px;padding:4px 12px">${c.state}</span>
          </div>
          <div class="row" style="align-items:baseline;gap:14px">
            <div style="font-size:40px;font-weight:800;line-height:1.1;color:${c.triggered > 0 ? '#c00000' : '#1f3864'}">${c.index_display}</div>
            <div class="muted small" style="max-width:420px">= 100 − Σ扣分（当前扣 ${(100 - c.index).toFixed(1)} 分）。扣分项如下，均可在驾驶舱对应模块追溯到具体记录与依据条款。</div>
          </div>
          <div class="tbl-wrap" style="margin-top:10px"><table class="tbl">
            <thead><tr><th>扣分项</th><th class="c">类型</th><th class="num">扣分</th></tr></thead>
            <tbody>${c.deductions.map(d => `<tr><td>${App.esc(d.item)}</td><td class="c"><span class="tag">${App.esc(d.reason)}</span></td><td class="num" style="color:#c00000;font-weight:700">−${d.pts}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">无扣分项</td></tr>'}</tbody>
          </table></div>
          <div class="row" style="margin-top:10px;font-size:11.8px;color:#7b8798">红线熔断解除条件：整改证据经安全总监复核通过并留痕（审计日志不可删除）。</div>
        </div>

        <div class="card">
          <div class="head"><div><h3>20 条重大隐患判定引擎</h3><div class="hint">安监总管三〔2017〕121 号 · 一票否决（否定项）</div></div><span class="pill blue">自动 ${auto} · 半自动 ${semi} · 人工 ${manual}</span></div>
          <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px">
            <div class="box" data-tone="green"><div class="bt">已核验</div><div style="font-size:22px;font-weight:800;color:#4e7a28">${rl.filter(r => r.judged).length}<span style="font-size:12px;color:#8a94a6">/20</span></div></div>
            <div class="box" ${App.glass(c.triggered ? 'red' : 'green', true)}><div class="bt">已触发（熔断）</div><div style="font-size:22px;font-weight:800;color:${c.triggered ? '#c00000' : '#4e7a28'}">${rl.filter(r => r.triggered).length}</div></div>
            <div class="box" ${App.glass(data.docs_rate === 100 ? 'green' : 'orange', true)}><div class="bt">重大危险源档案</div><div style="font-size:22px;font-weight:800;color:${data.docs_rate === 100 ? '#4e7a28' : '#c55a11'}">${data.docs_rate}%</div></div>
          </div>
          <div class="kv" style="grid-template-columns:1fr">
            <div class="muted" style="font-size:12px;line-height:1.75">系统对 20 条逐条给出判定方式：台账/证书/清单可直接比对的走<b>自动判定</b>（约 10 条）；需要“设计清单 vs 现场台账”核对的走<b>半自动</b>（系统出清单、人工确认）；需现场核实的走<b>人工检查表</b>，系统留痕。<br/>本页只读展示判定结果；红线状态由示例台账与规则引擎计算，工作台不再提供模拟触发。</div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:14px">
        <div class="head"><div><h3>红线清单 · 20 条重大隐患判定标准（逐条映射，详见 PRD 附录 A）</h3><div class="hint">状态：合规 / 已触发·熔断 · 点击右侧按钮做熔断演示</div></div></div>
        <div class="tbl-wrap" style="max-height:460px">
        <table class="tbl">
          <thead><tr><th class="c" style="width:44px">条</th><th>重大隐患情形</th><th class="c" style="width:76px">判定方式</th><th class="c" style="width:92px">状态</th><th>系统判定证据 / 说明</th><th class="c" style="width:96px">演示</th></tr></thead>
          <tbody>
          ${rl.map(r => `<tr>
            <td class="c"><b>${App.esc(r.clause)}</b></td>
            <td style="min-width:230px">${App.esc(r.title)}</td>
            <td class="c"><span class="tag ${r.mode === '自动' ? 'green' : r.mode === '半自动' ? 'blue' : 'gold'}">${r.mode}</span></td>
            <td class="c">${r.triggered ? '<span class="pill red">已触发·熔断</span>' : r.judged ? '<span class="pill green">合规</span>' : '<span class="pill gray">未核验</span>'}</td>
            <td class="muted" style="font-size:12px;min-width:260px">${App.esc(r.evidence)}</td>
            <td class="c"></td>
          </tr>`).join('')}
          </tbody>
        </table>
        </div>
      </div>

      <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);margin-top:14px">
        <div class="card">
          <div class="head"><div><h3>重大危险源档案 · 11 项（40 号令 §22）</h3><div class="hint">液氯储罐区（一级重大危险源）· 缺项即计入“一致性清单”并生成 L2 预警</div></div><span class="pill ${data.docs_rate === 100 ? 'green' : 'orange'}">完整率 ${data.docs_rate}%</span></div>
          <div class="tbl-wrap"><table class="tbl"><tbody>
            ${data.major_docs.map(x => `<tr>
              <td style="width:34px" class="muted mono">${String(x.seq).padStart(2, '0')}</td>
              <td>${App.esc(x.item)}</td>
              <td class="num muted" style="width:92px">${x.has ? App.esc(x.updated) : '—'}</td>
              <td class="c" style="width:78px">${x.has ? '<span class="pill green">已归档</span>' : '<span class="pill red">缺失</span>'}</td>
              <td class="c" style="width:62px"></td>
            </tr>`).join('')}
          </tbody></table></div>
        </div>
        <div class="card">
          <div class="head"><div><h3>履职清单与任务日历</h3><div class="hint">包保责任制（应急厅〔2021〕12 号）· 主要负责人 / 技术负责人 / 操作负责人 · 逾期扣分</div></div></div>
          <div class="tbl-wrap" style="max-height:420px">
          <table class="tbl">
            <thead><tr><th>角色</th><th>履职项</th><th class="c">周期</th><th>截止</th><th class="c">状态</th><th class="c">操作</th></tr></thead>
            <tbody>
            ${data.duties.map(x => `<tr>
              <td style="white-space:nowrap">${App.esc(x.role)}</td>
              <td>${App.esc(x.item)}<div class="muted" style="font-size:11.3px">${App.esc(x.evidence)}</div></td>
              <td class="c"><span class="tag">${x.cycle}</span></td>
              <td>${App.esc(x.due)}</td>
              <td class="c">${x.status === '逾期' ? '<span class="pill red">逾期</span>' : '<span class="pill green">已完成</span>'}</td>
              <td class="c">${x.status === '逾期' ? `` : '—'}</td>
            </tr>`).join('')}
            </tbody>
          </table>
          </div>
        </div>
      </div>`;
  }
};

App.simRedline = async function (id, flag) {
  try {
    await App.api(`/api/redlines/${id}/simulate`, { method: 'POST', body: { triggered: flag } });
    await App.refreshOverview();
    App.toast(flag ? '已模拟触发红线：合规指数熔断，已生成 L4 预警' : '已解除该红线');
    App.render();
  } catch (e) { App.toast('操作失败：' + e.message); }
};
App.clearRedlines = async function () {
  const data = await App.api('/api/compliance');
  for (const r of data.redlines.filter(x => x.triggered)) {
    await App.api(`/api/redlines/${r.id}/simulate`, { method: 'POST', body: { triggered: false } });
  }
  await App.refreshOverview(); App.toast('已解除全部红线'); App.render();
};
App.toggleDoc = async function (seq) {
  try {
    await App.api(`/api/major_docs/${seq}/toggle`, { method: 'POST', body: {} });
    await App.refreshOverview(); App.toast('档案状态已更新'); App.render();
  } catch (e) { App.toast('操作失败：' + e.message); }
};
App.doneDuty = async function (id) {
  try {
    await App.api(`/api/duties/${id}/complete`, { method: 'POST', body: {} });
    await App.refreshOverview(); App.toast('履职记录已补交，扣分已消除'); App.render();
  } catch (e) { App.toast('操作失败：' + e.message); }
};
