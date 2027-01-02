---
title: "Data-driven years and findings from data.js"
source: "OpenCode"
model: "deepseek-v4.1-flash-free"
date: 2027-01-01
---

## You

the change in bith fiels isn't working in website i changed in id 1266 financial_year from 2024-26 to 2024-26 in both files and entered the index.html it isn't working , what is going on if it goes in this way then i am going to fucked up in interview

## Assistant

Don't panic — nothing is permanently broken, and the page did **not** crash. It behaved according to how `app.js` is written.

## What happened

You changed `S1266` from:

```json
"financial_year": "2024-25"
```

to:

```json
"financial_year": "2024-26"
```

Two problems with that:

1. **`2024-26` is not a valid financial year label.** Indian financial years are consecutive, like `2024-25` or `2025-26`. `2024-26` skips a year.
2. **The years are hardcoded in `app.js`.** They are not discovered automatically from the data. `app.js` has:
   - `YEARS` list ending at `"2024-25"`
   - latest-year lookup fixed to `"2024-25"`
   - KPI year fixed to `"2024-25"`
   - headline and CAGR label fixed to `"2024-25"`
   - growth rules hardcoded for specific years

So after your edit, `app.js` looked for `"2024-25"` accounts, found none, and showed:

- **Revenue story unavailable**
- KPI values as **—**
- FY2024-25 as **No accounts**

The S1266 record under `"2024-26"` was simply ignored because that year is not in the hardcoded year list.

## What I did

I restored both files to the working `2024-25` data and tested the page. It is working again:

- Revenue: **Rs 11,24,60,000**
- Profit: **Rs 1,02,30,000**
- Margin: **9.10%**
- CAGR: **67.21%**

## For your interview live demo

**Do not change `financial_year`** unless you also update `app.js` in all the hardcoded places. That is a risky live demo.

If you want to show a live data change, do something safer:

- Change the **revenue value** of `S1266` in `filings.json` while keeping `"financial_year": "2024-25"`, then regenerate `data.js`:

```bash
printf 'window.FILINGS_DATA = ' > data.js
cat filings.json >> data.js
printf ';\n' >> data.js
```

Then refresh the page. The KPI, headline, revenue chart, and table will all update from that one value.

Or change the disclaimer text in `index.html`, or a colour in `styles.css`.

If you actually want to add **FY2025-26**, that requires updating `app.js` properly — tell me and I’ll make the exact changes and test them.

## You

i cant remember where are the hardcoded dates i want dynamic lookup as well there are dates already in data.js then why need hardcode things again in app.js also i have doubt that how does the story was built is it manual hardcoded sentences or some processed dynamic thin

## Assistant

You are right to question this. The original code **was** hardcoding the years even though the years already exist in the data. I have now changed `app.js` to derive the years dynamically.

# 1. What was hardcoded before

In `app.js`:

- **Top of the file:** `YEARS = ["2016-17", ..., "2024-25"]`
  - This controlled the table, charts, and year rows.
- **Inside `buildStory()`:**
  - `reconciled.canonical["2024-25"]` → latest year
  - `reconciled.canonical["2016-17"]` → first year for CAGR
  - `reconciled.canonical["2017-18"]` → second year for second CAGR
  - `"2023-24"` → Check unit year
  - Growth blank list: `2020-21`, `2021-22`, `2023-24`, `2024-25`
  - KPI label: `"FY2016-17 to FY2024-25"`
  - Headline: `"between FY2016-17 and FY2024-25"`
  - CAGR values used hardcoded `8` and `7` years
- **In rendering:**
  - KPI card year text was hardcoded
  - DQ-05 warning labels said `"FY2023-24 check unit"`

That is why changing `financial_year` in the data alone did not update the page.

# 2. What I changed now

`app.js` now dynamically does this:

- `buildYearList(records)` reads all years from the cleaned data.
- It also derives a financial year from `filed` for records where `financial_year` is `null`, using the April–March rule.
- It fills the range between the earliest and latest year, so missing years like FY2020-21 still appear as “No accounts”.
- Latest year, first year, and second year are selected from the data, not hardcoded.
- CAGR year intervals are calculated from the year labels.
- KPI year label, headline, and takeaways use the actual years.
- Growth is blanked based on actual conditions:
  - current year has no accounts,
  - previous year has no accounts,
  - current or previous year is Check unit,
  - missing/invalid revenue.
- Validation now checks that a financial year is properly consecutive:
  - `2024-25` ✅
  - `2025-26` ✅
  - `2024-26` ❌ — shows a validation error instead of silently breaking totals.

## Verified

- Current data still gives:
  - Revenue **Rs 11,24,60,000**
  - Profit **Rs 1,02,30,000**
  - Margin **9.10%**
  - CAGR **67.21%**
- In a temporary copy, changing S1266 to `2025-26` correctly updated:
  - headline to `FY2016-17 and FY2025-26`
  - KPI label to `FY2016-17 to FY2025-26`
  - chart/table year to `FY2025-26`
- Changing it to invalid `2024-26` now shows:
  - **Data could not be validated**
  - **invalid financial_year "2024-26"**

# 3. Is the story dynamic or manually written?

It is a **hybrid** — part calculated dynamically, part manually written narrative.

## Dynamically built from data

- Cleaned record count, duplicate count, conflicts
- Year rows
- Revenue, profit, margin
- Revenue growth
- Latest revenue/profit/margin
- Revenue CAGR
- Headline sentence — built from computed values:
  > “Revenue grew from Rs 18,40,000 to Rs 11,24,60,000 between FY2016-17 and FY2024-25”
- Takeaways — built from computed values, except the specific revised/check-unit lines which now detect the matching row dynamically
- Timeline events — created from records, dates, amounts, directors, etc.
- Charts and table HTML
- KPI cards

## Still manually written / hardcoded

These are not date calculations — they are human interpretations of this specific dataset:

- **`buildFindings()`** — the ten DQ findings, DQ-01 to DQ-10.  
  Their titles, explanations, and evidence IDs are written by hand because they represent data-quality judgement. For example:
  - “FY2023-24 has a suspicious unit”
  - “S1129 was 74 days late”
  - “S1081 appears twice”
- **`isCheckUnitRecord()`** — marks record `S1239` as Check unit. This is a specific business judgement about that filing.
- Section labels like “Latest revenue”, “Profit margin”, “Revenue CAGR”
- The company name and disclaimer in `index.html` header
- Book TOC names and cover text in `book.js`

So:

> **Numbers, years, charts, table, timeline, headline, and KPIs are computed from data.**  
> **The DQ findings and their explanations are human-written findings about this dataset.**

That is actually a good interview answer: the calculations are dynamic, while data-quality findings are explicit human analysis so the page does not pretend to make automatic audit judgements.

# 4. If you edit data now

Change `filings.json` and regenerate `data.js`:

```bash
printf 'window.FILINGS_DATA = ' > data.js
cat filings.json >> data.js
printf ';\n' >> data.js
```

Then refresh the page with **Ctrl+Shift+R**.

A valid new year like `"2025-26"` will now work without editing `app.js`. The remaining hardcoded DQ text will still mention the original findings, which is expected.

Note: `GUIDE.md` still describes the older hardcoded `YEARS` version. Tell me if you want me to update that section too.

## You

hey iam getting confused i have nothed before coding lines numbers now they have got changed , also what about data even they are hardcoded ? i dont want hardcoded because already they were entered in data.js

## Assistant

Line numbers changed because we added and removed code in `app.js` and `book.js`. That is normal — **do not memorise line numbers**. In an interview, remember **file name + function name + what it does**. Use Ctrl+F with the function name.

# 1. What changed most recently

We had two rounds of changes:

## Round 1: dynamic years

Removed the hardcoded `YEARS` list. Years now come from the data.

New helpers in `app.js`:

| Function | Current line | Purpose |
|---|---:|---|
| `isValidFinancialYear()` | 103 | Validates consecutive year format like `2024-25`; rejects `2024-26` |
| `financialYearStart()` | 112 | `"2024-25"` → `2024` |
| `financialYearFromStart()` | 116 | `2025` → `"2025-26"` |
| `financialYearFromDate()` | 120 | Derives FY from filing date using April–March rule |
| `buildYearList()` | 126 | Builds all years from data and fills missing years |
| `joinList()` | 146 | Joins lists like “a, b, and c” for generated sentences |
| `westernNumber()` | 154 | Formats `100000` as `100,000` in finding text |
| `daysBetween()` | 158 | Calculates late-filing days |
| `findLoanConflicts()` | 164 | Finds repayment-before-registration loan pairs |
| `isSuspiciousUnitRow()` | 184 | Flags an account whose revenue is less than 10% of both nearest neighbor years |

Result:
- `2025-26` in data works automatically.
- Missing years appear as No accounts.
- Latest year, first year, second year, CAGR period, headline, KPI label all update.

## Round 2: remove remaining data duplication from `app.js`

Previously, `buildFindings()` repeated data values like S1081, S1129, S1239, 8.91, 0.77, 29/10/2019, etc. They are now **derived from `data.js`**.

Now dynamic/derived:
- DQ-01 units present and evidence IDs
- DQ-02 mixed date record, raw date, normalized date, ID
- DQ-03 duplicate ID, duplicate year
- DQ-04 revised year, old ID, new ID
- DQ-05 suspicious year, record ID, revenue, profit, unit
- DQ-06 loan repayment/registration IDs and dates
- DQ-07 missing account years
- DQ-08 late filing ID, date, deadline, days late
- DQ-09 annual return years and IDs
- DQ-10 order status and evidence ID range

We also fixed `reconcileAccounts()` so revised history does not duplicate S1166.

Other dynamic changes:
- Header company name and disclaimer now come from `data.js` through `applySourceText()`.
- Book cover subtitle range now comes from actual first/last years through `data-year-range` and `book.js` line 42.
- Timeline Check unit and Date conflict flags now come from detected records, not fixed IDs/forms.
- We no longer search for `S1239`, `S1081`, etc. in `app.js`.

# 2. So is any data still hardcoded?

**Raw data values are not hardcoded in `app.js` anymore.**

Not duplicated in `app.js`:
- company name
- disclaimer
- filing IDs
- filing dates
- revenue/profit values
- units of specific records
- financial years
- missing year
- revised IDs
- loan conflict IDs
- late filing days
- suspicious unit record

Those are calculated from `data.js`.

## What is still written in code — and why

These are **rules, labels, or human explanations**, not raw data:

1. **UI labels**
   - “Latest revenue”, “Latest profit”, “Profit margin”, “Revenue CAGR”
   - “Revenue by financial year”, “Profit and loss”
   - “What we saw”, “Why it matters”, “How we handled it”
   - “No accounts”, “Check unit”, “Date conflict”

2. **Analysis rules**
   - March 31 / April 1 financial-year rule
   - assumed filing deadline: 30 October of following year
   - suspicious unit rule: less than 10% of both adjacent years
   - revised filing handling
   - CAGR formula
   - duplicate removal rule
   - format rules like `DD/MM/YYYY`

3. **Explanation sentences**
   - “Mixed units would make totals and comparisons misleading.”
   - “Missing data must not be presented as zero or guessed.”
   - “Absence in the data is not evidence that no filing existed.”

These are interpretation/rule text, not source data. They would remain in code unless you want to move them to a separate config file.

4. **`index.html` static fallback text**
   - Company name and disclaimer still appear in `index.html` for no-JavaScript fallback.
   - When `app.js` runs, it replaces them from `data.js`.

5. **`data.js` vs `filings.json`**
   - `filings.json` is the raw source of truth.
   - `data.js` is the exact runtime copy because `fetch()` does not work on `file://`.
   - That duplication is intentional and necessary for offline opening.

# 3. What to remember instead of line numbers

Remember this flow:

```text
data.js
  → validateData()
  → cleanAndNormalize()
  → reconcileAccounts()
  → buildStory()
      → buildYearList()
      → year rows / growth / KPIs / headline / takeaways
      → timeline
      → buildFindings()
  → render()
      → renderSummary / charts / table / timeline / data notes
  → book.js wraps sections into pages
```

Main functions to remember:

- `buildStory()` — all calculations and story objects
- `buildYearList()` — dynamic financial years
- `cleanAndNormalize()` — date normalization, unit conversion, duplicate removal
- `reconcileAccounts()` — revised/canonical account selection
- `buildTimelineEvent()` — timeline entries
- `buildFindings()` — DQ-01 to DQ-10 generated from data and rules
- `renderSummary()`, `renderRevenueChart()`, `renderProfitChart()`, `renderTable()`, `renderTimeline()`, `renderDataNotes()`
- `book.js`: `go()` for page turns, `reveal()` for reveal animations, `soundFor()` for sounds

If an interviewer asks “where is this?” say the **function name**, not line number.

# 4. Proof

Current page still shows exactly:

- Revenue `Rs 11,24,60,000`
- Profit `Rs 1,02,30,000`
- Margin `9.10%`
- CAGR `67.21%`
- Cover: `2016 to 2025`
- DQ-01 to DQ-10 with expected evidence IDs

In a test copy, changing S1266 to `2025-26` updated:
- headline to `FY2016-17 and FY2025-26`
- cover subtitle to `2016 to 2026`
- missing year finding to `FY2020-21 or FY2024-25`
- CAGR to the recalculated value

So the data displayed is coming from `data.js` and calculations, not copied values inside `app.js`.
