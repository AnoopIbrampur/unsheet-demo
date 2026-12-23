set -e
echo 'export {PaddleOcrService} from "ppu-paddle-ocr/web";import * as ort from "onnxruntime-web";export {ort}' > ppu.js
tools/node_modules/.bin/esbuild ppu.js node_modules/@paddleocr/paddleocr-js/dist/index.mjs --bundle --external:fs --external:path --format=esm --platform=browser --entry-names=[name] --outdir=. --out-extension:.js=.mjs
mv index.mjs official.mjs
