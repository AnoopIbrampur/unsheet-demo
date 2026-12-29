# Unsheet browser reader

## Status and approval gates

- [x] 0. Inspect both repositories, verify the baseline and document the design.
- [x] 1. [Benchmark results](bench/README.md). Official PaddleOCR passed 4 of 7 media clips. Approved for Phase 2.
- [x] 2. [Browser pipeline and reproduction instructions](tests/README.md). Official PaddleOCR and Pyodide run locally. Both sample outputs matched. Approved for Phase 3.
- [x] 3. Personal uploads, frame review, editing, CSV and reruns. Verified at 1440, 1024 and 390 px. Local Chrome 159 took 2.6 seconds on initial loopback load, then 2.5 and 9.7 seconds with caching enabled. Maximum 25 ms timer interval was 30 ms. Both development samples matched, 5 unit checks and 170 upstream tests passed. Approved for Phase 4.
- [x] 4a. [Scorer](evaluation/README.md) and [20 recording tasks](REAL_RECORDINGS.md). Development-only run matched output and steps on 3 of 9 clips. Six had no runnable draft. No silent wrong results and no human attempts.
- [ ] 4b. Await Anoop’s 20 real Excel captures, untouched inputs, confirmed steps and Excel-saved answers. Seal and commit the split before reading. Develop on eight, freeze, evaluate twelve once and show every outcome. Stop.
- [ ] 5. Update documentation, site claims, CI and portfolio draft. Ask before merging or deploying.
- [ ] After explicit release approval, verify the deployed URL in a fresh browser profile.

Both existing sibling checkouts were clean and equal to fetched origin/main before branching.
Full app baseline `5602436cf92d2d0f4ea20f2f1916ca08aaaf7c38`. Demo baseline `163ddba1c34d6d8a521dda81533ea0c78006d88d`.
Phase 0 checks passed on this Mac, including 170 of 170 full-app tests and the demo JS syntax check. GitHub reports both repositories public.

## Evidence before interface work

Run the current stable releases of `@paddleocr/paddleocr-js`, `ppu-paddle-ocr` with `onnxruntime-web`, and `tesseract.js` via Playwright in real Chromium. Record exact package, runtime and model versions, language, configuration, machine and browser. Verify redistribution rights separately for each library, model, runtime and dependency before vendoring. Neither repository declares a general license. Document the owner's authorization for the shared first-party files separately from third-party notices.

Use the Phase 1 harness to stage byte-identical Git blobs from the pinned full app with a script and manifest. Promote that script to scripts/sync-engine in Phase 2. Reuse tests/browser/benchmark.cjs with FFmpeg for both the 108 standard and 42 dark-panel simulations. Its existing runner streams frames to native Python. Feed the identical sampled JPEGs to each browser worker and call the shared review path in Pyodide instead. Preserve sampling times. Never expose truth to OCR, interpretation or execution. Perfect-transcript parity is a control only.

| Development recording | Inputs in examples/datasets | Reference in examples/expected_outputs |
|---|---|---|
| sales-recording | recording.csv | recording.csv |
| formula-recording | formula.csv | formula.csv |
| excel-recording | formula.csv | excel.csv |
| complex-recording | formula.csv | complex.csv |
| advanced-recording | advanced.csv and Rates = territories.csv | advanced.csv |
| tiers-recording | tiers.csv and Rates = thresholds.csv | tiers.csv |
| stock-recording | stock.csv | stock.csv |
| excel-filter fixture | formula.csv | inline in smoke.cjs --wide |
| freight fixture | inline in smoke.cjs --freight including Fees | inline in the same test |

Exclude unsheet-tour. Freeze labeled action text, time windows and expected steps for the nine clips before scoring. Use the generator's existing screen labels for the 150. Preserve raw boxes, transcripts, steps, warnings, errors, outputs and configuration for every development run. Score exact action text per expected screen, exact ordered output, incorrect drafts and no draft separately. Count crashes, unsupported engines and timeouts explicitly. Inspect formula punctuation, quotes, absolute references, O/0, l/1 and S/5. Report median and p95 OCR time per frame including retries, cold download bytes, warm timing and peak memory with method and limitations. Measure process memory externally if browser memory APIs need isolation. Keep original and revised scores side by side, with denominators for each set. Only adapt box geometry, grouping or confidence calibration using development material. No changes to Python thresholds.

Recommend an engine only after comparing results. If none reaches 4 of 7 media outputs without edits, report that and discuss alternatives such as a user-selected crop or assisted transcription. Stop even if the gate passes.

## Runtime design

1. Keep the first visit static and light. Show the measured download size before starting. Resolve URLs relative to the project subpath. Load two same-origin workers only after the visitor starts. Pin Pyodide 314.0.8 as the starting control and test browser compatibility. Self-host runtime, standard library, models, WASM and code with SHA-256 manifests and license notices. Enforce files below 100 MB. Require single-threaded WASM without SharedArrayBuffer, COOP, COEP or JSPI. Optional WebGPU must fall back cleanly.
2. Use the unchanged web/frames.js in the browser with fast=true. It requires DOM video and canvas APIs. Decode MP4 or MOV via object URLs, check duration and size first, and report unsupported codecs. Keep the existing 192-probe, 24-frame path, JPEG and payload bounds. Keep uploads and readings in volatile memory. Release object URLs, transfer buffers, limit previews and discard stale jobs.
3. ocr.worker.js decodes each JPEG, runs inference and emits actual progress. Convert polygons to top-left normalized x/y/w/h, text and confidence in [0,1]. Invert padding, crops and resize transforms. Preserve punctuation and distinguish grid cells from dialog lines. Supply second only from genuine alternate recognition. Test splits, merges, dark themes, tiny formulas, edge boxes and the 1.5× enlarged path.
4. reader.worker.js loads only the required shared Python modules, including transitive imports such as guided. Use intake.parse and validate aggregate input size. Keep the 20 MiB file, 100,000 row, 250 column and one million cell limits, plus archive guards. Support explicit ordered roles and named lookup sheets. Use the 60 MiB and ten-minute video caps. Treat all OCR and file values as untrusted data. Use fixed bridge code, text nodes and intake.csv_bytes. Never evaluate file text, spreadsheet macros or VBA.
5. Cache all normal readings by job, image identity and scale before calling local_vision.review with duration, ordered frames and mac_vision.MODEL. Patch mac_vision.reader with a context manager yielding a synchronous cache lookup. On a miss raise NeedOCR(BaseException). Have the bridge expose a typed miss to JS, which requests that pass from the OCR worker, caches it and restarts review. Cap retries at one per missing frame/scale pair. Reject duplicate misses and invalid keys. Direct tests cover cache hits, enlarged misses, lock release, retry exhaustion, errors and cancellation.
6. Follow workspace.js for gap_times. On an incomplete full scan requesting gaps, sample up to three additional times within the 24-frame budget, review those separately, merge in time order and call propose once. Preserve originals and disclose failed rescans. A manual edit invalidates the previous draft and comparison. Rebuild with propose alone. Run engine.execute only on an accepted workflow, then rerun that unchanged workflow on compatible fresh inputs. Keep verification distinct from execution.
7. The native model constant selects the box path but produces Apple Vision wording. Render neutral browser OCR status from structured results. Exclude Qwen and remote providers. Observations can span frames, emit zero or several steps, or merge repeats. Trace accepted preview batches in the bridge and reconcile them against workflow.steps and observation intervals, including multi-level sorts, macro fragments and linked pivot settings. Never zip by index. Preserve raw text and timestamps, distinguish edits and reject ambiguous attribution. Test each mapping.
8. Use per-stage deadlines, cancellation by worker termination, job IDs and bounded recovery. Isolate the DOM sampler in a disposable same-origin context if needed for cancellation. Allow only same-origin connections and workers, same-origin scripts with wasm-unsafe-eval, and same-origin or blob media. Retain other restrictions. Use canvas thumbnails. Document and test any further CSP change. Verify all browser and worker requests, redirects and methods in a fresh profile. Fail on outside origins or input-dependent network payloads, including same-origin uploads.

## Product and evaluation

Prove sample-to-output parity, a video swap producing different steps, correction and rebuild, and zero external requests before polish. Offer two or three successful clips plus personal MP4/MOV and CSV/XLSX. Show video, frame strip, recognized text, elapsed time, uncertainty, highlighted provenance, editable readings, output, CSV and second-file rerun. Provide keyboard navigation, focus, accessible status, reduced motion and specific decode, missing text, unsupported operation and schema errors. Measure the under-60-second warm target and responsiveness. Keep unsupported-device presets separate and label them “Preset example, no recording is read”. No automatic fallback.

In Phase 4 supply REAL_RECORDINGS.md and test scoring on existing material while waiting. Only Anoop's 20 privacy-safe Excel captures with Excel-saved outputs and step lists qualify. Before inspecting results, commit hashes and a reproducible seeded random split of 8 development and 12 sealed tests. Tune on only the 8 and earlier development sets. Freeze code, model, settings, scoring and warnings policy. Run the 12 once, retaining every raw result and failure. Score unedited outputs and normalized ordered steps independently, human-assisted results and edit counts separately, silent wrong outputs and refusals. Preserve the raw pass before any human correction. Report all counts out of 12, including failures. After subsequent fixes retire the set to development and require fresh tests for new claims.

Phase 5 updates README, page explanations, results links, browser versus Mac distinctions, upstream DECISIONS and KNOWN_LIMITATIONS, CI and an unpublished portfolio draft. Release requires a separate explicit decision. Keep real evidence, failure disclosure and truthful wording ahead of polish, rerun convenience and operation breadth.

### Automated Excel development retest

The browser now uses local PaddleOCR boxes to align small Excel grids, compare snapshots, associate a new header with formula evidence, propose bounded operations and validate simulated results. This fallback supports fully visible top-left grids with 2–12 columns and 2–60 input rows. Pivot proposals check pane assignments and aggregate values. Warnings require review because different keys and predicates can agree on the same data. Editing rebuilds from explicit controls.

On the same 20 scripted Excel for Mac recordings used for development, exact tables rose from 0/20 to 16/20 and normalized workflows from 0/20 to 15/20. There were four abstentions, zero wrong tables and one wrong secondary sort key with identical output. Input CSV and video only, no edits. These figures do not estimate performance on unseen human recordings. The human holdout remains separate.

### Terminal verification cycle
Fresh randomized plan sealed before development (SHA-256 239eeec848578464858d8ba020bc7945cd16e58799301106c04ac0bcb8b993f4). Grid review uses same-column identifier alternatives with neighboring evidence, fitted column anchors, terminal probes and frame consensus. The browser blocks unverified inferred and manually rebuilt workflows. Complete visible grids required. Evaluation artifacts stay outside the repository.

Reader 0d12a57, upstream 6c9b2e8. Same 50 native recordings verified by file hashes. Exact outputs 30/50 (previously 7), exact normalized workflows 28/50 (previously 7), 20 declines including 13 apparent thumbnail endings. Median read time 18.255 seconds versus 12.05. No incorrect tables returned. Cases 22 and 39 used the wrong rule despite matching the output. The previously wrong table on 44 was blocked.

A separate synthetic HTML grid plan (SHA-256 c2d97a4dab5ac2d100e29646c7cd177a89f54c921c6a942d2b3db925d7cd63a5) produced 36/50 exact tables and 34/50 exact workflows with five first-pass browser timeouts. After retrying only those timeouts, 40/50 tables and 37/50 workflows matched. All ten compute-then-sort/filter examples declined. Synthetic results do not establish generalization on native Excel. The native fresh set is still awaiting foreground access. No human holdout used.

Run the terminal guard checks with PYTHONPATH=.:engine python3 tests/test_terminal.py.

### Multistep cycle

The local browser reader now extends an explicit formula when an intermediate worksheet supports a subsequent filter or sort. Competing explanations are ranked by observed transitions then length. Equal-ranked alternatives require a selection and a fresh terminal check. Candidates remain bounded to small visible spreadsheets. Thresholds between observed numbers can remain ambiguous even with one proposal.

Known development inputs only. Replaying archived OCR through the updated interpreter yielded 46 exact and 4 needing confirmation on the 50 synthetic cases, and 27 exact, 3 needing confirmation, 20 declines on 50 prior Excel clips. The intended option was present for all seven ties. Ten selected end-to-end browser checks (five native and five synthetic) had seven exact workflows, two needing confirmation and one unverified ending rejected. Chrome confirmed the Team filter on native case 22 after selection. Median read time was 10.87 s compared to 15.85 s on the same archived cases. A second worker was slower and was removed. Memory pressure and timing vary. These checks do not measure the sealed fresh Excel cohort.

### Development replay of the 50 Mac recordings

These clips are now known development examples. The reader retries stacked numeric boxes and a missed formula bar locally with the bundled PaddleOCR models. Narrow vertical digits require isolated ink on each aligned row. A visible filter funnel can distinguish competing verified filters only when it recurs in the same header across both last frames. The final table check remains mandatory. Preserve the earlier 40/50 run and evaluate from original MP4 and CSV inputs in a new directory. Independent humans still need to supply the separate 20 recordings before the 8/12 protocol begins.

Revision 7f00388 matched 50/50 normalized step sequences and 50/50 complete tables on fresh browser reads of the same 50 development clips (317 frames). All original video, starting CSV and Excel output hashes matched. Revision 1ee825c matched 40/50. Calculate then filter improved from 0/5 to 5/5. No declines, wrong tables or runtime errors. Every result retained its review warning. Median read time rose from 5.025 to 5.225 seconds. Results and logs live outside the repository in ExcelFixed. The five anonymous participant packets in HumanTest have no returns yet. These are regression results only.

### Mac blind study, 100 cases

Use the previous 20 examples for development only. Re-read numeric boxes at selection edges from their pixels, retain valid headings beside dropdown artifacts and require agreement between the exact lookup formula and the verified output when the name box is missing. Warn that redundant sorts after deduplication may be invisible. Freeze before generating 100 new cases and score each once, with errors and refusals included. Record both table and workflow matches. This scripted study is separate from the human cohort.

### Follow-up to the frozen 100

Reader 29b4286 had 49/100 exact tables and workflows, 51 refusals including two confirmation prompts, no wrong tables, no runtime errors. All 100 spreadsheet inputs and videos were unique. The reference outputs matched the predeclared workflows. Cases 043 and 099 were interrupted during capture and restarted before scoring. The entire set is now development data. Recheck green selection edges on zoomed crops, including clipped repeated digits, and use same-row support to repair uncertain text. Preserve the original evidence separately.

### Public release

Revision 4dcf3b1 matched 96/100 previously examined recordings in a complete browser rerun. Cases 018, 035, 059 and 078 required confirmation. No incorrect tables were returned. The two new public sample videos are fictional grids paired with separate CSV inputs. Both passed release.cjs over loopback. The 100 private benchmark recordings stay outside Git.

### Sealed unseen study, 138 cases

Readers 1dca057 (public) and 839cab1 (updated) were sealed with the cases, tools and rules before capture. Tables: 46/50 for both on benchmark-style cases, 42/60 for both on natural tasks with new subjects, 0/24 against 20/24 on worksheets of 60 to 800 rows. No wrong tables on recordings. Replacement sheets: the public reader returned 8 wrong tables on 220 ordinary sheets and 44 on 110 stress sheets, the updated reader none. Two captures were interrupted before a clip was kept and recorded again. Private recordings stay outside Git in Unseen. The set is now development data.

Next: trace which stage of grid_review.py rejects the 9 short-sheet declines with no detected misread. The cause is not established. The other 8 had a misread title or ID. Measure any fix on a new sealed set.

### Second sealed study, 138 cases

Readers 839cab1 (public) and 8f6878c (new) were sealed with ten new subjects. Tables: 45/50 against 46/50 on benchmark-style cases, 38/60 against 49/60 on natural tasks, 14/24 against 16/24 on long worksheets. No recording went from correct to not correct. Supported rules gave no wrong replacement sheets. Case 079, a filter on two categories, was read by both as a numeric filter and gave 2 wrong replacement sheets. The filter icon was visible on another column.

Fixed afterwards on development data: filter buttons are read by shape and a rule on another column is rejected, the formula bar's expand arrow is left out of the formula, a filter seen before scrolling counts, and column letters have to appear in order, so toolbar buttons are not taken for them. Rereading 426 earlier recordings gave no worse result and no wrong table.

A misread letter in a short category is now repaired when the rest of the row agrees.

### Third sealed study, 154 cases

Readers 8f6878c (previous) and a11349b (new) were sealed with ten new subjects. Tables: 48/50 for both on benchmark-style cases, 47/60 against 48/60 on natural tasks, 14/24 for both on long worksheets. Both declined 10 of 10 random unsupported filters. On 10 look-alike filters the previous reader declined 1 and the new one all 10. The other fixes showed no gain on new subjects. Case 077 gave 2 wrong replacement sheets with both readers, because a sort after deduplication had no visible effect.

### Fourth sealed study, 154 cases

Readers a11349b (live) and a578095 (repairs O and I in IDs) were sealed with ten new subjects and random ID letters. Tables: 46/50 against 47/50 on benchmark-style cases, 47/60 for both on natural tasks, 17/24 for both on long worksheets, 5/9 for both on IDs with O or I. All 20 unsupported filters were declined by both. Case 029 gave the first wrong table on a sealed recording, a misspelled new title. Cases 008 and 055 left out a sort that had no visible effect.

Fixed afterwards on development data: an ID is matched by its digits when the rest of the row agrees, and the hidden sort warning names the column and is repeated on new files.

Lesson from both studies: a repair aimed at the misreads seen in one set did not help on the next. Prefer general checks, and measure before claiming a gain.

Then, also on development data: a warning when frames disagree on a new title, an extra filter button is ignored, and long worksheets with a misread title row are read. Four declined recordings (070 of the third study, 020, 035 and 036 of the fourth) became correct. Cases 001, 017 and 121 stay declined because the hidden rows were never on screen. The page now asks for a recording that scrolls to them.

Next: recordings made by people who did not work on Unsheet. A fifth scripted study would only be needed to score these changes.
