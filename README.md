# UTDEM Knocks

Weekly coordinated-campaign door-knocking leaderboard for the Utah Democratic Party,
modeled on [OKDEMS Knocks](https://knocks.okdems.org/).

A static React site that reads a public Google Sheet and displays a weekly
leaderboard: a champion podium for the top campaign, ranked rows for the rest,
and a toggle between **Doors Attempted** and **Doors Canvassed**.

## Data source

The site reads this Google Sheet as CSV:
[UTDEM Knocks - Weekly Canvass Data](https://docs.google.com/spreadsheets/d/1_owM_zF-gY25fThpm8ZL-PkDbqMI-ElW5n_Cm6YR0CI/edit)

**The sheet must be shared as "Anyone with the link → Viewer"** or the site
cannot read it. Required headers (exact, lowercase):

| committee_name | week_start | doors_attempted | doors_canvassed |
|---|---|---|---|
| HD.030.2026 - Casey Rivera for State House | 2026-06-29 | 265 | 61 |

Committee-name conventions the parser understands:

- `CD.02.2026 - Name for Congress` → US Congress (CD-02)
- `HD.030.2026 - Name for State House` → State House (HD-030)
- `SD.08.2026 - Name for State Senate` → State Senate (SD-08)
- `MU.SLC.D4.2027 - Name for City Council` → City Council (MU-SLC-D4)
- `Partner - Organization Name` → Campaign Partner
- `Utah Democratic Party` → State Party
- Anything matching `... County Democrats` → County Party

To update weekly: replace the rows with the new week's numbers (the site shows
whatever is in the sheet; `week_start` is displayed as "Data Last Updated").

## Configuration

All knobs are at the top of [src/App.jsx](src/App.jsx):

- `SHEET_URL` — the Google Sheet to read
- `PARTY_NAME`, `REPORT_ISSUE_EMAIL`, `PRIVACY_POLICY_URL`
- `HEADSHOTS` — optional map of lowercase candidate name → image URL,
  shown in place of initials

Brand colors are defined in [src/index.css](src/index.css) (`--color-brand`, etc.).

## Development

```sh
npm install
npm run dev      # local dev server
npm run build    # production build → dist/
```

## Deployment

`npm run build` produces a fully static `dist/` folder — host it anywhere
(Netlify, Cloudflare Pages, Vercel, GitHub Pages). No server or API keys
needed; the browser fetches the public sheet directly.
