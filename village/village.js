import * as T from './three.module.min.js';
import {createModel} from './model.js';

const clamp=T.MathUtils.clamp, tau=Math.PI*2, V=(...args)=>new T.Vector3(...args);
export function mountVillage({host,info,open,fallback,saved,wide,daylight}){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const root=host.closest('.desk'),center=root.querySelector('.center');
 const canvas=document.createElement('canvas');
 canvas.tabIndex=0;canvas.setAttribute('aria-label','三维村庄。拖动旋转，方向键调节视角，加减键缩放，Home 复位。');
 const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
 if(!context)throw Error('WebGL2 unavailable');
 const renderer=new T.WebGLRenderer({canvas,context,antialias:true});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.8,780);
 scene.background=new T.Color(daylight?'#cbe9fc':'#365f78');scene.fog=new T.Fog(daylight?'#bde6f5':'#325a75',200,380);
 scene.add(daylight?new T.HemisphereLight(0xe1f4ff,0xffe8cd,2.05):new T.HemisphereLight(0xb0d4ff,0x7487ab,1.29));
 const sun=new T.DirectionalLight(daylight?0xfff4d7:0xffeed9,daylight?2.66:1.92);
 sun.position.set(-71,100,39);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-100,right:100,bottom:-100,top:100,near:3,far:295});
 sun.shadow.bias=-.00018;sun.shadow.normalBias=.056;
 scene.add(sun,sun.target);
 const edge=new T.DirectionalLight(daylight?0xd7efff:0x46caff,daylight?.89:1.08);edge.position.set(44,38,-74);scene.add(edge);
 const model=createModel(scene,renderer,daylight);
 const markers=host.querySelector('#markers'),tip=document.createElement('div');
 tip.className='mapTip';tip.hidden=true;
 host.prepend(canvas);host.append(tip);host.classList.add('is3d');
 root.classList.add('spatial');root.classList.toggle('expanded',wide);
 const north=root.querySelector('.bearing'),zoomBar=root.querySelector('.zoom');
 const flat=new T.Plane(V(0,1,0),0),ray=new T.Raycaster();
 const controls=new AbortController(),on=(el,t,f,o={})=>el.addEventListener(t,f,{signal:controls.signal,...o});
 const focus=V(-1,0,2),defaultView={yaw:-.305,pitch:.68,scale:1,x:-1,z:2};
 let state={...defaultView,...saved},w=0,h=0,homeDist=230,dirty=true,repaint=true,disposed=false;
 let tick=0,frame=0,hidden=!!saved?.hidden,inside='',pins=[],prevRender=0,moveTo;
 const draw=()=>{if(!tick&&!disposed)tick=requestAnimationFrame(animate)};
 function project(p){
  const v=p.clone().project(camera);return {x:(v.x+1)*w/2,y:(1-v.y)*h/2,depth:v.z}
 }
 let usable=0,zoomBox={};
 function layout(){
  const avoid=[];
  const left=(w-usable)*.5,right=w-left,top=w<680?52:76,bottom=wide?h-44:h-(w<680?54:127);
  const offsets=w<580?[0,47,-47,78,-78]:[0,60,-60,101,-101];
  const spots=pins.map(({place})=>model.sites.get(place)?.pos).filter(Boolean).map(project);
  for(const pin of pins){
   const {el,place,width,height}=pin;
   const point=model.sites.get(place)?.pos;
   if(!point){el.hidden=true;continue}
   const {x,y,depth}=project(point);
   let chosen=null;
   const span=el.firstElementChild,stem=el.querySelector('i');
   if(!hidden&&depth>0&&depth<1&&x>left&&x<right&&y>top&&y<bottom+6){
    search:for(let dy of [0,34,68,100]){
     for(let dx of offsets){
      const cx=clamp(x+dx,left+width/2+2,right-width/2-2);
      const l=cx-width/2,r=cx+width/2,t=y-height-dy,b=t+pin.tagH;
      if(Math.abs(cx-x)>135||t<top||r>zoomBox.x-6&&t<zoomBox.bottom&&b>zoomBox.y||l<left+100&&t<top+39||
       avoid.some(q=>l<q.r+6&&r>q.l-6&&t<q.b+6&&b>q.t-6)||
       spots.some(q=>q.x>l-6&&q.x<r+6&&q.y>t-6&&q.y<b+6))continue;
      chosen={l,r,t,b,dx:cx-x,dy};break search
     }
    }
   }
   el.hidden=!chosen;if(!chosen)continue;
   el.style.left=x.toFixed(2)+'px';el.style.top=y.toFixed(2)+'px';
   span.style.translate=chosen.dx+'px '+(-chosen.dy)+'px';
   const stemH=height-pin.tagH-pin.dot;
   stem.style.transform='matrix(1,0,'+(-chosen.dx/stemH)+','+(1+chosen.dy/stemH)+',0,0)';
   avoid.push(chosen)
  }
  north.style.setProperty('--angle',state.yaw+'rad')
 }
 function layers(){
  pins=[...markers.querySelectorAll('.pin')].map(el=>{
   el.hidden=false;
   return {el,width:el.offsetWidth,height:el.offsetHeight,tagH:el.firstElementChild.offsetHeight,dot:el.lastElementChild.offsetHeight,place:el.dataset.place}
  });
  root.querySelector('[data-op="labels"]').classList.toggle('off',hidden);
  root.querySelector('[data-op="labels"]').setAttribute('aria-pressed',String(!hidden));
  layout()
 }
 function setCamera(){
  state.pitch=clamp(state.pitch,.255,1.525);state.scale=clamp(state.scale,.74,homeDist/24);
  state.x=clamp(state.x,-83,83);state.z=clamp(state.z,-80,81);
  const r=homeDist/state.scale;state.pitch=Math.max(state.pitch,Math.asin(14.6/r));const d=r*Math.cos(state.pitch);
  focus.set(state.x,0,state.z);
  camera.position.set(focus.x+Math.sin(state.yaw)*d,r*Math.sin(state.pitch),focus.z+Math.cos(state.yaw)*d);
  camera.lookAt(focus);camera.updateMatrixWorld();
  scene.fog.near=r+18;scene.fog.far=r+170;
  dirty=true;draw()
 }
 function resize(){
  if(disposed)return;
  const rect=host.getBoundingClientRect();w=host.clientWidth;h=host.clientHeight;
  if(!w||!h)return;
  usable=Math.min(w,center.clientWidth);
  const zb=zoomBar.getBoundingClientRect();
  zoomBox={x:zb.x-rect.x,y:zb.y-rect.y,bottom:zb.bottom-rect.y};
  const units=Math.tan(camera.fov*Math.PI/360)*2;
  homeDist=Math.max((wide?149:131)/units, (wide?190:158)*h/usable/units);
  camera.aspect=w/h;camera.setViewOffset(w,h,0,(wide?-.01:w<600?.021:.031)*h,w,h);
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65,1950/Math.max(w,h)));
  renderer.setSize(w,h,false);model.resize(w,h,Math.min(.75,980/w));setCamera();layers()
 }
 function animate(now){
  tick=0;if(disposed||document.hidden||!host.isConnected)return;
  if(moveTo){
    let t=clamp((now-moveTo.start)/moveTo.duration,0,1);
    const a=t*t*(3-2*t);
    for(const [k,v] of Object.entries(moveTo.next))state[k]=moveTo.from[k]+(v-moveTo.from[k])*a;
    if(t===1)moveTo=null;
    setCamera()
  }
  if(dirty||repaint||(!reduced&&now-prevRender>100)){
   if(dirty){layout();model.reflect(camera,focus)}
   model.frame(now/1000);renderer.render(scene,camera);dirty=repaint=false;prevRender=now;
   if(!frame++)host.dataset.ready='3d'
  }
  if(!reduced||moveTo)draw()
 }
 function fly(next,duration=420){
  clear();
  if(reduced){Object.assign(state,next);setCamera();moveTo=null;return}
  moveTo={from:{...state},next,start:performance.now(),duration};draw()
 }
 function toRay(x,y){
  const rect=host.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((x-rect.left)*2/w-1,1-(y-rect.top)*2/h),camera);
  return ray
 }
 const ground=(x,y)=>toRay(x,y).ray.intersectPlane(flat,V());
 function clear(){
  if(inside){inside='';model.highlight(null);tip.hidden=true;canvas.style.cursor='';repaint=true;draw()}
 }
 function hover(e){
  const key=model.hit(toRay(e.clientX,e.clientY));
  if(!key){clear();return}
  if(inside!==key){
    const row=info(key);if(!row)return clear();
    canvas.style.cursor='pointer';model.highlight(key);inside=key;repaint=true;
    tip.hidden=false;tip.textContent='';
    const strong=document.createElement('b'),small=document.createElement('span');
    strong.textContent=row.title;small.textContent=row.hint;
    tip.append(strong,small);draw()
  }
  const rect=host.getBoundingClientRect(),x=e.clientX-rect.x,y=e.clientY-rect.y,margin=(w-usable)*.5;
  tip.style.left=clamp(x+17,margin,w-margin-tip.offsetWidth)+'px';
  tip.style.top=clamp(y-20-tip.offsetHeight,54,h-tip.offsetHeight-15)+'px'
 }
 function magnify(factor,x,y){
   moveTo=null;clear();
   const anchor=ground(x,y),old=state.scale;
   state.scale=clamp(old*factor,.74,homeDist/24);
   if(anchor){
    const t=1-old/state.scale;
    state.x+=(anchor.x-state.x)*t;state.z+=(anchor.z-state.z)*t
   }
   setCamera()
 }
 function pan(x,y,px,py){
  const a=ground(px,py),b=ground(x,y);
  if(a&&b){state.x+=a.x-b.x;state.z+=a.z-b.z;setCamera()}
 }
 const pointers=new Map();let moved=false,drag='rotate',down;
 function pair(){
  const [a,b]=[...pointers.values()];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
 }
 on(host,'contextmenu',e=>e.preventDefault());
 on(host,'pointerdown',e=>{
  const pin=e.target.closest('.pin');if(pin&&e.pointerType!=='touch')return;
  moveTo=null;clear();(pin||canvas).setPointerCapture(e.pointerId);
  if(!pointers.size){
   down={x:e.clientX,y:e.clientY};drag=e.button||e.shiftKey?'pan':'rotate';moved=false
  }else moved=true;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.classList.add('pressed')
 });
 on(host,'pointermove',e=>{
  const prev=pointers.get(e.pointerId);
  if(!prev){if(!pointers.size&&e.target===canvas&&e.pointerType==='mouse'&&!moveTo)hover(e);return}
  const x=e.clientX,y=e.clientY;
  if(!moved&&Math.hypot(x-down.x,y-down.y)<4)return;
  moved=true;
  const first=pointers.size===2&&pair();
  pointers.set(e.pointerId,{x,y});
  if(first){const next=pair();pan(next.x,next.y,first.x,first.y);magnify(next.d/first.d,next.x,next.y)}
  else if(pointers.size===1){
   if(drag==='pan')pan(x,y,prev.x,prev.y);
   else{state.yaw-=(x-prev.x)*tau/Math.max(750,usable*1.32);state.pitch+=(y-prev.y)*2.36/h;setCamera()}
  }
 });
 const release=e=>{
  if(!pointers.has(e.pointerId))return;
  pointers.delete(e.pointerId);if(pointers.size)return;
  canvas.classList.remove('pressed');
  if(!moved&&e.target===canvas&&e.type==='pointerup'&&drag==='rotate'&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<5){
    const key=model.hit(toRay(e.clientX,e.clientY));if(key){clear();open(key)}
  }
 };
 for(const type of ['pointerup','pointercancel','lostpointercapture'])on(host,type,release);
 on(host,'click',e=>{
   if(e.pointerType==='touch'&&moved&&e.target.closest('.pin')){e.preventDefault();e.stopPropagation()}
 },{capture:true});
 on(canvas,'pointerleave',clear);
 on(host,'wheel',e=>{
  e.preventDefault();
  const delta=clamp(e.deltaY*(e.deltaMode===1?20:1)*(e.ctrlKey?4:1),-200,200);
  magnify(Math.exp(-delta*.00235),e.clientX,e.clientY)
 },{passive:false});
 function control(cmd){
  const a=state.yaw;
  if(cmd==='0')fly({...defaultView,yaw:defaultView.yaw+tau*Math.round((a-defaultView.yaw)/tau)},540);
  else if(cmd==='north')fly({yaw:tau*Math.round(a/tau)});
  else if(cmd==='top')fly({pitch:state.pitch>1.39?.655:1.52});
  else if(cmd==='labels'){hidden=!hidden;layers();clear()}
  else if(cmd==='wide'){wide=!wide;root.classList.toggle('expanded',wide);resize();clear()}
  else if(cmd==='1'||cmd==='-1')fly({scale:clamp(state.scale*Math.pow(1.39,Number(cmd)),.74,homeDist/24)},214)
 }
 on(canvas,'keydown',e=>{
  const cmd={Home:'0','+':'1','=':'1','-':'-1'}[e.key];
  if(cmd)control(cmd);
  else if(e.key==='ArrowRight'||e.key==='ArrowLeft')fly({yaw:state.yaw+(e.key==='ArrowRight'?-.22:.22)},170);
  else if(e.key==='ArrowDown'||e.key==='ArrowUp')fly({pitch:state.pitch+(e.key==='ArrowDown'?-.16:.16)},170);
  else return;
  e.preventDefault()
 });
 on(document,'visibilitychange',()=>{if(!document.hidden){dirty=true;draw()}});
 on(canvas,'webglcontextlost',e=>{e.preventDefault();if(!disposed)fallback()});
 const observer=new ResizeObserver(resize);observer.observe(host);
 resize();renderer.shadowMap.needsUpdate=true;
 function locate(key){
   const pos=model.sites.get(key)?.pos;if(!pos)return;
   const yaw=defaultView.yaw+tau*Math.round((state.yaw-defaultView.yaw)/tau);
   const range=({hub:53,pv:69,bridge:72,farm:86,forest:79,water:52,shed:60})[key]||41;
   fly({x:pos.x,z:pos.z-3,scale:homeDist/(range*Math.max(1,h/usable*.94)),pitch:.515,yaw},710)
 }
 return {layers,control,locate,save:()=>({...state,hidden,wide}),dispose(){
   disposed=true;observer.disconnect();controls.abort();cancelAnimationFrame(tick);
   model.dispose();sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();tip.remove()
 }}
}
