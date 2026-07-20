import httpx
import numpy as np
from typing import List, Dict, Any
from datetime import datetime, timedelta

DEFAULT_CRYPTO_PRICES = {
    "BTCUSDT": 65400.0,
    "ETHUSDT": 3520.0,
    "SOLUSDT": 142.50,
    "BTC": 65400.0,
    "ETH": 3520.0,
    "SOL": 142.50
}

class BinanceConnector:
    BASE_URL = "https://api.binance.com/api/v3"

    def _generate_mock_klines(self, symbol: str, limit: int = 100) -> List[Dict[str, Any]]:
        """Generates a synthetic random walk list of klines for crypto fallback."""
        base_price = DEFAULT_CRYPTO_PRICES.get(symbol.upper(), 100.0)
        np.random.seed(hash(symbol) % (2**32))
        
        formatted_data = []
        curr = base_price
        now = datetime.now()
        
        for i in range(limit):
            pct_change = np.random.normal(0.0003, 0.02) # drift + dev
            curr = curr * (1 + pct_change)
            
            o = curr * (1 + np.random.normal(0, 0.005))
            c = curr
            h = max(o, c) * (1 + abs(np.random.normal(0, 0.01)))
            l = min(o, c) * (1 - abs(np.random.normal(0, 0.01)))
            v = float(np.random.normal(500, 100))
            
            timestamp = int((now - timedelta(days=limit - i)).timestamp() * 1000)
            
            formatted_data.append({
                "open_time": timestamp,
                "open": o,
                "high": h,
                "low": l,
                "close": c,
                "volume": v,
                "close_time": timestamp + 86400000
            })
        return formatted_data

    async def get_historical_klines(self, symbol: str, interval: str = "1d", limit: int = 100) -> List[Dict[str, Any]]:
        """Fetch historical klines (candlesticks) for a given crypto symbol, falling back to mock klines on error."""
        url = f"{self.BASE_URL}/klines"
        params = {
            "symbol": symbol.upper(),
            "interval": interval,
            "limit": limit
        }
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                response = await client.get(url, params=params)
                response.raise_for_status()
                data = response.json()
                
                formatted_data = []
                for item in data:
                    formatted_data.append({
                        "open_time": item[0],
                        "open": float(item[1]),
                        "high": float(item[2]),
                        "low": float(item[3]),
                        "close": float(item[4]),
                        "volume": float(item[5]),
                        "close_time": item[6]
                    })
                return formatted_data
        except Exception as e:
            print(f"Binance connector error: {str(e)}. Using fallback mock klines.")
            return self._generate_mock_klines(symbol, limit=limit)

    async def get_ticker_price(self, symbol: str) -> float:
        """Fetch current price for a given crypto symbol, falling back to static defaults on error."""
        url = f"{self.BASE_URL}/ticker/price"
        params = {"symbol": symbol.upper()}
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                response = await client.get(url, params=params)
                response.raise_for_status()
                data = response.json()
                return float(data["price"])
        except Exception as e:
            print(f"Binance ticker error: {str(e)}. Using fallback default price.")
            base = DEFAULT_CRYPTO_PRICES.get(symbol.upper(), 100.0)
            return base * (1 + np.random.normal(0, 0.002))

binance_connector = BinanceConnector()
