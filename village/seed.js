// Demo fixtures only. All dates are relative to initialization.
const demo={
  "assets": [
    {
      "id": "as1",
      "name": "村民服务中心",
      "category": "房屋",
      "value": 2600000,
      "use": "办公",
      "status": "在用"
    },
    {
      "id": "as2",
      "name": "光伏发电设备",
      "category": "设备",
      "value": 1800000,
      "use": "发电",
      "status": "在用"
    },
    {
      "id": "as3",
      "name": "农机合作社拖拉机",
      "category": "农机",
      "value": 480000,
      "use": "农业生产",
      "status": "在用"
    },
    {
      "id": "as4",
      "name": "文化广场健身器材",
      "category": "设施",
      "value": 260000,
      "use": "公共文体",
      "status": "在用"
    }
  ],
  "finance": [
    {
      "id": "fi1",
      "date": "2026-07-02",
      "category": "转移性收入",
      "title": "上级党建工作经费",
      "income": 80000,
      "expense": 0
    },
    {
      "id": "fi2",
      "date": "2026-07-08",
      "category": "经营性收入",
      "title": "光伏电站电费结算",
      "income": 32000,
      "expense": 0
    },
    {
      "id": "fi3",
      "date": "2026-07-11",
      "category": "公益事业支出",
      "title": "路灯维修材料费",
      "income": 0,
      "expense": 4600
    },
    {
      "id": "fi4",
      "date": "2026-07-15",
      "category": "转移性收入",
      "title": "上级奖补资金",
      "income": 500000,
      "expense": 0
    },
    {
      "id": "fi5",
      "date": "2026-07-18",
      "category": "经营支出",
      "title": "村集体大棚维护",
      "income": 0,
      "expense": 18000
    },
    {
      "id": "fi6",
      "date": "2026-07-21",
      "category": "经营性收入",
      "title": "机动地发包款",
      "income": 36000,
      "expense": 0
    },
    {
      "id": "fi7",
      "date": "2026-07-24",
      "category": "公益事业支出",
      "title": "人居环境整治",
      "income": 0,
      "expense": 26000
    },
    {
      "id": "fi8",
      "date": "2026-07-25",
      "category": "其他收入",
      "title": "社会捐赠",
      "income": 5000,
      "expense": 0
    }
  ],
  "projects": [
    {
      "id": "pr1",
      "title": "青禾桥及村道提升",
      "category": "基础设施",
      "amount": 860000,
      "progress": 68,
      "status": "在建"
    },
    {
      "id": "pr2",
      "title": "高标准农田建设",
      "category": "农田水利",
      "amount": 1200000,
      "progress": 42,
      "status": "在建"
    },
    {
      "id": "pr3",
      "title": "老年助餐点改建",
      "category": "民生工程",
      "amount": 180000,
      "progress": 15,
      "status": "筹备"
    },
    {
      "id": "pr4",
      "title": "文化广场改造",
      "category": "公共设施",
      "amount": 260000,
      "progress": 100,
      "status": "已完工"
    }
  ],
  "resources": [
    {
      "id": "r1",
      "name": "水库水面",
      "type": "水面资源",
      "area": 260,
      "status": "发包中",
      "note": "养殖承包，年租金 6 万"
    },
    {
      "id": "r2",
      "name": "林地",
      "type": "林地",
      "area": 430,
      "status": "已发包",
      "note": "公益林管护"
    },
    {
      "id": "r3",
      "name": "机动地",
      "type": "耕地",
      "area": 12,
      "status": "待发包",
      "note": "河滩地，拟公开竞价"
    },
    {
      "id": "r4",
      "name": "闲置校舍用地",
      "type": "建设用地",
      "area": 1.2,
      "status": "拟盘活",
      "note": "计划改建为老年助餐点"
    }
  ],
  "contracts": [
    {
      "title": "光伏电站运维合同",
      "amount": 360000
    },
    {
      "title": "水库养殖承包合同",
      "amount": 60000
    },
    {
      "title": "农资采购合同",
      "amount": 84000
    },
    {
      "title": "村集体大棚租赁合同",
      "amount": 30000
    },
    {
      "title": "路灯维护服务合同",
      "amount": 26000
    }
  ],
  "tasks": [
    "低保年度复核入户走访",
    "土地承包合同到期提醒",
    "路灯维修事项督办",
    "雨露计划补助申报",
    "集体经济合同电子化归档"
  ]
};
const pad=n=>String(n).padStart(2,'0');
export function stamp(t=new Date()){return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())}
export function day(n=0){const t=new Date(); t.setDate(t.getDate()+n);return stamp(t)}
export function month(n=0){const t=new Date(); t.setDate(1);t.setMonth(t.getMonth()+n);return stamp(t).slice(0,7)}
export const services={
  '居住情况证明':'填写居住网格和开具用途。演示环境无需上传身份证件。',
  '农业生产补贴':'说明种植地块、作物和申报面积，演示流程含初审与复核。',
  '临时困难救助':'简述需要的帮助。请勿录入真实个人信息。',
  '就业培训报名':'选择希望参加的培训方向，可填写农机、种植或电商。',
  '志愿服务报名':'说明可参加的时段以及意向服务项目。'
};
export const zones=['一组 · 北门','二组 · 东渠','三组 · 广场','四组 · 西桥','五组 · 南园','六组 · 河湾','七组 · 林场','八组 · 新村'];
export const teams=['网格服务站','农田管护组','照明维护组','道路养护组','环境管护组','村务办公室','村调解委员会','集体经济合作社'];
export function fixture(){
 const list=[];const push=(kind,title,status,props={},ago=0)=>list.push({kind,title,status,date:day(-ago),...props});
 // Anonymous, internally consistent household register for the local demo.
 let counter=0;
 const sizes=[92,84,76,73,82,69,81,75],mu=[460,560,280,520,590,410,500,220];
 sizes.forEach((v,i)=>{for(let j=0;j<v;j++){
  const id=++counter,members=1+((id*7)%5)+(id<=270?1:0);
  const areas=Math.floor(mu[i]*10/v)+(j<mu[i]*10%v?1:0);
  push('home','青禾 · '+String(id).padStart(3,'0')+' 号户','已登记',{zone:zones[i],members,area:areas/10,category:['种植','农机','务工','经营'][id%4],note:'匿名户档，仅用于网格统计。'},id%50);
 }});
 const names=['农产品合作社分红','村集体大棚租金','光伏电站电费结算','农业项目补助','村集体经营收入','水面承包收入'];
 for(let i=11;i>=1;i--){
  const t=month(-i);
  const a=[0,42.3,53.2,35.9,46.2,38.4,23.5,31.7,24.1,43.5,32.7,21.6][i],b=[0,16.8,25.3,13.4,22.7,15.8,10.6,14.2,11.3,19.1,18.3,9.1][i];
  push('fund',names[i%6],'已入账',{date:t+'-06',amount:Math.round(a*10000),category:'收入',note:'月度收入汇总'},0);
  push('fund',['村道保养费','公共设施维护费','灌溉设备养护费'][i%3],'已入账',{date:t+'-22',amount:Math.round(b*10000),category:'支出',note:'月度维护支出汇总'},0);
 }
 demo.finance.forEach((f,i)=>push('fund',f.title,'已入账',{amount:f.income||f.expense,category:f.income?'收入':'支出',note:f.category,date:month()+'-'+pad(Math.min(new Date().getDate(),Number(f.date.slice(-2))))}));
 demo.assets.forEach((v,i)=>push('asset',v.name,v.status,{amount:v.value,category:v.category,note:v.use,team:teams[i===1?2:5]},34-i));
 demo.resources.forEach((v,i)=>push('resource',v.name,v.status,{area:v.area,category:v.type,note:v.note,zone:zones[[5,6,1,2][i]]},26-i));
 demo.contracts.forEach((v,i)=>push('contract',v.title,'履行中',{amount:v.amount,due:day([83,481,12,206,23][i]),team:['青禾能源合作社','河湾养殖合作社','青禾供销社','绿丰种植合作社','华光维护站'][i],note:'模拟合同，按约定周期复核履行情况。'},150-i));
 demo.projects.forEach((v,i)=>push('project',v.title,v.status,{category:v.category,amount:v.amount,progress:v.progress,team:teams[[3,1,5,4][i]],note:['东段路面已浇筑，待安装桥头防护栏。','沟渠清淤完成，正在铺设灌溉管道。','场地勘察完成，正在确认厨房设备配置。','已完成场地铺装，恢复开放。'][i]},i+1));
 [ ['党务','支部主题学习活动安排','本周五下午三点，在村民服务中心二层活动室集中学习。'],['村务','青禾桥及村道提升施工提示','施工路段实行单侧通行，请按现场标识绕行。'],['财务','光伏电站收益公示','本月光伏电站电费结算收入 32,000 元，已记入村集体台账。'],['村务','农田用水轮灌安排','东渠上午供水，南园下午供水。请各组提前检查灌溉设施。'] ].forEach(([category,title,note],i)=>push('notice',title,'已公开',{category,note},i+1));
 push('vote','老年助餐点开餐时段征集','征集中',{note:'请选择更适合的开餐时间，每个演示村民只能提交一次。',options:['上午 11 时','上午 11 时 30 分','中午 12 时'],counts:[48,86,52],due:day(10)},2);
 push('vote','机动地发包方案表决','征集中',{note:'请对公开竞价发包方案表态。',options:['同意','不同意','弃权'],counts:[171,8,4],due:day(6)},3);
 demo.tasks.slice(0,3).forEach((title,i)=>push('office',title,i?'已完成':'进行中',{team:teams[0],due:day(4-i),category:'督办',note:'请各组汇总办理情况，提交村务办公室。'},6-i));
 push('office','支部主题党日活动','待执行',{team:'村务办公室',category:'党建',due:day(6),note:'组织开展河岸志愿清理与入户走访。'},2);
 push('office','村集体资产盘点会','待执行',{team:'集体经济合作社',category:'会议',due:day(2),note:'核对资产清单与盘点表，汇总差异。'},1);
 push('office','用章申请 · 农机维修合同','已完成',{team:'村务办公室',category:'用章',due:day(-1),note:'合同签章及归档完成。'},3);
 push('ticket','村口绿化带修剪','已办结',{zone:zones[2],category:'环境卫生',team:teams[4],note:'树枝遮挡步道标识。',reply:'已修剪枝叶，完成现场复查。',mine:true},5);
 push('ticket','东渠灌溉管道漏水','处理中',{zone:zones[1],category:'设施报修',team:teams[1],note:'灌溉管道接头漏水，已安排管护人员。'},2);
 push('ticket','林地边界协调','处理中',{zone:zones[6],category:'纠纷调解',team:teams[6],note:'申请调解承包地边界问题。'},3);
 push('request','居住情况证明','已办结',{category:'居住情况证明',note:'用于办理社区活动登记。',reply:'请前往村民服务中心领取。',mine:true},3);
 push('request','农业生产补贴','待初审',{category:'农业生产补贴',note:'南园一号地块种植玉米 12 亩，申请农业生产补贴。',mine:true},1);
 push('fund','农用水泵检修费','待审核',{category:'支出',note:'泵站电机检修与更换密封件。',amount:6800});
 push('ticket','北门路口照明故障','待受理',{zone:zones[0],category:'设施报修',note:'路口两盏路灯夜间不亮，影响通行。',mine:true});
 return list;
}
