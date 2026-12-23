# Browser OCR development benchmark

Chrome 159.0.8154.113 on macOS, Playwright 1.57.0, single-threaded WASM, Pyodide 314.0.8. The official library uses PP-OCRv6 tiny. PPU uses v5 English mobile with ONNX Runtime Web 1.31.1. Tesseract uses English best_int and sparse text mode.

|Engine and pass|Generated exact /450|Generated outputs /150|Media exact /30|Media outputs /7|Fixtures exact /6|Fixture outputs /2|Median and p95 ms|MiB|Sampled RSS MiB|
|---|---:|---|---:|---|---:|---|---|---:|---:|
|Official 0.4.2 first|450|150/0/0|22|4/0/3|4|1/0/1|317, 827|69.06|1780|
|Official revised|450|150/0/0|24|4/0/3|4|1/0/1|317, 939|69.06|1672|
|PPU 6.12.0 first|97|7/59/84|6|0/1/6|1|0/1/1|490, 1202|54.28|2125|
|PPU revised|97|7/59/84|6|0/1/6|1|0/1/1|490, 1202|54.28|1315|
|Tesseract 7.0.0 first|448|148/0/2|9|2/0/5|3|0/1/1|75, 257|19.82|1248|
|Tesseract revised|448|148/0/2|9|2/0/5|3|0/1/1|75, 257|19.82|1073|

Output triples count correct, wrong draft and no draft in that order. Exact means matching the interpreted action fields including case and punctuation, excluding unrelated workbook text. Generated cases compare all three fields within the corresponding two-second interval. See truth.cjs for the manually labeled actions on the nine clips. Six overview or repeated frames have no label. Output compares parsed table structures after real review and execution, without human edits. A correct table does not guarantee correct steps.

Recommend official PaddleOCR. Sales, formula, excel, advanced and the freight fixture passed. Complex and excel-filter picked up stray text after a formula. Tiers and stock lost VBA evidence. Official retained =VLOOKUP(C2,Rates!$A$2:$B$4,2,TRUE) including punctuation while Tesseract lost the leading =VL. Official kept the quotes but read Range("A1") as Range("Al"), Criteria1 as Criterial and CleanOrders as clean0rders. Field:=5 survived on stock across all three. No general S/5 substitution is justified.

The revised adapter separates joined VBA loop tokens when a visible Cells reference supports the variable, normalizes a minus sign and checks suspicious ranges against a 1.5x reread at the same position. This recovered two stock screens but no new correct tables. Prefer the first pass for now. These clips and simulations are development data. Unfamiliar Excel accuracy remains unknown.

Timing uses cached original JPEG-to-box wall times including browser transport plus adaptation and any enlarged retries. Gap frames count separately. There were 494 samples for each Paddle pipeline and 492 for Tesseract. Initialization, Python execution and video sampling are excluded. Engines shared the machine under load. The revised run reuses readings with fresh OCR for misses. RSS sums sampled Chrome processes including baseline and shared pages, taking the larger peak across capture and scoring. Cache reuse changes memory demand. These are indicative measurements only. Download counts unique local asset bytes including Python and runtime before HTTP compression, excluding clips, harness HTML and Playwright injection. See results/assets.json for SHA-256 and sizes. No third-party binaries are distributed here. License and notice checks remain required before shipping.

## Repeat in an empty scratch directory

Set APP and DEMO to absolute checkout paths. Use the upstream revision in manifest.json, set UNSHEET_CHROME_PATH and FFMPEG to the executables and use a fresh scratch copy for each benchmark. Downloads occur during preparation. Browser requests are restricted to localhost.

```sh
set -e
cp -R "$DEMO/bench" .
cp bench/package*.json .
npm ci
npm install --prefix tools esbuild@0.28.2 playwright@1.57.0
export NODE_PATH="$PWD/tools/node_modules"
python3 bench/models.py
bash bench/bundle.sh
(cd "$APP" && node tests/browser/benchmark.cjs && node tests/browser/benchmark.cjs --holdout) > generated.jsonl
python3 bench/prepare.py "$APP"
touch empty.html
python3 -m http.server 8764 --bind 127.0.0.1 >http.log 2>&1 &
server=$!
trap 'kill "$server"' EXIT
sleep 1
node bench/media.cjs "$APP"
for m in official ppu tess; do
 node bench/run.cjs "$m" "$APP"
 node bench/run.cjs "$m" "$APP" --score
 node bench/run.cjs "$m" "$APP" --score --fixed
done
python3 bench/report.py
```

The serial recipe minimizes contention. Expect timing differences. The gzipped JSON files contain raw boxes, confidence and capture times keyed by frame. The six score files preserve every reading, error index, draft status and executed output. The summary arrays give exact count, screen count, correct, wrong and missing drafts.
