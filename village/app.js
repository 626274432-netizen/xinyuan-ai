import {demoApi,storageLabel} from './demo.js';
import {kinds,fields,cats,next,pending,totals,sum,wan,yuan} from './flow.js';
const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)];
const D=$('#dialog'), main=$('#main');
const I=name=>`<i data-lucide="${name}"></i>`;
const E=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(op,txt,cls='',attr='')=>`<button type="button" data-op="${E(op)}" class="${cls}" ${attr}>${txt}</button>`;
const ico=(op,icon,title,cls='')=>btn(op,I(icon),'ic '+cls,`aria-label="${title}" title="${title}"`);
const draw=()=>window.lucide.createIcons({attrs:{'stroke-width':1.8,'aria-hidden':'true'}});
const badge=(title,color='')=>`<span class="badge ${color}">${E(title)}</span>`;
const mark=s=>badge(s,/待|筹备|退回|即将|逾期/.test(s)?'amber':/在建|进行|处理|履行|征集|发包中/.test(s)?'blue':'');
const fmt=n=>Number(n).toLocaleString('zh-CN'), aDate=d=>d.slice(5).replace('-','/'), code=r=>'QH-'+String(r.id).padStart(4,'0');
const adminNav=[['desk','综合驾驶舱','layout-dashboard'],['money','三资监管','landmark'],['grid','基层治理','map'],['work','村务协同','briefcase-business'],['pub','公开服务','megaphone']];
const citizenNav=[['citizen','村民首页','house'],['apply','在线办事','clipboard-pen-line'],['own','我的办理','files'],['open','三务公开','megaphone']];
const families={money:['fund','asset','resource','contract','project'],grid:['ticket','home'],work:['todo','office','request','audit'],pub:['notice','vote'],open:['notice','vote','fund','project'],own:['ticket','request']};
const names={...kinds,todo:'全部待办',audit:'操作记录'};
const iconBy={fund:'wallet',asset:'building-2',resource:'sprout',contract:'file-signature',project:'construction',ticket:'wrench',request:'clipboard-list',office:'calendar-check',notice:'megaphone',vote:'vote',home:'house',audit:'history',todo:'inbox'};
let S,resident=location.hash.startsWith('#resident'),page=resident?'citizen':'desk',kind='',query='',category='',status='',pg=0,chartMonths=6,mapLayer='all',zoom=1,dx=0,dy=0,toastId,loadId=0,askId=0,latest='',sending=false;
const by=k=>S.rows.filter(x=>x.kind===k);
const row=id=>S.rows.find(r=>r.id===Number(id));
const todos=()=>S.rows.filter(pending);
const current=()=>S.today.slice(0,7);
const remaining=r=>Math.round((Date.parse(r.due)-Date.parse(S.today))/86400000);
const expiring=()=>by('contract').filter(r=>r.status==='履行中'&&remaining(r)<=30).sort((a,b)=>a.due.localeCompare(b.due));
const short=(s,n=20)=>s.length>n?s.slice(0,n)+'…':s;
function toast(s){$('#toast').textContent=s;$('#toast').className='on';clearTimeout(toastId);toastId=setTimeout(()=>$('#toast').className='',3000)}
function api(endpoint='state',body){return demoApi(endpoint,body,resident)}
function clock(){
 let t=new Date(), el=$('#clock');if(el)el.textContent=t.toTimeString().slice(0,8);
}
const lightKey='xinyuan.village.appearance';
let daylight=true;
try{daylight=localStorage.getItem(lightKey)!=='night'}catch{}
function setAppearance(){
 document.documentElement.classList.toggle('day',daylight);
 document.querySelector('meta[name="theme-color"]').content=daylight?'#f7fcfc':'#06131e';
}
setAppearance();
function header(){
 const menu=resident?citizenNav:adminNav;
 $('#head').innerHTML=`<div class="brandhold">${btn('nav:'+menu[0][0],'<img src="./xy.svg" alt=""><span>芯元智村<small>XINYUAN VILLAGE</small></span>','brand')}</div>
 <nav aria-label="主导航">${menu.map(([p,t,ic])=>btn('nav:'+p,I(ic)+t,page===p?'selected':'',page===p?'aria-current="page"':'')).join('')}</nav>
 <div class="headtools">${resident?'':btn('ai',I('sparkles')+'<b>芯元助手</b>','aibtn','aria-label="芯元助手"')}${ico('theme',daylight?'moon':'sun',daylight?'切换至夜间模式':'切换至日间模式','daySwitch')+ico('full','maximize','切换全屏','max')+btn('switch',I(resident?'monitor':'smartphone')+(resident?'村委端':'村民端')+I('arrow-right-left'),'role')+ico('about','ellipsis','版本与许可')}</div>`;
}
let scene3d,viewState,mode3d=true,wide=location.hash==='#map';
function detachMap(){
 if(scene3d){
   viewState=scene3d.save();wide=viewState.wide;scene3d.dispose();scene3d=null;
 }
 window.mapObserver?.disconnect();
}
function render(){
 detachMap();
 header();
 if(page==='desk')desk();else if(page==='citizen'||page==='apply')portal();else listPage();
 draw();clock();
 const tab=$('.tabs .on');if(tab)tab.parentElement.scrollLeft=Math.max(0,tab.offsetLeft-15);
}
async function load(reset=true){
 const n=++loadId;
 try{const st=await api();if(n!==loadId)return;if(!reset&&S&&page==="desk"&&scene3d&&JSON.stringify(st)===JSON.stringify(S))return;S=st;render();if(reset)scrollTo(0,0)}
 catch(e){detachMap();main.innerHTML='<div class="loading">演示载入失败，请刷新重试。'+btn('refresh','重新载入','prime')+'</div>';console.error(e)}
}
function go(p,k='',f=''){
 D.close();page=p;kind=k||families[p]?.[0]||'';pg=0;query='';category='';status=f;render();scrollTo(0,0);
}
function jump(k,filter=''){
 const nav=(resident?citizenNav:adminNav).find(([p])=>families[p]?.includes(k));
 if(nav)go(nav[0],k,filter)
}
const panelTitle=(i,name,link,text='全部')=>`<div class="pt"><h2>${I(i)}${name}</h2>${link?btn('list:'+link,text+I('chevron-right'),'more'):''}</div>`;
function graph(){
 const m=S.months.slice(-chartMonths),v=m.map(x=>totals(S.rows,x));
 const max=Math.max(100000,Math.ceil(Math.max(...v.flatMap(t=>[t.plus,t.minus]))/200000)*200000);
 const width=320,h=110,X=i=>30+(i+.5)*286/m.length,Y=a=>h-100*a/max;
 return `<svg viewBox="0 0 320 142" class="financeGraph" aria-label="集体收支对比，单位万元">
 <defs>${['#3be7bd','#5e9dff'].map((c,i)=>`<linearGradient id="b${i}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".4"/></linearGradient>`).join('')}</defs>
 ${[0,.25,.5,.75,1].map(x=>`<path d="M27 ${Y(x*max)}H318" stroke="#98cae129" stroke-dasharray="3 4"/><text x="17" y="${Y(x*max)+4}" text-anchor="end">${x*max/10000}</text>`).join('')}
 ${v.map((t,i)=>`<g data-op="month:${m[i]}" class="point"><rect x="${X(i)-143/m.length}" width="${286/m.length}" y="0" height="140" fill="transparent"/><title>${m[i]}　收入 ${yuan(t.plus)}　支出 ${yuan(t.minus)}</title>${[t.plus,t.minus].map((x,j)=>`<rect x="${X(i)+(j?1:-1-53/m.length)}" y="${Y(x)}" width="${53/m.length}" height="${h-Y(x)}" fill="url(#b${j})" rx="2"/>`).join('')}<text x="${X(i)}" y="131" text-anchor="middle">${Number(m[i].slice(5))}${m.length===6?'月':''}</text></g>`).join('')}</svg>`;
}
function budgetPanel(){
 const f=totals(S.rows,current());
 return `<div class="pt"><h2>${I('chart-no-axes-combined')}集体收支</h2>${btn('chart','近 '+chartMonths+' 个月'+I('chevrons-up-down'),'more')}</div>
 <div class="balance">${[['本月收入',f.plus],['本月支出',f.minus]].map(([k,v])=>`<button data-op="month:${current()}"><span><i></i>${k} <small>/ 万元</small></span><b>${wan(v)}</b></button>`).join('')}</div>
 ${graph()}<div class="bottomline">${btn('expiring',I('file-clock')+'<span>临期及逾期合同</span><b>'+expiring().length+' 份</b>'+I('chevron-right'))}</div>`
}
const projectRow=p=>`<button class="projectRow" data-op="detail:${p.id}"><span class="flexline"><span class="clip">${E(p.title)}</span><b>${p.progress}%</b></span><span class="track"><b style="width:${p.progress}%"></b></span></button>`;
const tile=(icon,c='')=>`<span class="tile ${c}">${I(icon)}</span>`;
const todoRow=(t,i)=>`<button class="todoRow" data-op="detail:${t.id}">${tile(iconBy[t.kind],['orange','blue','mint','purp'][i%4])}<span class="copy"><strong>${E(t.title)}</strong><small>${kinds[t.kind]}　${aDate(t.date)}</small></span>${mark(t.status)}</button>`;
function desk(){
 const homes=by('home'),todo=todos(),projects=by('project');
 const stats=[['users','常住人口',fmt(sum(homes,'members')),'人'],['house','家庭户数',homes.length,'户'],['grid-2x2','治理网格',S.zones.length,'个'],['sprout','耕地面积',fmt(sum(homes,'area')),'亩']];
 const pendingFirst=todo.sort((a,b)=>Number(/待/.test(b.status))-Number(/待/.test(a.status)));
 main.innerHTML=`<section class="desk">
 <div class="terrain" id="map" aria-label="青禾村虚拟村域"><div id="world"><img ${mode3d?'':'src="./qinghe.png"'} alt="青禾村夜景示意图" draggable="false"><div id="markers"></div></div></div>
 <div class="left rail">
 <section class="panel facts">${panelTitle('scan-line','村情概览','home','户档')}<div class="metrics">${stats.map(([ic,name,v,u],i)=>btn(i===2?'zones':'list:home',`<span>${I(ic)}${name}</span><strong>${v}<small>${u}</small></strong>`)).join('')}</div>
 <button data-op="zones" class="zones"><span class="flexline"><span>网格人口分布</span><small>${I('chevron-right')}</small></span><span class="mini">${S.zones.map((s,i)=>`<i title="${s} · ${sum(homes.filter(h=>h.zone===s),'members')} 人" style="flex:${sum(homes.filter(h=>h.zone===s),'members')};opacity:${1-i*.075}"></i>`).join('')}</span></button>
 </section><section class="panel finances" id="finance">${budgetPanel()}</section></div>
 <div class="center">
 <div class="maphead"><div class="place">${btn('zones',I('map-pin')+'青禾村'+I('chevron-down'))}<span class="live"><em></em>模拟数据</span></div>
 <div class="layers" aria-label="显示图层"></div></div>
 <div class="viewTools">
 ${btn('mode',I('box')+'<b>3D</b>','mode3','title="切换至二维示意图" aria-label="切换至二维示意图"')}
 ${ico('wide','expand','展开地图','expandMap')}${ico('wide','shrink','收起地图','shrinkMap')}
 </div>
 <div class="zoom">
 ${btn('north','<span class="compass"><b>N</b><i></i></span>','ic bearing','title="指向正北" aria-label="指向正北"')}
 ${ico('top','waypoints','切换俯视与斜视','map3')}
 ${ico('zoom:1','plus','放大')+ico('zoom:0','scan','复位视图')+ico('zoom:-1','minus','缩小')}
 ${ico('labels','map-pin','显示或隐藏标注','map3')}
 </div>
 <div class="mapguide">${btn('gesture',I('mouse')+'<span>拖动旋转　滚轮缩放　点击建筑</span>'+I('circle-help'),'','aria-label="三维地图操作说明"')}</div>
 <div class="askbox"><div class="hints">${['生成村务月报','查到期合同','汇总待办'].map(k=>btn('prompt:'+k,k+I('arrow-up-right'))).join('')}</div>
 <form class="askform" id="instant">${I('sparkles')}<input name="q" aria-label="向芯元助手提问" maxlength="450" placeholder="问芯元助手，查台账、写公示、看进度…"><button aria-label="发送问题">${I('arrow-up')}</button></form></div>
 </div>
 <div class="right rail"><section class="panel todo">${panelTitle('list-checks','待办中心','todo','全部 '+todo.length)}<div class="todobox">${pendingFirst.slice(0,4).map(todoRow).join('')||'<div class="zero">所有事项已处理</div>'}</div></section>
 <section class="panel projects">${panelTitle('hard-hat','工程进度','project','项目库')}<div class="pl">${projects.sort((a,b)=>(a.progress===100)-(b.progress===100)||b.id-a.id).slice(0,4).map(projectRow).join('')}</div></section></div>
 <div class="footnote"><span>${I('database')}青禾村 · 模拟数据</span><span>${I('clock-3')}${S.today.replaceAll('-','.')}　<span id="clock"></span></span></div>
 </section>`;
 startMap();
}
async function startMap(){
 const host=$('#map'),world=$('#world');
 if(!mode3d){drawMap();return flatMap()}
 host.classList.add('initializing');
 host.insertAdjacentHTML('beforeend','<div class="buildVillage">正在载入三维村庄…</div>');
 const fallback=()=>{
  if(!host.isConnected)return;
  detachMap();mode3d=false;wide=false;desk();draw();toast('当前三维渲染不可用，已切换至二维示意图。')
 };
 try{
  const {mountVillage}=await import('./village.js');
  if(!host.isConnected)return;
  host.classList.remove('initializing');host.querySelector('.buildVillage').remove();
  host.append($('#markers'));world.remove();
  scene3d=mountVillage({host,wide,daylight,saved:viewState,info:siteInfo,open:siteDetail,fallback});
  drawMap();draw()
 }catch(error){console.warn('地图加载失败',error);fallback()}
}
function flatMap(){
 const mode=$('.mode3');
 mode.innerHTML=I('image')+'<b>2D</b>';
 mode.title='切换至三维村庄';mode.setAttribute('aria-label',mode.title);
 makePan()
}
const siteLink={
 hub:['asset','村民服务中心','村民服务中心','服务中心|党日|主题学习|居住情况证明|资产盘点会'],
 pv:['asset','光伏发电设备','光伏电站','光伏'],
 meal:['project','老年助餐点改建','老年助餐点','助餐|校舍'],
 plaza:['project','文化广场改造','文化广场','广场'],
 farm:['project','高标准农田建设','高标准农田','农田|灌溉|生产补贴'],
 bridge:['project','青禾桥及村道提升','青禾桥','青禾桥|村道'],
 coop:['asset','农机合作社拖拉机','农机合作社','农机|农资'],
 water:['resource','水库水面','河湾水域','水库|水面'],
 shed:['contract','村集体大棚租赁合同','农业大棚','大棚'],
 forest:['resource','林地','集体林地','林地'],
 north:['contract','路灯维护服务合同','北门路灯','路灯|照明']
};
function siteInfo(key){
 if(key.startsWith('home-')){
  const [,z,i]=key.split('-'),zone=S.zones[z];
  const homes=by('home').filter(r=>r.zone===zone).sort((a,b)=>a.id-b.id),r=homes[Number(i)];
  if(!r)return null;
  return {r,title:r.title,hint:zone+'　'+r.members+' 人',zone,z,homes,related:by('ticket').filter(t=>t.zone===zone&&pending(t))}
 }
 const [kind,title,label,pattern]=siteLink[key]||[];
 const r=by(kind).filter(r=>r.title===title).at(-1);if(!r)return null;
 const match=new RegExp(pattern);
 const related=S.rows.filter(o=>o.id!==r.id&&o.kind!=='home'&&match.test(o.title)).slice(0,5);
 return {r,title:label,hint:kind==='project'?r.status+' · '+r.progress+'%　预算 '+wan(r.amount)+' 万元':kind==='resource'?r.area+' 亩 · '+r.status:kind==='asset'?'资产 '+wan(r.amount)+' 万元 · '+r.status:'合同 '+wan(r.amount)+' 万元 · '+r.status,related}
}
function siteDetail(key){
 const info=siteInfo(key);
 if(!info)return toast('当前点位暂无可查看的台账');
 detail(info.r.id,{...info,key})
}
function contextPanel(site){
 const {z,zone,related,homes}=site;
 const heading=zone?'所在网格 · '+zone:site.title+' · 关联村务';
 return '<div class="geoInfo"><h3>'+I('map-pin')+E(heading)+btn('locate:'+site.key,I('focus')+'拉近查看','more')+'</h3>'+
 (zone?btn('zone:'+z,'<span>网格户档　'+homes.length+' 户　'+sum(homes,'members')+' 人</span>'+I('chevron-right'),'noticeRow')+
 btn('zoneTicket:'+z,'<span>网格待办工单　'+related.length+' 件</span>'+I('chevron-right'),'noticeRow'):'')+
 related.slice(0,3).map(o=>btn('detail:'+o.id,'<span class="clip">'+E(o.title)+'</span>'+mark(o.status)+I('chevron-right'),'noticeRow')).join('')+
 (!related.length&&!zone?'<small>暂无其他关联事项</small>':'')+'</div>'
}
function expandMap(){
 if(!scene3d)return;
 scene3d.control('wide');wide=scene3d.save().wide;
 if(wide)scrollTo(0,0);
}
function gesture(){
 modal('三维地图操作',kv([['旋转与倾斜','按住左键或单指拖动'],['平移','按住右键、Shift 加左键或双指拖动'],['缩放','滚轮、触控板或双指捏合'],['村务信息','点击房屋、桥梁、田地等实体或地图标注'],['恢复初始视角','点击复位按钮，或在地图上按 Home'],['展开与收起','点击展开按钮，按 Esc 收起']])+'<p class="muted">青禾村是虚拟演示村。民居关联匿名示范户档，位置及建筑尺寸均为模拟数据。</p>')

}
function drawMap(){
 $('.layers').innerHTML=[['all','全部'],['ticket','治理'],['project','工程'],['asset','三资']].map(([k,n])=>btn('layer:'+k,n,k===mapLayer?'on':'')).join('');
 const point=(k,name,x,y,c,icon,link)=>({k,name,x,y,c,icon,link});
 const target=(k,s)=>{let r=by(k).find(o=>o.title.includes(s));return r?'detail:'+r.id:'list:'+k};
 const open=by('ticket').filter(t=>t.status!=='已办结');
 let places=[
 point('asset','村民服务中心',49,41,'mint','landmark',target('asset','服务中心')),
 point('asset','光伏电站',83,83,'mint','solar-panel',target('asset','光伏')),
 point('project','青禾桥提升',23,81,'blue','construction',target('project','青禾桥')),
 point('project','高标准农田',20,24,'blue','sprout',target('project','高标准')),
 point('ticket',open.length?'待办工单 '+open.length:'工单已清零',73,29,'orange','wrench','pendingTickets')];
 if(mapLayer==='ticket'){
  const spots=[[70,29],[38,28],[58,57],[23,77],[73,77],[48,42],[25,49],[80,55]];
  places=S.zones.map((z,i)=>({z,i,items:open.filter(x=>x.zone===z)})).filter(o=>o.items.length).map(o=>point('ticket',o.z.slice(0,2)+' · '+o.items.length+' 件',...spots[o.i],'orange','wrench','zoneTicket:'+o.i));
  if(!places.length)places=[point('ticket','当前无待办',50,50,'mint','check','list:ticket')];
 }
 if(mapLayer==='project')places.push(point('project','老年助餐点',37,57,'blue','house',target('project','助餐')),point('project','文化广场',53,43,'blue','trees',target('project','广场')));
 if(mapLayer==='asset')places.push(point('asset','农业大棚',18,23,'mint','sprout',target('contract','大棚')),point('asset','集体林地',68,20,'mint','trees',target('resource','林地')));
 const anchors=['north','home-1-0','plaza','bridge','home-4-1','water','home-6-0','home-7-0'];
 if(scene3d){
   const keys={all:['hub','pv','bridge','farm','north'],project:['bridge','farm','meal','plaza'],asset:['hub','pv','shed','forest']};
   let list=places.filter(o=>mapLayer==='all'||o.k===mapLayer);
   if(mapLayer==='asset')list.push(point('asset','农机合作社',0,0,'mint','tractor','site:coop'));
   $('#markers').innerHTML=list.map((o,i)=>{
    const key=mapLayer==='ticket'?anchors[Number(o.link.split(':')[1])||0]:keys[mapLayer][i]||'coop';
    return btn(o.k==='ticket'?o.link:'site:'+key,`<span>${I(o.icon==='solar-panel'?'sun':o.icon)}${E(o.name)}</span><i></i><em></em>`,'pin '+o.c,'data-place="'+key+'"')
   }).join('');
   draw();scene3d.layers();return
 }
 $('#markers').innerHTML=places.filter(o=>mapLayer==='all'||o.k===mapLayer).map(o=>btn(o.link,`<span>${I(o.icon==='solar-panel'?'sun':o.icon)}${E(o.name)}</span><i></i><em></em>`,'pin '+o.c,`style="left:${o.x}%;top:${o.y}%"`)).join('');
 transform();
}
function transform(){
 const w=$('#world'); if(!w)return;$('#map').classList.toggle('pannable',zoom>1);
 const x=(zoom-1)*w.offsetWidth/2,y=(zoom-1)*w.offsetHeight/2;
 dx=Math.max(-x,Math.min(x,dx));dy=Math.max(-y,Math.min(y,dy));
 w.style.transform='translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale('+zoom+')';w.style.setProperty('--inv',1/zoom);
}
function makePan(){
 const area=$('#map');let start;
 function resize(){let w=area.clientWidth,h=area.clientHeight;const world=$('#world');if(!world)return;
 world.style.width=Math.min(w*1.06,h*1.90)+'px';world.style.height=Math.min(w*.82,h*.99)+'px';transform()}
 resize();if(window.mapObserver)window.mapObserver.disconnect();window.mapObserver=new ResizeObserver(resize);window.mapObserver.observe(area);
 area.onpointerdown=e=>{if(zoom<=1||e.target.closest('button'))return;area.setPointerCapture(e.pointerId);start=[e.clientX-dx,e.clientY-dy];area.classList.add('drag')};
 area.onpointermove=e=>{if(start){dx=e.clientX-start[0];dy=e.clientY-start[1];transform()}};
 area.onpointerup=area.onpointercancel=()=>{start=null;area.classList.remove('drag')};
}

const screenTitle=()=> (resident?citizenNav:adminNav).find(x=>x[0]===page)[1];
const heading=(title,actions='')=>`<div class="sectionHead"><div><div class="crumb">${I('map-pin')}青禾村　/　${resident?'村民端':'村委端'}　/　模拟数据</div><h1>${E(title)}</h1></div><div class="cta">${actions}</div></div>`;
const ratios=(info)=>`<div class="strip">${info.map(([k,v,i])=>`<div>${tile(i||'bar-chart-3','mint')}<div><small>${E(k)}</small><strong>${E(v)}</strong></div></div>`).join('')}</div>`;
function groups(){
 const f=totals(S.rows,current()),tk=by('ticket'),pr=by('project');
 if(page==='money')return [['本月结余',yuan(f.balance),'wallet'],['资产账面值',yuan(sum(by('asset'))),'building-2'],['集体资源',sum(by('resource'),'area')+' 亩','trees'],['临期及逾期合同',expiring().length+' 份','file-clock']];
 if(page==='grid')return [['登记户数',by('home').length+' 户','house'],['常住人口',fmt(sum(by('home'),'members'))+' 人','users'],['待处理工单',tk.filter(pending).length+' 件','inbox'],['已办结工单',tk.filter(x=>!pending(x)).length+' 件','circle-check']];
 if(page==='work')return [['我的待办',todos().length+' 项','list-checks'],['协同任务',by('office').length+' 项','files'],['未结办件',by('request').filter(pending).length+' 件','clipboard-list'],['本地操作',S.events.length+' 次','history']];
 if(page==='own')return [['我的工单',tk.length+' 件','wrench'],['我的办件',by('request').length+' 件','file-text'],['正在办理',todos().length+' 件','clock'],['已办结',S.rows.filter(x=>x.status==='已办结').length+' 件','check']];
 return [['已公示',by('notice').filter(n=>n.status==='已公开').length+' 条','megaphone'],['民主议事',by('vote').length+' 项','vote'],['本月集体收入',yuan(f.plus),'wallet'],['村级项目',pr.length+' 项','construction']]
}
const opts=(a,cur)=>a.map(o=>`<option value="${E(o)}" ${cur===o?'selected':''}>${E(o)}</option>`).join('');
function selectable(){
 if(kind==='todo')return todos();
 if(kind==='audit')return S.events.map(e=>({kind:'audit',id:e.ref,status:e.role,title:row(e.ref)?.title||'档案更新',date:e.time,note:e.message,seq:e.seq}));
 let arr=by(kind);
 if(kind==='home')arr.reverse();
 if(kind==='contract')arr.sort((a,b)=>a.due.localeCompare(b.due));
 if(kind==='fund')arr.sort((a,b)=>b.date.localeCompare(a.date));
 return arr
}
const nameOf=k=>resident?({ticket:'我的工单',request:'办事记录',fund:'财务公示',project:'工程进度'}[k]||names[k]):names[k];
const createLabel=()=>kind==='request'?'申请办事':kind==='ticket'?'上报问题':kind==='notice'?'起草公示':kind==='office'?'新建任务':kind==='vote'?'发起议事':'新增记录';
function listPage(){
 const arr=selectable(),options=[...new Set(arr.map(r=>kind==='home'||kind==='ticket'?r.zone:kind==='todo'?names[r.kind]:r.category).filter(Boolean))];
 const states=[...new Set(arr.map(r=>r.status))];if(kind==='ticket')states.unshift('未办结');if(kind==='contract')states.unshift('临期及逾期');
 if(!states.includes(status))status='';if(!options.includes(category))category='';
 const canCreate=(resident&&page==='own')||(!resident&&Object.hasOwn(fields,kind)&&kind!=='request');
 main.innerHTML=`<div class="workspace">${heading(screenTitle(),ico('refresh','refresh-cw','刷新','linebtn')+(resident?'':btn('export',I('download')+'导出表格','linebtn'))+(canCreate?btn('create:'+kind,I('plus')+createLabel(),'prime'):''))}
 ${ratios(groups())}<section class="sheet"><div class="tabs">${families[page].map(k=>btn('tab:'+k,I(iconBy[k])+nameOf(k),k===kind?'on':'')).join('')}</div>
 <div class="filters"><label>${I('search')}<input id="search" placeholder="搜索名称、编号、事项…" value="${E(query)}" maxlength="100" aria-label="搜索台账"></label>
 ${options.length?`<select id="category" aria-label="业务类别"><option value="">${kind==='home'||kind==='ticket'?'全部网格':'全部类别'}</option>${opts(options,category)}</select>`:''}
 <select id="status" aria-label="办理状态"><option value="">全部状态</option>${opts(states,status)}</select>${btn('clear','清空筛选','textbtn')}</div>
 <div id="rows"></div></section></div>`;table();
}
function filtered(){
 let q=query.toLowerCase().trim();
 return selectable().filter(r=>(!status||r.status===status||(kind==='ticket'&&status==='未办结'&&pending(r))||(kind==='contract'&&status==='临期及逾期'&&r.status==='履行中'&&remaining(r)<=30))&&(!category||(kind==='home'||kind==='ticket'?r.zone:kind==='todo'?names[r.kind]:r.category)===category)&&(!q||[code(r),r.title,r.zone,r.team,r.category,r.date,r.due,r.note,r.reply,r.status].join(' ').toLowerCase().includes(q)));
}
function brief(r){
 if(r.kind==='home')return r.members+' 人　·　'+r.area+' 亩';
 if(r.kind==='project')return r.progress+'%　/　'+yuan(r.amount);
 if(r.kind==='vote')return r.counts.reduce((a,b)=>a+b,0)+' 票';
 if(r.kind==='audit')return r.note;
 if(r.kind==='contract')return yuan(r.amount);
 if(r.kind==='resource')return r.area+' 亩';
 if(r.amount)return (r.kind==='fund'?(r.category==='收入'?'+ ':'− '):'')+yuan(r.amount);
 return r.zone||r.team||r.reply||r.note;
}
function label(r){return kind==='todo'?names[r.kind]:r.kind==='home'?r.zone:r.kind==='audit'?'操作 #'+r.seq:r.kind==='contract'?r.team:r.kind==='request'?'便民服务':r.category||names[r.kind]}
function counter(r){
 const x=remaining(r);return r.due&&!['已结项','已完成','已结束'].includes(r.status)&&x<=30? (x<0?'已逾期':x===0?'今日到期':x+' 天后到期'):'';
}
function table(){
 const arr=filtered(),max=Math.max(1,Math.ceil(arr.length/10));pg=Math.min(pg,max-1);
 $('#rows').innerHTML=`<div class="tr th"><span>事项名称 / 编号</span><span>${kind==='home'?'所属网格':'分类 / 归属'}</span><span>${({home:'人口 / 耕地',fund:'收支金额',project:'进度 / 预算',contract:'合同金额',asset:'账面价值',resource:'资源面积',audit:'操作内容'})[kind]||'事项摘要'}</span><span>${['office','contract','vote'].includes(kind)?'截止日期':'登记日期'}</span><span>${kind==='audit'?'操作端':'状态'}</span><span></span></div>
 ${arr.slice(pg*10,pg*10+10).map(r=>`<button class="tr" data-op="detail:${r.id}"><span class="copy"><strong>${E(r.title)}</strong><small>${code(r)}</small></span><span class="clip">${E(label(r))}</span><span class="clip ${r.kind==='fund'?(r.category==='收入'?'green':'gold'):''}">${E(brief(r))}</span><span class="date">${r.due||r.date}${counter(r)?'<small class="gold">'+counter(r)+'</small>':''}</span><span>${mark(r.status)}</span>${I('chevron-right')}</button>`).join('')||'<div class="zero">暂无匹配记录</div>'}
 <div class="pagination"><span>共 ${arr.length} 条</span>${btn('pg:-1',I('chevron-left'),'ic',pg===0?'disabled aria-label="上一页"':'aria-label="上一页"')}<span>${pg+1} / ${max}</span>${btn('pg:1',I('chevron-right'),'ic',pg===max-1?'disabled aria-label="下一页"':'aria-label="下一页"')}</div>`;
 draw();
}
function portal(){
 const svc=[['ticket','随手报事','camera'],...Object.keys(S.services).map((s,i)=>[s,s,['file-check','wheat','heart-handshake','graduation-cap','hand-heart'][i]])];
 const mine=S.rows.filter(t=>t.mine);
 main.innerHTML=`<div class="workspace portal">${page==='citizen'?`<div class="welcome"><small>青禾村　/　村民端 · 模拟数据</small><h1>村民服务大厅</h1><p>在线申请、进度查询和村务公开</p>${btn('new:ticket',I('camera')+'随手报事','prime')+btn('nav:own','查看办理记录'+I('arrow-up-right'),'linebtn')}</div>`:heading('在线办事')}
 <section class="sheet pad">${panelTitle('blocks','便民服务')}<div class="svc">${svc.map(([k,t,ic])=>btn('new:'+k,tile(ic,'mint')+E(t))).join('')}</div></section>
 <div class="two"><section class="sheet pad">${panelTitle('clipboard-list','我的办理','ticket')}${mine.slice(0,4).map(todoRow).join('')||'<div class="zero">暂无办件</div>'}</section>
 <section class="sheet pad">${panelTitle('megaphone','三务公开','notice')}${by('notice').slice(0,4).map(r=>btn('detail:'+r.id,badge(r.category,'blue')+'<span class="clip">'+E(r.title)+'</span><small>'+aDate(r.date)+'</small>','noticeRow')).join('')||'<div class="zero">暂无公示</div>'}</section></div>
 <section class="sheet pad">${panelTitle('vote','民主议事','vote')}${by('vote').slice(0,3).map(r=>btn('detail:'+r.id,I('vote')+'<span class="clip">'+E(r.title)+'</span>'+mark(r.choice!==undefined?'已投票':r.status),'noticeRow')).join('')}</section></div>`;
}
function modal(title,body,cls=''){
 D.className=cls;D.innerHTML=`<div class="modalTop"><h2 id="dt">${E(title)}</h2>${ico('close','x','关闭')}</div><div class="modalBody">${body}</div>`;
 if(!D.open)D.showModal();D.scrollTop=0;draw();
}
const kv=pairs=>`<dl>${pairs.filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>`<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join('')}</dl>`;
const submit=label=>`<button class="prime submit" type="submit">${E(label)}${I('arrow-right')}</button>`;
const area=(name,label,placeholder='',value='',max=420)=>`<label>${E(label)}<textarea name="${name}" placeholder="${E(placeholder)}" required maxlength="${max}">${E(value)}</textarea></label>`;
const select=(name,label,arr,cur)=>`<label>${E(label)}<select name="${name}" required>${opts(arr,cur)}</select></label>`;
function input(name,label,type='text',val='',attrs=''){return `<label>${E(label)}<input type="${type}" name="${name}" value="${E(val)}" required ${attrs}></label>`}
function create(k,service='',draft=''){
 if(!fields[k])return;
 const titles={ticket:'上报问题',request:'申请办事',fund:'登记收支',office:'新建协同任务',notice:'起草公示',vote:'发起民主议事'};
 const config=fields[k].map(f=>{
 if(f==='title')return input('title',k==='ticket'?'问题标题':'事项名称','text',draft?'青禾村本月财务公示':'','maxlength="70"');
 if(f==='team')return input('team',k==='contract'?'签约方':'责任单位','text','','maxlength="70"');
 if(f==='zone')return select('zone','所属网格',S.zones);
 if(f==='category')return select('category',k==='request'?'办事类型':'业务分类',cats[k]||Object.keys(S.services),draft?'财务':service);
 if(f==='due')return input('due','截止日期','date','',`min="${S.today}"`);
 if(f==='options')return area(f,'表决选项','填写 2 至 5 个选项，使用顿号分隔','','160');
 if(f==='area'||f==='amount')return input(f,f==='area'?'面积（亩）':k==='project'?'预算（元）':'金额（元）','number','','min="0.01" max="9999999999" step="0.01"');
 return area('note',k==='notice'?'公示正文':k==='request'?'申请说明':'详细说明','模拟演示，请勿填写真实个人信息',draft,1800)
 }).join('');
 modal(titles[k]||'新增'+names[k],`<form id="create" data-kind="${k}">${k==='request'?'<div class="subtle" id="help">'+E(S.services[service||Object.keys(S.services)[0]])+'</div>':''}${config}${submit(k==='notice'?'保存为待发布':k==='fund'?'提交审核':k==='request'?'提交申请':k==='ticket'?'提交工单':'确认新增')}</form>`);
}
function detail(id,site=null){
 const r=row(id);if(!r)return toast('该记录暂不可用');
 const hist=S.events.filter(e=>e.ref===r.id);
 const meta=[['事项编号',code(r)],['分类',r.category],['网格',r.zone],['办理单位',r.team],['金额',r.amount&&yuan(r.amount)],['耕地 / 资源',r.area!==undefined?r.area+' 亩':''],['成员',r.members&&r.members+' 人'],['进度',r.progress!==undefined?r.progress+'%':''],['登记日期',r.date],['截止日期',r.due],['最近盘点',r.checked]];
 let body=`<div class="tagrow">${mark(r.status)}<small>${names[r.kind]}　·　${resident?'村民':'村委'}端</small></div>${kv(meta)}
 ${r.note?'<div class="note">'+E(r.note)+'</div>':''}${r.reply?'<div class="note reply">处理反馈　'+E(r.reply)+'</div>':''}`;
 if(site)body+=contextPanel(site);
 if(r.kind==='vote'){
  const can=resident&&r.choice===undefined&&r.due>=S.today&&r.status==='征集中';
  const total=r.counts.reduce((a,b)=>a+b,0);
  body+=`<form id="ballot" data-id="${r.id}"><h3>表决结果 · ${total} 票</h3>${r.options.map((name,i)=>`<label class="choice">${can?`<input type="radio" value="${i}" name="choice" required>`:''}<span>${E(name)}${i===r.choice?'　✓ 已选':''}</span><b>${r.counts[i]} 票</b></label>`).join('')}${can?submit('确认投票'):''}</form>`
 }
 if(hist.length)body+=`<h3>办理记录</h3><ol class="timeline">${hist.map(h=>`<li><small>${h.time}　${h.role}端</small><div>${E(h.message)}</div></li>`).join('')}</ol>`;
 const step=next(r);
 if(!resident&&step){
  const [label,status,type]=step;
  body+=`<form id="change" data-id="${r.id}"><h3>下一步　${E(status)}</h3>
   ${type==='assign'?select('team','指派单位',S.teams):type==='reply'?area('reply','处理意见','填写办理结果和反馈说明'):type==='progress'?input('progress','当前进度（%）','number',r.progress,`min="${r.progress}" max="100" step="1"`)+area('note','进展说明','',r.note):''}
   ${submit(label)}${['request','fund'].includes(r.kind)?btn('reject:'+r.id,'退回并说明原因','textbtn gold'):''}</form>`;
 }
 if(resident&&(r.kind==='ticket'||r.kind==='request')&&step)body+=btn('switch:'+r.id,I('monitor')+'切换至村委办理','linebtn wide');
 if(!resident&&r.mine&&['request','ticket'].includes(r.kind))body+=btn('switch:'+r.id,I('smartphone')+'从村民端查看','linebtn wide');
 modal(r.title,body);
}
function zones(){
 modal('青禾村 · 八个治理网格',S.zones.map((z,i)=>{
 const arr=by('home').filter(x=>x.zone===z);
 return btn('zone:'+i,`<b>${z}</b><small>${arr.length} 户　${sum(arr,'members')} 人　${sum(arr,'area')} 亩</small>${I('chevron-right')}`,'noticeRow');
 }).join(''))
}
function monthInfo(m){
 const total=totals(S.rows,m);
 modal(m+' · 集体收支明细',kv([['集体收入',yuan(total.plus)],['集体支出',yuan(total.minus)],['当月结余',yuan(total.balance)]])+by('fund').filter(t=>t.date.startsWith(m)&&t.status==='已入账').map(t=>btn('detail:'+t.id,'<span class="clip">'+E(t.title)+'</span><b class="'+(t.category==='收入'?'green':'gold')+'">'+E(brief(t))+'</b>'+I('chevron-right'),'noticeRow')).join('')+btn('list:fund','打开资金流水','linebtn wide'))
}

const prompts=['生成村务月报','还有哪些工单没有办结？','30 天内有哪些到期合同？','生成本月财务公示','当前项目进度如何？','给出两条本周工作建议'];
function assistant(q=''){
 const id=++askId;
 modal('芯元助手',`<div class="subtle">${I('sparkles')}模拟台账查询　·　浏览器内计算</div>
 <div class="picks">${prompts.map(s=>btn('prompt:'+s,s,'pick')).join('')}</div>
 <div id="answer" aria-live="polite">${q?'<div class="question">'+E(q)+'</div><div class="waiting">正在查阅台账与整理答复…</div>':'<div class="note">选择常用问题，或输入收支、工单、工程等关键词。网页版按预设规则汇总模拟台账，可生成月报和财务公示草稿。</div>'}</div>
 <form id="ask"><div class="askform">${I('sparkles')}<input maxlength="450" name="q" required aria-label="村务问题" placeholder="查台账，或生成村务月报"><button aria-label="发送">${I('arrow-up')}</button></div></form>`,'aiModal');
 if(!q)return $('#ask input').focus();
 api('ask',{q}).then(result=>{
  if(id!==askId||!D.open||!$('#answer'))return;
  latest=result.text;D.classList.add('answered');
  $('#answer').innerHTML=`<div class="question">${E(q)}</div><div class="answer"><small>${I('sparkles')}${E(result.mode)}</small><div>${E(result.text)}</div></div>
  <div class="cta">${btn('copy',I('copy')+'复制','linebtn')}${btn('download',I('download')+'下载文本','linebtn')}${result.kind?btn(result.kind==='contract'?'expiring':result.kind==='ticket'?'pendingTickets':'list:'+result.kind,I('arrow-up-right')+names[result.kind],'linebtn'):''}${result.mode==='台账汇编'&&result.kind==='fund'?btn('draft','转为公示草稿','prime'):''}</div><p class="muted">模拟台账 · 草稿仅供核对，未自动发布。</p>`;draw()
 }).catch(e=>{if(id===askId&&$('#answer'))$('#answer').textContent=e.message});
}
function download(name,content,type='text/plain'){
 const a=document.createElement('a');a.download=name;const url=URL.createObjectURL(new Blob(['\uFEFF',content],{type:type+';charset=utf-8'}));a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function exportCSV(){
 const rows=filtered();
 if(!rows.length)return toast('没有可导出的记录');
 const quote=v=>{let t=String(v??'');if(/^[\s]*[=+@-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};
 const data=[['编号','名称','类别','状态','登记日期','截止日期','金额（元）','进度（%）','网格','户内人数','面积（亩）','责任单位','摘要','反馈'],...rows.map(r=>[code(r),r.title,label(r),r.status,r.date,r.due,r.amount,r.progress,r.zone,r.members,r.area,r.team,r.note,r.reply])];
 download('青禾村-'+names[kind]+'-'+S.today+'.csv',data.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv');
}
function about(){
 modal('芯元智村 · 网页演示版',`<p class="note">青禾村为虚构演示村。三维建筑为本地建模，二维底图为生成的示意图，均无实测坐标。两端可自由切换，仅供演示。请勿填写真实个人资料。</p>
 <h3>运行信息</h3>${kv([['数据',storageLabel()],['芯元助手','根据模拟台账和预设规则生成答复'],['标识','芯元科技 · XY 方体']])}
 <h3>开源项目与许可</h3><p class="muted">网页版演示使用模拟台账。部分村务、资产、工程样例数据改编自村务通，其他项目用于参考业务字段与流程。</p>
 ${[['村务通','cunwutong','MIT'],['村务公开系统','village-system','Apache 2.0'],['智慧村务管理系统','village-affairs','MIT'],['得胜服务通','deshengcun','MIT'],['Lucide Icons','lucide','ISC'],['Three.js 0.179.1','three','MIT']].map(([n,f,l])=>`<a class="noticeRow" href="./licenses/${f}.txt" target="_blank" rel="noreferrer">${n} <small>${l} ↗</small></a>`).join('')}`)
}
async function save(payload){
 if(sending)return;sending=true;
 const buttons=$$('dialog button');buttons.forEach(b=>b.disabled=true);
 try{
  ++loadId;const obj=await api('save',payload);S=obj;D.close();pg=0;if(payload.op==='create'){query='';category='';status=''}render();
  const r=row(obj.id);if(r){detail(obj.id);D.querySelector('.modalBody').insertAdjacentHTML('afterbegin','<div class="success">已保存 · '+E(r.status)+'</div>')}else toast('已保存')
 }catch(e){buttons.forEach(b=>b.disabled=false);$('.err')?.remove();D.querySelector('.modalBody')?.insertAdjacentHTML('afterbegin',`<div class="err">${E(e.message)}</div>`);D.scrollTop=0}
 finally{sending=false}
}
document.addEventListener('submit',e=>{
 e.preventDefault();let f=e.target,d=Object.fromEntries(new FormData(f)),r=row(f.dataset.id);
 switch(f.id){
  case 'create':save({...d,op:'create',kind:f.dataset.kind});break;
  case 'ballot':save({op:'vote',choice:Number(d.choice),id:r.id,rev:r.rev});break;
  case 'change':case 'rejectForm':save({...d,op:f.id==='change'?'advance':'reject',id:r.id,rev:r.rev});break;
  case 'ask':case 'instant':assistant(d.q.trim());break;
 }
});
function filters(){query=$('#search').value;status=$('#status').value;category=$('#category')?.value||'';pg=0;table()}
document.addEventListener('input',e=>{if(e.target.id==='search')filters()});
document.addEventListener('change',e=>{
 if(['status','category'].includes(e.target.id))filters();
 if(e.target.name==='category'&&$('#help'))$('#help').textContent=S.services[e.target.value]
});
document.addEventListener('click',async e=>{
 const t=e.target.closest('[data-op]');if(!t||sending)return;
 const [op,n]=t.dataset.op.split(':');
 switch(op){
 case 'nav':go(n);break;
 case 'refresh':await load(false);break;
 case 'pendingTickets':jump('ticket','未办结');break;
 case 'expiring':jump('contract','临期及逾期');break;
 case 'list':jump(n);break;
 case 'tab':go(page,n);break;
 case 'clear':pg=0;query=category=status='';render();break;
 case 'pg':pg+=Number(n);table();$('.sheet').scrollIntoView({block:'start'});break;
 case 'detail':detail(n);break;
 case 'close':D.close();break;
 case 'reject':modal('退回事项',`<form id="rejectForm" data-id="${n}">${area('reply','退回原因')}${submit('确认退回')}</form>`);break;
 case 'create':create(n);break;
 case 'new':n==='ticket'?create('ticket'):create('request',n);break;
 case 'zones':zones();break;
 case 'zone':case 'zoneTicket':jump(op==='zone'?'home':'ticket',op==='zoneTicket'?'未办结':'');category=S.zones[n];render();break;
 case 'chart':chartMonths=chartMonths===6?12:6;$('#finance').innerHTML=budgetPanel();draw();break;
 case 'month':monthInfo(n);break;
 case 'site':siteDetail(n);break;
 case 'locate':D.close();scene3d?.locate(n);break;
 case 'gesture':gesture();break;
 case 'theme':
   daylight=!daylight;
   try{localStorage.setItem(lightKey,daylight?'day':'night')}catch{}
   setAppearance();header();
   if(page==='desk'&&mode3d){detachMap();desk()}
   draw();break;
 case 'mode':detachMap();mode3d=!mode3d;desk();draw();break;
 case 'wide':expandMap();break;
 case 'top':case 'north':case 'labels':scene3d?.control(op);break;
 case 'zoom':if(scene3d){scene3d.control(n);break}zoom=n==='0'?1:Math.min(2.25,Math.max(1,zoom+Number(n)*.25));transform();break;
 case 'layer':mapLayer=n;zoom=1;if(scene3d?.save().hidden)scene3d.control('labels');drawMap();draw();break;
 case 'switch':
   D.close();resident=!resident;location.hash=resident?'resident':'admin';kind=query=category=status='';page=resident?'citizen':'desk';await load();if(n&&row(n))detail(n);break;
 case 'export':exportCSV();break;
 case 'ai':assistant();break;
 case 'prompt':assistant(n);break;
 case 'copy':try{await navigator.clipboard.writeText(latest);t.textContent='已复制'}catch{t.textContent='请选中文字复制'}break;
 case 'download':download('芯元智村-'+S.today+'.txt',latest);break;
 case 'draft':create('notice','',latest);break;
 case 'about':about();break;
 case 'full':try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('当前浏览器不支持全屏')}break;
 }
});
D.addEventListener('click',e=>{if(e.target!==D||sending)return;const r=D.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)D.close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!D.open&&page==='desk'&&wide)expandMap()});
D.addEventListener('cancel',e=>{if(sending)e.preventDefault()});
addEventListener('hashchange',()=>{if(location.hash.startsWith('#resident')!==resident)location.reload()});
window.addEventListener('focus',()=>{if(S&&!D.open&&!sending&&document.activeElement?.tagName!=='INPUT')load(false)});
setInterval(clock,1000);load();
