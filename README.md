# Uganda post-abortion care dashboard (sample data)

**View it: https://odoema.github.io/uganda-pac-dashboard/**

A demonstration dashboard for post-abortion care (PAC) indicators in Uganda.

> **Every programme result here is made up.** No PAC data have been collected yet. Do not quote the sample figures. Only the indicator definitions, the district boundaries and the published study results on the Facilities tab are real. Targets marked "suggested" are not yet agreed.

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

## Before real data go in

This repository is public. Never commit client records, names, phone numbers, GPS points of clients, or raw KoboToolbox exports. Publish only totals, with groups smaller than five hidden, and only after the study lead and ethics committee agree.

Charts use [D3](https://d3js.org) (ISC licence, see `D3-LICENSE.txt`).
