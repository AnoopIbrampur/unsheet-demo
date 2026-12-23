"""From a scratch directory next to generated.jsonl, stage the app's tracked sources."""
from pathlib import Path
import json,sys,hashlib,subprocess
root=Path(sys.argv[1]).resolve()
def git(*args):return subprocess.check_output(['git','-C',root,*args])
rev=git('rev-parse','HEAD').decode().strip()
files={}
for name in ['unsheet/'+s+'.py' for s in '__init__ engine providers guided intake excel_evidence pivot_evidence macro_evidence lookups formulas local_vision mac_vision'.split()]+['web/frames.js']:
 data=git('show',rev+':'+name)
 p=Path('stage')/name
 p.parent.mkdir(exist_ok=True,parents=True)
 p.write_bytes(data)
 files[name]=hashlib.sha256(data).hexdigest()
Path('manifest.json').write_text(json.dumps(dict(commit=rev,files=files),indent=2))
sys.path.insert(0,str(root))
from benchmarks.cases import cases
allcases=[*cases(),*cases(True)]
for line in Path('generated.jsonl').open():
 rec=json.loads(line)
 allcases[rec['id']]['frames']=rec['frames']
assert len(allcases)==150 and all(c['frames'] for c in allcases)
Path('tasks.json').write_text(json.dumps(allcases))
