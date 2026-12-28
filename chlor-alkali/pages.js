(() => {
  const badge=document.querySelector('#syncBadge');
  const waiting=new Map();
  let pending=true, failed=false, seq=0, worker, modified=false;
  // Same seeded overview as the Python application, available while WebAssembly starts.
  function rebaseOverview(sample) {
    const now=new Date(),day=86400000;
    const epoch=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
    const diff=epoch-Date.parse(sample.kpis.today);
    if(!diff)return sample;
    const iso=t=>new Date(t).toISOString().slice(0,10);
    const copy=JSON.parse(JSON.stringify(sample).replace(/\d{4}-\d{2}-\d{2}/g,v=>iso(Date.parse(v)+diff)));
    const ds=copy.trend.dates,md=new Map(ds.map((d,i)=>[d,iso(epoch-(ds.length-1-i)*day).slice(-5)]));
    copy.trend.dates=ds.map(v=>md.get(v));
    copy.trend.anomalies.forEach(a=>{a.date=md.get(a.date)||a.date});
    return copy;
  }
  const cache=fetch('./overview.json').then(r=>r.ok?r.json():null).catch(()=>null);
  function fail(){
    failed=true; pending=false;
    badge.textContent='示例快照 · 刷新重试';
    for(const [,c] of waiting)c.reject(Error('未能加载本地演示引擎，请刷新页面重试。'));
    waiting.clear();
  }
  try{
    worker=new Worker('./worker.js');
    worker.onerror=fail;
    worker.onmessage=({data:d})=>{
      if(d.failed){fail();return}
      if(d.ready){
        pending=false;
        badge.textContent='演示数据 · 本页有效';
        return;
      }
      const c=waiting.get(d.id); if(!c) return;
      waiting.delete(d.id);
      if(d.error)c.reject(Error(d.error));else c.resolve(d.value);
    };
  }catch{fail()}
  App.api=async (path,opts={})=>{
    const method=opts.method||'GET';
    if(method!=='GET')modified=true;
    if(path==='/api/overview' && (pending||failed) && !modified){
      const snap=await cache;
      if(snap && (pending||failed) && !modified)return rebaseOverview(structuredClone(snap));
    }
    if(failed)throw Error('演示引擎未能启动，请检查浏览器是否支持 WebAssembly，刷新重试。');
    const request={path,method,body:opts.body};
    if(opts.form){
      const f=opts.form.get('file');
      if(!f || f.size>1024*1024)throw Error('请选择 1 MB 以内的示例 CSV。');
      const bytes=new Uint8Array(await f.arrayBuffer());let raw='';
      for(let n=0;n<bytes.length;n+=8192)raw+=String.fromCharCode(...bytes.subarray(n,n+8192));
      request.upload={name:f.name,b64:btoa(raw)};
    }
    return new Promise((resolve,reject)=>{
      const id=++seq;waiting.set(id,{resolve,reject});worker.postMessage({id,request});
    });
  };
  async function download(path,name){
    try{
      const res=await App.api(path);
      const file=new Blob([Uint8Array.from(atob(res.b64),c=>c.charCodeAt(0))],{type:res.mime});
      const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(file);
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(e){App.toast(e.message)}
  }
  App.exportXlsx=k=>download('/api/export/'+k+'.xlsx','氯碱示例-'+({devices:'设备台账',instruments:'仪表台账',events:'操作记录',daily:'消耗日报'}[k])+'.xlsx');
  App.exportTemplate=()=>download('/api/import/template','device_template.csv');
  App.lifecycleToolbar=ins=>`<section class="lc-bar">
    <div class="lc-info"><span class="lc-dot"></span><strong>示例台账</strong><span class="lc-stamp">修改仅保留在本页</span></div>
    <div class="lc-actions"><button class="btn" onclick="App.exportXlsx('${ins?'instruments':'devices'}')">导出${ins?'仪表':'设备'} Excel</button>
    <button class="btn" onclick="App.exportXlsx('events')">导出操作记录</button></div></section>`;
  App.pages.sodium={
    title:'金属钠生产日报',sub:'车间日报 · 产量与原料消耗',
    async render(view){
      view.innerHTML=`<section class="card"><div class="head"><h3>金属钠生产动态</h3><span class="pill gray">示例库 · 0 条</span></div>
      <dl class="prod-row">${['粗钠产量','直流电消耗','用盐量','用钙量','用钡量','氮气用量'].map(k=>'<div class="prod-card is-empty"><dt class="pl">'+k+'</dt><dd class="pv">—</dd></div>').join('')}</dl>
      <div class="xy-empty"><h3>暂无金属钠生产记录</h3><p class="muted">此演示未连接企业飞书。你可以查看氯碱示例中的 30 天消耗趋势和班次明细。</p><button class="btn primary" onclick="App.goto('#/warnings')">查看氯碱消耗日报</button></div></section>`;
    }
  };
  App.pages.settings={
    title:'设置 · 接口通道',sub:'公开演示环境 · 所有操作仅在当前标签页内生效',
    async render(view){
      const d=await App.api('/api/dcs/points');
      view.innerHTML=`<section class="card"><div class="head"><div><h3>演示数据</h3><div class="hint">本页使用内置样例，刷新后恢复初始数据。请勿录入真实生产信息。演示结果不用于生产操作或安全决策。</div></div><button class="btn" onclick="if(confirm('将清除本页的所有演示修改，确定继续？'))location.reload()">重置演示</button></div>
      <div class="row"><button class="btn teal" onclick="App.goto('#/import')">导入示例台账</button><button class="btn" onclick="App.exportXlsx('daily')">导出消耗日报</button></div></section>
      <section class="card" style="margin-top:16px"><div class="head"><h3>外部通道</h3><span class="pill gray">未连接</span></div>
      <p class="muted">飞书、DeepSeek、ERP 和 DCS 均未连接。外部接口配置与访问凭据仅在企业部署环境中管理。</p>
      <h3 style="margin:24px 0 10px">DCS 只读点表</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>点位</th><th>字段</th><th>单位</th><th>说明</th></tr></thead><tbody>${d.points.map(r=>'<tr>'+[r.point,r.field,r.unit,r.note].map(v=>'<td>'+App.esc(v)+'</td>').join('')+'</tr>').join('')}</tbody></table></div></section>`;
    }
  };
  document.getElementById('xyHelp').onclick=()=>App.modal(`<h3>氯碱能源化工数据集 · 演示说明</h3>
    <p>在厂区图中点选装置，或在设备页搜索 <b>EQ-D-P-204A</b> 查看循环泵档案。进入四维预警可以确认、处置并重新分析预警。</p>
    <p>当前使用示例数据，所有计算均在浏览器中执行，刷新后重置。请勿输入真实企业数据。示例结果不用于生产操作或安全决策。</p>
    <p>企业飞书、生产系统和 AI 服务均未连接。</p><div class="row"><button class="btn primary" onclick="App.closeModal()">继续体验</button><a href="../芯元AI/#cases-chlor" class="btn">返回芯元AI</a></div>`);
  App.boot=async()=>{
    if(App.parseHash().page!=='dashboard'){
      try{await App.refreshOverview()}catch(e){App.toast(e.message)}
    }
    await App.render();
  };
  document.addEventListener('DOMContentLoaded',App.boot);
})();
