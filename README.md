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

Two studies each used 138 new scripted Excel recordings. The cases, answers and scoring rules were fixed before recording. These are the results of the second, for versions 839cab1 and 8f6878c. Later fixes have not been measured on unseen recordings.

| Unseen recordings | 839cab1 | 8f6878c |
| --- | ---: | ---: |
| Similar to the earlier benchmark | 45/50 | **46/50** |
| More natural tasks and new subjects | 38/60 | **49/60** |
| Worksheets of 60 to 800 rows | 14/24 | **16/24** |

The rest were declined or needed a choice between rules. Only the gain on natural tasks is large enough that chance is an unlikely explanation.

Each short recording was then tried on three new spreadsheets. For supported rules that made 330 sheets. Version 8f6878c got 285 right, 40 of them after a cutoff answer. The other 45 gave no result because the recording was declined or needed a choice. None came out wrong. One recording filtered on two departments, which the reader does not support. It proposed a fee limit that fit the recording by coincidence and gave wrong tables on two of three new files. The reader now rejects a rule when Excel shows the active filter button on another column. It cannot always see the buttons, so check that each proposed step names the column you used.

An earlier score of 96/100 came from recordings used during development. All recordings are scripted, fictional and from one Mac. [See the methodology and limitations](https://github.com/AnoopIbrampur/unsheet/blob/main/docs/recording-evaluation.md).

## Run locally

From the repository root, start a static server and open [localhost:8080](http://localhost:8080).

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

No frontend build is required. See [browser tests](tests/README.md), [engine checksums](engine/manifest.json) and [runtime licenses](vendor/README.md). The project code is distributed under the [MIT license](LICENSE). Bundled dependencies retain their respective licenses.
