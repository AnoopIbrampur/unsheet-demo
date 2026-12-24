# Local runtime notices

Redistribution is permitted under the included licenses. Retain these notices and license texts with the files. No model weights were modified.

* PaddlePaddle Authors, [PaddleOCR JS 0.4.2](https://www.npmjs.com/package/@paddleocr/paddleocr-js/v/0.4.2) and PP-OCRv6 tiny [detection](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_det) and [recognition](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_rec) ONNX exports, Apache 2.0 (licenses/paddle.txt). The SDK entry was bundled with esbuild. Its worker is unchanged.
* OpenCV contributors and TechStark, Apache 2.0 (opencv.txt). Clipper by Angus Johnson 2010–2017, JavaScript port by Timo, Boost 1.0 (boost.txt). js-yaml, MIT (js-yaml.txt).
* Microsoft ONNX Runtime Web 1.31.1, MIT (onnx.txt and onnx-third-party.txt).
* Pyodide contributors, unmodified 314.0.8, MPL 2.0 (pyodide.txt). Corresponding source is available at https://github.com/pyodide/pyodide/tree/314.0.8 under the same terms. CPython 3.14, PSF and included notices (python.txt).

See manifest.json for SHA-256. To reproduce from the root, follow bench/README.md through bundle.sh in a scratch directory, then run scripts/vendor with that absolute directory. The script checks every runtime asset against the measured bytes. Run scripts/sync-engine with the commit from engine/manifest.json to refresh the app and recordings.
