import { PaddleOCR } from './vendor/official.mjs';
import { boxes } from './boxes.mjs';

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
    if(cache.size>=5)cache.delete(cache.keys().next().value);
    cache.set(key,lines);
    postMessage(lines);
  } catch (error) { postMessage({error:error.message || String(error)}); }
};
