"""Run browser tests on an ephemeral, loopback-only Pages-style mount."""
import os
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Cancelling the read closes pending asset requests.

    def log_message(self, *args):
        pass


with tempfile.TemporaryDirectory() as root:
    (Path(root)/'unsheet-demo').symlink_to(Path.cwd(), target_is_directory=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), lambda *args: Handler(*args, directory=root)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        os.environ['BASE'] = f'http://127.0.0.1:{server.server_port}/unsheet-demo/'
        try:
            script = 'warm' if '--warm' in sys.argv else 'cutoff' if '--cutoff' in sys.argv else 'release'
            subprocess.run(['node',f'tests/{script}.cjs'], check=True)
        finally:
            server.shutdown()
