"""Offline paper research. All instruments and events are invented.

Each long-only rule has a distinct horizon. The score estimates the chance that
an entry at the next open and exit at that horizon's close clears round-trip cost.
Stops, targets, news overrides and portfolio constraints are outside this label.
The holdout covers candidate selection, not portfolio performance.
"""
from functools import lru_cache
from inspect import signature

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.linear_model import LogisticRegression
from threadpoolctl import threadpool_limits

SYMBOLS = ("NOVA.IN", "ORBIT.US", "COIN.SIM", "GOLD.SIM")
RULES = (("Trend continuation", 8), ("Dip reversion", 3), ("Range breakout", 5))
TRAIN_END, CAL_END, TEST_END = 1200, 1600, 2000
WINDOW = 40
SEED = 2512
FEE = 0.002
MIN_PROB = 0.55
MAX_H = max(h for _, h in RULES)


def _market(symbol):
    """Synthetic OHLC. The final 90 bars form a separate illustrative scenario."""
    i = SYMBOLS.index(symbol)
    rng = np.random.default_rng(SEED + i)
    n = TEST_END + 90
    scale = (0.009, 0.012, 0.022, 0.006)[i]
    start = (540, 145, 2300, 1720)[i]
    # Hidden regimes persist for random periods. Only observed prices are features.
    state = np.zeros(n, dtype=int)
    t = 0
    while t < TEST_END:
        duration = int(rng.integers(22, 74))
        state[t:t + duration] = rng.choice([-1, 0, 1], p=[.30, .4, .30])
        t += duration
    state[TEST_END:] = (1, -1, 0, 0)[i]
    changes = np.zeros(n)
    for t in range(1, n):
        ar = .15 if state[t] else -.37
        changes[t] = (scale * (.32 * state[t] + rng.normal()) +
                      ar * changes[t - 1])
    c = start * np.exp(np.cumsum(changes))
    o = np.r_[start, c[:-1]] * np.exp(rng.normal(0, scale * .1, n))
    h = np.maximum(o, c) * (1 + rng.random(n) * scale * .68)
    low = np.minimum(o, c) / (1 + rng.random(n) * scale * .68)
    return np.column_stack([o, h, low, c])


def _features(bars):
    """Row t uses observations through the close of t. No centred windows."""
    _, high, low, close = bars.T
    prev = np.r_[close[0], close[:-1]]
    tr = np.maximum(high, prev) - np.minimum(low, prev)

    def rolling(a, n):
        return sliding_window_view(np.pad(a, (n - 1, 0), mode="edge"), n)

    def avg(a, n):
        return rolling(a, n).mean(axis=1)

    atr = avg(tr, 14)
    unit = np.maximum(atr, 1e-9)
    prior_high = rolling(np.r_[high[0], high[:-1]], 12).max(axis=1)
    ma5, ma20 = avg(close, 5), avg(close, 20)
    trend = (ma5 - ma20) / unit
    z = (close - ma20) / np.maximum(rolling(close, 20).std(axis=1), 1e-9)
    momentum = [(close - rolling(close, k + 1)[:, 0]) / unit
                for k in (1, 3, 8, 20, 35)]
    x = np.column_stack([*momentum, trend, z, (close - prior_high) / unit,
                         atr / close, avg(tr, 5) / unit])
    active = np.column_stack([(trend > 0) & (momentum[2] > 0),
                              (z < -.7) & (momentum[0] > 0),
                              close > prior_high])
    return x, active, atr


def _rows(bars):
    x, active, atr = _features(bars)
    t = np.arange(WINDOW, TEST_END - MAX_H)
    # At decision t we know the close, never t+1's opening price or exit.
    y = np.column_stack([
        bars[t + h, 3] / bars[t + 1, 0] - 1 > FEE for _, h in RULES
    ]).astype(int)
    return t, x[t], active[t], y, (x[-1], active[-1], atr[-1])


def _splits(t):
    # Remove decisions whose outcomes could cross a partition boundary.
    return (t + MAX_H < TRAIN_END,
            (t >= TRAIN_END) & (t + MAX_H < CAL_END),
            (t >= CAL_END) & (t + MAX_H < TEST_END))


def _rank(scores, active):
    # If no rules fire, return the best hypothetical forecast and force abstention.
    any_active = active.any(axis=1)
    eligible = active | ~any_active[:, None]
    pick = np.argmax(np.where(eligible, scores, -np.inf), axis=1)
    best = scores[np.arange(len(pick)), pick]
    return pick, any_active & (best >= MIN_PROB)


def _evaluate(scores, active, outcomes, base_rates):
    pick, accepted = _rank(scores, active)
    ix = np.arange(len(pick)), pick
    eligible = active.any(axis=1)
    observed, estimated = outcomes[ix], scores[ix]

    def mse(pred):
        return round(float(np.mean((pred[eligible] - observed[eligible]) ** 2)), 6)
    return {
        "samples": int(eligible.sum()),
        "decisions": len(pick),
        "brier": mse(estimated),
        "baseline_brier": mse(base_rates[pick]),
        "coverage": round(float(accepted.mean()), 6),
        "accepted": int(accepted.sum()),
        "hit_rate": round(float(observed[accepted].mean()), 6) if accepted.any() else None,
        "scope": "Four synthetic instruments, chronological holdout. Overlapping horizons.",
        "baseline": "Training hit rate of each selected rule on its active bars.",
    }


@lru_cache(maxsize=1)
def _research():
    bars = [_market(s) for s in SYMBOLS]
    rows = [_rows(b) for b in bars]
    t, x, active, y = [np.concatenate([r[k] for r in rows]) for k in range(4)]
    train, cal, test = _splits(t)
    current = np.stack([r[4][0] for r in rows])
    current_active = np.stack([r[4][1] for r in rows])
    review = np.vstack([x[test], current])
    forecasts, rates = [], []
    with threadpool_limits(limits=1):
        for j in range(len(RULES)):
            model = ExtraTreesClassifier(n_estimators=72, min_samples_leaf=24,
                                         random_state=SEED + j, n_jobs=1)
            model.fit(x[train], y[train, j])
            # Sigmoid calibration uses disjoint, later observations only.
            raw = model.predict_proba(x[cal])[:, 1:2]
            # scikit-learn 1.10 replaces C with its inverse alpha.
            penalty = ({"alpha": .1} if "alpha" in signature(LogisticRegression).parameters
                       else {"C": 10.0})
            calibrator = LogisticRegression(**penalty).fit(raw, y[cal, j])
            scores = calibrator.predict_proba(model.predict_proba(review)[:, 1:2])
            forecasts.append(scores[:, 1])
            rates.append(y[train & active[:, j], j].mean())
    p = np.column_stack(forecasts)
    test_scores, live = p[:-len(rows)], p[-len(rows):]
    evaluation = _evaluate(test_scores, active[test], y[test], np.array(rates))
    evaluation.update(train_rows=int(train.sum()), calibration_rows=int(cal.sum()))
    pick, accepted = _rank(live, current_active)
    result = {}
    for i, symbol in enumerate(SYMBOLS):
        name, horizon = RULES[pick[i]]
        result[symbol] = {
            "symbol": symbol,
            "price": round(float(bars[i][-1, 3]), 2),
            "atr": round(float(rows[i][4][2]), 4),
            "series": bars[i][-90:, 3].round(2).tolist(),
            "strategy": name,
            "action": "BUY" if accepted[i] else "WAIT",
            "confidence": round(float(live[i, pick[i]]), 6),
            "horizon": horizon,
            "threshold": MIN_PROB,
            "cost_bps": int(FEE * 10000),
            "model": "Extra Trees + sigmoid calibration",
            "meaning": "Estimated probability of positive synthetic return after costs, "
                       "next open to fixed exit. Excludes news and stop or target exits.",
            "candidates": [
                {"name": rule, "horizon": days, "probability": round(float(live[i, j]), 6),
                 "active": bool(current_active[i, j])}
                for j, (rule, days) in enumerate(RULES)
            ],
            "evaluation": evaluation.copy()
        }
    return result


@lru_cache(maxsize=len(SYMBOLS))
def snapshot(symbol: str) -> dict:
    """Return a cached diagnostic snapshot. Treat the returned data as read-only."""
    if symbol not in SYMBOLS:
        raise ValueError("Unknown synthetic symbol")
    return _research()[symbol]
