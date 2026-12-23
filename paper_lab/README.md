# ZTradeNeo • Strategy lab

An offline paper-trading and model evaluation module for ZTradeNeo. It simulates an Indian equity, a US equity, a crypto instrument and a commodity. Each has its own synthetic price history and isolated paper balance. No symbols represent real instruments. No brokerage, account, external feed or API key is used.

## Run the app

On this Windows workspace double-click **Start ZTradeNeo.cmd**. The launcher looks for a local environment, then the adjacent ZTradeNeo backend or Stockroom Atlas development environment. On a fresh machine it needs Python 3.12 with the Windows Python launcher and internet on first installation. Stop the console with Ctrl+C.

Alternatively, open **ZTradeNeo.code-workspace** in VS Code. From this folder run the following in PowerShell.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe run.py --open
```

The local address is http://127.0.0.1:8624/. Use --port 8625 if occupied. For the offline console use run.py. Opening index.html directly will not start the Python model or database.

## Demonstrate it in two minutes

1. Choose **NOVA.IN**. Look at the three strategies, which rules triggered and which probability leads. The last 90 bars illustrate a deliberately rising regime. The final illustrative regime is outside the measured holdout.
2. Keep the 100,000-credit balance and 0.5% risk budget. The reference build shows an entry at 2,710.51, a stop at 2,612.62 and a target at 2,906.29. Five units risk 489.45 credits if filled exactly at the stop. The position is capped by the available cash and risk allowance.
3. Choose **Open paper position**, then **Run news replay**. The first event places the scenario under review. A simulated price change follows and a corroborated fixture closes it. Check the timeline and export the log before resetting. A reset clears the visible scenario. Idempotency receipts remain.
4. Try **ORBIT.US**. When the model displays Wait, it has either found no active rule or none above threshold. The manual override is available only for testing. It is recorded as an override.
5. On an open position, expand **Test a custom news alert**. Leave the headline and incident ID unchanged. Send once from Demo wire. Select Demo exchange and send again. A repeated message from the same source cannot supply corroboration. Try a negative statement such as “No trading halt” to see why a plain keyword match can be misleading.
6. Check the position controls. A stop or target can close the scenario even while it is paused. Use All clear to resume after a review, or close manually. All time steps are simulated. The app does not poll the internet.

## What the ML actually predicts

- **Inputs.** A reproducible price generator creates four artificial OHLC series. Features use price momentum at five lookbacks, short versus long moving averages, rolling price deviation, distance from a previous high and volatility ratios. ATR is the mean of 14 true ranges.
- **Rule pool.** Trend continuation has an eight-bar horizon. Dip reversion has three. Range breakout has five. Three Extra Trees classifiers learn the chance of a positive outcome after a fixed 20 basis point round-trip cost. Entry for the training label occurs at the next open. The label uses the corresponding future close.
- **Calibration.** A logistic model on a later time block maps raw model outputs to probability estimates. Observations whose labels would cross a boundary are dropped. The final illustrative bars stay outside training, calibration and evaluation.
- **Selection.** Among eligible rules pick the largest estimated probability. If none triggers or the best score is below 55%, abstain. The numbers for inactive rules are hypothetical. The threshold is a design choice. A higher probability of a positive result does not imply a higher expected payoff.
- **Evaluation.** The reference run has 4,608 training rows and 1,568 calibration rows. Of 1,568 later decisions, 854 had an active rule. Of those, 506 cleared the threshold. Coverage was 32.27% of all decisions. Of the 506 accepted setups, 63.64% had a positive fixed-horizon synthetic outcome. The Brier score, the mean squared difference between probability and binary outcome, was 0.2333 versus 0.2351 using each selected rule’s historical active rate. That improvement is small. The labels overlap in time. These results do not establish live accuracy, profitability or risk-adjusted returns.
- **Execution.** The interactive paper entry uses the latest synthetic close. Stops, targets and headlines change the exit, and paper P&L excludes transaction costs. The model score is for a different, fixed-horizon outcome. The replay is an execution exercise, not a backtest of the complete trading system. The training data and final market scenarios are synthetic.

## How the safeguards work

The lab keeps each long-only position in SQLite. The two-ATR stop distance rounds up to a cent. The target is twice that distance above entry. The quantity is the smaller whole-unit result from available credits divided by entry and the chosen risk budget divided by stop distance. The order cannot open if zero units fit. A gap fill can exceed planned risk. Changing the preview cannot resize an open position.

The preset threat is a trusted simulation fixture. The custom feed checks case ID, instrument, active position, event age and distinct fictional sources. Two high-severity reports with a matching incident and adverse keyword within five event steps can trigger a paper exit. A denial or all-clear breaks the confirmation chain. Uncertain headlines alone cannot trigger an automatic close. Rules are English keyword heuristics. Source labels are user-selected and have no independent verification. Phrasing, sarcasm and context can all cause false positives or misses. Never connect this logic to a broker.

## Code map and integration

| File | Purpose |
|---|---|
| neo/selector.py | Simulator, causal features, time splits, classifiers, calibration, selection and diagnostics |
| neo/risk.py | Whole-unit risk plan and deterministic position transitions |
| neo/bulletins.py | Structured synthetic alert screening, duplicate and stale input protection |
| neo/server.py | FastAPI, SQLite transactions, loopback guard, replay and CSV export |
| static/ | Browser interface, SVG chart, controls, model report and audit log |
| tests/ | ML leakage, arithmetic, status transitions, request validation, concurrent retries, bulletin tests and host integration |
| legacy_bridge.py | Optional mounting of the lab under /neo/ beside a compatible existing FastAPI backend |
| run.py | Recommended isolated launcher |

To use an existing ZTradeNeo source tree put this folder as **paper_lab** next to backend and frontend. The launcher can use the backend virtual environment. The optional command from paper_lab is **python -m uvicorn legacy_bridge:combined --factory --host 127.0.0.1 --port 8001 --no-proxy-headers**. The combined host also starts the original application and its configured dependencies. It is optional and should be used only in a development environment with the original service configured. The lab at /neo/ uses independent simulated positions and leaves the original Expo screens and trade records separate.

The standalone server binds to loopback. Treat it as single-user local software. GET /api/snapshot provides a forecast, a plan and any current position. POST /api/event changes the simulated state. POST /api/bulletin accepts local fictional incident reports. GET /api/log.csv exports the active or most recently closed position for the selected symbol. The ignored .local directory holds the paper database. Never store personal credentials there.
