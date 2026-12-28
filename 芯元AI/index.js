const $=id=>document.getElementById(id);
const cases=[
  [
    "electrical",
    "牛牛电气系统",
    "工业运维",
    "在三维配电室定位变压器，查看负载、温度与排班。",
    "M12 2 3 14h8l-1 8 11-13h-8l1-7Z",
    "https://626274432-netizen.github.io/",
    "配电"
  ],
  [
    "finance",
    "一方财务系统",
    "企业办公",
    "切换财务岗位，练习收件、补件和合同审批。",
    "M5 3h14v18l-3-2-4 2-4-2-3 2ZM9 8h6m-6 4h5",
    "https://626274432-netizen.github.io/yifang-finance/",
    "财务"
  ],
  [
    "safety",
    "蒙小智系统",
    "安全管理",
    "从作业票查到培训记录，看清每项任务由谁负责。",
    "M12 2 3 6v5q0 7 9 11 9-4 9-11V6L12 2Zm-4 9 3 3 5-5",
    "https://626274432-netizen.github.io/mengxiaozhi-safety/",
    "安全"
  ],
  [
    "classroom",
    "AI 教室",
    "教育教学",
    "进入初二示例班级，在座位图上点名、查课表和作业。",
    "M2 8 12 3l10 5-10 5L2 8Zm4 3v6q6 5 12 0v-6m4-3v8",
    "classroom/index.html",
    "教室"
  ],
  [
    "tvc",
    "芯元 TVC",
    "创意制作",
    "设置时长和画幅，预览视频样片或制作海报样图。",
    "M3 9h18v11H3zM3 9 2 5l18-3 1 4L3 9Zm4-5 3 3m3-4 3 3m-6 6 5 2.5-5 2.5z",
    "tvc/index.html",
    "影像"
  ],
  [
    "chlor",
    "氯碱能源化工数据集",
    "能源化工",
    "在三维厂区点选装置，查看设备档案、班次能耗和四维预警。",
    "M9 3h6M10 3v7L4 19q-1 2 1 2h14q2 0 1-2l-6-9V3M7 15h10",
    "../chlor-alkali/",
    "氯碱"
  ],
  [
    "studio",
    "芯元AI工作台 3.0",
    "智慧教育",
    "编辑教案与课件，从题库组卷，查看 4B 识题和批改实测样例。",
    "M3 4h18v13H3zM8 21h8m-4-4v4M7 12l3-3 3 3 4-5m-3 0h3v3",
    "../studio/",
    "备课"
  ],
  [
    "village",
    "芯元智村",
    "数字乡村",
    "旋转三维村庄，点选建筑查台账，跟进工程进度和村民报修。",
    "M3 10 12 3l9 7M5 9v11h14V9M10 20v-6h4v6",
    "../village/",
    "村务"
  ]
];
let active=0;const num=i=>String(i+1).padStart(2,'0');
const buttons=cases.map(([id,name,kind,desc,path,url,short],i)=>{
 let b=document.createElement('button');b.className='item';b.dataset.id=id;
 b.innerHTML='<span class="idx">'+num(i)+'</span><svg class="icon" viewBox="0 0 24 24"><path d="'+path+'"/></svg><span class="capt"><small>'+kind+'</small><b>'+name+'</b></span><svg class="direct"><use href="#arrow"/></svg>';
 let label=document.createElement('span');label.className='short';label.textContent=short;b.append(label);
 b.setAttribute('aria-label',name);b.onclick=()=>pick(i,true);b.setAttribute('aria-controls','shot');$('menu').append(b);return b
});
function pick(i,update){
 active=(i+cases.length)%cases.length;
 const [id,name,kind,desc]=cases[active];
 buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===active)));
 $('counter').textContent=num(active)+' / '+num(cases.length-1);
 $('title').textContent=name;$('desc').textContent=desc;$('demo').href=cases[active][5];$('demo').setAttribute('aria-label','进入演示 · '+name);
 $('shot').src='assets/'+id+(id==='tvc'?'.jpg':'.webp');$('shot').alt=name+'界面截图';$('expand').setAttribute('aria-label','放大'+name+'界面截图');
 if(update){try{history.replaceState(null,'','#cases-'+id)}catch{}}
 
}
$('prev').onclick=()=>pick(active-1,true);$('next').onclick=()=>pick(active+1,true);
$('expand').onclick=()=>{$('biglabel').textContent=$('title').textContent;$('full').src=$('shot').src;$('full').alt=$('shot').alt;$('large').showModal()};
$('guide').onclick=()=>$('help').showModal();
for(const d of document.querySelectorAll('dialog')){d.querySelector('button').onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()})}
function go(){let i=cases.findIndex(c=>location.hash==='#cases-'+c[0]);if(i>=0){pick(i);$('cases').scrollIntoView()}}
pick(0);go();addEventListener('hashchange',go)
