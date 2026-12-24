# Browser verification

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

The second clip has a warning on its opening overview at 0.5 seconds. The output comparison includes every header, row, column and displayed value. Correct output on these examples does not establish general accuracy. The scroll-gap path uses the upstream one-pass strategy and is not exercised by the two successful clips.


## Phase 3

Set FFMPEG to an H.264-capable executable to include the MOV and blank-clip tests. For screenshots set ARTIFACTS to an existing folder outside the site. Run sh tests/run.sh, followed by python3 tests/serve.py --warm for a separate cache-enabled pass. The routed tests disable Chrome caching. The warm pass runs with reduced motion and samples a 25 ms main-thread timer. This is a responsiveness check, not a guarantee on other hardware.

The personal-file test selects development media through the same file inputs a visitor uses. It changes Open to Closed and verifies the exported CSV. It tries a missing-column file, then applies the corrected workflow to independent XLSX and CSV inputs. It also tests a remuxed H.264 MOV and blank footage. The first worksheet is used and the preview shows up to 100 rows. Downloads contain the complete result. Decoding other MOV codecs depends on the browser.

The page allows blob images solely to display local JPEG frame thumbnails. The connection policy remains same-origin. No upload or persistence endpoint is used.
