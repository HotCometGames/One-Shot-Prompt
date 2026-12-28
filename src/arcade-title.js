// Native 1-bit, twelve-row arcade glyphs. Each "1" is one whole pixel.
// Every repeated letter uses the identical mask; no font rasterization.
export const arcadeTitleGlyphs={
  E:[
    '111111','111111','110000','110000','110000','111110',
    '111110','110000','110000','110000','111111','111111'
  ],
  X:[
    '1100011','1100011','0110110','0110110','0011100','0011100',
    '0011100','0011100','0110110','0110110','1100011','1100011'
  ],
  P:[
    '1111100','1111110','1100011','1100011','1100011','1111110',
    '1111100','1100000','1100000','1100000','1100000','1100000'
  ],
  L:[
    '1100000','1100000','1100000','1100000','1100000','1100000',
    '1100000','1100000','1100000','1100000','1111111','1111111'
  ],
  O:[
    '0011100','0111110','1100011','1100011','1100011','1100011',
    '1100011','1100011','1100011','1100011','0111110','0011100'
  ],
  R:[
    '1111100','1111110','1100011','1100011','1100011','1111110',
    '1111100','1101100','1101100','1100110','1100110','1100011'
  ],
  F:[
    '111111','111111','110000','110000','110000','111110',
    '111110','110000','110000','110000','110000','110000'
  ],
  I:[
    '111111','111111','001100','001100','001100','001100',
    '001100','001100','001100','001100','111111','111111'
  ],
  '.':[
    '00','00','00','00','00','00','00','00','00','11','11','11'
  ]
};
const ADVANCE=10, HEIGHT=12, PADDING=1;
export function drawArcadeTitle(canvas){
  const letters=[...canvas.dataset.arcadeTitle];
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  canvas.width=letters.length*ADVANCE;
  canvas.height=HEIGHT+PADDING*2;
  ctx.imageSmoothingEnabled=false;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  // Shadows are also solid bitmap pixels, never blurred or outlined.
  for(const [dx,dy,shade] of [[-1,-1,'#75ec92'],[1,1,'#14552b'],[0,0,null]]){
    letters.forEach((char,index)=>{
      const glyph=arcadeTitleGlyphs[char];if(!glyph)return;
      const x=PADDING+index*ADVANCE+Math.floor((8-glyph[0].length)/2);
      ctx.fillStyle=shade||(char==='.'?'#ed94cb':'#eaffd5');
      glyph.forEach((row,y)=>[...row].forEach((bit,col)=>{
        if(bit==='1')ctx.fillRect(x+col+dx,PADDING+y+dy,1,1);
      }));
    });
  }
}
export function fitArcadeTitles(root=document){
  root.querySelectorAll('[data-arcade-title]').forEach(canvas=>{
    const heading=canvas.parentElement;
    const banner=heading.closest('.arcade-banner');
    const dpr=window.devicePixelRatio||1;
    const fontSize=parseFloat(getComputedStyle(heading).fontSize);
    const maxScale=Math.max(1,Math.floor((banner.clientWidth-12)*dpr/canvas.width));
    // Match the original heading cap height using integer physical-pixel scaling.
    const scale=Math.max(1,Math.min(Math.round(fontSize*.56*dpr/HEIGHT),maxScale))/dpr;
    canvas.style.width=canvas.width*scale+'px';
    canvas.style.height=canvas.height*scale+'px';
    canvas.style.left=canvas.style.top='0px';
    const rect=canvas.getBoundingClientRect();
    canvas.style.left=Math.round(rect.left*dpr)/dpr-rect.left+'px';
    canvas.style.top=Math.round(rect.top*dpr)/dpr-rect.top+'px';
  });
}
export function paintArcadeTitles(root=document){
  root.querySelectorAll('[data-arcade-title]').forEach(drawArcadeTitle);
  fitArcadeTitles(root);
}
