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
export const heroScene = (started=false, hasAttempt=false) => `<div class="agent-scene"><div class="scene-grid" aria-hidden="true"></div><div class="scene-wiring" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="token-stream" aria-hidden="true"><span>0110 1011</span><span>0x A7</span><span>0101 0010</span><span>CTX_01</span></div><div class="monitor-bank left-bank">${agents.slice(0,3).map(agentScreen).join('')}</div><div class="hero-center"><div class="system-label"><span class="status-dot"></span> DAILY PROMPT TERMINAL</div><div class="hero-logo" aria-label="One Shot Prompt"><span data-text="ONE SHOT">ONE SHOT</span><span data-text="PROMPT">PROMPT</span></div><p>One prompt. One shot. Infinite creativity.</p><button class="button primary hero-cta" data-start aria-expanded="${started}" ${started?'aria-controls="daily-prompt"':''}>${started?(hasAttempt?'VIEW PROJECT':'GO TO PROMPT'):'START PROMPT'} <span aria-hidden="true">▸▸</span></button><div class="hero-hint">NEW CHALLENGE EVERY DAY <span class="blink">_</span></div></div><div class="monitor-bank right-bank">${agents.slice(3).map(agentScreen).join('')}</div><div class="scene-floor" aria-hidden="true"></div></div>`;
