// Original pixel-art mascots; names identify the fictional model-themed screens.
// Pixel canvas avoids antialiasing and stays lightweight on static hosting.
export const agents = [
 {id:'claude',name:'CLAUDE',color:'#e28c6d',status:'CODING',motif:'coder',skin:'#d87b5c',shade:'#b45b43',hair:'#e69a79',dark:'#4b2c24'},
 {id:'chatgpt',name:'CHATGPT',color:'#b8f2dd',status:'MARKETING',motif:'robot',skin:'#f0fff8',shade:'#8ebba9',hair:'#c6e6d9',dark:'#172d25'},
 {id:'deepseek',name:'DEEPSEEK',color:'#7293ff',status:'RESEARCH',motif:'seeker',skin:'#536af1',shade:'#324ec7',hair:'#a9c2ff',dark:'#182b6a'},
 {id:'qwen',name:'QWEN',color:'#a899ff',status:'PLANNING',motif:'scroll',skin:'#6754df',shade:'#4734a9',hair:'#c2baff',dark:'#261e63'},
 {id:'gemini',name:'GEMINI',color:'#91bcff',status:'READING',motif:'spark',skin:'#89bcff',shade:'#4285e2',hair:'#c9e6ff',dark:'#263a65'},
 {id:'grok',name:'GROK',color:'#ececea',status:'ON X',motif:'visor',skin:'#f1f2f1',shade:'#9da3a7',hair:'#d0d2d4',dark:'#22252a'}
];
export const agentScreen = a => `<div class="agent-monitor agent-${a.id}" style="--agent:${a.color}"><div class="monitor-head"><span>${a.name}</span><span class="monitor-led"></span></div><div class="monitor-display"><canvas width="32" height="32" data-agent="${a.id}" aria-hidden="true"></canvas><div class="monitor-data" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div><div class="monitor-foot"><span>${a.status}</span><span>▰▰▰</span></div></div>`;
// Pixel silhouettes are drawn from original shapes inspired by the supplied brand
// references, rather than a shared human body or a texture of a logo.
export function drawAgent(canvas,agent,pose=0){
 const a=agent||agents[0],ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.clearRect(0,0,32,32);
 const px=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
 const mask=(points)=>{
   const inside=(x,y)=>{let hit=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [xi,yi]=points[i],[xj,yj]=points[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit}return hit};
   return (x,y)=>inside(x+.5,y+.5);
 };
 const oval=(cx,cy,rx,ry)=> (x,y)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
 // The outer pixel border remains crisp at every canvas scale.
 function shape(m,fill,edge=a.dark){
   for(let y=0;y<32;y++)for(let x=0;x<32;x++){
     if(m(x,y))px(x,y,1,1,typeof fill==='function'?fill(x,y):fill);
     else if(edge&&(m(x-1,y)||m(x+1,y)||m(x,y-1)||m(x,y+1)))px(x,y,1,1,edge);
   }
 }
 function path(points,c,width=1){
   for(let i=1;i<points.length;i++){
     let [x,y]=points[i-1], [tx,ty]=points[i],dx=Math.abs(tx-x),dy=-Math.abs(ty-y),sx=x<tx?1:-1,sy=y<ty?1:-1,e=dx+dy;
     while(true){px(x,y,width,width,c);if(x===tx&&y===ty)break;const e2=2*e;if(e2>=dy){e+=dy;x+=sx}if(e2<=dx){e+=dx;y+=sy}}
   }
 }
 const stride=pose===1?-1:pose===2?1:0;
 function feet(color,outline=a.dark,ys=26){
   const left=ys+(pose?stride:0),right=ys-(pose?stride:0);
   px(9,left,5,5,outline);px(10,left+1,3,3,color);
   px(18,right,5,5,outline);px(19,right+1,3,3,color);
 }
 function arms(color,y=19){
   const l=pose?stride:0,r=pose?-stride:0;
   px(2,y+l,5,5,a.dark);px(3,y+l+1,4,3,color);px(25,y+r,5,5,a.dark);px(25,y+r+1,4,3,color);
 }
 function face(x=16,y=16,ink='#15251f',happy=true){
   px(x-5,y-2,2,4,ink);px(x+3,y-2,2,4,ink);
   if(happy){px(x-2,y+4,4,1,ink);px(x-2,y+3,1,1,ink);px(x+1,y+3,1,1,ink)}
 }
 if(a.id==='claude'){
   // A tiny terracotta coding block. Short arms and four stumpy feet.
   for(let j=0;j<4;j++){const x=7+j*5,up=pose&&((j+pose)%2===0)?2:0;px(x,22-up,3,7,a.dark);px(x+1,22-up,2,6,'#bf694e')}
   px(1,16+stride,6,5,a.dark);px(2,16+stride,5,4,'#d87b5c');
   px(25,16-stride,6,5,a.dark);px(25,16-stride,5,4,'#d87b5c');
   px(5,7,22,17,a.dark);px(6,8,20,15,'#d87b5c');px(6,8,20,2,'#e49674');px(6,21,20,2,'#bd6249');
   px(10,12,2,4,'#171718');px(20,12,2,4,'#171718');px(14,19,4,1,'#8e4d3b');
   px(8,17,2,1,'#eb9a77');px(22,17,2,1,'#eb9a77');
 }else if(a.id==='chatgpt'){
   // Six rounded loops form an ivory, woven little helper, with a green face.
   feet('#c8e6d7');arms('#eaf7f1',18);
   const lobes=[[16,7],[23,11],[23,19],[16,24],[9,19],[9,11]].map(([x,y])=>oval(x,y,6,6));
   const m=(x,y)=>lobes.some(l=>l(x,y))||oval(16,15,7,9)(x,y);
   shape(m,(x,y)=>y>22?'#b4d4c5':x<8?'#c9e5d9':'#f0fff7');
   // Jagged ribbon cuts suggest the six-way interwoven geometry without a logo stamp.
   const ink='#243d32';
   path([[11,5],[11,11],[7,14],[5,14]],ink,2);
   path([[20,4],[20,8],[15,11],[11,11]],ink,2);
   path([[27,10],[22,10],[18,13]],ink,2);
   path([[28,20],[22,20],[19,23],[19,28]],ink,2);
   path([[12,27],[12,23],[8,20],[5,20]],ink,2);
   shape(mask([[12,11],[20,11],[23,15],[20,21],[12,21],[9,16]]),'#d9f5e6',ink);
   face(16,15,'#174035');px(10,18,1,1,'#86d3b0');px(21,18,1,1,'#86d3b0');
 }else if(a.id==='deepseek'){
   // Blue wave-shaped researcher; the white crescent is a face, not a whale.
   feet('#4764ee');arms('#748cff',18);
   const crest=mask([[17,9],[19,5],[23,7],[28,4],[28,9],[25,13],[25,22],[18,26],[10,26],[4,21],[3,14],[6,7],[13,4],[17,5]]);
   shape(crest,(x,y)=>y>21?'#3752ce':x<7?'#849bff':'#546df5');
   shape(mask([[7,12],[11,10],[17,12],[22,16],[23,21],[19,24],[12,23],[7,20],[5,16]]),(x,y)=>y>20?'#c9dbff':'#f2f5ff',null);
   face(14,16,'#3346a0');px(22,10,2,1,'#b4c5ff');px(24,8,2,1,'#a8baff');
 }else if(a.id==='qwen'){
   // Angular violet prism, assembled from stepped geometric facets.
   feet('#6855de');arms('#8b7af3',18);
   const star=mask([[15,2],[19,2],[22,7],[27,7],[30,12],[26,17],[29,22],[24,26],[20,24],[16,29],[12,25],[7,26],[3,22],[6,17],[2,12],[7,7],[11,8]]);
   shape(star,(x,y)=>x+y<21?'#a69aff':x-y>5?'#5745cc':y>22?'#4335b2':'#7061e5');
   path([[15,4],[18,9],[26,9],[28,12]],'#d1caff',2);
   path([[5,13],[10,13],[14,7]],'#4b3aaa',2);
   path([[5,21],[9,21],[13,26]],'#b7afff',2);
   path([[20,25],[22,20],[27,20]],'#b7afff',2);
   shape(mask([[11,11],[21,11],[23,15],[16,23],[9,15]]),'#e1dcff','#4840a5');
   face(16,15,'#392574',false);px(15,19,2,1,'#392574');
 }else if(a.id==='gemini'){
   // A bright four-point spark with discrete red, yellow, green and blue pixel bands.
   feet('#60bba3');arms('#87b3ee',17);
   const widths=[0,1,2,3,4,5,6,8,10,13,16,20,24,28,30,28,24,20,16,13,10,8,6,5,4,3,2,1];
   const star=(x,y)=>y>=1&&y<widths.length+1&&Math.abs(x-15.5)<widths[y-1]/2;
   const palette=(x,y)=>{
     const dx=x-15.5,dy=y-15;
     if(dy<-5&&Math.abs(dx)<-dy*.9)return y<7?'#f28c9a':'#e76e87';
     if(dx<-6&&Math.abs(dy)<-dx*.9)return x<5?'#e4d66a':'#d7d96e';
     if(dy>5&&Math.abs(dx)<dy*.9)return y>22?'#67cea2':'#56bda9';
     if(dx>4)return x>24?'#5199ff':'#6faeff';
     if(dx<-3&&dy<0)return '#e6bb88';
     if(dx<-3)return '#b1dca1';
     return '#a7cdfb';
   };
   shape(star,palette,'#283b5b');
   face(16,15,'#213a58');px(10,18,2,1,'#f1a9b2');px(21,18,2,1,'#f1a9b2');
 }else if(a.id==='grok'){
   // A white slanted-eyed blob with a charcoal shell and tiny monochrome limbs.
   feet('#c1c6c9','#16191d');arms('#c7cbcd',19);
   const body=mask([[8,5],[15,3],[22,5],[26,9],[28,15],[28,22],[24,26],[8,26],[4,23],[3,16],[5,9]]);
   shape(body,(x,y)=>y<7?'#37393d':y<10&&x>16?'#aeb2b5':y>22?'#aeb4b8':x<7?'#d2d5d6':'#f0f2f2','#171b1f');
   path([[10,13],[12,15],[14,18]],'#22252a',3);
   path([[20,10],[22,12],[24,15]],'#22252a',3);
   px(15,21,3,1,'#83898e');px(7,11,2,2,'#fff');
 }
}
// Original One Shot Prompt mascot: a walking terminal with a >_ face.
export function drawPromptMascot(canvas){
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const r=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 ctx.clearRect(0,0,24,24);
 const outline='#082b15',rim='#4ee977',light='#c7ffcb',dark='#174e2b',screen='#06160e';
 // Feet, hands and a little monitor body stepped at the corners.
 r(5,18,5,5,outline);r(14,18,5,5,outline);r(6,19,3,3,rim);r(15,19,3,3,rim);
 r(0,11,5,5,outline);r(19,11,5,5,outline);r(1,12,3,3,rim);r(20,12,3,3,rim);
 r(4,3,16,17,outline);r(3,5,18,13,outline);r(5,4,14,15,rim);r(4,6,16,11,rim);
 r(6,5,12,1,light);r(4,16,16,2,dark);r(6,18,12,1,dark);
 r(6,7,12,9,screen);r(7,8,10,1,'#18432a');
 // The command prompt looks like a wink and a smile from a distance.
 r(8,10,2,1,light);r(9,11,2,1,light);r(10,12,2,1,light);r(9,13,2,1,light);r(8,14,2,1,light);
 r(13,14,4,1,light);r(17,17,1,1,light);
}
// Hand-set bitmap lettering for the landing logo. All glyphs, highlights and
// shadows are drawn as whole pixels: no font rasterization or blur.
const wordmarkGlyphs={
 O:['01110','10001','10001','10001','10001','10001','10001','10001','01110'],
 N:['10001','11001','11001','10101','10101','10011','10011','10001','10001'],
 E:['11111','10000','10000','10000','11110','10000','10000','10000','11111'],
 S:['01111','10000','10000','10000','01110','00001','00001','00001','11110'],
 H:['10001','10001','10001','10001','11111','10001','10001','10001','10001'],
 T:['11111','00100','00100','00100','00100','00100','00100','00100','00100'],
 P:['11110','10001','10001','10001','11110','10000','10000','10000','10000'],
 R:['11110','10001','10001','10001','11110','10100','10010','10001','10001'],
 M:['10001','11011','11011','10101','10101','10001','10001','10001','10001']
};
export function drawPromptWordmark(canvas){
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.clearRect(0,0,canvas.width,canvas.height);
 const letters=[...'ONE SHOT PROMPT'].map((char,i)=>({glyph:wordmarkGlyphs[char],x:1+i*7,color:i>=9?'#9affad':'#e9fff0'}));
 function paint(dx,dy,override){
   for(const {glyph,x,color} of letters){
     if(!glyph)continue;
     ctx.fillStyle=override||color;
     glyph.forEach((row,y)=>[...row].forEach((bit,col)=>{if(bit==='1')ctx.fillRect(x+col+dx,y+dy,2,1)}));
   }
 }
 paint(-1,0,'#207f3c'); // Solid, one-pixel green offset rather than a soft glow.
 paint(1,1,'#020703');
 paint(0,0);
}
// Use the original VT323 letterforms as the artwork, then convert every
// sample into a fully opaque square pixel. The fallback above is only used
// if the Google font is unavailable.
let wordmarkFontReady=false,wordmarkFontPromise;
function rasterizeVT323(canvas,size){
 if(canvas.dataset.bitmapFontSize===String(size))return;
 const scratch=document.createElement('canvas'),sample=scratch.getContext('2d',{willReadFrequently:true});
 if(!sample)return;
 const font=`${size}px "VT323"`,prefix='ONE SHOT ',suffix='PROMPT';
 sample.font=font;
 const wordBreak=sample.measureText(prefix).width;
 scratch.width=Math.ceil(sample.measureText(prefix+suffix).width)+8;
 scratch.height=Math.ceil(size*1.6)+8;
 sample.font=font;sample.textBaseline='alphabetic';sample.fillStyle='#fff';
 const baseline=Math.ceil(size*1.15);
 sample.fillText(prefix,4,baseline);
 sample.fillText(suffix,4+wordBreak,baseline);
 const pixels=sample.getImageData(0,0,scratch.width,scratch.height).data,points=[];
 let left=scratch.width,right=0,top=scratch.height,bottom=0;
 for(let y=0;y<scratch.height;y++)for(let x=0;x<scratch.width;x++){
   if(pixels[(y*scratch.width+x)*4+3]<128)continue;
   points.push({x,y,color:x<4+wordBreak?'#e9fff0':'#9affad'});
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 if(!points.length)return;
 canvas.width=right-left+3;canvas.height=bottom-top+2;
 const ctx=canvas.getContext('2d');
 for(const [dx,dy,override] of [[-1,0,'#207f3c'],[1,1,'#020703'],[0,0,null]]){
   for(const p of points){ctx.fillStyle=override||p.color;ctx.fillRect(p.x-left+1+dx,p.y-top+dy,1,1)}
 }
 canvas.dataset.bitmapFontSize=String(size);
}
function loadWordmarkFont(root){
 const canvas=root.querySelector('[data-prompt-wordmark]');
 if(!canvas||!document.fonts?.load)return;
 wordmarkFontPromise??=document.fonts.load('24px "VT323"','ONE SHOT PROMPT').then(faces=>{wordmarkFontReady=faces.length>0;return wordmarkFontReady}).catch(()=>false);
 wordmarkFontPromise.then(ready=>{if(ready&&canvas.isConnected)fitPromptWordmark(root)});
}
export function fitPromptWordmark(root=document){
 const canvas=root.querySelector('[data-prompt-wordmark]');if(!canvas)return;
 const heading=canvas.parentElement,mascot=heading.querySelector('[data-prompt-mascot]');
 const style=getComputedStyle(heading),dpr=window.devicePixelRatio||1;
 // Match the old VT323 sizing while restricting scaling to whole device pixels.
 const room=heading.closest('.agent-room'),gap=parseFloat(style.columnGap)||0;
 const available=room.clientWidth-28-(mascot?.getBoundingClientRect().width||0)-gap;
 const target=Math.min(parseFloat(style.fontSize)*1.14,available/6.2);
 let scale;
 if(wordmarkFontReady){
   // Pick an integer physical-pixel pitch near the laboratory's sprite scale.
   scale=Math.max(1,Math.round(target*dpr/24))/dpr;
   let nativeSize=Math.max(8,Math.round(target/scale));
   rasterizeVT323(canvas,nativeSize);
   if(canvas.width*scale>available){
     nativeSize=Math.max(8,Math.floor(nativeSize*available/(canvas.width*scale)));
     rasterizeVT323(canvas,nativeSize);
   }
 }else{
   scale=Math.max(1,Math.min(Math.round(target*6.2*dpr/canvas.width),Math.floor(available*dpr/canvas.width)))/dpr;
 }
 canvas.style.width=canvas.width*scale+'px';
 canvas.style.height=canvas.height*scale+'px';
 // Snap the whole centered heading to the same physical pixel grid.
 heading.style.left='50%';
 canvas.style.top='0px';
 const rect=canvas.getBoundingClientRect();
 const dx=Math.round(rect.left*dpr)/dpr-rect.left;
 heading.style.left=`calc(50% + ${dx}px)`;
 canvas.style.top=Math.round(rect.top*dpr)/dpr-rect.top+'px';
}

export function paintAgents(root=document) {
 root.querySelectorAll('canvas[data-agent]').forEach(c=>drawAgent(c,agents.find(a=>a.id===c.dataset.agent)));
 root.querySelectorAll('canvas[data-prompt-mascot]').forEach(drawPromptMascot);
 root.querySelectorAll('canvas[data-prompt-wordmark]').forEach(drawPromptWordmark);
 fitPromptWordmark(root);
 loadWordmarkFont(root);
}
export const heroScene = (started=false) => `<div class="agent-scene"><div class="scene-grid" aria-hidden="true"></div><div class="scene-wiring" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="token-stream" aria-hidden="true"><span>0110 1011</span><span>0x A7</span><span>0101 0010</span><span>CTX_01</span></div><div class="monitor-bank left-bank">${agents.slice(0,3).map(agentScreen).join('')}</div><div class="hero-center"><div class="system-label"><span class="status-dot"></span> DAILY PROMPT TERMINAL</div><div class="hero-logo" aria-label="One Shot Prompt"><span data-text="ONE SHOT">ONE SHOT</span><span data-text="PROMPT">PROMPT</span></div><p>One prompt. One shot. Infinite creativity.</p>${started?'':'<button class="button primary hero-cta" data-start aria-expanded="false">START PROMPT <span aria-hidden="true">▸▸</span></button>'}<div class="hero-hint">NEW CHALLENGE EVERY DAY <span class="blink">_</span></div></div><div class="monitor-bank right-bank">${agents.slice(3).map(agentScreen).join('')}</div><div class="scene-floor" aria-hidden="true"></div></div>`;

// A little team in one shared pixel-art lab. The entire scene is drawn locally.
export const agentRoom=(mode,content)=>`<div class="agent-room" data-room-mode="${mode}"><canvas class="room-canvas" data-room-canvas aria-hidden="true"></canvas><div class="room-vignette" aria-hidden="true"></div><div class="room-labels" aria-label="AI agents">${agents.map(a=>`<span class="room-agent-name" style="--model-color:${a.color}">${a.name}</span>`).join('')}</div><div class="room-content">${content}</div></div>`;
let stopRoom=()=>{};
export function animateRoom(root=document){
 stopRoom();
 const canvas=root.querySelector('[data-room-canvas]');if(!canvas)return;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const nameLabels=[...canvas.parentElement.querySelectorAll('.room-agent-name')];
 const mode=canvas.parentElement.dataset.roomMode,loading=mode==='loading',busy=mode==='compose'||loading;
 const pace=loading ? 1 : busy ? 0.6 : 0;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const sprites=agents.map(a=>[0,1,2].map(pose=>{const c=document.createElement('canvas');c.width=c.height=32;drawAgent(c,a,pose);return c}));
 let frame=0,last=-1,stopped=false,labelLayout="";
 const px=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
 const label=(str,x,y,color,size=8,align='left')=>{ctx.fillStyle=color;ctx.font=size+'px VT323, monospace';ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(str,Math.round(x),Math.round(y))};
 const line=(x1,y1,x2,y2,color)=>{ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.round(x1)+.5,Math.round(y1)+.5);ctx.lineTo(Math.round(x2)+.5,Math.round(y2)+.5);ctx.stroke()};
 const poly=(points,color)=>{ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(Math.round(x),Math.round(y)):ctx.moveTo(Math.round(x),Math.round(y)));ctx.closePath();ctx.fill()};
 function plant(x,y){
   px(x-5,y+8,10,10,'#263e31');px(x-4,y+9,8,2,'#5c8061');px(x-3,y+18,6,2,'#13261b');
   px(x-1,y-4,2,12,'#6eab7e');px(x-7,y-3,6,5,'#286344');px(x+2,y-6,5,6,'#3c9560');px(x-4,y+1,5,5,'#4b9c68');px(x+2,y+2,6,4,'#317e51');
 }
 function rack(x,y,w,h,t){
   px(x+2,y+3,w,h,'#030a07');px(x,y,w,h,'#213c32');px(x+2,y+2,w-4,h-4,'#071711');
   for(let j=5;j<h-6;j+=7){px(x+4,y+j,w-8,5,'#183a2a');px(x+6,y+j+1,w-14,1,'#294c39');px(x+w-7,y+j+1,2,2,Math.floor(t*(1+pace*2)+j+x)%5===0?'#8bffb1':'#3e8654')}
   px(x+2,y+h-2,w-4,2,'#355d46');
 }
 function taskScreen(i,x,y,w,h,t){
   const a=agents[i],col=a.color,b=Math.floor(t*(3+pace*4)+i*2),phase=b%6;
   px(x-2,y-2,w+4,h+4,'#172d26');px(x-1,y-1,w+2,h+2,'#416751');
   px(x,y,w,h,'#06130e');px(x+1,y+1,w-2,1,col);px(x+w-4,y+h-3,2,2,col);
   if(i===0){ // Claude: orange coding terminal.
     label('>_',x+3,y+3,col,8);
     for(let j=0;j<4;j++){let indent=(j%2)*4;px(x+4+indent,y+10+j*4,Math.max(2,3+(j*9+b*2)%(w-11-indent)),1,j%2?'#81d7a3':col)}
     px(x+4+b%(w-8),y+h-4,2,2,'#fff1d6');
   }else if(i===1){ // ChatGPT: marketing, campaign mockup + analytics.
     px(x+3,y+5,w*.43,h-10,'#1b644b');px(x+5,y+8,w*.31,4,'#ecffe3');px(x+6,y+15,w*.26,1,'#92e1b1');px(x+6,y+18,w*.2,1,'#92e1b1');
     for(let j=0;j<4;j++){let hh=5+(j*3+b)%Math.max(6,h-9);px(x+w*.54+j*3,y+h-4-hh,2,hh,j%2?'#a4deb5':col)}
   }else if(i===2){ // DeepSeek: search and research.
     px(x+3,y+5,w-6,5,'#18495c');px(x+6,y+7,w-15,1,'#93d7f4');
     for(let j=0;j<3;j++){px(x+5,y+13+j*4,3,2,col);px(x+10,y+13+j*4,w-14-(j*3+b)%8,1,'#648d9a')}
     px(x+4,y+11+b%Math.max(1,h-15),w-8,1,'#69d9ff');
   }else if(i===3){ // Qwen: plans and a schematic.
     for(let j=6;j<w;j+=5)px(x+j,y+3,1,h-6,'#25364b');
     for(let j=6;j<h;j+=5)px(x+3,y+j,w-6,1,'#25364b');
     const ax=x+7,ay=y+8,bx=x+w-10,by=y+h-7;
     line(ax,ay,bx,ay,col);line(bx,ay,bx,by,col);line(bx,by,ax,by,col);line(ax,by,ax,ay,col);
     px(ax+3+phase*2,ay+4,3,3,'#f1dc9e');
   }else if(i===4){ // Gemini: reading and flipping pages.
     px(x+3,y+4,w-6,h-8,'#38342c');px(x+5,y+5,w/2-6,h-10,'#d8d0b3');px(x+w/2+1,y+5,w/2-6,h-10,'#f0e5bd');
     for(let j=0;j<3;j++){px(x+7,y+9+j*4,w/2-10,1,'#87785d');px(x+w/2+3,y+9+j*4,w/2-10,1,'#87785d')}
     if(phase===2||phase===3)px(x+w/2-1,y+5,phase===2?3:6,h-10,'#fff7d8');
   }else{ // Grok: a fictional X feed, with scrolling posts.
     label('X',x+3,y+3,'#f5f7f3',10);
     for(let j=0;j<3;j++){const yy=y+5+((j*8+b*2)%(h-7));px(x+12,yy,3,3,j%2?'#b7bbbf':'#c9cbcf');px(x+17,yy,w-21,1,'#d3d6d5');px(x+17,yy+2,w-23,1,'#66756f')}
   }
 }
 function desk(s,t){
   const {i,x,y,w,h}=s,a=agents[i],b=Math.floor(t*(2+pace*4)+i);
   // Each station is furniture on the same tiled floor, rather than a floating monitor.
   px(x+2,y+8,w,h-1,'#071610');
   px(x+4,y+19,4,h-17,'#1c3c2b');px(x+w-8,y+19,4,h-17,'#182e22');
   poly([[x,y+12],[x+w-6,y+12],[x+w,y+20],[x+5,y+20]],'#4a6854');
   px(x+5,y+20,w-5,6,'#233e2e');px(x+5,y+20,w-5,1,'#7a9c7f');
   px(x+7,y+26,w-9,2,'#11271b');
   const mw=Math.round(w*.48),mh=27,mx=x+w-mw-6,my=y-13;
   taskScreen(i,mx,my,mw,mh,t);
   px(mx+mw/2-1,my+mh+2,3,5,'#52755d');px(mx+mw/2-5,my+mh+7,11,2,'#294b36');
   // Keyboard, paper, desk lamp, mug and chair.
   px(mx-2,y+16,mw,4,'#12271c');for(let j=0;j<mw-2;j+=3)px(mx+j,y+17,2,1,(j+b)%7===0?a.color:'#76947c');
   px(x+6,y+15,11,4,'#b6b49a');px(x+7,y+16,7,1,'#6a8876');
   px(x+20,y+11,4,7,'#9cbaa0');px(x+24,y+13,2,3,'#9cbaa0');px(x+21,y+11,2,1,'#44392c');
   px(x+3,y+34,18,8,'#132e20');px(x+6,y+32,14,4,'#385b45');px(x+9,y+42,6,2,'#0b1c14');
   // Cables actually reach into the floor.
   line(x+w-4,y+29,x+w-4,y+h+2,'#3b6650');px(x+w-6,y+h,4,2,'#76ad83');
 }
 function character(s,t,small,reduced){
   const {i,x,y,w,h,dir}=s,a=agents[i];
   const cycle=(t*(.23+pace*.52)+i*.91)%6;
   const walkWindow=.65+pace*1.35;
   const running=!reduced&&cycle<walkWindow;
   const travel=running?Math.sin(Math.PI*cycle/walkWindow):0;
   const runBeat=Math.floor(t*(4+pace*5)+i),stride=runBeat%2;
   const size=small?32:40,baseX=x+4,baseY=y+4;
   // No random horizontal shake or rapid body jitter. Smooth short errands and a
   // one-pixel footstep bob keep the agents active without looking broken.
   const distance=small?12+pace*10:15+pace*23;
   const sx=Math.round(baseX+dir*travel*distance);
   const sy=Math.round(baseY+travel*(7+pace*4)-(running?stride:0));
   // A shadow follows the agent across the floor.
   px(sx+size*.22,sy+size-2,size*.58,3,'#0a1710');
   ctx.drawImage(sprites[i][running?stride+1:0],sx,sy,size,size);
   if(running){
     if(loading)for(let j=0;j<2;j++)px(sx+(dir>0?-5:size+2)-dir*j*3,sy+size-10+j*3,2,1,'#4e755d');
   }else if(i===4){
     const flip=(Math.floor(t*(2+pace*3))%5===1);
     px(sx+size/2-9,sy+size-9,18,6,'#7f7354');px(sx+size/2-8,sy+size-9,7,5,'#e8d9a7');px(sx+size/2+1,sy+size-9,7,5,'#f4e8c3');
     if(flip)px(sx+size/2,sy+size-14,6,5,'#fff2ca');
   }else{
     if(i===1) {px(sx+size-3,sy+size-15,5,2,'#b3e5ca');px(sx+size+2,sy+size-16,1,4,a.color)}
   }
   if(busy&&!reduced){
     // Occasional cartoon sweat, rather than constant flashing stress effects.
     const sweat=(t*(loading?1.5:1)+i*.68)%5;
     if(sweat<1.05){const d=Math.floor(sweat*4);px(sx+size-3,sy+2+d*2,2,3,'#87d5e7');px(sx+size-4,sy+4+d*2,1,1,'#c7effa')}
   }
 }
 function draw(now){
   if(stopped)return;
   const reduced=motion.matches||document.documentElement.classList.contains('reduce-motion');
   const stamp=reduced?0:Math.floor(now/(loading?62:busy?80:115));
   const b=canvas.getBoundingClientRect(),small=b.width<800||b.width/b.height<1.12;
   const pixel=Math.max(1,Math.min(b.width/(small?210:480),b.height/(small?345:290)));
   const w=Math.max(1,Math.floor(b.width/pixel)),h=Math.max(1,Math.floor(b.height/pixel)),changed=canvas.width!==w||canvas.height!==h;
   if(changed){canvas.width=w;canvas.height=h}
   if(!changed&&last===stamp){frame=requestAnimationFrame(draw);return}
   last=stamp;ctx.imageSmoothingEnabled=false;const t=reduced?0:now/1000;
   px(0,0,w,h,'#060f0b');
   const wall=Math.round(h*.19),floorEnd=Math.round(h*.92),edge=small?8:18;
   // Back wall, continuous flooring, side walls and inset baseboards.
   px(edge,0,w-edge*2,wall,'#11251d');px(edge,wall-5,w-edge*2,5,'#2a4b35');
   poly([[edge,wall],[w-edge,wall],[w-3,floorEnd],[3,floorEnd]],'#142b20');
   poly([[0,0],[edge,0],[edge,wall],[3,floorEnd],[0,floorEnd]],'#0b1c14');
   poly([[w-edge,0],[w,0],[w,floorEnd],[w-3,floorEnd],[w-edge,wall]],'#0b1b14');
   // Perspective tile seams and shared illuminated aisle.
   for(let i=0;i<=12;i++){const u=i/12;line(edge+(w-2*edge)*u,wall,3+(w-6)*u,floorEnd,'#233e2e')}
   for(let i=0;i<12;i++){const u=i/12,yy=wall+(floorEnd-wall)*Math.pow(u,1.25);line(edge-(edge-3)*u,yy,w-edge+(edge-3)*u,yy,'#233e2e')}
   px(3,floorEnd,w-6,4,'#315941');px(3,floorEnd+4,w-6,4,'#0d2116');
   // Architectural wall consoles, a wide dark window, power conduits and status strips.
   const bw=small?65:140,bx=(w-bw)/2;
   px(bx-3,6,bw+6,wall-15,'#071611');px(bx,9,bw,Math.max(9,wall-21),'#0b1e16');
   for(let j=0;j<6;j++){const xx=bx+5+j*(bw-10)/6;px(xx,13,1,Math.max(3,wall-28),'#254936');px(xx+2,15,2+((j+Math.floor(t*(1+pace*3)))%4),2,'#3a9c61')}
   px(bx,wall-12,bw,1,'#407d51');
   const rw=small?20:30; rack(edge+6,8,rw,Math.max(16,wall-15),t);rack(w-edge-rw-6,8,rw,Math.max(16,wall-15),t);
   if(!small){rack(edge+42,12,25,Math.max(16,wall-19),t);rack(w-edge-67,12,25,Math.max(16,wall-19),t)}
   px(edge+3,wall-3,w-2*edge-6,1,'#59a16b');
   // Non-interactive furniture around shared edges.
   if(!small){plant(26,wall+14);plant(w-27,wall+14);plant(24,floorEnd-31);plant(w-24,floorEnd-31)}
   else{plant(10,wall+9);plant(w-10,wall+9)}
   const cols=small?2:3,rows=6/cols,sw=small?76:104,sh=small?46:50;
   const first=wall+(small?26:28),lastRow=Math.min(floorEnd-sh-34,Math.round(h*(small?.70:.64)));
   const stations=agents.map((a,i)=>{const row=Math.floor(i/cols),col=i%cols;return {i,x:Math.round((col+.5)*w/cols-sw/2),y:Math.round(first+(lastRow-first)*row/(rows-1)),w:sw,h:sh,dir:col===0?1:col===cols-1?-1:i%2?1:-1}});
   // Render model names in the DOM, not the low-resolution scenery canvas.
   // Anchor them above each monitor and only update their positions when the layout changes.
   const layoutKey=`${w}:${h}:${small}`;
   if(labelLayout!==layoutKey){
     labelLayout=layoutKey;
     stations.forEach(({i,x,y,w:sw})=>{
       const name=nameLabels[i];if(!name)return;
       name.style.left=`${(x+sw/2)/w*100}%`;
       name.style.top=`${(y-17)/h*100}%`;
       name.style.visibility='visible';
     });
   }
   // Floor cable trays connect all desks to the same machine room.
   for(const s of stations){const cx=s.x+s.w-4;line(cx,s.y+s.h,cx,s.y+s.h+8,'#385c43');line(cx,s.y+s.h+8,w/2,s.y+s.h+8,'#385c43');const p=(Math.floor(t*(8+pace*13))+s.i*17)%Math.max(1,Math.abs(w/2-cx));px(cx+(w/2>cx?1:-1)*p,s.y+s.h+8,3,1,'#66cc83')}
   // A communal supply cart and papers in the central aisle.
   if(!small){const cy=(stations[0].y+sh+stations[3].y)/2;px(w/2-20,cy-3,40,9,'#294a37');px(w/2-20,cy-4,40,2,'#6a8b70');px(w/2-14,cy+6,4,4,'#101d15');px(w/2+10,cy+6,4,4,'#101d15');for(let j=0;j<3;j++){px(w/2-15+j*11,cy-7,8,4,'#c0bba1');px(w/2-14+j*11,cy-6,5,1,'#6b8573')}}
   stations.forEach(s=>desk(s,t));
   stations.forEach(s=>character(s,t,small,reduced));
   // Extra tiny flying sheets and speed trails only when the lab springs into action.
   if(busy&&!reduced){for(let j=0;j<(loading?3:2);j++){let xx=(Math.floor(t*(loading?24:12))+j*83)%(w-24)+12,yy=wall+Math.round((floorEnd-wall)*(.30+j*.21));px(xx,yy,5,3,'#a8b99b');px(xx+1,yy+1,3,1,'#536d59');px(xx-4,yy+1,2,1,'#60856b')}}
   frame=requestAnimationFrame(draw);
 }
 frame=requestAnimationFrame(draw);stopRoom=()=>{stopped=true;cancelAnimationFrame(frame)};
}
