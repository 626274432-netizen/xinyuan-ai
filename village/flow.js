// Business rules for the simulated village.
export const kinds={home:'一户一档',fund:'资金流水',asset:'固定资产',resource:'集体资源',contract:'经济合同',project:'建设项目',ticket:'网格工单',request:'便民办件',office:'任务督办',notice:'三务公开',vote:'民主议事'};
export const fields={
 fund:['title','category','amount','note'],asset:['title','category','amount','team','note'],resource:['title','category','area','zone','note'],contract:['title','team','amount','due','note'],project:['title','category','amount','team','note'],
 ticket:['title','category','zone','note'],request:['category','note'],office:['title','category','team','due','note'],notice:['title','category','note'],vote:['title','options','due','note']
};
export const cats={
 fund:['收入','支出'],asset:['房屋','设备','设施','农机'],resource:['耕地','林地','水面资源','建设用地'],
 project:['基础设施','农田水利','民生工程','公共设施'],ticket:['设施报修','环境卫生','纠纷调解','网格巡查','意见建议'],office:['督办','党建','会议','收文','发文','用章','走访'],notice:['村务','党务','财务']
};
export const initial={fund:'待审核',asset:'在用',resource:'待发包',contract:'履行中',project:'筹备',ticket:'待受理',request:'待初审',office:'待执行',notice:'待发布',vote:'征集中'};
export const flow={
 ticket:{'待受理':['受理派单','处理中','assign'],'处理中':['反馈办结','已办结','reply']},
 request:{'待初审':['通过初审','待复核','review'],'待复核':['复核办结','已办结','reply']},
 office:{'待执行':['开始执行','进行中','review'],'进行中':['完成任务','已完成','reply']},
 notice:{'待发布':['确认公开','已公开','review'],'已公开':['撤回公示','已撤回','review'],'已撤回':['重新公开','已公开','review']},
 vote:{'征集中':['结束征集','已结束','review']},
 fund:{'待审核':['审核入账','已入账','review']},asset:{'在用':['登记盘点','在用','review']},
 resource:{'待发包':['开始发包','发包中','review'],'发包中':['完成发包','已发包','reply'],'拟盘活':['开始发包','发包中','review']},
 contract:{'履行中':['合同结项','已结项','reply']},
 project:{'筹备':['更新进度','在建','progress'],'在建':['更新进度','在建','progress']}
};
export const next=r=>flow[r.kind]?.[r.status];
export const pending=r=>['待受理','待初审','待复核','待审核','待发布','待执行','进行中','处理中'].includes(r.status);
export const yuan=n=>'¥'+Number(n).toLocaleString('zh-CN',{maximumFractionDigits:2});
export const wan=n=>(n/10000).toLocaleString('zh-CN',{maximumFractionDigits:2,minimumFractionDigits:2});
export const sum=(rows,key='amount')=>Math.round(rows.reduce((s,r)=>s+(Number(r[key])||0),0)*100)/100;
export function totals(rows,month){let r=rows.filter(t=>t.kind==='fund'&&t.status==='已入账'&&t.date.startsWith(month)); const plus=sum(r.filter(x=>x.category==='收入')),minus=sum(r.filter(x=>x.category==='支出'));return {plus,minus,balance:Math.round((plus-minus)*100)/100,count:r.length}}
