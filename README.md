# Unsheet · Browser reader

**Watch a spreadsheet task, review the inferred steps and run them on another file.**

[Open Unsheet](https://anoopibrampur.github.io/unsheet-demo/) · [Try the presets](https://anoopibrampur.github.io/unsheet-demo/presets.html) · [Full application](https://github.com/AnoopIbrampur/unsheet) · [Accuracy report](https://github.com/AnoopIbrampur/unsheet/blob/main/docs/recording-evaluation.md)

[![Unsheet showing a recorded calculation and filter with the resulting client balances](preview.png)](https://anoopibrampur.github.io/unsheet-demo/)

## Try it in desktop Chrome

1. Choose **Outstanding balances** and click **Read recording**. The first read downloads the OCR models and Python runtime.
2. Inspect the two steps. Unsheet subtracts paid amounts from billed amounts, then keeps positive balances.
3. Click **Run workflow**. Four of the eight clients should remain. Download the CSV or run the steps on another spreadsheet with matching columns.

**Sort by total** demonstrates a calculated column followed by a descending sort. Both recordings use fictional data. For a quick walkthrough on a phone, open the [preset playground](https://anoopibrampur.github.io/unsheet-demo/presets.html).

## Use your own recording

Choose **Use your own** and select an MP4 or MOV plus the starting CSV or XLSX. The reader uses the first worksheet and accepts spreadsheets up to 20 MiB. H.264 MP4 is the safest choice for playback.

Keep the headers and formula bar visible. Pause on the untouched input and again on the final result. A table that fits on screen gives the strongest check.

A longer worksheet also works when Excel's row numbers are visible. The reader runs a rule on your whole file, then compares every visible row by its row number. It tells you how many result rows it saw. It cannot check rows that never appeared, so look over the rest before relying on it.

A recording often cannot show the exact cutoff of a filter. If the last hidden row has 97 and the first kept row has 112, any cutoff between them fits. The reader asks you when a row in a new file falls in that gap. Choose the rule yourself when it offers more than one.

## How it works

| Stage | Implementation |
| --- | --- |
| Sample | [Frame selection](engine/web/frames.js) extracts changes from the recording. |
| Read | [PaddleOCR](ocr.worker.js) runs in a browser worker and rechecks uncertain regions. |
| Verify | [Python in Pyodide](bridge.py) compares candidate workflows with multiple visible worksheet states. |
| Run | [The browser interface](reader.js) lets you review readings, choose between matching rules and export a CSV. |

The reader processes selected files in the browser. The static site serves its own code, models and samples. No API key or file upload service is required. Recorded VBA is never executed.

## What the tests show

Three studies used new scripted Excel recordings. The cases, answers and scoring rules were fixed before recording. These are the results of the latest, with 154 recordings, for the previous version 8f6878c and this one, a11349b.

| Unseen recordings | 8f6878c | a11349b |
| --- | ---: | ---: |
| Similar to the earlier benchmark | 48/50 | **48/50** |
| More natural tasks and new subjects | 47/60 | **48/60** |
| Worksheets of 60 to 800 rows | 14/24 | **14/24** |
| Unsupported filters built to look like a supported one | 1/10 declined | **10/10 declined** |

The other supported recordings were declined or needed a choice between rules. This version is safer with filters it does not support. It is not measurably better at the rest. Most of the declined recordings had IDs such as WO123 or MI123, where letters were read as digits.

Each short recording was then tried on three new spreadsheets. For supported rules that made 330 sheets. This version got 286 right, 51 of them after a cutoff answer. Another 42 gave no result. Two came out wrong, both from a recording where a sort had no visible effect and was left out of the rule. Check that the proposed steps match what you did.

An earlier score of 96/100 came from recordings used during development. All recordings are scripted, fictional and from one Mac. [See the methodology and limitations](https://github.com/AnoopIbrampur/unsheet/blob/main/docs/recording-evaluation.md).

## Run locally

From the repository root, start a static server and open [localhost:8080](http://localhost:8080).

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

No frontend build is required. See [browser tests](tests/README.md), [engine checksums](engine/manifest.json) and [runtime licenses](vendor/README.md). The project code is distributed under the [MIT license](LICENSE). Bundled dependencies retain their respective licenses.
