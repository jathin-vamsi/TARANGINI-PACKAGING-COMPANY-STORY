# Tarangini Packaging — Company Story

A static, read-only Company Story page for **Tarangini Packaging Private Limited**, built with plain HTML, CSS, and JavaScript from `filings.json`.

## How to open

Double-click `index.html`. Keep it beside `data.js`, `app.js`, `styles.css`, and `book.css`.

The page also works on a static host or mobile browser, and the live version is available on GitHub Pages:

`https://jathin-vamsi.github.io/TARANGINI-PACKAGING-COMPANY-STORY/`

No backend, database, framework, npm, build step, login, or runtime AI is used.

## How to update data

`filings.json` is the source of truth. The app does not change it while running.

If `filings.json` changes, copy the exact JSON content into `data.js` as `window.FILINGS_DATA` and reload `index.html`.

Run from the project folder:

```bash
printf 'window.FILINGS_DATA = ' > data.js && cat filings.json >> data.js && printf ';\n' >> data.js
```

## What was checked

- Works by opening `index.html` directly from `file://`, and also on GitHub Pages.
- Reads 19 raw filing records and removes one exact duplicate, leaving 18 cleaned records.
- Exact INR formatting without rounding.
- Dates displayed as `DD/MM/YYYY`, while ISO dates are used internally for sorting.
- Financial years are derived dynamically from the data, including missing years.
- Invalid financial years such as `2024-26` are rejected by validation with a clear error.
- Empty data shows a clear “No filings found” message.
- DQ-01 to DQ-10 findings are calculated from the data, not hardcoded.
- Verified current KPIs:
  - Latest revenue: **Rs 11,24,60,000**
  - Latest profit: **Rs 1,02,30,000**
  - Profit margin: **9.10%**
  - Revenue CAGR: **67.21%** (FY2016-17 to FY2024-25)
- Responsive layouts checked at 360px and 1440px.
- Storybook navigation works with buttons, arrow keys, mouse wheel, and touch swipe.
- Motion respects `prefers-reduced-motion`; sound can be muted.

## Problems found in the data

These are the data-quality issues found in `filings.json`. They are shown on the page as **DQ-01 to DQ-10**.

| Finding | Problem found | How it is handled |
|---|---|---|
| **DQ-01 — Mixed units** | Accounts use different units: rupees (`S1014`), lakhs (`S1042`, `S1081`, `S1129`, `S1166`, `S1171`, `S1239`, `S1266`), and crores (`S1204`). | Every Accounts record is converted to exact INR using `rupees × 1`, `lakhs × 1,00,000`, and `crores × 1,00,00,000`. |
| **DQ-02 — Mixed date format** | `S1081` has `29/10/2019` in one record while the other records use `YYYY-MM-DD`. | `DD/MM/YYYY` is parsed manually and normalized to `2019-10-29` for sorting. |
| **DQ-03 — Duplicate record** | `S1081` appears twice for FY2018-19. After date normalization, the two records are exact duplicates. | One exact duplicate is collapsed in the cleaned working list; both raw records remain in `filings.json`. |
| **DQ-04 — Revised accounts** | FY2021-22 has original `S1166` (revenue 402.9 lakhs, profit 31.5 lakhs) and revised `S1171` (revenue 412.9 lakhs, profit 29.8 lakhs, `note: "Revised"`). | `S1171` is used as the main value for FY2021-22, and `S1166` is kept as history. |
| **DQ-05 — Suspicious unit** | FY2023-24 `S1239` reports revenue 8.91 lakhs and profit 0.77 lakhs, between much larger nearby years (FY2022-23: 6.38 crores; FY2024-25: 1124.6 lakhs). | Kept as filed, marked **Check unit**, and its year-on-year growth is left blank. |
| **DQ-06 — Loan date conflict** | `S1102` registers a Sample Bank loan of Rs 1,20,00,000 on 20/01/2020, but `S1190` says the same loan was repaid on 30/06/2019 — before registration. | Both events are kept, neither date is changed, and both are marked **Date conflict**. |
| **DQ-07 — Missing accounts year** | There is no Accounts record for FY2020-21. | Shown as **No accounts**, never as zero; related growth is left blank. |
| **DQ-08 — Late filing** | `S1129` for FY2019-20 was filed on 12/01/2021. | The page assumes a 30/10/2020 deadline and calculates **74 days late**. This deadline is the project’s own assumption, not a Filesure requirement or a verified legal deadline; it does not affect revenue or profit. |
| **DQ-09 — Annual returns missing for most years** | Annual returns exist only for FY2016-17 (`S1015`), FY2017-18 (`S1043`), and FY2022-23 (`S1205`). | The page says they are “not in this data” for the other years; absence in the data is not treated as proof that no filing existed. |
| **DQ-10 — Records not in date order** | The raw filing order is not chronological. For example, `S1129` (12/01/2021) appears before `S1130` and `S1131` (02/12/2020), and `S1171` (15/12/2022) appears before `S1190` (30/06/2019). | Display records are sorted using normalized filing dates without changing the raw records. |

## Files

- `index.html` — page shell and script order
- `styles.css` — base styling, responsive rules, and print styling
- `book.css` — storybook theme
- `data.js` — runtime copy of `filings.json` as `window.FILINGS_DATA`
- `filings.json` — raw source-of-truth filing data
- `app.js` — validation, cleaning, reconciliation, calculations, findings, and rendering
- `book.js` — storybook pages, navigation, motion, and Web Audio sounds
- `README.md` — this file
- `ARCHITECTURE.txt` — original project architecture and checklist
- `ai-chats/` — AI chat transcripts
