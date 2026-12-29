import { PaddleOCR } from './vendor/official.mjs';
import { boxes } from './boxes.mjs';
import { columnStrip, filterButtons } from './filters.mjs';

const asset = path => new URL('./vendor/' + path, import.meta.url).href;
let ocr;
// Per-recording only. Identical snapshots at different timestamps still
// contribute separate observations without repeating the model inference.
const cache = new Map();
function region(ctx,w,h) {
  if(w<900 || h<500) return [0,0,w,h];
  const pixels=ctx.getImageData(0,0,w,h).data;
  // Find the transition between the column strip and a light worksheet.
  // Only crop a full-width strip. An open pane or an unclear grid stays intact.
  const at=(x,y)=>pixels[(y*w+x)*4+1];
  let top=0;
  for(let y=Math.floor(.15*h);y<.42*h;y++){
    let dark=0,light=0;
    for(let i=1;i<=25;i++){
      const x=Math.floor(i*w/26);
      if(at(x,y)<100)dark++;
      if(at(x,y+6)>185)light++;
    }
    if(dark>=23 && light>=21)top=y+5;
  }
  if(!top)return [0,0,w,h];
  let right=Math.ceil(w*.52), bottom=Math.ceil(h*.53);
  for(let y=top+3;y<h*.9;y++){
    let n=0,last=0;
    for(let x=Math.floor(w*.04);x<w*.99;x++){
      if(at(x,y)<140){last=x;n++}
    }
    if(n>2){
      right=Math.max(right,last+34);
      bottom=Math.max(bottom,y+40);
    }
  }
  if(right>w*.86 || bottom>h*.9)return [0,0,w,h];
  // Keep the formula bar, worksheet headings and all occupied tracks.
  const y=Math.max(0,top-Math.ceil(h*.095));
  return [0,y,right,bottom-y];
}
self.onmessage = async ({data}) => {
  try {
    if (data.init) {
      ocr = await PaddleOCR.create({
        worker:{createWorker:()=>new Worker(asset('worker-entry-C9UNuyOJ.js'), {type:'module'})},
        ortOptions:{backend:'wasm',numThreads:1,wasmPaths:asset('')},
        textDetectionModelName:'PP-OCRv6_tiny_det',
        textRecognitionModelName:'PP-OCRv6_tiny_rec',
        textDetectionModelAsset:{url:asset('PP-OCRv6_tiny_det_onnx_infer.tar')},
        textRecognitionModelAsset:{url:asset('PP-OCRv6_tiny_rec_onnx_infer.tar')}
      });
      return postMessage(true);
    }
    const key=(data.zoom?'z':'n')+data.image;
    if(cache.has(key))return postMessage(cache.get(key));
    const bytes = Uint8Array.from(atob(data.image), c=>c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], {type:'image/jpeg'}));
    const scale = data.zoom ? 1.5 : 1;
    const canvas = new OffscreenCanvas(bitmap.width * scale, bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    const w=canvas.width,h=canvas.height;
    const [x,y,width,height]=data.zoom?[0,0,w,h]:region(canvas.getContext('2d'),w,h);
    const target = new OffscreenCanvas(width,height);
    target.getContext('2d').drawImage(canvas,-x,-y);
    const [result] = await ocr.predict(target.transferToImageBitmap());
    const lines=boxes(result.items,width,height).map(b=>({...b,
      x:(x+b.x*width)/w,y:(y+b.y*height)/h,w:b.w*width/w,h:b.h*height/h}));
    if(!data.zoom)await refine(canvas,lines,async crop=>{
      const [pass]=await ocr.predict(crop.transferToImageBitmap());
      return boxes(pass.items,crop.width,crop.height);
    });
    if(cache.size>=5)cache.delete(cache.keys().next().value);
    cache.set(key,lines);
    postMessage(lines);
  } catch (error) { postMessage({error:error.message || String(error)}); }
};

// Re-read suspicious vertical merges with whitespace between worksheet rows.
// Require geometric support or fresh recognition for each replacement.
async function refine(canvas,lines,predict) {
  const {width:w,height:h}=canvas;
  const center=b=>b.y+b.h/2;
  const strip=columnStrip(lines);
  if(!strip)return;
  const buttons=filterButtons(canvas.getContext('2d').getImageData(0,0,w,h),lines);
  if(buttons)strip.filters=buttons;
  const top=center(strip);
  for(const b of lines){
    if(center(b)>top+.015 && center(b)<top+.052 && b.text.length===1 && b.x>.05
       && funnel(canvas,b))b.filterControl=true;
  }
  const ids=lines.filter(b=>b.x<.035 && center(b)>top+.035 && b.h<.045 && /[a-z]/i.test(b.text));
  await rereadEdges(canvas,lines,top,ids,predict);
  for(const b of lines.filter(b=>b.x>.05 && b.h>.044 && b.w<.05 && /^\d+$/.test(b.text)).slice(0,3)){
    const rows=ids.map(center).filter(y=>y>b.y && y<b.y+b.h).sort((a,b)=>a-b);
    if(rows.length<2 || rows.length>4)continue;
    const pitch=(rows.at(-1)-rows[0])/(rows.length-1);
    if(pitch<.017 || pitch>.042 || b.h<1.65*pitch)continue;
    // A narrow, high-confidence vertical read can be unstacked only
    // when every aligned cell has one isolated digit-sized ink footprint.
    if(b.text.length===rows.length && b.confidence>.95 && b.w*w<pitch*h &&
       rows.every(y=>singleGlyph(canvas,b,y,pitch))){
      lines.splice(lines.indexOf(b),1,...rows.map((y,i)=>({...b,text:b.text[i],
        y:y-pitch/2,h:pitch})));
      continue;
    }
    for(const scale of [3,2]){
      const width=Math.ceil(.065*w*scale), height=Math.round(pitch*h*scale);
      const crop=new OffscreenCanvas(width,height*2*rows.length);
      const ctx=crop.getContext('2d');
      ctx.fillStyle='white';
      ctx.fillRect(0,0,crop.width,crop.height);
      rows.forEach((y,i)=>ctx.drawImage(canvas,(b.x+b.w/2-.0325)*w,(y-.46*pitch)*h,
        .065*w,.92*pitch*h,0,(2*i+.5)*height,width,height));
      // Strip green selection strokes from the magnified strip only.
      const patch=ctx.getImageData(0,0,crop.width,crop.height);
      const px=patch.data;
      for(let i=0;i<px.length;i+=4){
        if(px[i+1]>px[i]+12 && px[i+1]>px[i+2]+5)px[i]=px[i+1]=px[i+2]=255;
      }
      ctx.putImageData(patch,0,0);
      const found=await predict(crop);
      const values=rows.map((_,i)=>found.filter(a=>Math.abs(center(a)*2*rows.length-2*i-1)<.5
        && /^\d+$/.test(a.text) && a.confidence>.85 && Math.abs(a.x+a.w/2-.5)<.2));
      if(values.every(v=>v.length===1)){
        lines.splice(lines.indexOf(b),1,...rows.map((y,i)=>({...b,text:values[i][0].text,
          confidence:values[i][0].confidence,y:y-pitch/2,h:pitch})));
        break;
      }
    }
  }
  if(top<.1 || lines.some(b=>b.text.includes('=')) ||
     !lines.some(b=>b.x<.04 && /^\$?[A-Z]+\$?\d+$/.test(b.text) && center(b)<top))return;
  const y=top-.059;
  const bar=new OffscreenCanvas(w,Math.ceil(.046*h*2));
  const ctx=bar.getContext('2d');
  ctx.filter='invert(100%)';
  ctx.drawImage(canvas,.10*w,y*h,.5*w,.046*h,0,0,bar.width,bar.height);
  for(const a of await predict(bar)){
    if(a.confidence>.8 && /=\w+\(/i.test(a.text))lines.push({...a,x:.1+a.x*.5,y:y+a.y*.046,w:a.w*.5,h:a.h*.046});
  }
}

// An active Excel dropdown has a wide funnel tapering to a stem, with
// a separate small arrow to its lower left. A plain triangle lacks the stem.
function funnel(canvas,b) {
  const {width:w,height:h}=canvas;
  const W=Math.round(b.w*w),H=Math.round(b.h*h);
  if(W<12 || H<12 || W>40 || H>40)return false;
  const pix=canvas.getContext('2d').getImageData(Math.round(b.x*w),Math.round(b.y*h),W,H).data;
  const ink=(x,y)=>pix[4*(y*W+x)+1]<180;
  for(let y=Math.floor(.2*H);y<.48*H;y++){
    for(let x=Math.floor(.48*W);x<.77*W;x++){
      const d=Math.max(2,Math.round(.13*W)), low=y+Math.round(.28*H);
      if([0,-d,d].every(i=>ink(x+i,y)) && ink(x,low) && ink(x,low-2)
         && !ink(x-d,low) && !ink(x+d,low) && ink(x-2*d,low))return true;
    }
  }
  return false;
}

function singleGlyph(canvas,b,y,pitch){
  const H=Math.round(pitch*canvas.height), W=Math.round(b.w*canvas.width);
  const pixels=canvas.getContext('2d').getImageData(Math.round(b.x*canvas.width),
      Math.round(y*canvas.height-H/2),W,H).data;
  let left=W,right=-1,top=H,bottom=-1;
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    if(pixels[4*(j*W+i)+1]>=110)continue;
    left=Math.min(left,i);right=Math.max(right,i);
    top=Math.min(top,j);bottom=Math.max(bottom,j);
  }
  return left>0 && right<W-1 && top>0 && bottom<H-1 &&
    right-left<.5*H && bottom-top>.32*H && bottom-top<.75*H;
}
// A fill handle can be decoded as a trailing digit. Re-read only numeric
// cells touching a green vertical selection edge, using the original pixels.
async function rereadEdges(canvas,lines,top,ids,predict){
  const w=canvas.width,h=canvas.height;
  const p=canvas.getContext('2d').getImageData(0,0,w,h).data;
  const mid=b=>b.y+b.h/2;
  const ys=ids.map(mid).sort((a,b)=>a-b);
  const gaps=ys.slice(1).map((v,i)=>v-ys[i]).filter(d=>d>.015 && d<.05).sort((a,b)=>a-b);
  if(gaps.length<2)return;
  const pitch=gaps[Math.floor(gaps.length/2)];
  const green=i=>p[i+1]>p[i]+10 && p[i+1]>p[i+2]+3;
  // The familiar signs of a border go first. Other uncertain digits have their own limit,
  // so they can never use up the attempts a clear case needs.
  const usual=b=>!/[lI]$/.test(b.text) && (b.h>=pitch*1.45 || /[1!.\]|:]$/.test(b.text));
  const unsure=b=>!usual(b) && (b.confidence<.9 || /[lI]$/.test(b.text));
  const queue=[usual,unsure].map(kind=>lines.filter(b=>b.x>=.08 && mid(b)>=top+.04
    && /^-?\d+[!.\]|1:lI]?$/.test(b.text) && b.h<=pitch*2.15 && kind(b)));
  for(const group of queue){
   let attempts=0;
   for(const b of group){
    const row=ys.find(y=>Math.abs(y-mid(b))<pitch*.42);
    if(!row)continue;
    const Y=Math.round(row*h), H=Math.round(h*pitch*.45);
    const left=Math.round(b.x*w)-3, right=Math.round((b.x+b.w)*w);
    if(Y-H<0 || Y+H>=h || right+4>=w)continue;
    let edge=0;
    for(let x=right+3;x>Math.max(left+5,right-15);x--){
      let hits=0;
      for(let y=Y-H;y<=Y+H;y++)if(green(4*(y*w+x)))hits++;
      if(hits>H*.8)edge=x;
    }
    if(!edge || ++attempts>4)continue;
    edge-=1;
    const block=new OffscreenCanvas(edge-left,2*H);
    const ctx=block.getContext('2d');
    ctx.drawImage(canvas,-left,H-Y);
    const pix=ctx.getImageData(0,0,block.width,block.height);
    for(let i=0;i<pix.data.length;i+=4){
      const v=pix.data[i+1]>pix.data[i]+10?255:pix.data[i+1];
      pix.data[i]=pix.data[i+1]=pix.data[i+2]=v>145?255:v;
    }
    ctx.putImageData(pix,0,0);
    for(const scale of [3,4]){
      const tile=new OffscreenCanvas(block.width*scale+60,block.height*scale+40);
      const c=tile.getContext('2d');
      c.fillStyle='white';c.fillRect(0,0,tile.width,tile.height);
      c.drawImage(block,30,20,block.width*scale,block.height*scale);
      const found=await predict(tile);
      if(found.length!==1 || found[0].confidence<.9 || !/^-?\d+$/.test(found[0].text))continue;
      const value=found[0].text;
      if(value===b.text)break;
      const collapsed=b.h>=pitch*1.45 && found[0].confidence>.98 &&
        value.length===b.text.length+1 && value.slice(0,-1)===b.text && value.at(-1)===b.text.at(-1);
      if(collapsed || b.text===value+'1' || (b.text.slice(0,-1)===value && (group===queue[1] || /[!.\]|:]$/.test(b.text)))){
        b.text=value;b.confidence=found[0].confidence;
        break;
      }
    }
   }
  }
}
