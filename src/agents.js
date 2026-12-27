// Original pixel-art mascots; names identify the fictional model-themed screens.
// Pixel canvas avoids antialiasing and stays lightweight on static hosting.
export const agents = [
 {id:'claude',name:'CLAUDE',color:'#b7a2ff',status:'READING',motif:'book',skin:'#e4cbff',shade:'#7760b8',hair:'#382b60',dark:'#1f173c'},
 {id:'chatgpt',name:'CHATGPT',color:'#46f7bc',status:'ONLINE',motif:'robot',skin:'#a0ffe2',shade:'#2caa87',hair:'#154d46',dark:'#123d35'},
 {id:'deepseek',name:'DEEPSEEK',color:'#4ec7ff',status:'SCANNING',motif:'seeker',skin:'#b5e7ff',shade:'#397fc7',hair:'#163e81',dark:'#142a57'},
 {id:'qwen',name:'QWEN',color:'#c3a4ff',status:'SYNCING',motif:'scroll',skin:'#e8d7ff',shade:'#a477ce',hair:'#513a81',dark:'#261a45'},
 {id:'gemini',name:'GEMINI',color:'#f4aafa',status:'BURST',motif:'spark',skin:'#fdf1ff',shade:'#8f96f1',hair:'#5649a9',dark:'#272354'},
 {id:'grok',name:'GROK',color:'#ffb66e',status:'READY',motif:'visor',skin:'#f7f5ee',shade:'#777b89',hair:'#30313a',dark:'#20212a'}
];
export const agentScreen = a => `<div class="agent-monitor agent-${a.id}" style="--agent:${a.color}"><div class="monitor-head"><span>${a.name}</span><span class="monitor-led"></span></div><div class="monitor-display"><canvas width="32" height="32" data-agent="${a.id}" aria-hidden="true"></canvas><div class="monitor-data" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div><div class="monitor-foot"><span>${a.status}</span><span>▰▰▰</span></div></div>`;
export function drawAgent(canvas, agent) {
 const a=agent||agents[0],ctx=canvas.getContext('2d'); if(!ctx)return;
 const px=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 ctx.clearRect(0,0,32,32);
 // Ambient stars, ground pixel shadow.
 px(5,5,1,1,a.color);px(26,8,1,1,a.color);px(27,21,1,1,a.shade);px(3,20,1,1,a.shade);
 px(9,29,14,1,a.dark);px(7,30,18,1,a.dark);
 // Head and body with stepped outlines.
 px(10,3,12,2,a.dark);px(7,5,18,3,a.dark);px(5,8,22,11,a.dark);
 px(7,19,18,3,a.dark);px(10,22,12,3,a.dark);
 px(9,24,14,4,a.dark);px(8,27,6,2,a.dark);px(18,27,6,2,a.dark);
 px(10,5,12,2,a.hair);px(8,7,16,3,a.hair);
 px(7,10,18,9,a.skin);px(9,19,14,2,a.skin);
 px(8,10,3,8,a.shade);px(22,11,3,7,a.shade);
 px(10,23,12,4,a.shade);px(10,24,12,2,a.color);px(10,27,4,1,a.hair);px(18,27,4,1,a.hair);
 px(12,14,2,3,a.dark);px(19,14,2,3,a.dark);px(12,14,1,1,'#fff');px(19,14,1,1,'#fff');
 px(15,19,3,1,a.dark);px(11,18,2,1,'#f1a7b4');px(21,18,2,1,'#f1a7b4');
 if(a.motif==='book'){
   px(10,6,13,3,a.hair);px(21,8,3,5,a.hair);px(8,8,5,3,a.hair);
   px(10,13,6,1,'#493867');px(10,17,6,1,'#493867');px(10,14,1,3,'#493867');px(15,14,1,3,'#493867');px(17,13,6,1,'#493867');px(17,17,6,1,'#493867');px(17,14,1,3,'#493867');px(22,14,1,3,'#493867');px(16,14,1,1,'#493867');
   px(10,23,13,5,'#74559b');px(11,23,5,4,'#fff0ce');px(17,23,5,4,'#e6cfa3');px(13,24,2,1,'#ad91c2');px(19,24,2,1,'#ad91c2');px(15,23,2,5,'#4d3b72');
 } else if(a.motif==='robot'){
   px(15,1,2,5,a.color);px(14,0,4,2,'#e4fff5');px(4,11,3,6,a.shade);px(25,11,3,6,a.shade);
   px(10,11,12,8,a.dark);px(11,12,10,6,'#174940');px(12,13,2,3,'#7affd0');px(19,13,2,3,'#7affd0');px(15,17,3,1,'#7affd0');px(14,23,4,3,'#f1ffee');
 } else if(a.motif==='seeker'){
   px(7,7,8,3,a.hair);px(9,5,12,3,a.color);px(22,7,3,4,a.hair);px(6,9,1,8,a.color);px(25,9,1,8,a.color);
   px(16,12,9,6,'#133d73');px(18,13,5,3,'#00e5ff');px(20,12,1,5,'#b5e7ff');px(15,15,1,1,a.color);
   px(20,21,6,6,a.color);px(24,22,2,2,'#e9fcff');px(23,25,3,2,a.hair);
 } else if(a.motif==='scroll'){
   px(9,4,14,3,a.hair);px(7,7,5,6,a.hair);px(21,7,5,7,a.hair);px(12,3,7,2,a.shade);px(21,4,2,4,'#f4ce81');px(22,2,1,3,'#f4ce81');
   px(11,23,10,4,'#e8d9b7');px(9,22,3,6,'#efd28d');px(20,22,3,6,'#efd28d');px(13,24,5,1,'#9676bc');px(13,26,5,1,'#9676bc');px(14,21,2,2,'#ffd78c');
 } else if(a.motif==='spark'){
   px(7,8,5,5,'#63c9ff');px(10,5,6,4,'#ac8aff');px(16,4,6,4,'#f89dc9');px(21,7,5,5,'#ffd17f');
   px(15,23,2,5,'#fff');px(13,25,6,1,'#fff');px(24,3,1,5,'#fff7bb');px(22,5,5,1,'#fff7bb');px(4,15,1,4,'#a5ecff');px(3,16,3,1,'#a5ecff');
 } else if(a.motif==='visor'){
   px(8,6,16,4,'#22232c');px(5,10,22,3,'#161721');px(10,12,13,3,'#1d2029');px(12,13,4,1,'#ffaf68');px(18,13,4,1,'#ffaf68');px(18,18,4,1,'#22232c');px(18,17,2,1,'#22232c');px(11,24,10,2,'#282b35');px(16,23,2,5,'#ffaf68');
 }
}
export function paintAgents(root=document) { root.querySelectorAll('canvas[data-agent]').forEach(c=>drawAgent(c,agents.find(a=>a.id===c.dataset.agent))); }
export const heroScene = (started=false) => `<div class="agent-scene"><div class="scene-grid" aria-hidden="true"></div><div class="scene-wiring" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="token-stream" aria-hidden="true"><span>0110 1011</span><span>0x A7</span><span>0101 0010</span><span>CTX_01</span></div><div class="monitor-bank left-bank">${agents.slice(0,3).map(agentScreen).join('')}</div><div class="hero-center"><div class="system-label"><span class="status-dot"></span> DAILY PROMPT TERMINAL</div><div class="hero-logo" aria-label="One Shot Prompt"><span data-text="ONE SHOT">ONE SHOT</span><span data-text="PROMPT">PROMPT</span></div><p>One prompt. One shot. Infinite creativity.</p>${started?'':'<button class="button primary hero-cta" data-start aria-expanded="false">START PROMPT <span aria-hidden="true">▸▸</span></button>'}<div class="hero-hint">NEW CHALLENGE EVERY DAY <span class="blink">_</span></div></div><div class="monitor-bank right-bank">${agents.slice(3).map(agentScreen).join('')}</div><div class="scene-floor" aria-hidden="true"></div></div>`;

// A living pixel-art operations room. All animation is local canvas work; no images,
// network requests, or animation libraries are required.
export const agentRoom = (mode, content) => `<div class="agent-room" data-room-mode="${mode}"><canvas class="room-canvas" data-room-canvas aria-hidden="true"></canvas><div class="room-vignette" aria-hidden="true"></div><div class="room-content">${content}</div><div class="room-status" aria-hidden="true"><i></i>${mode==='idle'?'SYSTEM ONLINE':mode==='compose'?'CONTEXT ACTIVE':mode==='loading'?'INFERENCE IN PROGRESS':'RUN COMPLETE'}</div></div>`;

let stopRoom = ()=>{};
export function animateRoom(root=document){
 stopRoom();
 const canvas=root.querySelector('[data-room-canvas]');
 if(!canvas)return;
 const room=canvas.parentElement, ctx=canvas.getContext('2d');
 if(!ctx)return;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const mode=room.dataset.roomMode, busy=mode==='compose'||mode==='loading';
 const sprites=agents.map(a=>{const c=document.createElement('canvas');c.width=c.height=32;drawAgent(c,a);return c});
 let frame=0,last=-1,stopped=false;
 const px=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
 const label=(str,x,y,color,size=7,align='left')=>{ctx.fillStyle=color;ctx.font=size+'px VT323, monospace';ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(str,Math.round(x),Math.round(y))};
 const line=(x1,y1,x2,y2,color)=>{ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.round(x1)+.5,Math.round(y1)+.5);ctx.lineTo(Math.round(x2)+.5,Math.round(y2)+.5);ctx.stroke()};
 function station(a,i,x,y,t,small){
  const w=small?59:112,h=small?47:69;
  const beat=Math.floor(t*(busy?8:2.5)+i*1.7),phase=beat%6;
  const sprite=small?24:40, sx=x+(small?0:5), sy=y+(small?12:12)-(phase===1?1:0);
  const mx=x+(small?26:52),my=y+(small?8:9),mw=small?31:55,mh=small?25:36;
  // Raised platform, metal desk and wiring.
  px(x-2,y+h-7,w+4,8,'#07140c');px(x,y+h-8,w,2,'#1b4a2b');
  px(x+5,y+h-5,w-10,2,'#0e291a');
  px(x+2,y+h-19,w-4,4,'#2a4933');px(x+2,y+h-19,w-4,1,'#457751');
  px(x+8,y+h-15,3,10,'#142c1d');px(x+w-10,y+h-15,3,10,'#142c1d');
  // Workstation with a visibly illuminated CRT screen.
  px(mx-2,my-2,mw+4,mh+4,'#182e24');px(mx-1,my-1,mw+2,mh+2,'#30563e');
  px(mx,my,mw,mh,'#07140f');px(mx+1,my+1,mw-2,mh-2,'#0a2119');
  px(mx+mw/2-2,my+mh+2,5,4,'#3c5e48');px(mx+mw/2-7,my+mh+6,15,2,'#284b35');
  const col=a.color;
  px(mx+2,my+2,mw-4,1,col);px(mx+mw-4,my+mh-3,2,2,col);
  if(i===0||i===3){ // Claude's books; Qwen's annotated scroll.
   const page=phase===2||phase===3;
   px(mx+4,my+6,mw-8,mh-12,i===0?'#22203a':'#352b31');
   px(mx+6,my+7,(mw-14)/2,mh-15,i===0?'#9388bd':'#c8b38c');
   px(mx+mw/2+1,my+7,(mw-14)/2,mh-15,i===0?'#c7b4df':'#e0d4a5');
   for(let j=0;j<3;j++){px(mx+8,my+10+j*4,Math.max(2,(mw-20)/2),1,'#514761');px(mx+mw/2+3,my+10+j*4,Math.max(2,(mw-20)/2-(j%2)*2),1,'#645762')}
   if(page)px(mx+mw/2-1,my+6,phase===2?3:7,mh-12,'#f2e2d0');
  }else if(i===2){ // DeepSeek scans data.
   for(let j=1;j<4;j++){px(mx+4,my+5+j*4,mw-8,1,'#184257');px(mx+4+j*5,my+5,1,mh-10,'#184257')}
   const scan=my+5+(beat%(mh-10));px(mx+3,scan,mw-6,1,col);
   for(let j=0;j<4;j++)px(mx+5+(j*11+beat*2)%(mw-10),my+6+(j*7)%(mh-12),2,2,col);
  }else if(i===4){ // Gemini manipulates prismatic nodes.
   const colors=['#e6a6ff','#81d8ff','#ffe59a','#80ffc2'];
   const points=[[.25,.28],[.7,.2],[.66,.72],[.3,.65]];
   points.forEach((p,j)=>{const xx=mx+Math.round(p[0]*mw),yy=my+Math.round(p[1]*mh);line(xx,yy,mx+mw/2,my+mh/2,'#41675f');px(xx-1,yy-1,3,3,colors[(j+beat)%4])});
   px(mx+mw/2-1,my+mh/2-1,3,3,'#e7fff4');
  }else{ // ChatGPT codes, Grok experiments with logs and tests.
   for(let j=0;j<(small?4:6);j++){const len=5+((j*13+beat*3+i*7)%(mw-11));px(mx+4,my+6+j*4,len,1,j%3===1?'#73b18c':col);}
   px(mx+4+(beat*4)%(mw-8),my+mh-5,2,2,'#e4fff0');
  }
  // Character, expressive action and foreground keyboard/books.
  ctx.drawImage(sprites[i],Math.round(sx),Math.round(sy),sprite,sprite);
  if(i===0||i===3){
   px(sx+sprite/2-6,sy+sprite-6,12,5,'#a99a78');px(sx+sprite/2,sy+sprite-6,1,5,'#514253');
   if(phase===2||phase===3)px(sx+sprite/2,sy+sprite-10,phase===2?3:5,5,'#e6d5aa');
  }else{
   const kx=mx+2,ky=y+h-22;px(kx,ky,mw-6,4,'#1b3023');
   for(let j=0;j<Math.floor((mw-8)/3);j++)px(kx+1+j*3,ky+1,2,1,(j+beat)%4===0?col:'#5a8267');
   px(sx+sprite-5,sy+sprite-9+(phase%2),4,3,a.skin);
   if(i===4){px(sx+sprite-1,sy+3+(phase%3),2,2,col);px(sx+sprite+3,sy+5-(phase%2)*3,1,1,'#ffe59a')}
  }
  // Floating nameplates and tiny activity light.
  label(a.name,x+2,y-2,col,small?8:10);
  px(x+w-5,y,2,2,phase===0?'#25472f':col);
  if(!small){label((busy?['RESEARCH','CODING','SEARCHING','ANALYZING','BUILDING','TESTING']:['READING','TINKERING','SCANNING','NOTES','IDEAS','DEBUGGING'])[i],x+4,y+h+3,'#7baf88',8);}
 }
 function draw(now){
  if(stopped)return;
  const reduced=motion.matches||document.documentElement.classList.contains('reduce-motion');
  const stamp=reduced?0:Math.floor(now/(busy?75:115));
  const bounds=canvas.getBoundingClientRect(),pixel=bounds.width>1200?3:bounds.width<360?1.5:2;
  const w=Math.max(1,Math.floor(bounds.width/pixel)),h=Math.max(1,Math.floor(bounds.height/pixel));
  const resized=canvas.width!==w||canvas.height!==h;
  if(resized){canvas.width=w;canvas.height=h}
  if(!resized&&last===stamp){frame=requestAnimationFrame(draw);return}
  last=stamp;ctx.imageSmoothingEnabled=false;
  const t=reduced?0:now/1000,small=bounds.width<980;
  px(0,0,w,h,'#050e08');
  // Layered terminal architecture with recessed equipment bays and floor grid.
  for(let x=0;x<w;x+=28){px(x,0,1,h,'#0d2315');px(x+1,0,1,h,'#07180d')}
  for(let y=0;y<h;y+=22)px(0,y,w,1,'#0d2315');
  for(let x=5;x<w;x+=39){
   const sh=11+(x*7%18);
   px(x,3,30,sh,'#0b2014');px(x+1,4,28,1,'#244832');
   for(let j=0;j<3;j++){px(x+4,7+j*4,18,2,'#163a25');px(x+24,7+j*4,2,2,(Math.floor(t*(busy?5:1)+j+x)%5===0)?'#3ce670':'#265a36')}
   px(x,h-16,30,12,'#0b2114');px(x+2,h-14,25,1,'#1c492a');
  }
  // Main buses weave through the room; lit packets travel between stations.
  for(let k=0;k<5;k++){
   const yy=Math.round(h*(.13+k*.18));
   px(0,yy,w,1,'#19432a');px(0,yy+2,w,1,'#102e1b');
   for(let j=0;j<4;j++){let xx=(Math.floor(t*(busy?78:18)*(k%2?1:-1))+j*Math.ceil(w/4)+k*31)%w;xx=(xx+w)%w;px(xx,yy,7,1,busy?'#58e779':'#348454');px(xx+7,yy,1,1,'#a8ffd0')}
  }
  for(let j=0;j<32;j++){const xx=(j*97+Math.floor(t*(busy?15:3)))%w,yy=(j*53+Math.floor(t*(busy?7:2)))%h;px(xx,yy,1,1,j%5===0?'#3c9957':'#1b482c')}
  // Central neural core, behind the interface rather than competing with it.
  const cx=Math.round(w/2),cy=Math.round(h/2),radius=Math.round(Math.min(w,h)*.29);
  for(let r=radius;r>0;r-=9){ctx.strokeStyle=r===radius?'#20492d':'#102c1b';ctx.strokeRect(cx-r+.5,cy-r+.5,2*r,2*r)}
  for(let j=0;j<12;j++){const ang=j*Math.PI/6,rr=radius+8;const xx=cx+Math.cos(ang)*rr,yy=cy+Math.sin(ang)*rr;line(cx,cy,xx,yy,'#12351e');px(xx-1,yy-1,3,3,j===Math.floor(t*(busy?5:1))%12?'#4cde77':'#205334')}
  // A rotating, segmented inference core and terminal token trails.
  const coreRadius=Math.round(Math.min(w,h)*.21);
  for(let j=0;j<72;j++){
   const ang=j*Math.PI/36,rr=coreRadius+(j%6===0?5:0);
   const dx=Math.round(Math.cos(ang)*rr),dy=Math.round(Math.sin(ang)*rr);
   const warm=(j+Math.floor(t*(busy?27:7)))%18<4;
   px(cx+dx,cy+dy,j%6===0?3:2,j%6===0?3:2,warm?'#57e983':'#215739');
  }
  for(let i=0;i<10;i++){
   const yy=Math.round(h*.1+i*h*.08), xx=Math.round(w*(i%2?.58:.33));
   const tokens=['01001','>_','11010','0xFA','00110','10111'];
   label(tokens[(i+Math.floor(t*(busy?4:1)))%tokens.length],xx,yy,'#235d35',8);
  }
  // Wide views use side workstations, narrow views keep them above and below the panel.
  if(small){
   const top=mode==='idle'?Math.round(h*.16):Math.max(18,Math.round(h*.055));
   const bottom=mode==='idle'?Math.round(h*.69):Math.max(top+60,h-62);
   agents.forEach((a,i)=>station(a,i,Math.round((i%3+.5)*w/3-29),i<3?top:bottom,t,true));
  }else{
   const margin=Math.max(12,Math.round(w*.04));
   const rows=[.12,.43,.74];
   agents.forEach((a,i)=>{const side=i<3, row=i%3;const x=side?margin+(row%2?10:0):w-margin-112-(row%2?10:0);station(a,i,x,Math.round(rows[row]*h-5),t,false)});
  }
  frame=requestAnimationFrame(draw);
 }
 frame=requestAnimationFrame(draw);
 stopRoom=()=>{stopped=true;cancelAnimationFrame(frame)};
}
