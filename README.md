# Uganda post-abortion care dashboard (sample data)

**View it: https://odoema.github.io/uganda-pac-dashboard/**

A demonstration dashboard for post-abortion care (PAC) indicators in Uganda.

> **Every result in the sample view is made up.** Do not quote the sample figures. Only the indicator definitions, the district boundaries and the published study results on the Facilities tab are real. Targets marked "suggested" are not yet agreed.

## What it shows

Six report pages: Overview, Training, Facilities, Women's care, Data collection and All indicators. Filter by region, level of care or quarter, or click a region on the map or a bar. Play steps through the quarters. The arrow on each card opens it in focus mode. There is a light and a dark theme.

## Files

| File | Contents |
|---|---|
| `index.html`, `style.css` | The page and its design |
| `app.js` | Loads the data, applies the filters and draws the visuals |
| `fonts/` | Open Sans and Barlow Semi Condensed (SIL Open Font Licence) |
| `data/quarterly.json`, `facilities.json`, `breakdowns.json`, `trends.json`, `fieldwork.json` | Made-up sample data |
| `data/targets.json` | Suggested sample size for each tool |
| `data/indicators.json` | The 36 indicators, with targets |
| `data/published.json` | Results from eight published papers, with DOI links |
| `data/map.json` | District and region boundaries, simplified (Uganda Bureau of Statistics) |

## Run it on your computer

```
python3 -m http.server
```

Then open http://localhost:8000.

## The live view

Choose **Live from Kobo** at the top of the page, or add `?data=live` to the address. It is separate from the sample data, and the two are never mixed.

- `scripts/kobo_live.py` reads the nine PAC forms through the KoboToolbox API and writes totals only. `scripts/kobo_config.json` holds the form ids.
- `.github/workflows/kobo-live.yml` runs it every 5 minutes and saves `live.json` on the `live` branch, which keeps no history. GitHub may cache the file for about 5 minutes.
- It needs one repository secret, `KOBO_TOKEN`. Never put the token in a file.
- Counted: real records with final status "Completed", not marked "Not approved" in Kobo. If a record ID is used twice, the newest record counts.
- Groups under 5 are hidden. If only one region is hidden, a second is hidden too, so that nobody can work it out by subtraction.
- Client delay (C1) comes from Tool 4. Quality of care, method mix and family planning come from Tool 6. Supervision (T7) comes from Tool 1. Competence at 6 months is among those reassessed.
- Left blank, because they need other sources: T5, Q1, S3, I1 and I2.
- "Too fast" uses the minutes in `kobo_config.json`. These are starting values to adjust after the pilot.

## Before real data go in

This repository is public. Never commit client records, names, phone numbers, GPS points of clients, or raw KoboToolbox exports. Publish only totals, with groups smaller than five hidden, and only after the study lead and ethics committee agree.

Charts use [D3](https://d3js.org) (ISC licence, see `D3-LICENSE.txt`).
