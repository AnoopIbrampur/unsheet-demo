# Unsheet · 20 Excel recordings

Use the numbered starter folders. Record **10–40 seconds per task in Microsoft Excel**. Work from a fresh copy of each folder’s fictional `input.csv`. Keep the original unchanged. No Unsheet trials, tutorial overlays, or narrated substitutes. A failed read still counts.

**Before recording** turn on Do Not Disturb and capture only the Excel window. Hide account/profile details, recent files, other windows and notifications. No names, email addresses, account numbers or work data. Keep headers, formula bar and menus visible. Check the clip for privacy before sharing.

**Vary the setup** using light mode for odd tasks and dark for even. Use a large window for 01–10 and a smaller readable window for 11–20. Cycle through 90%, 100% and 125% zoom. If possible have a second person or computer do 11–20.

**Record** a moment of the untouched sheet, the action and its settings, then the result for two seconds. Use whole rows for sorts, keep the first duplicate and expand selections. For formulas enter the named header in the first empty column, type in row 2 and fill down through the last data row.

| ID | Do exactly this, in order |
|---|---|
|01|Filter Status to Open.|
|02|Number filter Target ≥ 5.|
|03|Filter Month to Feb.|
|04|Sort Sales largest to smallest.|
|05|Sort SKU Z to A.|
|06|In one Sort dialog choose SKU A to Z, then Sales largest to smallest.|
|07|Remove duplicates using only Order.|
|08|Remove duplicates using only SKU.|
|09|Remove duplicates on Order, then filter Sales ≥ 85.|
|10|Add Shortage with `=C2-B2`.|
|11|Add Total with `=B2*C2`.|
|12|Add Double with `=C2*2`.|
|13|Add Total with `=B2*C2`, then sort Total descending.|
|14|Fill only the empty OnHand cells B3 and B6 with numeric 0.|
|15|Fill only the empty Depot cells D2 and D5 with Unknown.|
|16|Add FirstOrder with `=XLOOKUP(B2,$B$2:$B$8,$A$2:$A$8)`.|
|17|Add FirstSale with `=VLOOKUP(B2,$B$2:$E$8,4,FALSE)`.|
|18|PivotTable with SKU rows, Quarter columns, Sum of Sales.|
|19|PivotTable with SKU rows, Quarter columns, Count of Order.|
|20|Add Shortage with `=C2-B2`, then filter Shortage > 0.|

**After stopping** save the clip as `recording.mp4` or `recording.mov` (H.264). Copy just the final visible table, including headers, into A1 of a new workbook. Paste values only. For filters use **visible cells only**. For pivots omit totals and captions, keep empty cells blank and use one header row **SKU, Q1, Q2**. Save from Excel as `expected.xlsx`. Never use Unsheet to create the answer.

**Confirm the truth** by checking the task against what you did and renaming `planned.json` to `steps.json`. If you did a different task, record it again before testing. Return the 20 folders together, each with the untouched input, clip, Excel result and confirmed steps. Keep them outside Git. I’ll split them before testing.
