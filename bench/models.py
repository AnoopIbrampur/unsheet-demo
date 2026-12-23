"""Download benchmark inputs into a scratch directory. Verify before staging."""
from pathlib import Path
import json,hashlib,subprocess
assets=json.loads(Path('bench/results/assets.json').read_text())
official='https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/'
ppu='https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/main/'
Path('models').mkdir(exist_ok=True)
for file,meta in assets.items():
 if not file.startswith('models/'):continue
 name=Path(file).name
 base=official if 'v6' in name else ppu+('detection/' if 'det_infer' in name else 'recognition/multi/en/v5/')
 data=subprocess.check_output(['curl','-fsSL','--retry','3',base+name])
 if hashlib.sha256(data).hexdigest()!=meta['sha256']:raise ValueError(name)
 Path(file).write_bytes(data)
