import {yuan,totals,pending,sum} from './flow.js';
import {month,day} from './seed.js';

export function ask(q,rows){
 const list=k=>rows.filter(x=>x.kind===k),when=month(),f=totals(rows,when);
 const ledger=when+'，共 '+f.count+' 笔已入账。收入 '+yuan(f.plus)+'，支出 '+yuan(f.minus)+'，结余 '+yuan(f.balance)+'。';
 const projectLine=x=>x.title+'（'+x.status+' '+x.progress+'%）';
 const projects=list('project').map(projectLine).join('、');
 const exp=list('contract').filter(x=>x.status==='履行中'&&x.due<=day(30)).sort((a,b)=>a.due.localeCompare(b.due));
 const waiting=rows.filter(pending);
 const line=x=>x.title+' · '+x.status+(x.team?' · '+x.team:'');
 const answer=(text,kind='',mode='台账查询')=>({text,kind,mode});
 const summary=()=> '青禾村村务月报草稿 · '+when+'\n\n集体收支\n'+ledger+'\n\n工程进度\n'+projects+'。\n\n服务跟进\n未办结工单 '+waiting.filter(x=>x.kind==='ticket').length+' 件，待审核办件 '+waiting.filter(x=>x.kind==='request').length+' 件。\n\n合同提醒\n'+(exp.map(x=>x.title+'（'+x.due+'）').join('、')||'未来 30 天内无到期合同')+'。';
 const currentProjects=list('project').filter(r=>r.status==='在建');

  if(/工作建议/.test(q)){
   const jobs=waiting.filter(r=>r.kind==='ticket');
   const first=jobs.length?'跟进 '+jobs.length+' 件未办结工单，先核实「'+jobs[0].title+'」的办理情况。':'回访已办结工单，记录村民反馈。';
   const second=exp.length?'核对 '+exp.length+' 份临期或已逾期合同，优先处理「'+exp[0].title+'」（到期日 '+exp[0].due+'）。':'核对在建项目的进度和预算，更新本周工程台账。';
   return answer('1. '+first+'\n2. '+second,'','台账汇编')
  }
  if(/在建/.test(q))return answer('在建工程 '+currentProjects.length+' 项，合计预算 '+yuan(sum(currentProjects))+'。\n'+currentProjects.map(projectLine).join('、'),'project');
  if(/同比|去年/.test(q))return answer('当前演示库只有近 12 个月的收支记录，缺少去年同期的完整数据，无法计算同比。','fund');
  if(/环比|上个?月|上个月/.test(q)&&/收支|收入|支出|结余|财务|环比/.test(q)){
   const last=totals(rows,month(-1));
   const delta=(a,b)=>b===0?'无可比基数':Math.abs(a-b)<.001?'持平':(a>b?'增加':'减少')+Math.abs((a-b)/b*100).toFixed(2)+'%';
   return answer(ledger+'\n'+month(-1)+' 收入 '+yuan(last.plus)+'，支出 '+yuan(last.minus)+'，结余 '+yuan(last.balance)+'。\n与上月相比，收入'+delta(f.plus,last.plus)+'，支出'+delta(f.minus,last.minus)+'。','fund')
  }
  if(/月报|汇报|工作总结|村务报告/.test(q))return answer(summary(),'','台账汇编');
  if(/合同|到期/.test(q))return answer('30 天内到期或已逾期的在履行合同共 '+exp.length+' 份。\n'+exp.map(x=>x.due+'　'+x.title+'　'+yuan(x.amount)).join('\n'),'contract');
  if(/工单|报修|投诉|待办|待处理|办件|待审核/.test(q)){
   const kind=/工单|报修|投诉/.test(q)?'ticket':/办件/.test(q)?'request':'';
   const items=waiting.filter(r=>!kind||kind===r.kind);
   return answer('当前有 '+items.length+' 件'+(kind==='ticket'?'未办结工单':kind==='request'?'待处理办件':'待办事项')+'。\n'+items.map(x=>'• '+line(x)).join('\n'),kind||'todo')
  }
  if(/财务|收支|收入|支出|结余|资金/.test(q)){
   const draft=/生成|公示|起草|公告/.test(q);
   return answer((draft?'青禾村集体财务公示（草稿）\n\n':'')+ledger+'\n'+list('fund').filter(x=>x.status==='已入账'&&x.date.startsWith(when)).map(x=>x.title+'　'+x.category+yuan(x.amount)).join('\n')+'\n未审核款项不计入本次收支。','fund',draft?'台账汇编':'台账查询')
  }
  if(/工程|进度|项目/.test(q))return answer(projects+'。\n项目总预算 '+yuan(sum(list('project')))+'。','project');
  if(/人口|多少人|户数|多少户/.test(q))return answer('青禾村共 '+list('home').length+' 户，常住人口 '+sum(list('home'),'members')+' 人，耕地 '+sum(list('home'),'area')+' 亩。','home');
 return answer('网页版支持查询收支、人口、工程、工单和合同，也可生成村务月报或财务公示。请试试上方的示例问题。');
}
