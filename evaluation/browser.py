"""Isolated loopback server and one browser process per recording."""
from contextlib import contextmanager
from pathlib import Path
import json, os, subprocess, tempfile, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT.parent / 'unsheet'

class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

@contextmanager
def serve():
    with tempfile.TemporaryDirectory() as temp:
        site = Path(temp) / 'unsheet-demo'
        site.mkdir()
        for file in ['engine','vendor','samples','index.html','mark.svg','bridge.py',
                     'style.css','reader.css','reader.js','reader.worker.js','ocr.worker.js',
                     'pipeline.mjs','boxes.mjs','filters.mjs']:
            (site/file).symlink_to(ROOT/file)
        with ThreadingHTTPServer(('127.0.0.1',0),lambda *a: Static(*a,directory=temp)) as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            try:
                yield f'http://127.0.0.1:{server.server_port}/unsheet-demo/'
            finally:
                server.shutdown()

def capture(base, sheet, video, dest):
    if dest.exists():
        raise FileExistsError(dest)
    try:
        subprocess.run(['node',ROOT/'evaluation/capture.cjs',sheet,video,dest],
                       env=dict(os.environ,BASE=base),timeout=390,check=True)
    except (subprocess.SubprocessError, OSError) as exc:
        if not dest.exists():
            dest.write_text(json.dumps({'error':str(exc),'events':[]}))
        else:
            dest.with_suffix('.failure').write_text(str(exc))
