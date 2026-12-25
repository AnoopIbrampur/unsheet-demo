"""Operator gates for a real cohort. Never send truth or split labels to the reader."""
import argparse
import hashlib
import json
import os
import re
from pathlib import Path
import subprocess
import tempfile

from browser import ROOT, capture, serve
from score import assist, load, normalize, report, score, table, unpack
from tasks import kit

SEED='unsheet-excel-2026-v1'
HERE=ROOT/'evaluation'
SPLIT=HERE/'split.json'
FREEZE=HERE/'freeze.json'
LOCK=HERE/'final-started.json'
IDS=[f'{i:02}' for i in range(1,21)]


def require(condition,message):
    if not condition:
        raise ValueError(message)


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()


def git(*args):
    return subprocess.check_output(['git','-C',ROOT,*args],text=True).strip()


def write(path,data):
    with path.open('x') as out:
        json.dump(data,out,indent=2,sort_keys=True)
        out.write('\n')


def partition(ids):
    order=sorted(ids,key=lambda key:hashlib.sha256((SEED+'/'+key).encode()).digest())
    return dict(dev=order[:8],final=order[8:])


def inventory(root):
    require(root.is_dir(),'Missing cohort')
    require(sorted(p.name for p in root.iterdir() if p.is_dir())==IDS,'Need exactly folders 01 through 20')
    content={}
    videos=set()
    for key in IDS:
        folder=root/key
        files=sorted(p for p in folder.iterdir() if not p.name.startswith('.'))
        require(not folder.is_symlink() and all(p.is_file() and not p.is_symlink() and p.stat().st_size for p in files),key+' invalid file')
        names={p.name for p in files}
        clips=names & {'recording.mp4','recording.mov'}
        require(len(clips)==1 and names-clips=={'input.csv','expected.xlsx','steps.json'},key+' needs exactly four confirmed files')
        content[key]={p.name:sha(p) for p in files}
        videos.add(content[key][next(iter(clips))])
    require(len(videos)==20,'Duplicate recording detected')
    return {'seed':SEED,'files':content,**partition(IDS)}


def duration(path):
    # Read container metadata only. No review, frame extraction or inference.
    info=subprocess.run([os.environ.get('FFMPEG','ffmpeg'),'-hide_banner','-i',path],
                        capture_output=True,text=True,timeout=15).stderr
    match=re.search(r'Duration: (\d+):(\d+):([\d.]+)',info)
    require(match and 'Video:' in info, 'Missing video metadata for '+path.name)
    h,m,s=map(float,match.groups())
    return h*3600+m*60+s


def seal(root):
    manifest=inventory(root)
    with tempfile.TemporaryDirectory() as tmp:
        reference=Path(tmp)/'reference'
        kit(reference)
        for key in IDS:
            folder=root/key
            require(sha(folder/'input.csv')==sha(reference/key/'input.csv'),key+' input changed')
            require(10 <= duration(next(folder.glob('recording.*'))) <= 40,key+' expected 10–40 seconds')
            truth=load(folder/'steps.json')
            require(truth==load(reference/key/'planned.json'),key+' check instructions and confirmed steps')
            normalize(truth['steps'])
            table(folder/'expected.xlsx')
    write(SPLIT,manifest)


def environment():
    js="""const p=require('playwright');(async()=>{
      const b=await p.chromium.launch({executablePath:process.env.UNSHEET_CHROME_PATH});
      console.log(JSON.stringify([b.version(),require('playwright/package.json').version,process.version]));
      await b.close()})()"""
    return json.loads(subprocess.check_output(['node','-e',js],text=True))


def hashes(folder,ids):
    return {key:sha(folder/key/'raw.json') for key in ids}


def evaluate(root,out,ids,assisted=False):
    rows=[]
    for key in ids:
        folder=root/key
        record=out/key/'raw.json'
        raw=load(record) if record.exists() else {'events':[],'error':'Missing capture'}
        if record.with_suffix('.failure').exists():
            raw['error']='Browser process failed'
        fixed=None
        if assisted and (record.parent/'edits.json').exists():
            patches=load(record.parent/'edits.json')
            fixed=assist(folder,unpack(raw)[0],patches)
            write(record.parent/'assisted.json',fixed)
        rows.append(score(key,raw,table(folder/'expected.xlsx'),load(folder/'steps.json')['steps'],fixed))
    target=out/'assisted' if assisted else out
    target.mkdir(exist_ok=True)
    report(rows,target)


def run(root,out,ids):
    out.mkdir(parents=True)
    with serve() as base:
        for key in ids:
            folder=root/key
            (out/key).mkdir()
            try:
                capture(base,folder/'input.csv',next(folder.glob('recording.*')),out/key/'raw.json')
            except Exception as exc:
                path=out/key/'raw.json'
                if not path.exists():
                    write(path,dict(error=str(exc),events=[]))
                else:
                    path.with_suffix('.failure').write_text(str(exc))
    write(out/'hashes.json',hashes(out,ids))
    evaluate(root,out,ids)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['seal','dev','freeze','final','assisted'])
    parser.add_argument('folder',type=Path)
    args=parser.parse_args()
    action,root=args.action,args.folder.resolve()
    require(not root.is_relative_to(ROOT) and not ROOT.is_relative_to(root),'Keep private files outside the site')
    require(git('branch','--show-current')=='real-reader','Check out real-reader')
    require(not git('status','--porcelain'),'Commit pending changes before this stage')
    if action=='seal':
        seal(root)
        return
    manifest=load(SPLIT)
    require(manifest==inventory(root),'The sealed inputs or split changed')
    dest=root.parent/(root.name+'-runs')
    dev,final=dest/'dev',dest/'final'
    if action=='dev':
        require(not FREEZE.exists(),'Reader already frozen')
        environment()
        run(root,dev,manifest['dev'])
        return
    if action=='freeze':
        require((dev/'scores.json').exists(),'Complete development first')
        require(hashes(dev,manifest['dev'])==load(dev/'hashes.json'),'Changed development evidence')
        write(FREEZE,dict(commit=git('rev-parse','HEAD'),split=sha(SPLIT),env=environment(),
                          dev=sha(dev/'hashes.json'),vendor=sha(ROOT/'vendor/manifest.json')))
        return
    frozen=load(FREEZE)
    allowed={'evaluation/freeze.json'}
    if action=='assisted':
        allowed.add('evaluation/final-started.json')
    changed=set(git('diff','--name-only',frozen['commit'],'HEAD').splitlines())
    require(changed==allowed and frozen['split']==sha(SPLIT),'Frozen tree or split changed')
    if action=='final':
        require(not final.exists() and not LOCK.exists(),'Final set already consumed')
        require(not git('log','-1','--format=%H','--','evaluation/final-started.json'),'Final reservation already exists in history')
        require(frozen['env']==environment(),'Browser or test runtime changed')
        # Reserve before opening any video. A crash cannot silently rerun the test.
        write(LOCK,dict(split=sha(SPLIT),freeze=sha(FREEZE)))
        git('add','evaluation/final-started.json')
        git('commit','-m','Reserve the sealed Excel cohort for its only unedited pass')
        run(root,final,manifest['final'])
    else:
        require(load(LOCK)==dict(split=sha(SPLIT),freeze=sha(FREEZE)),'Wrong reservation')
        require((final/'scores.json').exists() and hashes(final,manifest['final'])==load(final/'hashes.json'),'Raw results missing or changed')
        evaluate(root,final,manifest['final'],True)

if __name__=='__main__':
    main()
