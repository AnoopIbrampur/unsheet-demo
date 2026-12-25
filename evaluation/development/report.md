# Development check · nine simulated clips

These are existing examples, not the 20 real Excel recordings. Each used the shipped single-sheet upload interface. Advanced, tiers and freight require a second sheet unavailable in this interface. These remain in the denominator. No human corrections were attempted.

| Case | Output | Steps | Fixed output | Edits | Silent wrong | Warned wrong | No draft | Error |
|---|---|---|---|---|---|---|---|---|
| sales | yes | yes | — | — | no | no | no | no |
| formula | yes | yes | — | — | no | no | no | no |
| excel | yes | yes | — | — | no | no | no | no |
| complex | no | no | — | — | no | no | yes | no |
| excel-filter | no | no | — | — | no | no | yes | no |
| stock | no | no | — | — | no | no | yes | no |
| advanced | no | no | — | — | no | no | yes | no |
| tiers | no | no | — | — | no | no | yes | no |
| freight | no | no | — | — | no | no | yes | no |

Denominator 9. Human edits attempted on 0 of 9. A dash means unmeasured.

- output 3 of 9
- steps 3 of 9
- Assisted accuracy unmeasured
- Total changed fields unmeasured
- silent_wrong 0 of 9
- warned_wrong 0 of 9
- refused 6 of 9
- error 0 of 9

**sales** 1.2s · No readable action label or controls. Check this frame.

**excel** 0.5s · No readable action label or controls. Check this frame.

**complex** 0.9s · Check the formula syntax and include a visible source column. 3.0s · Confirm the column, comparison and value. 4.4s · No readable action label or controls. Check this frame.

**excel-filter** 0.8s · Check the formula syntax and include a visible source column. 2.8s · Confirm the column, comparison and value.

**stock** 1.6s · Incomplete editor view. Include overlapping lines through End Sub. 4.0s · Incomplete editor view. Include overlapping lines through End Sub. 5.2s · Incomplete editor view. Include overlapping lines through End Sub. Verify Criteria1, initially read as Criterial.

**advanced** 1.6s · Add the worksheet 'Rates' as a unique input role named 'rates'. 13.4s · Choose one exact column for 'Region'. Available: Order, SKU, Quarter, Status, Sales.

**tiers** 1.5s · Add the worksheet 'Rates' as a unique input role named 'rates'. 5.3s · Use a named, appended column and fill its entire data range from row 2. No VBA was run. 9.5s · Choose one exact column for 'Band'. Available: Invoice, Month, Spend, Status.

**freight** 0.9s · Add the worksheet 'Fees' as a unique input role named 'fees'. 3.0s · Cell F2 · Verify header order and destination. 6.8s · Choose one exact column for 'Cost'. Available: Depot, Service, Pallets, Lane.
