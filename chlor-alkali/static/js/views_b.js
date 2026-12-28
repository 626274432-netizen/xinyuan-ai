/* 页面：仪表安全 / 变更与合规图谱 / 四维预警 / 台账导入 / 设置·接口通道 */

/* ============================================================ 仪表安全 */
App.insTab = 'ins';
App.pages.instruments = {
  title: '仪表安全管理（DCS / SIS / GDS）',
  sub: '一表一档 · SIF 回路清单 · 联锁投用率 · 旁路摘除审批 · 强检到期 · 报警管理',
  async render(view) {
    const d = await App.api('/api/instruments');
    App._insData = d;
    const _q = (App.insQ || '').trim().toLowerCase();
    const _hit = s => !_q || String(s || '').toLowerCase().includes(_q);
    const areaName = code => (App.AREA_NAMES && App.AREA_NAMES[code]) || code;
    const insList = d.instruments.filter(i => _hit(i.tag + ' ' + i.name + ' ' + i.type + ' ' + i.area + ' ' + areaName(i.area) + ' ' + i.loop + ' ' + i.system + ' ' + i.status));
    const loopList = d.loops.filter(l => _hit(l.loop_id + ' ' + l.desc + ' ' + l.area + ' ' + areaName(l.area) + ' ' + l.sensor + ' ' + l.logic + ' ' + l.final + ' ' + l.status));
    const gdsList = d.gds.filter(g => _hit(g.tag + ' ' + g.medium + ' ' + g.area + ' ' + areaName(g.area) + ' ' + g.status));
    const s = d.stats;
    const insByLoop = Object.create(null); insList.forEach(i => { (insByLoop[i.loop] = insByLoop[i.loop] || []).push(i); });
    const areasPresent = [];
    (App.AREA_ORDER || []).forEach(code => {
      if (insList.some(i => i.area === code) || loopList.some(l => l.area === code) || gdsList.some(g => g.area === code)) areasPresent.push(code);
    });
    insList.forEach(i => { if (areasPresent.indexOf(i.area) < 0) areasPresent.push(i.area); });
    loopList.forEach(l => { if (areasPresent.indexOf(l.area) < 0) areasPresent.push(l.area); });
    gdsList.forEach(g => { if (areasPresent.indexOf(g.area) < 0) areasPresent.push(g.area); });

    const insRow = i => `<div class="alert-item" ${App.glass(App.dueTone(i.days_left), true)} data-tag="${App.esc(i.tag)}" onclick="App.openInsDrawer(${App.arg(i.tag)})" style="cursor:pointer">
      <div style="flex:1;min-width:0">
        <div class="ttl"><b class="mono">${App.esc(i.tag)}</b> ${App.esc(i.name)} <span class="tag ${i.system === 'SIS' ? 'purple' : 'blue'}">${App.esc(i.system)}</span>${i.interlock ? ' <span class="tag red">联锁</span>' : ''}${i.sil ? ` <span class="tag purple">${App.esc(i.sil || '—')}</span>` : ''}${i.is_strong ? ' <span class="tag gold">强检</span>' : ''}</div>
        <div class="meta">${App.esc(i.type)} · 回路 <span class="mono">${App.esc(i.loop)}</span> · 量程 ${i.range_low ?? '—'} ~ ${i.range_high ?? '—'} · 报警 ${i.alarm_hi ?? '—'}/${i.alarm_lo ?? '—'} · 证书 <span class="mono">${App.esc(i.cert_no || '—')}</span></div>
      </div>
      <span class="pill ${i.status === '在用' ? 'green' : 'gray'}">${App.esc(i.status)}</span>${App.daysPill(i.days_left)}
      
    </div>`;
    const gdsRow = g => `<div class="alert-item" ${App.glass(g.status !== '正常' ? 'red' : App.dueTone(g.days_left), true)} data-tag="${App.esc(g.tag)}" onclick="App.openGdsDrawer(${App.arg(g.tag)})" style="cursor:pointer">
      <div style="flex:1;min-width:0">
        <div class="ttl"><b class="mono">${App.esc(g.tag)}</b> 气体报警 · ${App.esc(g.medium)} <span class="tag teal">GDS</span></div>
        <div class="meta">设定值 ${App.esc(g.setpoint)} · 联锁 ${App.esc(g.interlock)} · 上次检定 ${App.esc(g.last_cal || '—')}</div>
      </div>
      <span class="pill ${g.status === '正常' ? 'green' : 'red'}">${App.esc(g.status)}</span>${App.daysPill(g.days_left)}
      
    </div>`;

    const _insAll = d.instruments, _loopAll = d.loops, _gdsAll = d.gds;
    const _allAreas = [];
    (App.AREA_ORDER || []).forEach(code => { if (_insAll.some(i => i.area === code) || _loopAll.some(l => l.area === code) || _gdsAll.some(g => g.area === code)) _allAreas.push(code); });
    _insAll.forEach(i => { if (_allAreas.indexOf(i.area) < 0) _allAreas.push(i.area); });
    _loopAll.forEach(l => { if (_allAreas.indexOf(l.area) < 0) _allAreas.push(l.area); });
    _gdsAll.forEach(g => { if (_allAreas.indexOf(g.area) < 0) _allAreas.push(g.area); });
    const _secCur = (!_q && !App.insFocus) ? (App.insSection || '') : '';
    const _areaCard = code => {
      const insA = _insAll.filter(i => i.area === code), gdsA = _gdsAll.filter(g => g.area === code), loopsA = _loopAll.filter(l => l.area === code);
      const sisN = insA.filter(i => i.system === 'SIS').length, dcsN = insA.filter(i => i.system !== 'SIS').length;
      const pendN = loopsA.filter(l => l.status !== '投用' && l.status !== '旁路中').length;
      const bypN = loopsA.filter(l => l.status === '旁路中').length;
      const missN = insA.filter(i => i.days_left == null).length + gdsA.filter(g => g.days_left == null).length;
      const strongN = insA.filter(i => i.is_strong).length;
      const urgent = (loopsA.find(l => l.status !== '投用' && l.status !== '旁路中') || {}).loop_id || (insA.find(i => i.system === 'SIS') || {}).tag || '';
      const sectionTone = bypN ? 'orange' : pendN ? 'gold' : 'blue';
      return `<div class="sec-card" ${App.glass(sectionTone, true)} tabindex="0" role="button" aria-label="${App.esc(areaName(code))}" onclick="App.insSection='${code}';App.render()" onkeydown="if(event.key==='Enter'){App.insSection='${code}';App.render();}">
        <div class="sec-bar"></div>
        <div class="sec-name">${App.esc(areaName(code))}</div>
        <div class="sec-nums"><span>测点 <b>${insA.length + gdsA.length}</b></span><span>DCS <b>${dcsN}</b></span><span>SIS <b>${sisN}</b></span><span>GDS <b>${gdsA.length}</b></span></div>
        <div class="sec-warns"><span>SIF回路 ${loopsA.length}</span><span class="${pendN ? 'sec-warn' : ''}">待核实 ${pendN}</span><span>强检 ${strongN}</span><span class="${missN ? 'sec-warn' : ''}">待补检定日期 ${missN}</span></div>
        ${urgent ? `<div class="sec-worst muted">最急切：<b class="mono">${App.esc(urgent)}</b></div>` : ''}
        <div class="muted small">点击查看回路与测点 ›</div>
      </div>`;
    };
    const overviewHtml = (!_q && !_secCur) ? `<div class="sec-grid">${_allAreas.map(_areaCard).join('')}</div>` : '';
    const _showAreas = _secCur ? areasPresent.filter(c => c === _secCur) : areasPresent;
    const bodyHtml = (!_q && !_secCur) ? '' : (_showAreas.map(code => {
      const loopsHere = loopList.filter(l => l.area === code);
      const insHere = insList.filter(i => i.area === code);
      const gdsHere = gdsList.filter(g => g.area === code);
      const loose = insHere.filter(i => !loopsHere.some(l => l.loop_id === i.loop));
      const bypassN = loopsHere.filter(l => l.status === '旁路中').length;
      let h = `<div class="area-group">
        <div class="area-group-head"><h3>${App.esc(areaName(code))}</h3><span class="muted small">测点 ${insHere.length} · SIF 回路 ${loopsHere.length} · GDS ${gdsHere.length}${bypassN ? ` · <span style="color:#c55a11;font-weight:700">旁路中 ${bypassN}</span>` : ''}</span></div>`;
      loopsHere.forEach(l => {
        const members = (insByLoop[l.loop_id] || []).filter(i => insHere.indexOf(i) >= 0);
        h += `<div class="loop-strip" ${App.glass(l.status === '旁路中' ? 'orange' : App.dueTone(l.days_left), true)} tabindex="0" role="button" data-tag="${App.esc(l.loop_id)}"${App.insFocus === l.loop_id ? ' style="background:#fff3cd"' : ''} onclick="App.openSifDrawer(${App.arg(l.loop_id)})" onkeydown="if(event.key==='Enter')App.openSifDrawer(${App.arg(l.loop_id)})">
          <b class="mono">${App.esc(l.loop_id)}</b><span class="tag purple">${App.esc(l.sil || '—')}</span>
          <span class="loop-chain"><span class="lc">${App.esc(l.sensor)}</span><span class="arr">→</span><span class="lc">${App.esc(l.logic || "—")}</span><span class="arr">→</span><span class="lc">${App.esc(l.final || "—")}</span></span>
          <span class="muted small">${App.esc(l.desc)}</span>
          <span class="pill ${l.status === '旁路中' ? 'orange' : l.status === '投用' ? 'green' : 'gray'}">${App.esc(l.status)}</span>${App.daysPill(l.days_left)}
          <span style="margin-left:auto"></span>
        </div>`;
        h += members.map(insRow).join('');
      });
      if (loose.length) {
        h += '<div class="muted small" style="margin:8px 0 2px;font-weight:700;color:#52617a">其他控制及仪表测点</div>' + loose.map(insRow).join('');
      }
      if (gdsHere.length) {
        h += '<div class="muted small" style="margin:8px 0 2px;font-weight:700;color:#52617a">气体报警（GDS）</div>' + gdsHere.map(gdsRow).join('');
      }
      h += '</div>';
      return h;
    }).join('') || '<div class="empty">没有符合搜索条件的测点或回路，请清空搜索</div>');

    const rateUnknown = s.rate == null;
    const bypassTone = rateUnknown ? 'gold' : s.rate < 95 ? 'red' : s.rate < 98 ? 'orange' : 'green';
    const total = d.instruments.length + d.gds.length;
    const testDue = d.loops.filter(l => l.days_left != null && l.days_left <= 7 && l.status === '投用');
    const testHint = s.test_rate == null ? '待补功能测试日期及投用状态' :
      (testDue.length ? testDue.length + ' 条回路已到期或将在 7 天内到期' : '有记录的投用回路均在检验周期内');
    view.innerHTML = `
      ${App.lifecycleToolbar(true)}
      <div class="grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">
        <div class="card glass-stat" ${App.glass(bypassTone, true)}><div class="muted small">联锁投用率（SIS）</div>
          <div class="lc-kpi">${rateUnknown ? '待核实' : s.rate+'%'}</div>
          <div class="hint">${rateUnknown ? '示例关联 ' + s.total + ' 条回路，缺少投用记录' : `投用 ${s.in_use} / ${s.total} 条 · 旁路 ${s.bypass} 条`}</div></div>
        <div class="card glass-stat" ${App.glass(testDue.length ? 'orange' : s.test_rate == null ? 'gray' : 'teal', true)}><div class="muted small">SIF 检验测试按期完成率</div>
          <div class="lc-kpi">${s.test_rate == null ? '—' : s.test_rate + '%'}</div>
          <div class="hint">${testHint}</div></div>
        <div class="card glass-stat" ${App.glass('gold')}><div class="muted small">强检仪表</div><div class="lc-kpi">${s.strong}</div>
          <div class="hint">依据测点台账的强制检定标记</div></div>
        <div class="card glass-stat" ${App.glass(s.due30 || s.missing_cal ? 'gold' : 'blue', true)}><div class="muted small">30 日内检定到期</div><div class="lc-kpi">${s.missing_cal === total ? '—' : s.due30}</div>
          <div class="hint">${s.missing_cal ? s.missing_cal + ' 条待补检定日期' : '含仪表与气体探测器'}</div></div>
      </div>
      ${s.bypass ? `<div class="conclusion" data-tone="orange" data-pulse style="margin-bottom:12px">当前旁路：${d.loops.filter(l => l.status === '旁路中').map(l => `<b>${App.esc(l.loop_id)}</b>（${App.esc(l.desc)}），审批单 ${App.esc(l.bypass_approved)}，计划恢复 ${App.esc(l.bypass_until)}`).join('；')}。旁路到期未恢复将升级为 <b>L4 红线</b>（20 条 #4：系统未投入使用）。</div>` : ''}
      ${overviewHtml}
      ${_secCur ? `<button class="btn sm" onclick="App.insSection='';App.render()">‹ 返回区域总览</button>` : ''}
      <div class="card">
        <div class="head lc-ins-head">
          <div><h3>测点与回路 · ${total} 条记录</h3><div class="hint">DCS ${d.instruments.filter(i => i.system === 'DCS').length} · SIS ${d.instruments.filter(i => i.system === 'SIS').length} · GDS ${d.gds.length}　按系统分列，共 ${new Set([...d.instruments, ...d.gds].map(i => i.tag)).size} 个不同位号</div></div>
          <input id="insSearch" placeholder="搜索位号 / 回路 / 区域" value="${App.esc(App.insQ || '')}" style="width:200px;padding:6px 10px;border:1px solid #cfdaea;border-radius:8px;font-size:12.5px;outline:none" oninput="clearTimeout(window._insSearchT);window._insSearchT=setTimeout(()=>{App.insQ=this.value;App.render().then(()=>{const el=document.getElementById('insSearch');if(el){el.focus();try{el.setSelectionRange(el.value.length,el.value.length);}catch(e){}}});},320)"/>
          <span class="muted small">依据：AQ/T 3034-2022 4.11 · 鄂尔多斯条例 §26 · 40 号令 §13 · GB/T 50770 · GB/T 50493</span>
        </div>
        ${bodyHtml}
      </div>`;
    if (App.insFocus) { setTimeout(() => { const el = Array.from(view.querySelectorAll('[data-tag]')).find(row => row.dataset.tag === App.insFocus); if (el) el.scrollIntoView({ block: 'center' }); }, 60); }
  }
};


App._histHtml = function (targets) {
  const d = App._insData || {};
  const rows = (d.audit || []).filter(a => targets.indexOf(a.target) >= 0);
  if (!rows.length) return '<div class="muted small" style="margin-top:10px">履历：尚无关联履历。</div>';
  return `<div style="margin-top:12px"><div style="font-weight:700;color:#52617a;font-size:12px;margin-bottom:4px">履历记录（登记留痕，最新在前）</div>${rows.map(h => `<div class="hist-item"><span class="tag blue">${App.esc(h.action)}</span><span style="flex:1">${App.esc(h.detail)}</span><span class="muted" style="white-space:nowrap">${App.esc(h.ts)}</span></div>`).join('')}</div>`;
};
App.openInsDrawer = function (tag) {
  const d = App._insData || {}; const i = (d.instruments || []).find(x => x.tag === tag); if (!i) return;
  const kv = (k, v) => `<div><div class="k">${k}</div><div class="v">${v}</div></div>`;
  const _loop = (d.loops || []).find(l => l.loop_id === i.loop || l.sensor === i.tag);
  const _loopHtml = _loop ? `<div style="margin-top:12px"><div style="font-weight:700;color:#52617a;font-size:12px;margin-bottom:4px">所属回路 ${App.esc(_loop.loop_id)} · ${App.esc(_loop.desc)}</div><div class="loop-chain"><span class="lc">${App.esc(_loop.sensor)}</span><span class="arr">→</span><span class="lc">${App.esc(_loop.logic || "—")}</span><span class="arr">→</span><span class="lc">${App.esc(_loop.final || "—")}</span><span class="tag purple">${App.esc(_loop.sil || "—")}</span><span class="pill ${_loop.status === '旁路中' ? 'orange' : _loop.status === '投用' ? 'green' : 'gray'}">${App.esc(_loop.status)}</span></div></div>` : '';
  const _histHtml = App._histHtml([i.tag, i.loop]);
  App.modal(`<h3>${App.esc(i.tag)} · ${App.esc(i.name)}</h3>
    <div class="kv" style="grid-template-columns:repeat(3,1fr)">
      ${kv('类型 / 系统', `${App.esc(i.type)} · <span class="tag ${i.system === 'SIS' ? 'purple' : 'blue'}">${App.esc(i.system)}</span>`)}
      ${kv('区域 / 所属回路', `${App.esc(App.AREA_NAMES[i.area] || i.area)} · <span class="mono">${App.esc(i.loop)}</span>`)}
      ${kv('量程', `${i.range_low ?? '—'} ~ ${i.range_high ?? '—'}`)}
      ${kv('报警值 高 / 低', `${i.alarm_hi ?? '—'} / ${i.alarm_lo ?? '—'}`)}
      ${kv('联锁 / SIL', `${i.interlock ? '联锁' : '—'} / ${i.sil ? `<span class="tag purple">${App.esc(i.sil || '—')}</span>` : '—'}`)}
      ${kv('强检', i.is_strong ? '<span class="tag gold">强制检定</span>' : '校准')}
      ${kv('下次检定', `${App.esc(i.next_cal || '—')} ${App.daysPill(i.days_left)}`)}
      ${kv('证书编号', `<span class="mono">${App.esc(i.cert_no || '—')}</span>`)}
      ${kv('状态', `<span class="pill ${i.status === '在用' ? 'green' : 'gray'}">${App.esc(i.status)}</span>`)}
    </div>
    ${_loopHtml}${_histHtml}
    <p class="muted small" style="margin-top:10px">报警设定值不在此页修改，须先发起变更（MOC）后由仪表专业调整。</p>
    <div class="row"><button class="btn" onclick="App.closeModal()">关闭</button></div>`);
};
App.openSifDrawer = function (loopId) {
  const d = App._insData || {}; const l = (d.loops || []).find(x => x.loop_id === loopId); if (!l) return;
  const kv = (k, v) => `<div><div class="k">${k}</div><div class="v">${v}</div></div>`;
  const chain = [['传感器', l.sensor], ['逻辑', l.logic], ['执行元件', l.final]].map(c => `<div class="box" style="flex:1;text-align:center"><div class="bt">${c[0]}</div><b class="mono">${App.esc(c[1] || '待补')}</b></div>`).join('<span style="align-self:center;color:#7b8798">→</span>');
  const _histHtml = App._histHtml([l.loop_id]);
  App.modal(`<h3>${App.esc(l.loop_id)} · ${App.esc(l.desc)}</h3>
    <div class="row" style="align-items:stretch;margin-top:4px">${chain}</div>
    <div class="kv" style="grid-template-columns:repeat(3,1fr);margin-top:12px">
      ${kv('SIL / 区域', `<span class="tag purple">${App.esc(l.sil || '—')}</span> · ${App.esc(App.AREA_NAMES[l.area] || l.area)}`)}
      ${kv('测试周期', l.test_cycle_days ? `${l.test_cycle_days} 天` : '待补')}
      ${kv('状态', `<span class="pill ${l.status === '旁路中' ? 'orange' : l.status === '投用' ? 'green' : 'gray'}">${App.esc(l.status)}</span>`)}
      ${kv('上次功能测试', l.last_test || '—')}
      ${kv('下次检验测试', `${App.esc(l.next_test || '—')} ${App.daysPill(l.days_left)}`)}
      ${kv('旁路 / 关联变更', l.status === '旁路中' ? `<span class="tag orange">审批 ${App.esc(l.bypass_approved)}</span><div class="muted" style="font-size:11.3px">恢复时限 ${App.esc(l.bypass_until)}</div>` : (l.change_id ? `<span class="tag red">关联 ${App.esc(l.change_id)} 未复核</span>` : '—'))}
    </div>
    ${_histHtml}
    <div class="row" style="margin-top:12px">${l.status === '旁路中' ? `` : ``}<button class="btn" onclick="App.closeModal()">关闭</button></div>`);
};
App.openGdsDrawer = function (tag) {
  const d = App._insData || {}; const g = (d.gds || []).find(x => x.tag === tag); if (!g) return;
  const kv = (k, v) => `<div><div class="k">${k}</div><div class="v">${v}</div></div>`;
  const _histHtml = App._histHtml([g.tag]);
  App.modal(`<h3>${App.esc(g.tag)} · 气体报警</h3>
    <div class="kv" style="grid-template-columns:repeat(3,1fr)">
      ${kv('检测介质', App.esc(g.medium))}
      ${kv('区域', App.esc(App.AREA_NAMES[g.area] || g.area))}
      ${kv('报警设定值', App.esc(g.setpoint))}
      ${kv('联锁关系', App.esc(g.interlock))}
      ${kv('下次检定', `${App.esc(g.next_cal || '—')} ${App.daysPill(g.days_left)}`)}
      ${kv('状态', `<span class="pill ${g.status === '正常' ? 'green' : 'red'}">${App.esc(g.status)}</span>`)}
    </div>
    ${_histHtml}
    <div class="row" style="margin-top:12px"><button class="btn" onclick="App.closeModal()">关闭</button></div>`);
};

App._dateField = function (id) { return `<input type="date" id="${id}" value="${new Date().toISOString().slice(0, 10)}"/>`; };
App.sifTestModal = function (loopId) {
  App.modal(`<h3>登记功能测试 · ${loopId}</h3>
    <div class="field"><label>测试日期</label>${App._dateField('testDate')}</div>
    <div class="field"><label>测试结论</label><select id="testResult"><option>合格</option><option>不合格</option></select></div>
    <div class="field"><label>测试人（选填）</label><input id="testTester" placeholder="如：仪表专业工程师"/></div>
    <div class="row"><button class="btn primary" onclick="App.submitSifTest('${loopId}')">保存登记</button><button class="btn" onclick="App.closeModal()">取消</button></div>`);
};
App.submitSifTest = async function (loopId) {
  try {
    const r = await App.api('/api/sif/' + encodeURIComponent(loopId) + '/test', { method: 'POST', body: { test_date: App._val('testDate'), result: App._val('testResult') || '合格', tester: App._val('testTester') } });
    App.closeModal(); App.toast('已登记功能测试：下次检验测试 ' + r.next_test);
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('登记失败：' + e.message); }
};
App.sifRestoreModal = function (loopId) {
  App.modal(`<h3>恢复投用 · ${loopId}</h3><p style="font-size:13px;line-height:1.7">恢复后该联锁立即重新投用，旁路时限与审批记录将清除（本次操作保留在审计日志中）。确认恢复吗？</p><div class="row"><button class="btn teal" onclick="App.submitSifRestore('${loopId}')">确认恢复投用</button><button class="btn" onclick="App.closeModal()">取消</button></div>`);
};
App.submitSifRestore = async function (loopId) {
  try {
    await App.api('/api/sif/' + encodeURIComponent(loopId) + '/restore', { method: 'POST', body: {} });
    App.closeModal(); App.toast(loopId + ' 已恢复投用，联锁投用率已重算');
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('恢复失败：' + e.message); }
};
App.sifBypassModal = function (loopId) {
  App.modal(`<h3>申请旁路 · ${loopId}</h3>
    <div class="field"><label>审批单号（必填）</label><input id="bpApproval" placeholder="如 AP-2026-1217-01"/></div>
    <div class="field"><label>恢复时限（必填）</label><input type="datetime-local" id="bpUntil"/></div>
    <div class="field"><label>事由（选填）</label><input id="bpReason" placeholder="如：传感器校验"/></div>
    <div class="row"><button class="btn primary" onclick="App.submitSifBypass('${loopId}')">提交申请</button><button class="btn" onclick="App.closeModal()">取消</button></div>
    <p class="muted small" style="margin-top:8px">旁路期间该联锁退出保护；恢复时限到期未恢复将自动升级预警。</p>`);
};
App.submitSifBypass = async function (loopId) {
  try {
    const r = await App.api('/api/sif/' + encodeURIComponent(loopId) + '/bypass', { method: 'POST', body: { approval: App._val('bpApproval'), until: App._val('bpUntil'), reason: App._val('bpReason') } });
    App.closeModal(); App.toast('旁路已登记，恢复时限 ' + r.bypass_until);
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('申请失败：' + e.message); }
};
App.calModal = function (tag, kind) {
  App.modal(`<h3>登记检定 · ${tag}</h3>
    <div class="field"><label>检定日期</label>${App._dateField('calDate')}</div>
    <div class="field"><label>证书编号${kind === 'ins' ? '（必填）' : '（选填）'}</label><input id="calCert" placeholder="如 JD-2026-xxxx"/></div>
    <div class="row"><button class="btn primary" onclick="App.submitCal('${tag}','${kind}')">保存登记</button><button class="btn" onclick="App.closeModal()">取消</button></div>`);
};
App.submitCal = async function (tag, kind) {
  const path = kind === 'gds' ? '/api/gds/' + encodeURIComponent(tag) + '/calibration' : '/api/instruments/' + encodeURIComponent(tag) + '/calibration';
  try {
    const r = await App.api(path, { method: 'POST', body: { cal_date: App._val('calDate'), cert_no: App._val('calCert') } });
    App.closeModal(); App.toast('已登记检定：下次检定 ' + r.next_cal);
    await App.refreshOverview(); App.render();
  } catch (e) { App.toast('登记失败：' + e.message); }
};

/* ============================================================ 变更与合规图谱 */
App.selChange = null;
App.pages.changes = {
  title: '变更管理（MOC）与合规图谱',
  sub: '八步流程 · 程序合规校验 · 影响传播 · 资料存疑信号 · 图谱化溯源（鄂尔多斯条例 §29 / AQ/T 3034 4.15）',
  async render(view) {
    const list = (await App.api('/api/changes')).items;
    if (!App.selChange || !list.find(c => c.id === App.selChange)) {
      App.selChange = (list.find(c => c.broken) || list[0]).id;
    }
    const g = await App.api(`/api/graph/${App.selChange}`);
    const cur = list.find(c => c.id === App.selChange);
    const statusTone = { '已关闭': 'green', '整改中': 'red', '待审批': 'gold', '待验收': 'orange' };
    const changeGlass = c => {
      if (c.status === '已关闭' || c.status === '已取消') return App.glass(c.status === '已关闭' ? 'green' : 'gray');
      return App.glass(c.broken ? 'red' : c.unupdated?.length ? 'orange' : statusTone[c.status], true);
    };
    view.innerHTML = `
      <div class="change-layout">
        <div>
          <div class="sec-title"><span class="bar"></span>变更单（${list.length}）</div>
          ${list.map(c => `
            <div class="change-card ${c.id === App.selChange ? 'active' : ''}" ${changeGlass(c)} onclick="App.selChange='${c.id}';App.render()">
              <div class="row"><span class="id">${c.id}</span><span class="spacer"></span><span class="pill ${statusTone[c.status] || 'gray'}">${c.status}</span></div>
              <div class="t">${App.esc(c.title)}</div>
              <div class="row" style="font-size:11.3px;color:#7b8798;gap:6px">
                <span class="tag">${App.esc(c.type)}</span><span class="tag ${c.risk_level === '高' ? 'red' : c.risk_level === '中' ? 'orange' : ''}">风险 ${c.risk_level}</span>
                <span>节点 ${c.done}/${c.total}</span>${c.broken ? '<span class="pill red">程序断链</span>' : ''}${c.unupdated && c.unupdated.length ? `<span class="pill orange">未更新 ${c.unupdated.length}</span>` : ''}
              </div>
            </div>`).join('')}
          <div class="card" style="margin-top:8px">
            <div class="muted" style="font-size:11.8px;line-height:1.7">图谱即合规：每个节点是原子事实，每条边是明确关系。系统沿“义务 → 变更单 → 证据/对象”路径检查，缺一即红虚线断链，并生成《变更合规缺陷单》。</div>
          </div>
        </div>

        <div>
          <div class="card">
            <div class="head">
              <div><h3>${App.esc(g.change.id)} · ${App.esc(g.change.title)}</h3>
                <div class="hint">${App.esc(g.change.type)} · 对象 ${App.esc(g.change.obj)} · 申请人 ${App.esc(g.change.applicant)} · ${App.esc(g.change.created)} · 风险等级 ${App.esc(g.change.risk_level)}</div></div>
              <span class="pill ${statusTone[g.change.status] || 'gray'}" style="font-size:13px;padding:4px 12px">${g.change.status}</span>
            </div>
            <div class="node-flow">
              ${cur.nodes.map(n => `<div class="nf ${n.done ? 'done' : (n.name === '风险评估与告知' ? 'miss' : 'todo')}">
                <div class="n">${n.done ? '✓ ' : (n.name === '风险评估与告知' ? '✕ ' : '○ ')}${App.esc(n.name)}${(!n.done && n.name === '风险评估与告知') ? '<span class="fx-badge" aria-label="问题节点"></span>' : ''}</div>
                <div class="s">${n.done ? App.esc(n.time) : (n.name === '风险评估与告知' ? '缺失' : '待办')}</div></div>`).join('')}
            </div>
          </div>

          <div class="card" style="margin-top:14px">
            <div class="head"><div><h3>合规图谱 · 条款—义务—变更—证据—对象</h3><div class="hint">滚轮缩放 / 拖拽平移 / 节点可拖动 · 悬停查看关系</div></div>
              <div class="row">
                ${g.categories.map((c, i) => `<span class="lg-chip"><i style="background:${['#2e75b6', '#0f7b7b', '#53438c', '#c00000', '#c55a11', '#4e7a28'][i]}"></i>${c}</span>`).join('')}
              </div>
            </div>
            <div class="graph-wrap"><div id="graphChart"></div><div id="graphFx" class="graph-fx"></div></div>
            <div class="conclusion ${g.conclusion.indexOf('断链') >= 0 ? '' : 'ok'}" ${App.glass(g.conclusion.includes('断链') ? 'red' : 'green', true)}>${App.esc(g.conclusion)}</div>
          </div>

          <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:14px">
            <div class="card">
              <div class="head"><div><h3>影响传播 · 必须同步更新的对象</h3><div class="hint">变更验收后 7 日内应完成更新，否则“未闭环”</div></div></div>
              <table class="tbl"><tbody>
                ${cur.impacts.map(i => `<tr><td>${App.esc(i.name)}</td><td class="c" style="width:86px">${i.updated ? '<span class="pill green">已更新</span>' : '<span class="pill orange">未更新</span>'}</td></tr>`).join('') || '<tr><td class="muted">该变更未定义影响清单</td></tr>'}
              </tbody></table>
            </div>
            <div class="card">
              <div class="head"><div><h3>合规要点（对应图谱判定）</h3></div></div>
              <div class="box"><div class="bt">程序合规校验规则</div>
                <ol style="margin:0;padding-left:17px;font-size:12.4px;line-height:1.8">
                  <li>八节点均需存在对应证据（申请、风险评估与告知、管控措施、审批、实施、验收、归档、关闭）；</li>
                  <li>时间戳必须递增：审批 ≥ 评估，实施 ≥ 审批，验收 ≥ 实施完成；</li>
                  <li>未完成风险评估却已进入审批/实施/验收 → <b>程序断链（红线级缺陷，L3）</b>；</li>
                  <li>验收完成但影响清单未全部更新或未归档 → <b>未闭环</b>，不得关闭；</li>
                  <li>关闭后不可编辑，只能发起新的变更，历史版本永久留存。</li>
                </ol></div>
              <div class="muted" style="font-size:11.8px;margin-top:8px">依据：鄂尔多斯市危险化学品安全管理条例 §29、§55（罚 1–3 万元）；AQ/T 3034-2022 4.15；安监总管三〔2013〕88 号。</div>
            </div>
          </div>
        </div>
      </div>`;

    /* 图谱 */
    const colorMap = { '法规条款': '#2e75b6', '合规义务': '#0f7b7b', '变更单': '#53438c', '断链·缺失': '#c00000', '未闭环': '#c55a11', '已满足': '#4e7a28' };
    const catIdx = {}; g.categories.forEach((c, i) => { catIdx[c] = i; });
    const idToName = {}; g.nodes.forEach(n => { idToName[n.id] = n.name; });
    const data = g.nodes.map(n => {
      const col = colorMap[n.category] || '#888';
      const isChange = n.category === '变更单';
      return {
        name: n.name, category: catIdx[n.category], symbolSize: n.symbolSize,
        itemStyle: n.hollow ? { color: '#fff', borderColor: col, borderWidth: 2.2, borderType: 'dashed' } : { color: col, borderColor: '#fff', borderWidth: 1.5 },
        label: { show: true, position: isChange ? 'bottom' : 'bottom', fontSize: isChange ? 12 : 10.8, fontWeight: isChange ? 700 : 500, color: '#2b3a4f', lineHeight: 14, formatter: p => p.name },
      };
    });
    const links = g.links.map(l => ({
      source: idToName[l.source], target: idToName[l.target],
      label: { show: true, formatter: l.label, fontSize: 9.5, color: (l.lineStyle && l.lineStyle.color) || '#888', fontWeight: 600 },
      lineStyle: Object.assign({ curveness: 0.12 }, l.lineStyle),
    }));
    App.chart('graphChart', {
      animationDuration: 700,
      tooltip: {
        formatter: p => {
          if (p.dataType === 'edge') return `${p.data.source} → ${p.data.target}：${p.data.label.formatter || ''}`;
          return `<b>${p.name}</b><br/>类型：${g.categories[p.data.category] || ''}`;
        }
      },
      series: [{
        type: 'graph', layout: 'force', roam: true, draggable: true, categories: g.categories.map(c => ({ name: c, itemStyle: { color: colorMap[c] } })),
        data: data, links: links, edgeSymbol: ['none', 'arrow'], edgeSymbolSize: 6,
        force: { repulsion: 560, edgeLength: [78, 150], gravity: 0.07, friction: 0.2, layoutAnimation: true },
        emphasis: { focus: 'adjacency', lineStyle: { width: 3 } },
        labelLayout: { hideOverlap: false },
      }]
    });
    try {
      const _fx = document.getElementById('graphFx');
      const _ch = App.charts[App.charts.length - 1];
      if (_fx && _ch) {
        const _badCat = catIdx['断链·缺失'];
        const _place = () => {
          try {
            const _opt = _ch.getOption();
            const _data = (_opt.series && _opt.series[0] && _opt.series[0].data) || [];
            const _miss = _data.map((n, i) => ({ n, i })).filter(x => x.n && x.n.category === _badCat);
            _fx.innerHTML = _miss.map((x, idx) => {
              const px = _ch.convertToPixel({ seriesIndex: 0 }, [x.n.x || 0, x.n.y || 0]);
              if (!px) return '';
              return `<span class="fx-dot${idx >= 6 ? ' static' : ''}" style="left:${px[0]}px;top:${px[1]}px"></span>`;
            }).join('');
          } catch (e) {}
        };
        requestAnimationFrame(_place);
        _ch.on('graphRoam', _place);
        _ch.on('finished', _place);
      }
    } catch (e) {}
  }
};

/* ============================================================ 四维预警 */
App.warnMetric = 'power';
App.pages.warnings = {
  title: '四维预警中心',
  sub: '三条线定基准（硬限 / 同工况基线带 / 死区）· 双向判偏离 · 四步反向核查：D4 → D3 计量 → D1 设备 → D2 履职 → 工艺',
  async render(view) {
    const d = await App.api('/api/warnings');
    App._warnAlerts = d.alerts;
    const k = d.kpis;
    const metric = App.warnMetric;
    const ind = d.indicators.find(i => i.key === metric) || d.indicators[0];
    const dimGlass = x => {
      const active = ['关注', '预警', '待核实', '熔断'].includes(x.status);
      const alerts = x.dim === 'D4' ? d.alerts : App.overview?.alerts || [];
      const level = ['L4', 'L3', 'L2', 'L1'].find(lv => alerts.some(a => a.dim === x.dim && a.level === lv));
      const tone = x.status === '熔断' ? 'red' : active ? App.levelTone[level] || 'gold' : x.tone;
      return App.glass(tone, active);
    };

    view.innerHTML = `
      <div class="row" style="margin-bottom:12px">
        <div class="tri-legend" style="margin-top:0">
          <span><b>① 硬限</b>：工艺卡片 / 设计值 / 能耗限额，越线即违规</span>
          <span><b>② 基线带</b>：同工况（班次 × 产量档）近 30–90 天，中位数 ± k·MAD，动态</span>
          <span><b>③ 死区</b>：带外容差，吸收抄表误差，连续 2 期出带才升级</span>
        </div>
        <span class="spacer"></span>
        <button class="btn primary" onclick="App.runAnalyze()">重新分析四维预警</button>${d.第三方 ? `<span class="muted small">数据源：${App.esc(d.第三方.source)} · ${d.第三方.days} 天 · 最新 ${App.esc(d.第三方.latest_date)}</span>` : ''}
      </div>

      <div class="dim-cards" style="margin-bottom:14px">
        ${d.dims.map(x => `<div class="dim-card" ${dimGlass(x)} onclick="App.goto('#/${x.dim === 'D4' ? 'warnings' : x.dim === 'D3' ? 'instruments' : x.dim === 'D1' ? 'devices' : 'compliance'}')">
          <div class="row"><span class="dn">${x.dim}</span><span class="spacer"></span><span class="pill ${x.tone}">${x.status}</span></div>
          <div class="nm">${x.name}</div><div class="dt">${x.detail}</div></div>`).join('')}
      </div>

      <div class="grid warn-overview">
        <div class="card">
          <div class="head">
            <div><h3>D4 指标偏差 · 同工况基线</h3><div class="hint">${ind.label}（${ind.unit}）· 基线取近 ${ind.base_days} 天（按班次分层）· 灰蓝带 = 基线带 ±2.5σ，绿色虚线 = 中位数，红线 = 硬限</div></div>
            <div class="chips">${d.indicators.map(i => `<span class="chip ${metric === i.key ? 'active' : ''}" onclick="App.warnMetric='${i.key}';App.render()">${i.label}</span>`).join('')}</div>
          </div>
          <div id="warnChart" class="chart" style="height:292px"></div>
          <div class="row" style="margin-top:8px;font-size:11.8px;color:#52617a">
            <span>同工况中位数 <b class="mono">${ind.median}</b></span><span>·</span><span>MAD <b class="mono">${ind.mad}</b></span><span>·</span>
            <span>硬限 ${ind.hard[0] !== null ? '<b class="mono">' + ind.hard[0] + '</b>' : '—'} ~ ${ind.hard[1] !== null ? '<b class="mono">' + ind.hard[1] + '</b>' : '—'}</span><span>·</span>
            <span>方向规则：${ind.hard[2] === 'both' ? '双向（升、降均判）' : ind.hard[2] === 'high' ? '仅查上升' : '仅查下降'}</span>
          </div>
          <div class="tbl-wrap" style="margin-top:10px"><table class="tbl">
            <thead><tr><th>近 3 日</th><th class="c">班次</th><th class="num">当日值</th><th class="num">同工况基线</th><th class="num">偏差</th><th class="num">稳健 Z</th><th class="c">判定</th></tr></thead>
            <tbody>${ind.points.map(p => {
              const lo = ind.hard[0], hi = ind.hard[1], mode = ind.hard[2];
              const dirOk = mode === 'both' ? Math.abs(p.z) >= 2.5 : mode === 'high' ? p.z >= 2.5 : p.z <= -2.5;
              const hardHit = (hi !== null && p.value > hi) || (lo !== null && p.value < lo);
              const judge = hardHit ? '<span class="pill red">越硬限</span>' : dirOk ? (Math.abs(p.z) >= 3.5 ? '<span class="pill red">强偏离</span>' : '<span class="pill orange">轻度偏离</span>') : '<span class="pill green">带内</span>';
              return `<tr><td>${p.date}</td><td class="c">${p.shift}</td><td class="num mono">${p.value}</td><td class="num mono">${p.median}</td><td class="num mono" style="color:${p.pct > 0 ? '#c00000' : '#0f7b7b'}">${p.pct > 0 ? '+' : ''}${p.pct}%</td><td class="num mono">${p.z}</td><td class="c">${judge}</td></tr>`;
            }).join('')}</tbody>
          </table></div>
        </div>

        <div class="card">
          <div class="head"><div><h3>四维耦合规则矩阵（初始规则库）</h3><div class="hint">单维偏离只报“信号”，多维印证才升级；D4 是探针，定性靠证据与工艺</div></div></div>
          <div class="tbl-wrap" style="max-height:420px">
          <table class="tbl">
            <thead><tr><th>组合信号</th><th>判定</th><th class="c">等级</th></tr></thead>
            <tbody>${d.coupling.map(c => `<tr><td style="font-size:12px">${App.esc(c[0])}</td><td style="font-size:12px">${App.esc(c[1] || '待补')}<div class="muted" style="font-size:11px">${App.esc(c[3])}</div></td><td class="c"><span class="tag ${c[2].indexOf('L3') >= 0 ? 'red' : 'orange'}">${c[2]}</span></td></tr>`).join('')}</tbody>
          </table>
          </div>
        </div>
      </div>

      <div class="sec-title" style="margin-top:16px"><span class="bar"></span>D4 归因卡 · 触发后的预警（${d.alerts.length}）</div>
      ${d.alerts.map(a => `
        <div class="warn-card ${a.level}" ${App.alertGlass(a)}>
          <h4>${App.levelChip(a.level)} <span style="flex:1">${App.esc(a.title)}</span>
            <span class="pill gray">${a.status}</span></h4>
          <div style="font-size:12.6px;color:#475569;margin-top:6px;line-height:1.7">${App.esc(a.detail)}</div>
          <div class="two-col">
            <div class="box"><div class="bt">候选原因（按核查优先级）</div><ol>${a.causes.map(c => `<li>${App.esc(c)}</li>`).join('')}</ol></div>
            <div class="box"><div class="bt">四步反向核查（D3 → D1 → D2 → 工艺）</div><ol>${a.steps.map(c => `<li>${App.esc(c)}</li>`).join('')}</ol></div>
          </div>
          <div class="row" style="margin-top:10px;font-size:11.8px;color:#7b8798">
            <span>触发 ${App.esc(a.ts)} · 责任：${App.esc(a.assignee)}</span><span>·</span><span>依据：${App.esc(a.basis)}</span>
            <span class="spacer"></span>
            ${App._alertTarget(a) ? `<button class="btn sm teal" onclick="App.gotoAlertTarget(App._warnAlerts.find(x=>x.uid==='${a.uid}'))">定位证据</button>` : ''}
            <button class="btn sm" onclick="App.showAlert(App._warnAlerts.find(x=>x.uid==='${a.uid}'))">查看详情与处置</button>
            <button class="btn sm primary" onclick="App.feedback('${a.uid}','已确认')">已确认</button>
            <button class="btn sm" onclick="App.feedback('${a.uid}','误报')">误报</button>
          </div>
        </div>`).join('') || '<div class="card"><div class="empty">当前无 D4 异常，所有指标位于同工况基线带内</div></div>'}

      <div class="card" style="margin-top:6px">
        <div class="head"><div><h3>氯碱消耗日报 · 本地数据</h3><div class="hint">吨碱单耗仅适用于氯碱。金属钠生产记录单独统计。</div></div><a class="btn sm" href="#/sodium">查看金属钠日报</a><button class="btn sm" onclick="App.exportXlsx('daily')">导出日报Excel</button></div>
        <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>日期</th><th class="c">班次</th><th class="num">产量</th><th class="num">电单耗</th><th class="num">蒸汽/水耗</th><th class="num">原盐单耗</th><th class="num">氮气单耗</th><th class="num">电流效率%</th><th class="num">槽压(V)</th><th>备注</th></tr></thead>
          <tbody>${d.reports.map(r => {
            const anom = r.anom === true || (r.anom === undefined && (Math.abs(r.power_pt - 2200) > 60 || r.steam_pt > 0.435 || r.eff < 93.5));
            const fmt = (v, n) => v == null ? '—' : Number(v).toFixed(n === undefined ? 3 : n);
            return `<tr style="${anom ? 'background:#fff8f0' : ''}"><td>${r.date}</td><td class="c">${r.shift}</td><td class="num mono">${fmt(r.output_t, 1)}</td>
              <td class="num mono" style="font-weight:${anom ? 700 : 400};color:${anom ? '#c00000' : 'inherit'}">${fmt(r.power_pt, 1)}</td>
              <td class="num mono">${fmt(r.steam_pt)} / ${fmt(r.water_pt, 2)}</td>
              <td class="num mono">${fmt(r.salt_pt)}</td><td class="num mono">${fmt(r.nitrogen_pt)}</td>
              <td class="num mono" style="color:${anom ? '#c00000' : 'inherit'};font-weight:${anom ? 700 : 400}">${fmt(r.eff, 1)}</td><td class="num mono">${fmt(r.volt, 2)}</td>
              <td class="muted" style="font-size:11.8px">${App.esc(r.note || '')}</td></tr>`;
          }).join('')}</tbody>
        </table>
        </div>
      </div>`;

    /* 指标图 */
    const s = ind.series, dates = s.map(p => p.date.slice(5)), vals = s.map(p => p.value);
    const pMap = {}; ind.points.forEach(p => { pMap[p.date] = p; });
    const scatter = ind.points.map(p => {
      const lo = ind.hard[0], hi = ind.hard[1], mode = ind.hard[2];
      const dirOk = mode === 'both' ? Math.abs(p.z) >= 2.5 : mode === 'high' ? p.z >= 2.5 : p.z <= -2.5;
      if (!dirOk) return null;
      return { value: [p.date.slice(5), p.value], p: p, itemStyle: { color: Math.abs(p.z) >= 3.5 ? '#c00000' : '#c55a11', borderColor: '#fff', borderWidth: 2 } };
    }).filter(Boolean);
    const markLines = [{ yAxis: ind.median, lineStyle: { color: '#4e7a28', type: 'dashed', width: 1.3 }, label: { formatter: '基线 ' + ind.median, color: '#4e7a28', fontSize: 10.5, position: 'insideEndTop' } }];
    if (ind.hard[0] !== null) markLines.push({ yAxis: ind.hard[0], lineStyle: { color: '#c00000', type: 'dotted', width: 1.4 }, label: { formatter: '硬限 ' + ind.hard[0], color: '#c00000', fontSize: 10.5, position: 'insideStartBottom' } });
    if (ind.hard[1] !== null) markLines.push({ yAxis: ind.hard[1], lineStyle: { color: '#c00000', type: 'dotted', width: 1.4 }, label: { formatter: '硬限 ' + ind.hard[1], color: '#c00000', fontSize: 10.5, position: 'insideStartTop' } });
    const loBand = ind.median - 2.5 * 1.4826 * ind.mad, hiBand = ind.median + 2.5 * 1.4826 * ind.mad;
    App.chart('warnChart', {
      grid: { left: 56, right: 22, top: 22, bottom: 28 },
      tooltip: { trigger: 'axis', formatter: p => { const x = p[0].axisValue; const full = Object.values(pMap).find(q => q.date.slice(5) === x); const vrow = s.find(q => q.date.slice(5) === x); let str = `${vrow ? vrow.date : x}　<b>${vrow ? vrow.value : ''}</b> ${ind.unit}`; if (full) str += `<br/>基线 ${full.median} · Z = ${full.z} · 偏差 ${full.pct > 0 ? '+' : ''}${full.pct}%`; return str; } },
      xAxis: { type: 'category', data: dates, boundaryGap: false, axisLabel: { color: '#7b8798', fontSize: 10.5, interval: 2 }, axisTick: { show: false }, axisLine: { lineStyle: { color: '#c9d4e6' } } },
      yAxis: { type: 'value', scale: true, axisLabel: { color: '#7b8798', fontSize: 10.5 }, splitLine: { lineStyle: { color: '#eef2f8' } } },
      series: [{
        type: 'line', data: vals, smooth: 0.25, symbol: 'none', lineStyle: { color: '#2e75b6', width: 2.2 },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(46,117,182,.16)' }, { offset: 1, color: 'rgba(46,117,182,0)' }]) },
        markArea: { silent: true, itemStyle: { color: 'rgba(78,122,40,.09)' }, data: [[{ yAxis: loBand }, { yAxis: hiBand }]] },
        markLine: { silent: true, symbol: 'none', data: markLines },
      }, { type: 'scatter', data: scatter, symbolSize: 11, z: 6, label: { show: true, position: 'top', fontSize: 10.5, fontWeight: 700, color: '#c00000', formatter: p => p.data ? (p.data.p.z > 0 ? '↑ ' : '↓ ') + (p.data.p.pct > 0 ? '+' : '') + p.data.p.pct + '%' : '' } }]
    });
  }
};
App.runAnalyze = async function () {
  try {
    App.toast('正在重新分析本页数据…', 2000);
    const res = await App.api('/api/warnings/analyze', { method: 'POST', body: {} });
    await App.refreshOverview();
    App.toast(res.message || '分析完成：已按四条线重算全部预警', 4500);
    App.render();
  } catch (e) { App.toast('分析失败：' + e.message); }
};

/* ============================================================ 台账导入 */
App._importFile = null;
App.pages.import = {
  title: '台账导入中心',
  sub: '仅在浏览器中预检和导入示例数据 · 刷新后重置 · 请勿使用真实企业资料',
  async render(view) {
    const logs = (await App.api('/api/import/logs')).items;
    view.innerHTML = `
      <div class="grid" style="grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)">
        <div class="card">
          <div class="head"><div><h3>导入设备台账（示例：标准模板导入）</h3><div class="hint">下载模板 → 填写（或使用示例行）→ 本页预检 → 校验报告 → 确认入库 → 自动回写审计与导入日志</div></div>
            <button class="btn sm" onclick="App.exportTemplate()">下载标准模板 CSV</button></div>
          <div class="drop" id="dropZone">
            <div class="ic">⇪</div>
            <div style="font-size:13.5px;font-weight:600;color:#1f3864;margin-top:4px">点击选择 CSV 文件，或把文件拖到这里</div>
            <div class="muted" style="font-size:12px;margin-top:3px">支持 UTF-8 / GBK · 字段：设备编码、名称、位号、大类、小类、规格型号、制造单位、出厂编号、投用日期、区域编码、设备等级、下次检验日期、检验周期(天)、健康分</div>
            <input type="file" id="fileInput" accept=".csv,text/csv" style="display:none"/>
          </div>
          <div id="importResult" style="margin-top:12px"></div>
        </div>
        <div>
          <div class="card">
            <div class="head"><div><h3>校验规则（12 条）</h3><div class="hint">错误 = 阻断入库；警告 = 可继续但需确认</div></div></div>
            <div class="muted" style="font-size:12.3px;line-height:1.95">
              V01 必填校验　V02 唯一性（库内 + 文件内）　V03 日期/数字/位号格式　V04 字典值（大类、等级）<br/>
              V05 逻辑（到期日 = 上次 + 周期）　V06 关联（区域编码必须存在）　V07 范围（健康分 0–100）<br/>
              V08 重复导入提示　V09 证书一致性　V10 字符清洗　V11 缺失字段补全建议　V12 合计行忽略
            </div>
          </div>
          <div class="card" style="margin-top:14px">
            <div class="head"><div><h3>最近导入批次</h3><div class="hint">本页导入记录，刷新后清空</div></div></div>
            <table class="tbl"><tbody>
              ${logs.map(l => `<tr><td class="muted" style="white-space:nowrap">${l.ts}</td><td>${App.esc(l.filename)}</td><td class="num"><span class="pill green">成功 ${l.ok}</span></td><td class="num">${l.failed ? `<span class="pill red">失败 ${l.failed}</span>` : '<span class="muted">0</span>'}</td></tr>`).join('') || '<tr><td class="empty">暂无导入记录</td></tr>'}
            </tbody></table>
          </div>
          <div class="card" style="margin-top:14px">
            <div class="muted" style="font-size:12px;line-height:1.8">
              <b style="color:#1f3864">试用方法</b>　下载标准模板，选取其中的两条示例设备完成预检和导入，在设备台账中搜索 EQ-D-P-405 查看结果。所有数据仅在当前页面中处理，刷新页面即可重置。
            </div>
          </div>
        </div>
      </div>`;

    const dz = document.getElementById('dropZone'), fi = document.getElementById('fileInput');
    dz.onclick = () => fi.click();
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) App.doPreview(f); };
    fi.onchange = () => { const f = fi.files[0]; if (f) App.doPreview(f); fi.value = ''; };
  }
};

App.doPreview = async function (file) {
  App._importFile = file;
  const box = document.getElementById('importResult');
  box.innerHTML = `<div class="status-line info" style="display:block">正在预检「${App.esc(file.name)}」…</div>`;
  try {
    const fd = new FormData(); fd.append('file', file);
    const res = await App.api('/api/import/preview', { method: 'POST', form: fd });
    if (res.error) { box.innerHTML = `<div class="status-line err" style="display:block">${App.esc(res.error)}</div>`; return; }
    const okRows = res.rows.filter(r => r.ok);
    box.innerHTML = `
      <div class="row" style="margin-bottom:8px">
        <span class="pill blue">共 ${res.total} 行</span><span class="pill green">通过 ${res.ok}</span>${res.failed ? `<span class="pill red">失败 ${res.failed}</span>` : ''}
        <span class="spacer"></span>
        ${res.ok ? `<button class="btn primary" onclick="App.doCommit()">确认导入 ${res.ok} 条</button>` : ''}
      </div>
      <div class="tbl-wrap" style="max-height:250px"><table class="tbl">
        <thead><tr><th class="c">行</th><th>设备编码</th><th>名称</th><th class="c">结果</th><th>校验信息</th></tr></thead>
        <tbody>${res.rows.map(r => `<tr><td class="c mono">${r.row}</td><td class="mono">${App.esc(r.code || '—')}</td><td>${App.esc(r.name || '')}</td>
          <td class="c">${r.ok ? '<span class="pill green">通过</span>' : '<span class="pill red">失败</span>'}</td>
          <td style="font-size:12px;color:${r.ok ? '#3d6b1f' : '#a51212'}">${r.errors.concat(r.warnings).map(App.esc).join('；') || '—'}</td></tr>`).join('')}</tbody>
      </table></div>`;
    App._previewOk = okRows.length;
  } catch (e) {
    box.innerHTML = `<div class="status-line err" style="display:block">预检失败：${App.esc(e.message)}</div>`;
  }
};
App.doCommit = async function () {
  if (!App._importFile) return;
  const box = document.getElementById('importResult');
  try {
    const fd = new FormData(); fd.append('file', App._importFile);
    const res = await App.api('/api/import/commit', { method: 'POST', form: fd });
    if (res.error) { box.innerHTML = `<div class="status-line err" style="display:block">${App.esc(res.error)}</div>`; return; }
    await App.refreshOverview();
    box.innerHTML = `<div class="status-line ok" style="display:block">导入完成：成功 ${res.imported} 条，失败 ${res.failed} 条。已写入设备台账并自动重算到期预警与三张清单。<br/><a class="btn sm" style="margin-top:8px" onclick="App.goto('#/devices')">查看设备台账</a></div>`;
    App.toast('台账导入成功');
  } catch (e) {
    box.innerHTML = `<div class="status-line err" style="display:block">导入失败：${App.esc(e.message)}</div>`;
  }
};

/* ============================================================ 设置 · 接口通道 */
