# Browser release checks

Run from the repository root. Use Node, Playwright 1.57.0 and desktop Chrome with H.264 decoding. Make Playwright available through NODE_PATH if installed outside this checkout. Set UNSHEET_CHROME_PATH to the Chrome executable.

```sh
node --test tests/unit.mjs
PYTHONPATH=.:engine python3 tests/test_terminal.py
python3 -m unittest discover -s evaluation
sh tests/run.sh
```

The last command mounts the site under /unsheet-demo/ on a loopback server. It runs both fictional recordings and compares every displayed cell with the CSV fixtures in this directory. The expected tables stay outside the reader. The test rejects off-origin requests and non-GET requests. To verify the public deployment directly, run `node tests/release.cjs` without setting BASE.

The older browser.cjs, personal.cjs and warm.cjs scripts document the previous sample set. They depend on the previous UI and are not current release checks.
