import {fixture,zones,teams,services,stamp,day,month} from './seed.js';
import {fields,cats,next,initial,kinds} from './flow.js';
import {ask} from './assistant.js';

// The public demo has no shared backend. Role switching simulates both sides of a workflow.
const key='xinyuan-ai.village.demo.v1';
let volatileData=null;
export function storageLabel(){
 return volatileData!==null?'临时演示，刷新后重置':'仅保存在当前浏览器';
}
function write(db){
 const data=JSON.stringify(db);
 if(volatileData===null){
  try{localStorage.setItem(key,data);return}
  catch(e){if(!db.events.length)volatileData=data;else throw Error('浏览器存储空间不足，未保存本次操作。')}
 }else volatileData=data;
}
function read(){
 let data=volatileData;
 if(data===null){
  try{data=localStorage.getItem(key)}catch{volatileData=''}
 }
 if(data)return JSON.parse(data);
 const rows=fixture().map((r,i)=>({...r,id:i+1,rev:1})).reverse();
 const db={seq:rows.length,rows,events:[]};
 write(db);
 return db;
}
function allowed(r){return ((r.kind==='ticket'||r.kind==='request')&&r.mine)||(r.kind==='notice'&&r.status==='已公开')||r.kind==='vote'||r.kind==='project'||(r.kind==='fund'&&r.status==='已入账')}
function state(db,res){
 const rows=res?db.rows.filter(allowed):db.rows;
 const ids=new Set(rows.map(x=>x.id));
 const events=db.events.filter(x=>ids.has(x.ref));
 return {rows,events,role:res?'村民':'村委',today:day(),months:Array.from({length:12},(_,i)=>month(i-11)),zones,teams,services}
}
function insist(cond,msg='请检查所填信息'){if(!cond)throw new Error(msg)}
function clean(v,max=90){insist(typeof v==='string'&&v.trim().length&&v.trim().length<=max,'请填写有效内容，最多 '+max+' 字');return v.trim()}
const clock=()=>day()+' '+new Date().toTimeString().slice(0,5);
function change(input,res,db){
 const {op,kind}=input; const who=res?'村民':'村委';
 let r,rec,action;
 if(op==='create'){
  insist(Object.hasOwn(fields,kind),'无此业务');
  insist(res?['ticket','request'].includes(kind):kind!=='request','请切换到对应视角');
  rec={kind,status:initial[kind],date:day(),rev:1,mine:res};
  for(const k of fields[kind]){
   const v=input[k];
   if(['amount','area'].includes(k)){
    insist(typeof v==='string'&&/^\d{1,10}(\.\d{1,2})?$/.test(v)&&Number(v)>0,'金额或面积需为正数，最多两位小数');
    rec[k]=Number(v);
   }else if(k==='options'){
    const options=clean(v,160).split(/[、,，\n]/).map(s=>s.trim()).filter(Boolean);
    insist(options.length>=2&&options.length<=5&&new Set(options).size===options.length,'请填写 2 至 5 个不同选项');
    rec.options=options;rec.counts=options.map(()=>0);
   }else{
    rec[k]=clean(v,k==='note'?1800:70);
    if(k==='category')insist((cats[kind]||Object.keys(services)).includes(rec[k]),'业务分类有误');
    if(k==='zone')insist(zones.includes(rec[k]),'请选择网格');
    if(k==='due')insist(/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>=day()&&stamp(new Date(v+'T12:00:00'))===v,'截止日须为今天或以后');
   }
  }
  if(kind==='request')rec.title=rec.category;
  if(kind==='project')rec.progress=0;
  action=kind==='request'?'村民提交申请':kind==='ticket'?'登记工单':'新增'+kinds[kind];
  r=++db.seq;
  db.rows.unshift({...rec,id:r});
 }else{
  insist(Number.isSafeInteger(input.id),'编号无效');
  r=input.id;rec=db.rows.find(x=>x.id===r);insist(rec&&(!res||allowed(rec)),'记录不可用');
  insist(rec.rev===input.rev,'数据已更新，请刷新后重试');
  const k=rec.kind;
  if(op==='vote'){
    insist(k==='vote'&&res&&rec.status==='征集中'&&rec.due>=day()&&rec.choice===undefined,'本次表决已经结束或您已投票');
    const n=input.choice;insist(Number.isInteger(n)&&n>=0&&n<rec.options.length);
    rec.choice=n;rec.counts[n]++;action='已投票';
  }else{
   insist(!res,'此项需要村委视角');
   const step=next(rec);insist(step,'当前状态无法继续操作');
   if(op==='reject'){
    insist(['fund','request'].includes(k));rec.status='已退回';rec.reply=clean(input.reply,420);action='退回 · '+rec.reply;
   }else{
    insist(op==='advance');const [name,status,type]=step;rec.status=status;action=name;
    if(type==='assign'){insist(teams.includes(input.team),'请选择办理单位');rec.team=input.team;action+=' · '+rec.team}
    if(type==='reply'){rec.reply=clean(input.reply,420);action+=' · '+rec.reply}
    if(type==='progress'){
     const p=Number(input.progress);insist(Number.isInteger(p)&&p>=rec.progress&&p<=100,'进度不能低于现有进度且不能超过 100%');
     rec.progress=p;rec.note=clean(input.note,420);rec.status=p===100?'已完工':p===0?'筹备':'在建';action+=' · '+p+'%　'+rec.note;
    }
    if(k==='fund'||k==='notice')rec.date=day();
    if(k==='asset')rec.checked=day();
   }
  }
  rec.rev++;
 }
 db.events.unshift({seq:db.events.length+1,ref:r,message:action,role:who,time:clock()});
 return r;
}

export async function demoApi(endpoint,input,res){
 function run(){
  const db=read();
  if(endpoint==='state')return state(db,res);
  if(endpoint==='ask'){insist(!res);return ask(clean(input.q,450),db.rows)}
  insist(endpoint==='save');
  const id=change(input,res,db);
  write(db);
  return {id,...state(db,res)};
 }
 return navigator.locks?navigator.locks.request(key,run):run();
}
