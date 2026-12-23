import json,hashlib,gzip,statistics,math
from pathlib import Path as P
dest=P('bench/results')
def read(path):return json.loads(P(path).read_text())
def save(name,data):(dest/name).write_text(json.dumps(data,indent=2)+'\n')
assets={}
for path in sorted({l.split('GET /')[1].split()[0] for l in P('http.log').read_text().splitlines() if 'GET /' in l and ' 200 ' in l}):
 if path=='empty.html':continue
 group='common'
 if 'tesseract' in path:group='tess'
 elif 'onnxruntime' in path or path=='bench/ocr.js':group='both Paddle'
 elif 'v6' in path or 'official' in path or '@paddleocr' in path:group='official'
 elif 'ppu' in path or path.startswith('models/'):group='ppu'
 data=P(path).read_bytes()
 assets[path]=dict(group=group,bytes=len(data),sha256=hashlib.sha256(data).hexdigest())
save('assets.json',assets)
summary={}
for m in ['official','ppu','tess']:
 raw={p.name:read(p) for p in sorted(P('raw-'+m).glob('*.json'))}
 (dest/(m+'.json.gz')).write_bytes(gzip.compress(json.dumps(raw).encode(),mtime=0))
 size=sum(a['bytes'] for a in assets.values() if a['group'] in ['common',m] or m!='tess' and a['group']=='both Paddle')
 for mode in ['first','fixed']:
  key=m+'-'+mode
  path=key+'.json'
  rows=read(path)
  assert len(rows)==159
  (dest/path).write_bytes(P(path).read_bytes())
  sample=m+('-fixed' if mode=='fixed' else '')+'-peak.json'
  mem=read(sample)
  save(sample,mem)
  times=sorted(t for r in rows for t in r['times'])
  stats={}
  for name,subset in [('generated',rows[9:]),('media',rows[:7]),('fixtures',rows[7:9])]:
   n=sum(r['screens'] for r in subset)
   correct=sum(r['match'] for r in subset)
   wrong=sum(r['draft'] and not r['match'] for r in subset)
   stats[name]=[n-sum(len(r['errors']) for r in subset),n,correct,wrong,len(subset)-correct-wrong]
  stats.update(frames=len(times),median=round(statistics.median(times)),p95=round(times[math.ceil(.95*len(times))-1]),MiB=round(size/2**20,2),peakMiB=round(max(mem['peak'],raw['memory.json']['peak'])/1024))
  summary[key]=stats
  print(key,*stats.values())
save('summary.json',summary)
