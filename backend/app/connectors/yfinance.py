from zlib import crc32
from ..config import settings
import pandas as pd
import numpy as np
import asyncio
from typing import Dict, Any
from datetime import datetime, timedelta

DEFAULT_PRICES = {
    "RELIANCE": 2950.0,
    "RELIANCE.NS": 2950.0,
    "TCS": 3820.0,
    "TCS.NS": 3820.0,
    "HDFCBANK": 1530.0,
    "HDFCBANK.NS": 1530.0,
    "AAPL": 175.50,
    "TSLA": 180.20,
    "NVDA": 875.12,
    "SPY": 510.0,
    "QQQ": 440.0,
    "MSFT": 420.0,
    "AMZN": 180.0,
    "GC=F": 2350.0,
    "CL=F": 81.50,
    "SI=F": 29.20
}

class YFinanceConnector:
    def __init__(self):
        pass

    def _generate_mock_history(self, ticker: str, days: int = 60) -> pd.DataFrame:
        """Generates a synthetic random walk DataFrame for stocks/commodities fallback."""
        base_price = DEFAULT_PRICES.get(ticker.upper(), 150.0)

        rng = np.random.default_rng(crc32(ticker.upper().encode()))
        dates = [datetime.now() - timedelta(days=i) for i in range(days)]
        dates.reverse()

        closes = []
        curr = base_price
        for _ in range(days):
            pct_change = rng.normal(0.0005, 0.015) # average positive drift, 1.5% std
            curr = curr * (1 + pct_change)
            closes.append(curr)

        opens = [c * (1 + rng.normal(0, 0.005)) for c in closes]
        highs = [max(o, c) * (1 + abs(rng.normal(0, 0.01))) for o, c in zip(opens, closes)]
        lows = [min(o, c) * (1 - abs(rng.normal(0, 0.01))) for o, c in zip(opens, closes)]
        volumes = [int(rng.normal(1000000, 200000)) for _ in range(days)]

        df = pd.DataFrame({
            "Open": opens,
            "High": highs,
            "Low": lows,
            "Close": closes,
            "Volume": volumes
        }, index=pd.DatetimeIndex(dates))
        df.index.name = "Date"
        return df

    async def get_historical_data(self, ticker: str, period: str = "1mo", interval: str = "1d") -> pd.DataFrame:
        """Fetch historical data for a given stock ticker, using synthetic data in offline mode."""
        if not settings.ENABLE_EXTERNAL_DATA:
            length = {"3mo": 90, "6mo": 180}.get(period, 30)
            return self._generate_mock_history(ticker, 365).tail(length)
        try:
            import yfinance as yf
            loop = asyncio.get_running_loop()
            ticker_obj = yf.Ticker(ticker)
            df = await loop.run_in_executor(None, lambda: ticker_obj.history(period=period, interval=interval))
            if df.empty:
                raise ValueError("Empty DataFrame returned from yfinance")
            return df
        except Exception as e:
            raise RuntimeError("Market data unavailable") from e

    async def get_quote(self, ticker: str) -> Dict[str, Any]:
        """Return the last demo close or request a provider quote explicitly."""
        if not settings.ENABLE_EXTERNAL_DATA:
            bars = self._generate_mock_history(ticker, 365)
            return {"ticker": ticker, "current_price": float(bars.Close.iloc[-1]),
                    "previous_close": float(bars.Close.iloc[-2]), "volume": int(bars.Volume.iloc[-1])}
        try:
            import yfinance as yf
            loop = asyncio.get_running_loop()
            ticker_obj = yf.Ticker(ticker)
            info = await loop.run_in_executor(None, lambda: ticker_obj.info)
            if not info or "currentPrice" not in info and "regularMarketPrice" not in info:
                raise ValueError("No price details in yfinance response")
            return {
                "ticker": ticker,
                "current_price": info.get("currentPrice", info.get("regularMarketPrice", 0.0)),
                "previous_close": info.get("previousClose", 0.0),
                "volume": info.get("volume", 0),
            }
        except Exception as e:
            raise RuntimeError("Market data unavailable") from e

yfinance_connector = YFinanceConnector()
