"""Existing recordings only. No real-world data is read by this command."""
from browser import APP, ROOT, capture, serve
from pathlib import Path
import sys, subprocess, json

def prepare(dest):
    for key in ['formula','excel','sales','complex','advanced','stock','tiers','excel-filter','freight']:
        fixture = key in ('excel-filter','freight')
        clip = APP/(f'tests/browser/fixtures/{key}.mp4' if fixture else f'docs/media/{key}-recording.mp4')
        folder = dest/key
        folder.mkdir()
        data=json.loads(subprocess.check_output(['node','-e',
            'console.log(JSON.stringify(require("./bench/truth.cjs")({id:process.argv[1]},process.argv[2])))',key,APP],cwd=ROOT))
        (folder/'input.csv').write_text(data['csv']['input'])
        (folder/'expected.csv').write_text(data['expectedCSV'])
        yield folder,clip

if __name__=='__main__':
    dest=Path(sys.argv[1]).resolve()
    dest.mkdir()
    with serve() as base:
        for folder,clip in prepare(dest):
            print('Reading',folder.name,flush=True)
            capture(base,folder/'input.csv',clip,folder/'raw.json')
