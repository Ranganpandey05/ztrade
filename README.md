# ZTradeNeo

**What should a simulator do when the model favours a setup and the next headline makes it questionable?**

ZTradeNeo is a local paper-trading project. It separates a statistical forecast from a rule that controls an open position. Use synthetic data to study both choices without a brokerage account. Prices, returns and incidents in the lab are fictional.

[Model and limits](paper_lab/README.md) · [Strategy code](paper_lab/neo/selector.py) · [Replay engine](paper_lab/neo/risk.py) · [Integration checks](backend/smoke.py) · [Expo screens](frontend/src/components)

## Try a two-minute incident

1. Start the app and choose NOVA.IN. Compare the active rules with the selected strategy. A WAIT means the selection gate was not passed. A manual paper override is recorded.
2. Set the balance to 100,000 and the risk fraction to 0.5%. The budget is 500. Whole-unit rounding and the available balance may reduce the actual amount at risk.
3. Open a paper position and run the news replay. A rumour pauses the position for review. Price changes can still trigger stops or targets. A qualifying confirmed adverse event closes the simulated position at the last mark.
4. Download the event log before resetting. Look at the action, timestamp, source and P&L. Switch to **Market workspace** for the original four-sector interface, chart, local paper account and pause control. Choose **Strategy lab** to return.

## Start on Windows

Use Python 3.12, a current Node.js LTS compatible with Expo SDK 57, npm and VS Code. Open [ZTradeNeo.code-workspace](ZTradeNeo.code-workspace). Run the following from the repository root, or double-click **Start integrated.cmd**. First setup downloads dependencies.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
cd frontend
npm.cmd ci --ignore-scripts
npx.cmd expo export --platform web
cd ../backend
..\.venv\Scripts\python.exe smoke.py
..\.venv\Scripts\python.exe run.py
~~~

Open [the combined app](http://127.0.0.1:8000/) after the server starts. The first snapshot fits the model locally. Stop with Ctrl+C. For the smaller standalone lab, use [the Python-only instructions](paper_lab/README.md). No third-party keys are required for either demo.

## What runs where

| Layer | Responsibility | Read first |
|---|---|---|
| React Native and Expo | The app opens the lab in an iframe on web or WebView on native. The original workspace uses React Native components. | [App.js](frontend/App.js), [StrategyLab.js](frontend/src/components/StrategyLab.js) |
| FastAPI | Mounts the paper simulator at /neo/ and serves the Expo export at /. The paper console uses relative API links. | [main.py](backend/app/main.py), [server.py](paper_lab/neo/server.py) |
| Model | Extra Trees scores rule-specific outcomes. Sigmoid calibration uses a later slice. A separate test window measures coverage and probability error. | [selector.py](paper_lab/neo/selector.py) |
| Position controls | A two-ATR stop sets risk per unit. The target starts twice that distance away. A local state machine processes events. | [risk.py](paper_lab/neo/risk.py), [bulletins.py](paper_lab/neo/bulletins.py) |
| Persistence | SQLite stores the lab by symbol and records request receipts. The original account workspace has a separate SQLAlchemy ledger with user-scoped manual pause settings. | [db.py](backend/app/db.py), [auth.py](backend/app/auth.py) |

## Reading the numbers

In the reference run, 506 of 1,568 test decisions were accepted. Of the accepted setups, 63.64% had a positive synthetic outcome at their fixed horizon after modeled costs. The Brier score was 0.2333 against a historical-rate baseline of 0.2351. The difference is small. Overlapping labels limit independence. The forecast excludes intervening news and protective exits. There is no claim of live accuracy or profit.

The original workspace uses indicator scores on simulated instruments. Its paper fills use a submitted price and assume immediate execution. Its position notes do not trigger the lab's automatic exits. The two ledgers deliberately remain separate. The lab accepts simulated reports and has no trusted live news feed. Neither workspace routes an order to a broker.

## Verification and local boundaries

- From paper_lab run `..\.venv\Scripts\python.exe -m pytest -q` for the model, state transitions, duplicate events, input validation and risk arithmetic.
- From backend run `..\.venv\Scripts\python.exe smoke.py` after exporting Expo. It uses temporary databases and two fictional accounts. It checks isolation, paper fills, replay, market data and static hosting.
- From frontend run `npx.cmd expo export --platform android --output-dir .expo/androidcheck` to check the native bundle. A bundle build alone does not test a handset. Android development over USB needs loopback forwarding with `adb reverse tcp:8000 tcp:8000` and a development client permitting local HTTP.
- Keep the server on loopback. Use fictitious test details. Sessions use a temporary signing key unless configured locally. Do not expose this single-user lab as a public service. The optional external connectors require separate evaluation. Leave external data disabled for reproducible results.
