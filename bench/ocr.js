const root=location.origin, wasm=root+'/node_modules/onnxruntime-web/dist/';
const file=s=>root+'/models/'+s;
async function init(engine){
 if(engine==='ppu'){
  const {PaddleOcrService,ort}=await import('/ppu.mjs');
  ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=wasm;
  const service=new PaddleOcrService({session:{executionProviders:['wasm']},model:{
   detection:file('PP-OCRv5_mobile_det_infer.ort'),recognition:file('en_PP-OCRv5_mobile_rec_infer.ort'),
   charactersDictionary:file('ppocrv5_en_dict.txt')}});
  await service.initialize();
  return canvas=>service.recognize(canvas);
 }
 const {PaddleOCR}=await import('/official.mjs');
 const ocr=await PaddleOCR.create({worker:{createWorker:()=>new Worker('/node_modules/@paddleocr/paddleocr-js/dist/assets/worker-entry-C9UNuyOJ.js',{type:'module'})},ortOptions:{backend:'wasm',numThreads:1,wasmPaths:wasm},
 textDetectionModelName:'PP-OCRv6_tiny_det',textRecognitionModelName:'PP-OCRv6_tiny_rec',
 textDetectionModelAsset:{url:file('PP-OCRv6_tiny_det_onnx_infer.tar')},
 textRecognitionModelAsset:{url:file('PP-OCRv6_tiny_rec_onnx_infer.tar')}});
 return async canvas=>(await ocr.predict(canvas.transferToImageBitmap()))[0].items;
}
let run;
self.onmessage=async({data})=>{
 try{
 if(data.init){run=await init(data.init);postMessage(true);return}
 const img=await createImageBitmap(new Blob([Uint8Array.from(atob(data.image),c=>c.charCodeAt(0))],{type:'image/jpeg'}));
 const scale=data.zoom?1.5:1;
 const c=new OffscreenCanvas(img.width*scale,img.height*scale);
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();
 postMessage({w:c.width,h:c.height,raw:await run(c)});
 }catch(e){postMessage({error:String(e)+' '+e.stack})}
}
