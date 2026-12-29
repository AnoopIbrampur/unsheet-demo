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

Four studies used new scripted Excel recordings. The cases, answers and scoring rules were fixed before recording. Reader a11349b was measured in the last two, each with 154 recordings and ten new subjects.

| Unseen recordings, reader a11349b | Third study | Fourth study |
| --- | ---: | ---: |
| Similar to the earlier benchmark | 48/50 | 46/50 |
| More natural tasks and new subjects | 48/60 | 47/60 |
| Worksheets of 60 to 800 rows | 14/24 | 17/24 |
| Unsupported filters declined | 20/20 | 20/20 |

One supported recording gave a wrong table, because the title of a new column was misspelled. The others were declined or needed a choice between rules. A repair for misread IDs, tested in the fourth study, showed no gain on new recordings. This version adds a more general one that has not been measured on unseen recordings.

Each short recording was then tried on three new spreadsheets. For supported rules that made 330 sheets in each study. Two came out wrong in the third study and 8 in the fourth. Three of those had the misspelled title. The rest came from recordings where a sort changed nothing on screen and was left out of the rule. The reader now names the column when this could have happened, so check that the steps match what you did.

An earlier score of 96/100 came from recordings used during development. All recordings are scripted, fictional and from one Mac. [See the methodology and limitations](https://github.com/AnoopIbrampur/unsheet/blob/main/docs/recording-evaluation.md).

## Run locally

From the repository root, start a static server and open [localhost:8080](http://localhost:8080).

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

No frontend build is required. See [browser tests](tests/README.md), [engine checksums](engine/manifest.json) and [runtime licenses](vendor/README.md). The project code is distributed under the [MIT license](LICENSE). Bundled dependencies retain their respective licenses.
