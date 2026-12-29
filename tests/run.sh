#!/bin/sh
set -eu
python3 tests/serve.py
python3 tests/serve.py --cutoff
