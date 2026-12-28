# NSE Stock Predictor

## 🔗 Open the website: **[s-shorts.github.io/Prediction_st](https://s-shorts.github.io/Prediction_st/)**

A small website that ranks NSE stocks every weekday on how likely they are to beat the Nifty 500 over the next 2, 3, 5, 7, 10 and 21 trading days, with expected moves, 80% ranges, volatility, rebound chances for fallen stocks, sector views, comparisons, a watchlist and a live track record.

It updates by about 7:00 IST each trading day, before the market opens.

**Research project, not investment advice.** The models learned from 2022-26 data and will often be wrong; paper-trade before using real money.

## Pages

| Page | Link | What it shows |
|---|---|---|
| Easy view | [open](https://s-shorts.github.io/Prediction_st/#/) | Pick a holding period (2-21 days), see the top 10 stocks with today's price, expected price, 8-in-10 range, chance to beat the market and risk |
| Top picks | [open](https://s-shorts.github.io/Prediction_st/#/home) | Full ranked list with filters (sector, liquidity, volatility, deep fall) and charts |
| Screener | [open](https://s-shorts.github.io/Prediction_st/#/screener) | Every stock with its percentile on every holding period; sortable, CSV download |
| Sectors | [open](https://s-shorts.github.io/Prediction_st/#/sectors) | Which industries the model likes, by holding period |
| Compare | [open](https://s-shorts.github.io/Prediction_st/#/compare) | Up to 4 stocks side by side |
| Watchlist | [open](https://s-shorts.github.io/Prediction_st/#/watchlist) | Stocks you starred (saved in your browser) |
| Track record | [open](https://s-shorts.github.io/Prediction_st/#/track) | Live results of past predictions, fingerprinted so they can't be edited, plus the 2022-26 test |
| How it works | [open](https://s-shorts.github.io/Prediction_st/#/about) | Plain-language explanation of every number |

A single stock's page: `https://s-shorts.github.io/Prediction_st/#/stock/SYMBOL` (for example [TORNTPHARM](https://s-shorts.github.io/Prediction_st/#/stock/TORNTPHARM)).

## How to read it (short version)

- **10 and 21 days** are the holding periods that held up after costs in testing; 2-3 days did not.
- **Rank / percentile** is the most reliable output: use it to compare stocks with each other.
- **Chance to beat the market** is best read as a relative score. In early live checks it ran too high on days when large companies beat the typical stock.
- **8-in-10 range**: look at the low end; that is a realistic bad case.
- Expected prices assume the Nifty 500 stays flat; if the whole market falls, most stocks fall with it.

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

The site appears at <https://s-shorts.github.io/Prediction_st/>. Anyone with the link can open it; it asks search engines not to index it.

## Files

| Path | What it is |
|---|---|
| `index.html`, `assets/app.js`, `assets/style.css` | The site (no build step; charts by Apache ECharts, bundled in `assets/`) |
| `data/latest.json` | Today's predictions for every stock, sector averages, market series, test results |
| `data/stocks/<SYMBOL>.json` | One year of adjusted prices and 60 days of rank history per stock |
| `data/track.json` | Live track record: each day's predictions scored once their horizon has passed |
| `.github/workflows/update.yml` | Daily download from Kaggle and Pages deployment |

To try it locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
