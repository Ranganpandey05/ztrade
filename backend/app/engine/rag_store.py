import json
import os
from typing import Dict, Any, List, Tuple
from math import sqrt

_DATA_PATH = os.path.join(os.path.dirname(__file__), '..', 'data', 'rag_examples.json')

def _load_examples() -> List[Dict[str, Any]]:
    try:
        with open(_DATA_PATH, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return []

def _feature_vector(indicators: Dict[str, Any]) -> Tuple[float, float, float]:
    # Simple vector: RSI, ema_diff_pct, avg_volatility proxy
    rsi = float(indicators.get('rsi', 50.0))
    ema_short = float(indicators.get('ema_short', 0.0))
    ema_long = float(indicators.get('ema_long', 0.0))
    ema_diff = 0.0
    if ema_long != 0:
        ema_diff = (ema_short - ema_long) / abs(ema_long) * 100.0
    vol = float(indicators.get('atr', 0.0))
    return (rsi, ema_diff, vol)

def _distance(a: Tuple[float,float,float], b: Tuple[float,float,float]) -> float:
    return sqrt((a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2)

def get_similar_examples(ticker: str, indicators: Dict[str, Any], k: int = 3) -> List[Dict[str, Any]]:
    examples = _load_examples()
    if not examples:
        return []

    target_vec = _feature_vector(indicators)
    scored = []
    for ex in examples:
        if ex.get('ticker') != ticker and ex.get('ticker') != 'ANY':
            continue
        vec = _feature_vector(ex.get('indicators', {}))
        scored.append((ex, _distance(target_vec, vec)))

    scored.sort(key=lambda x: x[1])
    return [s[0] for s in scored[:k]]
