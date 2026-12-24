import { PaddleOCR } from './vendor/official.mjs';
import { boxes } from './boxes.mjs';

const asset = path => new URL('./vendor/' + path, import.meta.url).href;
let ocr;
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
    const bytes = Uint8Array.from(atob(data.image), c=>c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], {type:'image/jpeg'}));
    const scale = data.zoom ? 1.5 : 1;
    const canvas = new OffscreenCanvas(bitmap.width * scale, bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    const [result] = await ocr.predict(canvas.transferToImageBitmap());
    postMessage(boxes(result.items,canvas.width,canvas.height));
  } catch (error) { postMessage({error:error.message || String(error)}); }
};
