// 青禾村 · local model coordinates in metres, Y up. No surveyed locations.
import * as T from './three.module.min.js';
const PI=Math.PI, sin=Math.sin,cos=Math.cos, clamp=T.MathUtils.clamp;
const river=x=>46+3.6*sin(x*.065)-.010*Math.max(0,x-30)**2-.0016*Math.min(0,x)**2;
const channel=x=>9.55+1.12*sin(.12*x+1)+.0023*Math.max(0,x-35)**2;
const land=(x,z)=>{
 const edge=Math.abs(z-river(x))-channel(x);
 const range=Math.hypot(x,z*.94);
 const hill=clamp((range-99)/84,0,1)**1.6;
 return Math.min(0,(edge-1)*1.16)+clamp((edge-3)*.033,0,1)*hill*(43+14*sin(x*.054+z*.02)+10*cos(z*.091)+7*sin(z*.16+x*.12)+5*cos(x*.238-z*.045)+3*sin(x*.48+z*.13));
};
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const P=(x,y,z)=>new T.Vector3(x,y,z);
function gable(hip){
 // Hipped end faces and curved slopes with a flared lip.
 const pts=[],tri=(a,b,c)=>pts.push(...a,...b,...c);
 for(let s of [1,-1]){
  const lines=[[.5,.035,.5],[.455,0,.471],[.29,.27,.5-hip*.4],[.12,.67,.5-hip*.76],[0,1,.5-hip]];
  for(let i=0;i<lines.length-1;i++){
   const [z,y,a]=lines[i],[z1,y1,b]=lines[i+1];
   const l=[-a,y,s*z],r=[a,y,s*z],L=[-b,y1,s*z1],R=[b,y1,s*z1];
   tri(l,r,R);tri(l,R,L);
   for(let d of [-1,1]){
    const v=[d*a,y,s*z],w=[d*b,y1,s*z1];
    tri(v,w,[d*b,y1,0]);tri(v,[d*b,y1,0],[d*a,y,0]);
   }
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.computeVertexNormals();return g;
}
export function createModel(scene,renderer,daylight){
 const rnd=random(11882),R=(lo,hi)=>lo+rnd()*(hi-lo),pick=arr=>arr[Math.floor(rnd()*arr.length)];
 const containers=new Map(),sites=new Map(),lights=[],drawables=[],extras=[],geos={
   box:new T.BoxGeometry(),post:new T.CylinderGeometry(.5,.5,1,8),
   ball:new T.DodecahedronGeometry(.5,0), fir:new T.ConeGeometry(.5,1,7),
   slope:gable(.18),peak:gable(.054),cap:gable(.485),
   dome:new T.CylinderGeometry(.5,.5,1,14,1,false,-PI/2,PI)
 };
 const solid=new T.MeshLambertMaterial({side:T.DoubleSide}),emit=new T.MeshBasicMaterial({side:T.DoubleSide});
 const ground=document.createElement('canvas');ground.width=ground.height=4096;
 const c=ground.getContext('2d',{alpha:false,willReadFrequently:true}),s=4096/400;
 c.scale(s,s);c.translate(200,200);
 const patch=(x,z,w,d,color)=>{c.fillStyle=color;c.fillRect(x-w/2,z-d/2,w,d)};
 const path=(p,w,color,dashed=false)=>{
  c.beginPath();c.strokeStyle=color;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';
  c.setLineDash(dashed?[1.6,2.6]:[]);
  for(const [x,z] of p)c.lineTo(x,z);
  c.stroke()
 };
 const spot=(x,z,rx,rz,col)=>{
  c.save();c.translate(x,z);c.scale(rx,rz);
  const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 };
 patch(0,0,410,410,daylight?'#70aa5b':'#367762');
 for(let i=0;i<6000;i++)spot(R(-175,175),R(-170,170),R(2,10),R(2,10),pick(daylight?['#c3c66477','#40844f9a','#2b805883','#69a46099']:['#93a3448b','#1b5348af','#0c393ca8','#21674ec8']));
 const bank=(side,pad)=>Array.from({length:240},(_,i)=>{let x=i-120;return [x,river(x)+side*(channel(x)+pad)]});
 for(const side of [-1,1]){
   for(const [w,color] of [[6,'#173b38'],[4.6,'#546d63'],[3.3,'#adb2a1'],[2.9,'#727e7b']])path(bank(side,2.6),w,color);
   path(bank(side,1.35),.24,'#cfd7c4')
 }
 const road=(p,w=5.9)=>{
  path(p,w+2.5,'#2e514b');path(p,w+1.7,'#9ca29c');path(p,w+.25,'#c6c6b0');path(p,w,daylight?'#758293':'#495566');
  if(w>4)path(p,.105,'#f1d3a5',true)
 };
 const bx=-32,cz=river(bx);
 road([[-127,-21],[-75,-16],[-49,-13],[-32,-12],[-12,-12],[10,-11],[32,-10],[48,-8],[62,-5]],5.4);
 road([[-85,-184],[-38,-144],[-9,-134],[0,-117],[2,-80],[0,-55],[1,-14]],6.3);
 road([[-72,0],[-57,11],[-42,13],[-32,14],[-12,16],[14,17],[35,16],[49,11],[62,-5],[83,-35],[95,-64]],6);
 road([[bx,-64],[bx,66],[-27,78],[-2,109]],6.2);
 road([[-102,59],[-62,63],[-32,66],[-15,69],[5,76],[45,76],[76,59],[97,33]],4.6);
 for(let x of [-15,16,32])road([[x,-57],[x,-10]],2.7);
 for(let z of [-27,-44])road([[-32,z],[34,z],[67,z+3],[71-(z+27)*.6,z+4]],2.9);
 road([[-52,-56],[-52,-13],[-50,12]],2.5);
 road([[-52,0],[-32,1],[-28,1]],2.3);
 road([[15,-10],[15,16]],3.5);road([[-14,-12],[-14,15]],3.5);
 road([[32,-9],[32,15]],2.1);
 road([[-128,-48],[-74,-57],[-2,-59],[55,-55],[88,-55]],3.4);
 // Farms, individual rows and irrigation edges.
 function farm(x,z,w,d,idx){
   patch(x,z,w+.9,d+.9,'#1e594c');patch(x,z,w+.4,d+.4,'#a39d65');
   patch(x,z,w,d,['#7a9f42','#95b558','#598a44','#859e47'][idx%4]);
   for(let j=-w/2+.3;j<w/2;j+=.68)patch(x+j,z,.33,d-.2,idx%3?'#436f3f':'#9fba4e')
 }
 for(let i=0;i<4;i++)for(let j=0;j<3;j++)farm(-60-i*14.5,-23-j*11.6,12.5,10.4,i+j);
 for(let i=0;i<3;i++)farm(-42,-22-i*11.6,13.1,10.3,i);
 for(let j=0;j<2;j++)farm(66,-52+22*j,6.2,8.1,j+1);
 for(let i=0;i<6;i++)for(let j=0;j<4;j++)farm(-44-i*12,80+j*9.6,11.2,8.3,i+j);
 for(let i=0;i<4;i++)for(let j=0;j<3;j++)farm(-58+i*14.4,-68-j*9,13.6,7.9,i+j);
 let parent=new T.Matrix4(),id=null;
 const tmp=new T.Object3D(),mat=new T.Matrix4();
 function group(k,x,z,ang=0,y=0){
  id=k;parent.makeRotationY(ang).setPosition(x,y,z);
  if(k&&!sites.has(k))sites.set(k,{key:k,pos:P(x,y,z),bounds:new T.Box3(),pieces:[]})
 }
 // Reuse all geometry and site IDs when changing light. Glass reflects the sky by day.
 const sunlit={
  '#31495f':'#526f86','#2a4256':'#46657a','#203d52':'#405f76','#374e62':'#63798e','#486077':'#688298',
  '#1a6160':'#368969','#397f55':'#55985a','#267c62':'#4b9958','#2e7660':'#448e67',
  '#3b9658':'#74ac50','#2e7254':'#519555','#3d7552':'#4d976e','#5c9040':'#7eaa51',
  '#ffde96':'#6098b4','#ffc475':'#56869e','#ffc677':'#51809d','#ffe5ac':'#85afc2','#20435a':'#345b75',
  '#ffdc91':'#71a0b6','#ffbd6a':'#6495ad','#ffc37f':'#c29869','#154780':'#22669d','#445868':'#718291'
 };
 const put=(typ,x,y,z,w,h,d,col,ry=0,rx=0,rz=0,lit=false)=>{
  if(daylight)col=sunlit[col]||col;
  const key=typ+(lit?'*':'');
  if(!containers.has(key))containers.set(key,{geo:geos[typ],lit,items:[]});
  tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(rx,ry,rz,'YXZ');tmp.updateMatrix();
  containers.get(key).items.push({m:mat.multiplyMatrices(parent,tmp.matrix).clone(),col,id})
 };
 const box=(x,y,z,w,h,d,col,ry,rx,rz)=>put('box',x,y,z,w,h,d,col,ry,rx,rz);
 const lit=(x,y,z,w,h,d,col,ry,rx,rz)=>put('box',x,y,z,w,h,d,col,ry,rx,rz,true);
 const post=(x,y,z,w,h,col)=>put('post',x,y,z,w,h,w,col);
 const glow=(x,y,z,size,color)=>lights.push({p:P(x,y,z).applyMatrix4(parent),size,color});
 const slate='#24394c',stone='#bfc7bb',wood='#714330',bronze='#ffbd6a',warm='#ffdc91';
 // A static roof has a double cornice, ceramic tile seams, a crest and upturned ridge tips.
 function roof(x,y,z,w,d,h,style='slope',col=slate){
   const ratio=style==='peak'?.446:style==='cap'?.015:.32;
   box(x,y-.08,z,w,.2,d,'#162e40');
   box(x,y-.22,z,w-.25,.13,d-.25,'#967257');
   if(style!=='peak'){
    for(let side of [-1,1]){
      lit(x,y-.216,z+side*(d*.5-.09),w-.24,.064,.089,'#ffc37f');
      lit(x+side*(w*.5-.09),y-.216,z,.089,.064,d-.24,'#ffc37f');
    }
   }
   put(style,x,y,z,w,h,d,col);
   box(x,y+h+.01,z,2*ratio*w+.42,.19,.21,'#7b8993');
   for(let side of [-1,1]){
     box(x+side*(ratio*w+.19),y+h+.11,z,.64,.17,.246,'#455c6c',0,0,side*.28);
     for(let dir of [-1,1]){
       const dx=w*(.5-ratio),dz=d*.5,len=Math.hypot(dx,dz);
       box(x+side*(.5*w-dx/2),y+h*.51,z+dir*d*.25,.13,.16,Math.hypot(len,h), '#81929a',Math.atan2(side*dx,dir*dz),Math.atan2(h,len));
     }
     for(let j=-Math.floor(w*ratio/.36);j<=Math.floor(w*ratio/.36);j++){
       const slope=Math.atan2(h*.67,d*.335);
       box(x+j*.36,y+h*.34+.035,z+side*d*.2875,.061,.076,Math.hypot(h*.67,d*.335),'#486077',0,side*slope);
       box(x+j*.36,y+h*.835+.035,z+side*d*.06,.061,.076,Math.hypot(h*.33,d*.12),'#486077',0,side*Math.atan2(h*.33,d*.12))
     }
   }
 }
 function courtyard(x,z,w,d){
  patch(x,z,w,d,'#697e7e');patch(x,z,w-.46,d-.46,'#a8aca1');
  for(let i=-w/2+1;i<w/2;i+=1.2)patch(x+i,z,.045,d,'#78867f');
  for(let j=-d/2+1;j<d/2;j+=1.2)patch(x,z+j,w,.045,'#78867f');
 }
 function windows(w,z,n,y,h,litChance=.67){
  for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*w/n,wd=w/n*.61;
    box(x,y,z,wd+.28,h+.25,.165,'#493b37');
    const fn=rnd()<litChance?lit:box;
    fn(x,y,z+Math.sign(z)*.092,wd,h,.066,fn===lit?pick(['#ffde96','#ffc475','#ffc677','#ffe5ac']):'#20435a');
    box(x,y,z+Math.sign(z)*.14,.082,h,.075,'#452f26');
    box(x,y+h*.18,z+Math.sign(z)*.13,wd,.065,.07,wood)
  }
 }
 const occupied=[];
 function house(key,x,z,a,levels,w,d,kind='house'){
   const hall=kind==='hall',shop=kind!=='house',fh=hall?3.35:2.75,top=levels*fh+.3;
   group(key,x,z,a);occupied.push([x,z,w/2+.95,d/2+1.1]);
   courtyard(x,z,w+1.5,d+2);spot(x,z,w*.97,d*.95,'#0c2029ef');
   box(0,.26,0,w+.5,.51,d+.5,'#758890');
   box(0,top/2,0,w,top,d,pick(['#e1e2d4','#feebcf','#ccd7d5','#eceddf','#c4d7e4']));
   const door=hall?3.3:1.54;
   for(let i=0;i<levels;i++){
    const y=.28+(i+.5)*fh;
    for(let side of [-1,1]){
     windows(w,side*d/2,Math.max(3,Math.floor(w/2.35)),y,fh*.53);
     for(let k of [-1,1]){
      box(side*(w*.5-.08),y,k*(d*.5),.21,fh,.22,wood);
      box(side*(w*.5),y,k*d*.245,.13,fh*.6,1.2,'#344757');
      if(rnd()<.63)lit(side*(w*.5+.067),y,k*d*.245,.08,fh*.49,1,bronze);
     }
    }
    if(i>0){
     box(0,y-fh*.5,0,w+.43,.22,d+.46,slate);
     if(shop||rnd()<.6){
      box(0,y-fh*.5,d*.5+.3,w+.55,.18,.98,'#405a6e');
      box(0,y-fh*.5+.65,d*.5+.78,w,.09,.09,wood);
      for(let j=-w*.5;j<=w*.5;j+=.6)box(j,y-fh*.5+.34,d*.5+.78,.07,.64,.07,wood)
     }
    }
   }
   box(0,1.49,d*.5+.18,door+.35,2.57,.2,wood);lit(0,1.47,d*.5+.31,door,2.24,.09,warm);
   box(0,1.49,d*.5+.4,.085,2.32,.11,wood);
   roof(0,top+.16,0,w+1.52,d+1.5,shop?2.55:R(1.5,2.3),shop||rnd()<.5?'slope':'peak',pick(['#31495f','#2a4256','#203d52','#374e62']));
   for(let n=0;n<3;n++)box(0,.09+n*.15,d/2+.82-.22*n,door+1.4,.18,1.7-.41*n,stone);
   if(!shop&&x%3!==0){
    // Timber fretwork and a small awning on the side of the ground floor.
    box(-w/2-.17,2.48,0,.68,.115,d+.3,slate,0,0,.19);
    for(const side of [-1,1])box(-w/2-.41,1.22,side*(d*.5-.14),.11,2.39,.11,wood)
   }
   if(shop){
    const ew=hall?7.8:5.7,y=hall?5.15:3.4;
    roof(0,y+.45,d/2+1,ew+1.8,3.95,1.39,'slope');
    lit(0,y+.14,d/2+2.79,ew+1.4,.095,.11,bronze);
    for(let side of [-1,1])for(let j of [0,1]){
     post(side*(ew/2-j*.66),y*.5,d/2+2.25,.34,y,'#9e4129');
     post(side*(ew/2-j*.66),.24,d/2+2.25,.5,.46,stone)
    }
    const title=hall?'青禾村村民服务中心':key==='meal'?'老年助餐点':'青禾农机合作社';
    sign(title,ew-.5,1.18,0,y-.58,d*.5+2.48);
    for(let v of [-1,1]){
     put('ball',v*ew*.34,y-1.4,d*.5+2.61,.48,.69,.48,'#ff512c',0,0,0,true);
     glow(v*ew*.34,y-1.4,d*.5+2.8,2.25,'#ff7235')
    }
   }else{
    box(0,2.9,d*.5+.56,2.77,.16,1.45,slate,0,.16);
    if(rnd()<.52)box(-w*.23,top+1.62,-.84,.69,1.81,.72,'#889197')
   }
   glow(0,1.48,d*.5+.45,hall?5:2.9,'#ffa94c');if(!daylight)spot(x,z+d*.5+1,w*.47,2.65,'#ffb65297');
   sites.get(key).pos=P(0,top+(shop?2.62:2),0).applyMatrix4(parent)
 }
 function sign(txt,w,h,x,y,z){
   const cv=document.createElement('canvas');cv.width=768;cv.height=128;
   const ctx=cv.getContext('2d');ctx.fillStyle='#12354a';ctx.fillRect(0,0,768,128);
   ctx.strokeStyle='#c39958';ctx.lineWidth=8;ctx.strokeRect(5,5,758,118);ctx.fillStyle='#ffe5a2';
   ctx.font='bold 77px "PingFang SC", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(txt,384,66,720);
   const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
   const label=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));
   label.position.set(x,y,z);label.applyMatrix4(parent);scene.add(label);extras.push(label)
 }
 courtyard(0,2.25,22.5,20.5);
 house('hub',0,-2,0,3,16.4,8.35,'hall');
 house('meal',-22,-1,.025,2,10,7.5,'meal');
 house('coop',44,-17,-.08,1,12.8,7.25,'coop');
 group('plaza',0,10);sites.get('plaza').pos.set(6,3,10);
 box(0,.06,0,22,.11,5.1,'#afbab4');
 for(let i=-9;i<=9;i+=1.2)box(i,.122,0,.035,.012,5.11,'#63737e');
 for(let side of [-1,1]){
   for(let z of [-3.6,1.84])box(side*7,.4,z,5,.75,.7,'#486454');
   for(let j of [-1,0,1])post(side*(7+j*1.14),.32,.8,.28,.65,slate)
 }
 for(let side of [-1,1]){
  post(8+side*1.25,1.44,-1.1,.2,2.87,wood);post(8+side*1.25,1.44,.95,.2,2.87,wood)
 }
 roof(8,3,0,4.8,4.5,1.96,'cap');glow(8,2,0,4,bronze);lit(8,2.56,0,.47,.62,.47,warm);
 group('hub',0,0);post(-4.24,4.47,7,.117,8.95,'#f9e7c7');box(-3,8,7,2.45,1.55,.09,'#e62418',-.05);
 const zoneCounts=Array(8).fill(0);
 function home(zone,x,z,a=0,lev,w=7.55,d=6.25){
  const key='home-'+zone+'-'+zoneCounts[zone]++;
  house(key,x,z,a+R(-.048,.048),lev||pick([1,2,2,2,3]),w*R(.9,1.04),d*R(.96,1.03))
 }
 for(let [j,z] of [-51,-35,-19.35].entries()){
  for(let [i,x] of [-23.6,-7.4,8.3,24].entries()){
   home([[6,0,0,1],[6,0,7,1],[3,2,2,1]][j][i],x+R(-1,1),z+R(-.8,.8),j===1?PI:0,undefined,9.4,7.25)
  }
 }
 for(let z of [-50,-35])home(1,44,z,-.05);
 for(let [x,z] of [[-43,-6],[-42,6],[-22,8.5],[-60,2.5],[-24,22],[-13,23],[-2,24],[10,25],[22,27],[34,24],[46,20],[56,10],[55,-15],[57,-32],[58,-49],[21,-2],[22,9],[40,-1],[40,7],[-22,60],[-11,61],[1,65],[-41,72],[-54,71],[-68,71]]){
  home(x<-20&&z<38?3:z>50?5:z>18?4:x>50?1:7,x,z,x>50?-.24:x>32&&z>0?.25:z>19&&z<40?PI:0,z>54?2:undefined,7.5,5.7)
 }
 // Solar farm and east greenhouses
 group('pv',26,66.5,-.024);sites.get('pv').pos.set(24,2.4,67);
 courtyard(26,66.5,27.5,13.3);
 for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
  const x=i*5.15,z=j*4.15;
  box(x,1.56,z,4.93,.19,3.55,'#a4bdcf',0,.37);
  for(let u=-2;u<=2;u++)for(let a of [-1,1]){
   box(x+u*.967,1.68-a*.313,z+a*.805,.907,.07,1.64,'#154780',0,.37);
   box(x+u*.967,1.72-a*.313,z+a*.805,.022,.032,1.63,'#5573ad',0,.37)
  }
  for(let q of [-1,1])post(x+q*1.6,.79,z,.12,1.58,slate)
 }
 group('shed',-68,-7);sites.get('shed').pos.set(-65,3.19,-8);
 for(let i of [-1,0,1]){
  let x=5.6*i;
  box(x,.61,0,4.83,1.2,12,'#819ca4');
  put('dome',x,1.16,0,4.9,12,4.9,'#a9dfd3',0,-PI/2);
  for(let z=-6;z<=6;z+=1.5)put('dome',x,1.16,z,5,.12,5,'#568482',0,-PI/2);
  box(x,.97,6.1,1.28,1.94,.12,slate)
 }
 group('farm',-47,-32);sites.get('farm').pos.y=.43;
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  let x=5-i*18,z=10-j*11.6;
  box(x,.066,z,13.12,.132,10.4,pick(['#6a9139','#6eab59','#9bad52']));
  for(let u=-6.25;u<=6.25;u+=.72)box(x+u,.193,z,.45,.24,10.12,pick(['#8eb652','#bdd062','#699847']))
 }
 // Stone bridge with a gradual crown, piers, lane markings and illuminated balustrades.
 group('bridge',bx,cz);sites.get('bridge').pos.y=2.7;
 const length=channel(bx)+4;
 for(let i=-24;i<=24;i++){
  const z=i*length/24,h=.08+1.48*cos(i/24*PI/2),pitch=Math.atan(1.48*PI/(2*length)*sin(i/24*PI/2)),span=length/24+.03;
  box(0,h-.44,z,8.2,.92,span+.14,'#98a5a4',0,pitch);
  box(0,h+.04,z,6.2,.09,span+.07,'#445868',0,pitch);
  if(i%6<2&&i%6>-2)lit(0,h+.093,z,.1,.013,span,'#d1bb8a',0,pitch);
  for(let side of [-1,1]){
   box(side*3.69,h+1,z,.2,.17,span+.04,stone,0,pitch);
   lit(side*4.12,h-.3,z,.064,.125,span,warm,0,pitch);
   if(i%2===0)box(side*3.69,h+.44,z,.19,1.1,.2,stone);
   if(i%8===0){post(side*3.69,h+.71,z,.42,1.55,slate);lit(side*3.69,h+1.58,z,.4,.39,.4,warm);glow(side*3.69,h+1.62,z,2.25,bronze)}
  }
  if(i%12===0)box(0,-1.68,z,7.65,h+3.12,.9,'#506377')
 }
 // Waterside walls, moorings and boats.
 group(null,0,0);
 for(let side of [-1,1])for(let x=-92;x<85;x+=1.5){
   if(Math.abs(x-bx)<3.9)continue;
   const f=t=>river(t)+side*(channel(t)+1.18);
   const z=f(x),dz=(f(x+.75)-f(x-.75)),ang=-Math.atan2(dz,1.5);
   box(x,-.79,z,Math.hypot(1.5,dz)+.1,1.72,.36,'#5a7381',ang);
   box(x,.12,z,Math.hypot(1.5,dz)+.09,.16,.44,stone,ang)
 }
 for(let [x,z] of [[-9,river(-9)+3],[57,river(57)-1]]){
   group('water',x,z,.23,-.99);
   box(0,.04,0,4,.6,1.58,'#754737');box(0,.4,0,3.73,.18,1.25,'#cba367');box(-.2,.9,0,1.87,1,1.38,slate);
   lit(-.2,1.01,.71,1.36,.44,.025,warm);glow(-.2,1.01,.81,2.67,bronze)
 }
 group('water',0,0);sites.get('water').pos.set(-8,-.7,river(-8)+3);
 for(let i=0;i<6;i++)box(-9,.12+i*.008,river(-9)-channel(-9)+i*.68,3.38,.28,.64,'#936c45');
 // Warm pools of light along the lanes
 function lamp(x,z,key=null,ang=0){
  group(key,x,z,ang);
  post(0,2.22,0,.115,4.5,slate);post(0,.51,0,.26,1.01,slate);
  box(.42,4.4,0,1,.11,.125,slate);lit(.82,4.31,0,.63,.1,.28,'#fff1bd');
  glow(.82,4.27,0,3.6,'#ffb750');if(!daylight)spot(x,z,5.2,4.2,'#ffb353d6')
 }
 for(let x=-57;x<=55;x+=11.2){
  lamp(x,-15.17+.04*x,x>0&&x<12?'north':null);
  lamp(x, (x<-32?13.5+(x+32)*.264:x<30?16+.033*x:17-(x-30)*.32)-3.54);
  for(let side of [-1,1])if(Math.abs(x-bx)>4&&!(side>0&&x>10&&x<40))lamp(x,river(x)+side*(channel(x)+1.9))
 }
 for(let z=-54;z<=-18;z+=12)lamp(-3.1,z,'north');
 sites.get('north').pos.set(0,4.55,-45);
 const car=(x,z,ang,col)=>{
  group(null,x,z,ang);spot(x,z,2.2,2.2,'#10232de3');
  box(0,.6,0,1.65,.62,3.75,col);box(0,1.12,-.24,1.53,.57,2.18,'#183543');box(0,1.44,-.24,1.56,.12,2.15,col);
  for(const i of [-1,1]){lit(i*.54,.59,1.9,.42,.21,.08,warm);glow(i*.54,.59,1.96,1.52,bronze);lit(i*.54,.59,-1.9,.52,.16,.08,'#fe492e');
   for(const j of [-1,1])put('post',i*.8,.33,j*1.16,.59,.26,.59,'#09131c',0,0,1.57)
  }
 };
 car(-33.35,21,0,'#eae4d7');car(7,15.5,1.53,'#4186ab');car(11,-12.46,-1.58,'#d0deda');car(22,-12,-1.58,'#a83926');car(-20,13.94,1.48,'#cad6c5');
 // Small groups of trees, woodland canopy and mountains
 function tree(x,z,h,conifer=false,key=null){
   const y=land(x,z);
   if(y<-.05)return;
   group(key,x,z,R(-3,3),y-.18);
   const col=pick(['#1a6160','#397f55','#267c62','#3b9658','#2e7254','#689952','#5c9040','#3d7552','#3a8b76']);
   post(0,h*.31,0,h*.088,h*.69,'#5e4430');
   if(conifer){
    put('fir',0,h*.55,0,h*.57,h*.87,h*.57,col);
    put('fir',0,h*.82,0,h*.4,h*.62,h*.4,'#2e7660')
   }else{
    put('ball',0,h*.73,0,h*.7,h*.78,h*.66,col,0,.17,.14);
    for(let s of [-1,1])put('ball',s*h*.176,h*R(.53,.69),s*h*.143,h*.52,h*.53,h*.48,s===1?col:pick(['#72a048','#87a94c','#358762','#417f4e']),.23)
   }
   if(Math.abs(x)<95&&Math.abs(z)<90)spot(x,z,h*.72,h*.64,'#061d23ee')
 }
 for(let x=-70;x<74;x+=R(2,3.9)){
  if(Math.abs(x-bx)>5.8)for(let side of [-1,1]){
    let z=river(x)+side*(channel(x)+4.42+R(0,1.26));
    if(x>8&&x<42&&side>0||occupied.some(([u,v,w,d])=>Math.abs(u-x)<w&&Math.abs(v-z)<d))continue;
    tree(x,z,R(1.7,4.7))
  }
 }
 for(let x of [-10.33,10.33])for(let z=-7;z<13;z+=4.2)tree(x,z,3.47);
 for(let x of [-27,-18.2,-12,5.36,12.5,19.26,29.1,35.4,50.5,63.8])for(let z=-54;z<11;z+=R(2.4,4.9)){
   if([-44,-27,-11,1].some(v=>Math.abs(v-z)<2.2)||occupied.some(([u,v,w,d])=>Math.abs(u-x)<w&&Math.abs(v-z)<d))continue;
   tree(x,z,R(2.6,5.7),rnd()<.3)
 }
 const noise=random(65), lawn=c.getImageData(1200,1300,1700,1600).data;
 for(let i=0;i<700;i++){
   let x=noise()*143-71,z=noise()*119-50;
   if(occupied.some(([a,b,w,d])=>Math.abs(x-a)<w&&Math.abs(z-b)<d))continue;
   if(Math.abs(x)<11.5&&Math.abs(z)<15||x<-34&&z<-14||x<-56&&z<1||z>57&&x>9&&x<43)continue;
   const offset=((Math.round((200+z)*s)-1300)*1700+Math.round((200+x)*s)-1200)*4,pixel=lawn.subarray(offset,offset+3);
   if((daylight?(pixel[1]<99||pixel[1]<pixel[0]*1.25||pixel[1]<pixel[2]*1.18):
    (pixel[1]<75||pixel[1]<pixel[0]*1.38||pixel[1]<pixel[2]*1.12))||Math.abs(z-river(x))<channel(x)+4.6)continue;
   if(noise()<.39)tree(x,z,R(2.2,5.8),noise()<.25);
   else{
    group(null,x,z,0);spot(x,z,1.9,1.43,'#132d34dd');
    for(let k=0;k<4;k++)put('ball',R(-.79,.78),R(.35,.67),R(-.54,.53),1.37,1.22,1.23,pick(['#528b45','#568d4b','#316d59','#b98756','#569a61']))
   }
 }
 for(let x=43;x<69;x+=2.73)for(let z=52;z<70;z+=4.8){
   const X=x+R(-.51,.69),Z=z+R(-1.4,1.4);
   if(Z>river(X)+channel(X)+4.6&&Z<73-(X-43)*.52)tree(X,Z,R(2.1,4))
 }
 for(let i=0;i<2450;i++){
  let a=rnd()*6.283,r=R(67,166),x=r*sin(a),z=r*cos(a);
  if(x>-80&&x<80&&z>-64&&z<82||z>45&&x<0&&x>-108&&z<81||Math.abs(x)<6&&z<0)continue;
  tree(x,z,R(4,12),rnd()<.71,x>2&&x<47&&z<-59?'forest':null)
 }
 // Two small roofs at the entrance of the solar farm.
 group('pv',43,70);
 box(0,1.54,0,4.67,3.05,3.6,'#637f82');
 roof(0,3.19,0,5.4,4,1.1,'slope');
 box(0,1.2,1.8,1.28,2.38,.16,slate);
 lit(1.5,1.65,1.81,.72,1.11,.14,bronze);
 group('forest',31,-73);sites.get('forest').pos.set(32,7.1,-73);
 for(let i=0;i<55;i++)tree(R(18,42),R(-82,-64),R(4,9),true,'forest');
 // Terrain geometry follows both riverbanks; the water plane is below the road deck.
 const pixels=c.getImageData(0,0,4096,4096),data=pixels.data;
 for(let j=0;j<data.length;j+=4){const t=(rnd()-.5)*16;data[j]+=t;data[j+1]+=t;data[j+2]+=t}
 c.putImageData(pixels,0,0);
 const texture=new T.CanvasTexture(ground);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
 const terrainGeo=new T.PlaneGeometry(400,400,330,350).rotateX(-PI/2);
 const v=terrainGeo.attributes.position;
 for(let i=0;i<v.count;i++)v.setY(i,land(v.getX(i),v.getZ(i)));
 terrainGeo.computeVertexNormals();
 const terrain=new T.Mesh(terrainGeo,new T.MeshLambertMaterial({map:texture}));
 terrain.receiveShadow=true;scene.add(terrain);extras.push(terrain);
 // Batch repeated geometry. Store an inverse index so ray selection and highlights
 // still refer to one specific building even with thousands of visible instances.
 const extent=new T.Box3();
 for(const {geo,items,lit} of containers.values()){
  geo.computeBoundingBox();
  const mesh=new T.InstancedMesh(geo,lit?emit:solid,items.length);
  mesh.castShadow=!lit;mesh.receiveShadow=!lit;
  let color=new T.Color();
  items.forEach(({m,col,id},i)=>{
   mesh.setMatrixAt(i,m);mesh.setColorAt(i,color.set(col));
   if(id){
    const obj=sites.get(id);
    obj.bounds.union(extent.copy(geo.boundingBox).applyMatrix4(m));
    obj.pieces.push({mesh,i,col})
   }
  });
  mesh.computeBoundingSphere();scene.add(mesh);drawables.push(mesh)
 }
 // Point sprites only add light bloom. Structure and hit testing use solid meshes.
 const gg=new T.BufferGeometry(),v3=[],rgba=[];
 for(let a of lights){
  v3.push(...a.p.toArray());rgba.push(...new T.Color(a.color).toArray(),a.size)
 }
 gg.setAttribute('position',new T.Float32BufferAttribute(v3,3));gg.setAttribute('bulb',new T.Float32BufferAttribute(rgba,4));
 const sparks=new T.Points(gg,new T.ShaderMaterial({
  uniforms:{scale:{value:1000}},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:`attribute vec4 bulb; varying vec3 tint; uniform float scale;
   void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
   gl_PointSize=clamp(bulb.w*scale/-mv.z,2.,180.);tint=bulb.rgb;}`,
  fragmentShader:`varying vec3 tint; void main(){float d=length(gl_PointCoord-.5)*2.;
   gl_FragColor=vec4(tint,.97*pow(max(1.-d,0.),3.0));}`
 }));
 sparks.visible=!daylight;sparks.frustumCulled=false;scene.add(sparks);extras.push(sparks);
 // Dynamic planar reflections. Only update the mirrored view when the camera moves.
 const target=new T.WebGLRenderTarget(640,480,{depthBuffer:true});
 const mirror=new T.PerspectiveCamera(),project=new T.Matrix4();
 const water=new T.Mesh(new T.PlaneGeometry(400,400).rotateX(-PI/2),new T.ShaderMaterial({
  uniforms:{day:{value:daylight},clock:{value:0},viewMap:{value:target.texture},mirrorMatrix:{value:project}},
  vertexShader:`varying vec3 pos; varying vec4 uvRef;uniform mat4 mirrorMatrix;
    void main(){vec4 p=modelMatrix*vec4(position,1.);pos=p.xyz;uvRef=mirrorMatrix*p;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader:`varying vec3 pos;varying vec4 uvRef;uniform sampler2D viewMap; uniform float clock; uniform bool day;
   float hash(vec2 p){return fract(sin(dot(p,vec2(23.28,72.053)))*32617.315);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
   void main(){
    vec2 p=pos.xz;float t=clock*.43;
    float n=noise(p*vec2(.84,3.4)+vec2(-t,t)*.68)*.7+noise(p*vec2(1.5,7.2)-t*.97)*.3;
    vec2 uv=uvRef.xy/uvRef.w*.5+.5;uv+=vec2(.011,.024)*(n-.5);
    vec3 reflected=texture2D(viewMap,uv).rgb;
    float f=1.-max(dot(normalize(cameraPosition-pos),vec3(0,1,0)),.0);
    vec3 base=mix(vec3(.002,.072,.108),vec3(.008,.295,.331),noise(p*.12)*.65+.32*n);
    if(day)base=mix(vec3(.009,.285,.432),vec3(.055,.695,.681),noise(p*.12)*.6+.39*n);
    gl_FragColor=vec4(mix(base,reflected,(day?.155:.24)+.4*f)+vec3(.48,.88,1.)*smoothstep(.81,.99,n)*.65,1.);
    #include <colorspace_fragment>
   }`
 }));
 water.position.y=-1.01;scene.add(water);extras.push(water);
 const plane=new T.Plane(new T.Vector3(0,1,0),1.01);
 function reflect(camera,focus){
  mirror.copy(camera);mirror.position.y=2*water.position.y-camera.position.y;
  mirror.up.set(0,-1,0);mirror.lookAt(focus.x,2*water.position.y-focus.y,focus.z);
  mirror.updateMatrixWorld();project.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
  water.visible=false;renderer.setRenderTarget(target);renderer.clippingPlanes=[plane];renderer.render(scene,mirror);
  renderer.clippingPlanes=[];renderer.setRenderTarget(null);water.visible=true;
 }
 let selected=null;
 const brush=new T.Color(),tone=new T.Color('#13f9de');
 function highlight(key){
  if(key===selected)return;
  for(let k of [selected,key]){
   if(!k)continue;
   for(const {mesh,i,col} of sites.get(k).pieces){
    mesh.setColorAt(i,brush.set(col).lerp(tone,k===key?.51:0));mesh.instanceColor.needsUpdate=true
   }
  }
  selected=key
 }
 const probe=new T.Mesh(geos.box,solid);probe.matrixAutoUpdate=false;
 const hitPoint=new T.Vector3(),hitList=[];
 function hit(ray){
  let closest=Infinity,key=null;
  for(const obj of sites.values()){
   if(!ray.ray.intersectBox(obj.bounds,hitPoint)||hitPoint.distanceTo(ray.ray.origin)>closest)continue;
   for(const {mesh,i} of obj.pieces){
     mesh.getMatrixAt(i,probe.matrixWorld);probe.geometry=mesh.geometry;
     hitList.length=0;probe.raycast(ray,hitList);
     for(const h of hitList)if(h.distance<closest){key=obj.key;closest=h.distance}
   }
  }
  return key
 }
 return {sites,reflect,highlight,hit,
  frame(t){water.material.uniforms.clock.value=t},
  resize(w,h,s){target.setSize(Math.round(w*s),Math.round(h*s));sparks.material.uniforms.scale.value=h*renderer.getPixelRatio()*1.4},
  dispose(){target.dispose();for(let d of drawables)d.dispose();for(let g of Object.values(geos))g.dispose();
   solid.dispose();emit.dispose();for(const d of extras){d.geometry.dispose();d.material.map?.dispose();d.material.dispose()}
   ground.width=ground.height=1
  }
 }
}
