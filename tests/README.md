# Phase 2 verification

Run from the demo root with the sibling unsheet checkout at the commit in engine/manifest.json. The owner requested copying these specific sources and samples into this branch. No blanket license on either project is implied.

Use Node with Playwright 1.57.0 installed outside the site and visible via NODE_PATH. Set UNSHEET_CHROME_PATH to a Chromium executable with H.264 support. Python 3 provides the loopback server and independent CSV comparison.

```sh
node --test tests/unit.mjs
sh tests/run.sh
```

The server mounts only this checkout at /unsheet-demo/ without isolation headers. The browser test reads table cells from the rendered result. Expected data stays in the test process. The same four orders drive both clips. The substitution test intercepts only video bytes and keeps the original filename, sample selection and input. A separate corrupt-video check ensures failure leaves no steps. Context routing blocks and records off-origin requests.

To record the two visible runs, set FFMPEG to the executable and run the following. Capture mode excludes the fault injection tests. Chrome supplies the JPEGs and their timestamps.

```sh
frames=$(mktemp -d)
CAPTURE="$frames" sh tests/run.sh
python3 tests/capture.py "$frames" ../Unsheet-Phase-2.mp4
```

The UI is limited to these two development samples. The second clip has a warning on its opening overview at 0.5 seconds. The output comparison includes every header, row, column and displayed value. Correct output on these examples does not establish general accuracy. The scroll-gap path uses the upstream one-pass strategy and is not exercised by the two successful clips.
