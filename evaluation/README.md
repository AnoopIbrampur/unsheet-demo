# Phase 4 operator notes

[Recording guide](../REAL_RECORDINGS.md) · [Development results](development/report.md)

The nine development videos are existing simulations. The public reader takes one spreadsheet, so the three clips requiring Rates or Fees cannot use their supporting tables here. Keep them in the report. Phase 1 used multi-input bindings in its separate benchmark harness.

## Replay the scorer

Use Python 3.11+, Node, Playwright 1.57.0, desktop Chrome and FFmpeg. Run from the demo root with the sibling app at the pinned commit. Set NODE_PATH to the directory containing Playwright, UNSHEET_CHROME_PATH to Chrome and FFMPEG to the FFmpeg executable. No browser instrumentation is included in the visitor page. The capture script observes structured worker messages through Playwright and drives the actual personal-upload UI. It sends only the video and input to Chromium, never expected tables or action labels.

```sh
python3 evaluation/test_score.py -v
python3 evaluation/score.py evaluation/development
python3 evaluation/development.py ../fresh-sample-run
python3 evaluation/score.py ../fresh-sample-run
```

Create a fresh starter kit with `python3 evaluation/tasks.py ../new-kit`. This copies fictional datasets and prepares the two blank-cell cases. It creates neither recordings nor expected results. The shipped ZIP also includes a printable checklist.

## Rules fixed before collecting results

* Compare every output header and row in order, with typed cells, no tolerance or rounding. Treat 1 and 1.0 as the same number. Text, booleans, blanks and numbers are distinct. Use the complete table in the execution message for these small tasks. Beyond 100 rows parse the full safe CSV export. A hidden or missing table is never a match.
* Compare actions, parameters, aliases, source columns and order after registry validation, explicit defaults and expression syntax tree normalization. Multi-key sorts use the engine's stable least-significant-first execution order. Repeated footage of the same formula is one action. Output and steps are independent. A correct result with a missing step fails step accuracy.
* A silent failure is a displayed incorrect result without an ambiguity, visible check-this-frame flag or execution warning. Generic review instructions do not count. A wrong result with a warning is separate. A blocked draft counts as no runnable draft. Process failures stay in the denominator with their own error. Retain all rows including failed cases.
* Human correction is a separate pass. Count each distinct changed frame and field once. A field can contain several lines. No automated repair, replacement workflow, changes to the input or output, or altered timestamps. Report corrected successes, edits and attempt coverage separately. Unattempted corrections stay missing, never successful. Keep the unedited results unchanged.
* The final denominator is always 12. The development subset has 8. No extrapolation to other tasks, computers or arbitrary Excel recordings. The same fictional schemas recur across tasks.

## Operator sequence once the owner supplies real recordings

Keep the entire cohort and run folders outside both repositories. Review privacy and recording provenance first. Never use demo videos as replacements. Set CASES to the returned parent folder containing directories 01 through 20. Commands below are separate gates on real-reader. Never run them as one unattended script.

1. Run `python3 evaluation/cohort.py seal "$CASES"`. It checks completeness, duration, duplicates, confirmed tasks and Excel files. Rank the IDs by SHA-256 of the fixed seed and ID, then take the first eight for development. Commit evaluation/split.json before running any reader. It contains file hashes and the partition only.
2. Run `python3 evaluation/cohort.py dev "$CASES"`. Inspect only the eight development cases and earlier examples. Raw messages and reports stay under the sibling directory ending in -runs. Preserve this baseline. For additional development iterations use only the development IDs in separate folders. Never use the reserved clips to choose settings.
3. Commit changes and rerun the baseline checks. Run `python3 evaluation/cohort.py freeze "$CASES"` and commit only evaluation/freeze.json. The manifest references the clean commit containing code, vendor assets, worker settings, comparison and warning rules, and records the browser environment.
4. Run `python3 evaluation/cohort.py final "$CASES"` once. The script commits an exclusive reservation before opening the first clip. Never reset it. The reader gets each reserved clip once with only the shipped within-read retries. Each recording has its own browser process and raw.json, including errors, OCR boxes and CSV where available. A process failure is not a reason to retry. If the entire run is interrupted preserve the partial data and report missing cases as failures. Archive raw hashes and the unedited report before any corrections.
5. For the human pass, use only the saved readings and source video. Put one edits.json per attempted case next to its raw.json, as a list such as `[{"frame":1,"field":"controls","text":"Column: Status\\nOperator: equals\\nValue: Open"}]`. Use one-based positions in the last review and only heading, subtitle or controls. Run `python3 evaluation/cohort.py assisted "$CASES"` after collecting corrections. This calls the frozen Python proposal and execution path without repeating OCR. Human artifacts are separate.
6. Report all twelve, even failures. Any post-test change retires this cohort to development. Obtain fresh recordings for another claim. Never publish private raw material or deploy from this branch without approval.
