// The row of column letters. Toolbar buttons such as B, A and A can sit in a line
// too, so the letters have to rise from left to right. The longest run wins.
export function columnStrip(lines){
  const mid=b=>b.y+b.h/2, letters=lines.filter(b=>/^[A-H]$/.test(b.text)&&b.y<.45);
  let best=null, most=2;
  for(const b of letters){
    const row=letters.filter(a=>Math.abs(mid(a)-mid(b))<.01).sort((a,c)=>a.x-c.x), run=[];
    row.forEach((a,i)=>run[i]=1+Math.max(0,...row.slice(0,i).map((c,k)=>c.text<a.text?run[k]:0)));
    const n=Math.max(...run);
    if(n>most){most=n;best=b}
  }
  return best;
}

// Read the filter buttons in the heading row from their shape. A triangle is an
// idle button. A funnel, a wide top on a thin stem, marks a filtered column.
// Returns one character per button from left to right, 1 for a funnel.
export function filterButtons(image,lines){
  const {data,width:w,height:h}=image, mid=b=>b.y+b.h/2;
  const strip=columnStrip(lines);
  if(!strip)return '';
  const ys=lines.filter(b=>b.x<.1&&mid(b)>mid(strip)+.012).map(mid).sort((a,b)=>a-b);
  const gaps=ys.slice(1).map((v,i)=>v-ys[i]).filter(d=>d>.012&&d<.05).sort((a,b)=>a-b);
  if(gaps.length<2)return '';
  const pitch=gaps[gaps.length>>1]*h, green=(x,y)=>data[4*(y*w+x)+1];
  const x0=Math.round(w*.02), W=w-x0;
  // The heading row starts where the dark column strip ends.
  let y0=Math.round(mid(strip)*h);
  const last=y0+Math.round(pitch*1.6), from=Math.round(strip.x*w);
  for(;y0<last;y0++){
    let light=0;
    for(let i=0;i<40;i++)if(green(Math.min(w-1,from+i*4),y0)>150)light++;
    if(light>22)break;
  }
  const H=Math.min(h,Math.round(y0+pitch*.95))-y0;
  if(y0>=last || H<8)return '';
  // A selected heading is gray, and its button can blend into the glyph. Read it at two
  // levels and keep the one that shows more buttons.
  const readings=[155,130].map(level=>glyphs((x,y)=>{
    const i=4*((y+y0)*w+x+x0);return data[i+1]<level && data[i+1]<=data[i]+12;
  },(x,y)=>green(x+x0,y+y0),W,H,pitch));
  return readings[1].length>readings[0].length?readings[1]:readings[0];
}

function glyphs(ink,shade,W,H,pitch){
  const seen=new Uint8Array(W*H), found=[];
  for(let start=0;start<W*H;start++){
    if(seen[start] || !ink(start%W,Math.floor(start/W)))continue;
    const queue=[start], rows=[];
    let dark=255, left=W, right=0;
    seen[start]=1;
    while(queue.length){
      const c=queue.pop(), x=c%W, y=Math.floor(c/W);
      dark=Math.min(dark,shade(x,y));left=Math.min(left,x);right=Math.max(right,x);
      const r=rows[y]??=[x,x];r[0]=Math.min(r[0],x);r[1]=Math.max(r[1],x);
      for(const [X,Y] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]])
        if(X>=0 && Y>=0 && X<W && Y<H && !seen[Y*W+X] && ink(X,Y)){seen[Y*W+X]=1;queue.push(Y*W+X)}
    }
    const wide=right-left+1;
    // Title text is black and the glyphs are gray.
    if(dark<70 || wide<5 || wide>pitch*.8)continue;
    const runs=rows.filter(Boolean).map(r=>r[1]-r[0]+1), n=runs.length;
    const top=Math.max(...runs.slice(0,3)), falls=runs.slice(2).every((v,i)=>v<=runs[i+1]);
    const stem=runs.slice(-3).every(v=>v<=Math.max(1,top*.45));
    if(n>=6 && top===wide && stem && n>=wide*.9)found.push([left,1]);
    else if(n>=3 && n<=6 && top===wide && falls && runs[n-1]<=wide*.5 && wide>=n*1.4)found.push([left,0]);
  }
  return found.sort((a,b)=>a[0]-b[0]).map(f=>f[1]).join('');
}
