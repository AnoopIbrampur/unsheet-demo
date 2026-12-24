"""Mux Chrome screencast JPEGs at original wall time into a silent MP4."""
from pathlib import Path
import os, subprocess, sys
directory = Path(sys.argv[1]).resolve()
frames = sorted(directory.glob('*.jpg'))
def timestamp(path):
    return float(path.name.split('-')[0])
with (directory/'capture.txt').open('w') as out:
    for frame,next_frame in zip(frames,frames[1:]):
        print(f"file '{frame.name}'",file=out)
        print(f'duration {timestamp(next_frame)-timestamp(frame):.6f}',file=out)
    print(f"file '{frames[-1].name}'\nduration 2\nfile '{frames[-1].name}'",file=out)
subprocess.run([os.environ['FFMPEG'],'-y','-loglevel','error','-f','concat','-i',directory/'capture.txt',
                '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=24','-c:v','libx264','-crf','17','-pix_fmt','yuv420p',
                '-movflags','+faststart',sys.argv[2]],check=True)
