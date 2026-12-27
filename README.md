# NSE Stock Predictor

A small website that ranks NSE stocks every weekday on how likely they are to beat the Nifty 500 over the next 2, 3, 5, 7, 10 and 21 trading days, with expected moves, 80% ranges, volatility, rebound chances for fallen stocks, sector views, comparisons, a watchlist and a live track record.

**Research project, not investment advice.**

## How the daily update works

```
Kaggle (your account manishp55)                         GitHub (this repo)
-------------------------------                         ------------------
1. "Yahoo India Data"               daily (Kaggle schedule)   downloads end-of-day prices for ~1,450 NSE stocks
2. "Indian Stocks Daily Predictions" when step 1 has new data  loads the saved models, scores the latest day,
                                                               writes site/latest.json, site/stocks/*.json,
                                                               site/track.json and a fingerprinted ledger
3. GitHub Action                    22:00 and 07:00 IST       downloads that output into data/,
                                                               commits it if it changed and republishes the site
```

The models themselves are trained by two GPU notebooks, "Indian Stocks Three Fixes" (10/21-day mix, volatility, recovery) and "Indian Stocks Multi-Horizon" (2-21 days). Re-run them about once a month so the models learn from new data; the daily notebook always uses their latest saved output.

## One-time setup

1. **Kaggle API token**: on kaggle.com go to Settings → API → *Create New Token*. It downloads `kaggle.json` with your username and key.
2. **Add two repository secrets** here: Settings → Secrets and variables → Actions → *New repository secret*:
   - `KAGGLE_USERNAME` = your Kaggle username
   - `KAGGLE_API_TOKEN` = a token from Kaggle → Settings → API Tokens → Generate New Token
     (or, with a legacy `kaggle.json`, `KAGGLE_KEY` = its `key` value)
3. **Turn on Pages**: Settings → Pages → *Build and deployment* → Source: **GitHub Actions**.
4. Run it once: Actions → *Update predictions and publish site* → *Run workflow*.

The site appears at `https://s-shorts.github.io/Prediction_st/`. Anyone with the link can open it; it asks search engines not to index it.

## Files

| Path | What it is |
|---|---|
| `index.html`, `assets/app.js`, `assets/style.css` | The site (no build step; charts by Apache ECharts, bundled in `assets/`) |
| `data/latest.json` | Today's predictions for every stock, sector averages, market series, test results |
| `data/stocks/<SYMBOL>.json` | One year of adjusted prices and 60 days of rank history per stock |
| `data/track.json` | Live track record: each day's predictions scored once their horizon has passed |
| `.github/workflows/update.yml` | Daily download from Kaggle and Pages deployment |

To try it locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
