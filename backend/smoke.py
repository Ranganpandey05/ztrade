"""Run python smoke.py from backend. All accounts and trades are temporary."""
import os
from pathlib import Path
from secrets import token_urlsafe
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
import pandas as pd


def check(client):
    from app.main import ROOT, yfinance_connector

    assert client.get("/neo/api/health").json()["mode"] == "paper"
    assert client.get("/neo/").status_code == 200
    assert client.get("/neo/static/app.js").status_code == 200
    assert client.get("/neo/api/health", headers={"Origin": "https://example.invalid"}).status_code == 403
    if (ROOT / "frontend/dist/index.html").exists():
        assert client.get("/").status_code == 200 and "text/html" in client.get("/").headers["content-type"]
        print("PASS  Expo dist served at /.")
    assert client.post("/fyers/order").status_code in {404, 405}
    assert client.get("/news/macro").json() == []
    for path in ["/users/me", "/portfolio/history", "/portfolio/holdings", "/risk/status", "/signals/AAPL"]:
        assert client.get(path).status_code == 401
    assert client.post("/risk/kill-switch?active=true").status_code == 401
    assert client.post("/users/risk-profile?risk_profile=low&drawdown_threshold=0.03").status_code == 401

    def signup(name):
        email = name + "@example.invalid"
        secret = token_urlsafe(24)
        registered = client.post("/auth/register", json=dict(name=name, email=email, password=secret))
        assert registered.status_code == 200
        login = client.post("/auth/token", data={"username": email, "password": secret})
        assert login.status_code == 200
        headers = {"Authorization": "Bearer " + login.json()["access_token"]}
        assert client.get("/users/me", headers=headers).json()["name"] == name
        return headers

    alice = signup("Alice")
    bob = signup("Bob")
    assert client.post("/risk/kill-switch?active=true", headers=alice).status_code == 200
    assert client.post("/users/risk-profile?risk_profile=low&drawdown_threshold=0.03",
                       headers=alice).status_code == 200
    assert client.get("/risk/status", headers=alice).json()["circuit_breaker_active"]
    assert not client.get("/risk/status", headers=bob).json()["circuit_breaker_active"]
    assert client.get("/users/me", headers=bob).json()["risk_profile"] == "moderate"
    assert client.get("/signals/AAPL", headers=alice).json()["action"] == "HOLD"

    assert client.get("/market/tickers?sector=commodities").json()[0]["ticker"] == "GC=F"
    for sector in ("indian", "us", "commodity", "crypto"):
        quote = client.get("/market/tickers", params={"sector": sector}).json()[0]
        symbol = quote["ticker"]
        candles = client.get(f"/market/candles/{symbol}?limit=5").json()
        assert len(candles) == 5 and quote["price"] == candles[-1]["close"]
        signal = client.get(f"/signals/{symbol}", headers=bob).json()
        assert signal["price"] == quote["price"] and 0 <= signal["confidence"] <= 100
        backtest = client.post("/backtest/run", params={"ticker": symbol}).json()
        assert backtest["simulated_data"] and backtest["max_drawdown_pct"] >= 0

    with patch.object(yfinance_connector, "get_historical_data",
                      AsyncMock(return_value=pd.DataFrame({"close": [10.0]*30, "open": [10.0]*30}))):
        flat = client.post("/backtest/run?ticker=AAPL").json()
        assert flat["total_trades"] == 0 and flat["total_return_pct"] == 0
        assert flat["win_rate_pct"] is None and flat["sharpe_ratio"] is None

    order = dict(ticker="AAPL", type="stock", action="BUY", quantity=1, price=175)
    assert client.post("/trades/confirm", headers=alice, json=order).status_code == 400
    assert client.post("/trades/confirm", headers=bob, json=dict(order, quantity=-1)).status_code == 422
    assert client.post("/trades/confirm", headers=bob, json=order).json()["status"] == "FILLED"
    for route in ("/portfolio/history", "/portfolio/holdings"):
        assert client.get(route, headers=alice).json() == []
        assert len(client.get(route, headers=bob).json()) == 1
    assert client.post("/trades/confirm", headers=bob, json=dict(order, action="SELL")).json()["status"] == "FILLED"
    assert client.get("/portfolio/holdings", headers=bob).json() == []
    assert client.post("/risk/kill-switch?active=false", headers=alice).status_code == 200
    assert not client.get("/risk/status", headers=alice).json()["circuit_breaker_active"]
    with client.websocket_connect("/ws") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"
    params = dict(symbol="NOVA.IN", equity=100000, risk_pct=0.5)
    demo = client.get("/neo/api/snapshot", params=params).json()
    assert demo["plan"]["qty"] > 0
    for action in ("OPEN", "REPLAY"):
        result = client.post("/neo/api/event", json=dict(params, kind=action))
        assert result.status_code == 200
    assert result.json()["position"]["status"] == "CLOSED"
    assert client.get("/portfolio/history", headers=alice).json() == []


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        os.environ.update(
            DATABASE_URL="sqlite+aiosqlite:///" + (Path(folder) / "demo.db").as_posix(),
            NEO_PAPER_DB=str(Path(folder) / "lab.sqlite"),
            ENABLE_EXTERNAL_DATA="false", JWT_SECRET="", GEMINI_API_KEY="",
        )
        from app.main import app

        with TestClient(app) as client:
            check(client)
        with TestClient(app) as client:
            assert client.get("/neo/api/health").status_code == 200
        print("PASS  Two accounts, four sectors, backtests, risk, paper execution, mounted lab and restart.")
