import test from 'node:test';
import assert from 'node:assert/strict';
import {arcadeTitleGlyphs,drawArcadeTitle,fitArcadeTitles} from '../src/arcade-title.js';

function regions(rows,bit){
  const visited=new Set(), regions=[];
  for(let y=0;y<rows.length;y++)for(let x=0;x<rows[0].length;x++){
    if(rows[y][x]!==bit||visited.has(y+','+x))continue;
    const cells=[],queue=[[x,y]];visited.add(y+','+x);
    for(let i=0;i<queue.length;i++){
      const [cx,cy]=queue[i];cells.push([cx,cy]);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=cx+dx,ny=cy+dy,k=ny+','+nx;
        if(rows[ny]?.[nx]===bit&&!visited.has(k)){visited.add(k);queue.push([nx,ny])}
      }
    }
    regions.push(cells);
  }
  return regions;
}
test('native title glyphs are solid and contain only intentional counters',()=>{
  for(const [char,rows] of Object.entries(arcadeTitleGlyphs)){
    assert.equal(rows.length,12);
    assert.ok(rows.every(r=>r.length===rows[0].length&&/^[01]+$/.test(r)));
    assert.equal(regions(rows,'1').length,1,char+' disconnected pixels');
    const holes=regions(rows,'0').filter(cells=>cells.every(([x,y])=>x>0&&x<rows[0].length-1&&y>0&&y<rows.length-1));
    assert.equal(holes.length,'OPR'.includes(char)?1:0,char+' unintended holes');
  }
});
test('both headings draw only whole, in-bounds pixels with the original palette',()=>{
  for(const title of ['EXPLORE.','PROFILE.']){
    const pixels=new Map();
    const ctx={fillStyle:'',clearRect(){pixels.clear()},fillRect(x,y,w,h){
      assert.ok([x,y,w,h].every(Number.isInteger));assert.equal(w,1);assert.equal(h,1);
      assert.ok(x>=0&&x<canvas.width&&y>=0&&y<canvas.height);
      pixels.set(x+','+y,this.fillStyle);
    }};
    const canvas={dataset:{arcadeTitle:title},getContext:()=>ctx};
    drawArcadeTitle(canvas);
    assert.equal(canvas.width,80);assert.equal(canvas.height,14);
    assert.equal(ctx.imageSmoothingEnabled,false);
    assert.deepEqual([...new Set(pixels.values())].sort(),['#14552b','#75ec92','#eaffd5','#ed94cb'].sort());
  }
});
test('native canvas scaling stays aligned to whole device pixels on desktop and mobile',()=>{
  const previousWindow=globalThis.window,previousStyle=globalThis.getComputedStyle;
  try{
    for(const [dpr,fontSize,width] of [[1,62,1200],[2,62,1200],[3,44,320],[1.25,48,680]]){
      globalThis.window={devicePixelRatio:dpr};globalThis.getComputedStyle=()=>({fontSize:fontSize+'px'});
      const canvas={width:80,height:14,style:{},parentElement:{closest:()=>({clientWidth:width})},getBoundingClientRect:()=>({left:20.2,top:32.4})};
      fitArcadeTitles({querySelectorAll:()=>[canvas]});
      const scale=parseFloat(canvas.style.width)/80*dpr;
      assert.ok(Math.abs(scale-Math.round(scale))<1e-9);
      assert.ok(parseFloat(canvas.style.width)<=width-12);
      assert.ok(Math.abs(parseFloat(canvas.style.width)/80-parseFloat(canvas.style.height)/14)<1e-9);
    }
  }finally{globalThis.window=previousWindow;globalThis.getComputedStyle=previousStyle;}
});
