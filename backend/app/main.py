"""Local paper trading API and the separately persisted fictional scenario lab."""
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
import sys
from typing import Any, Dict, List, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
import numpy as np
import pandas as pd
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from .auth import router as auth_router, get_current_user
from .config import settings
from .connectors.binance import binance_connector
from .connectors.yfinance import yfinance_connector
from .db import init_db, get_db, User, Holding, Trade, Signal, RiskState, engine
from .engine.paper_trading import paper_trading_engine
from .math_engine import technical_confidence_score, calculate_ema, calculate_rsi
from .news_engine import NewsEngine
from .risk_engine import RiskEngine
from .schemas import (
    UserResponse, HoldingResponse, TradeCreate, TradeResponse, SignalResponse, RiskStateResponse
)

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from paper_lab.neo.server import create_app as create_paper_app


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    try:
        yield
    finally:
        await engine.dispose()


app = FastAPI(title=settings.PROJECT_NAME, version="2.0.0", lifespan=lifespan)
app.include_router(auth_router, prefix="/auth")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8081", "http://127.0.0.1:8081"],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver", "testclient"])
app.mount("/neo", create_paper_app(), name="neo_paper")

news_engine = NewsEngine()


async def risk_for(db: AsyncSession, user: User) -> RiskState:
    state = await db.scalar(select(RiskState).where(RiskState.user_id == user.id))
    if state is None:
        state = RiskState(user_id=user.id, current_drawdown=0, emergency_kill_switch_active=False)
        db.add(state)
        await db.flush()
    state.circuit_breaker_active = bool(
        state.emergency_kill_switch_active or state.current_drawdown >= user.drawdown_threshold
    )
    return state


@app.get("/users/me", response_model=UserResponse)
async def get_current_user_route(current_user: User = Depends(get_current_user)):
    return current_user


@app.post("/users/risk-profile", response_model=UserResponse)
async def update_risk_profile(risk_profile: str, drawdown_threshold: float = Query(gt=0, le=1),
                              db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    user.risk_profile = risk_profile
    user.drawdown_threshold = drawdown_threshold
    await risk_for(db, user)
    await db.commit()
    return user


@app.get("/portfolio/holdings", response_model=List[HoldingResponse])
async def get_holdings(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.scalars(select(Holding).where(Holding.user_id == user.id))
    return result.all()


@app.get("/portfolio/history", response_model=List[TradeResponse])
async def get_trade_history(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.scalars(select(Trade).where(Trade.user_id == user.id).order_by(Trade.timestamp.desc()))
    return result.all()


@app.post("/trades/confirm", response_model=TradeResponse)
async def confirm_trade(trade_data: TradeCreate, db: AsyncSession = Depends(get_db),
                        user: User = Depends(get_current_user)):
    if (await risk_for(db, user)).circuit_breaker_active:
        raise HTTPException(status_code=400, detail="Paper execution paused by the account risk limits.")
    # Insert pending trade
    db_trade = Trade(
        user_id=user.id,
        ticker=trade_data.ticker.upper(),
        type=trade_data.type.lower(),
        action=trade_data.action.upper(),
        quantity=trade_data.quantity,
        price=trade_data.price,
        stop_loss=trade_data.stop_loss,
        status="PENDING"
    )
    db.add(db_trade)
    await db.flush()

    # Execute the trade via paper engine
    executed_trade = await paper_trading_engine.execute_trade(db, db_trade)

    # Update current user capital peak and drawdown
    await update_risk_drawdown(db, user)

    return executed_trade

async def update_risk_drawdown(db: AsyncSession, user: User):
    # Compute current capital = cash + value of holdings
    holdings_res = await db.execute(select(Holding).where(Holding.user_id == user.id))
    holdings = holdings_res.scalars().all()

    holdings_value = 0.0
    for h in holdings:
        # Fetch current price dynamically
        try:
            if h.type.lower() == 'crypto':
                price = await binance_connector.get_ticker_price(h.ticker)
            else:
                quote = await yfinance_connector.get_quote(equity_symbol(h.ticker))
                price = quote.get("current_price", h.avg_price)
        except Exception:
            price = h.avg_price
        holdings_value += h.quantity * price

    total_capital = user.cash + holdings_value

    # Update peak capital
    if total_capital > user.peak_capital:
        user.peak_capital = total_capital

    # Calculate drawdown
    drawdown = 0.0
    if user.peak_capital > 0:
        drawdown = (user.peak_capital - total_capital) / user.peak_capital

    state = await risk_for(db, user)
    state.current_drawdown = drawdown
    state.circuit_breaker_active = bool(
        state.emergency_kill_switch_active or drawdown >= user.drawdown_threshold
    )
    await db.commit()


def equity_symbol(ticker: str) -> str:
    if ticker in {"RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK"}:
        return ticker + ".NS"
    return ticker


# --- MARKET DATA, NEWS & AI RECOMMENDATIONS ---

@app.get("/news/macro", response_model=List[Dict[str, Any]])
def get_macro_news(limit: int = 5):
    return news_engine.fetch_macro_news(max_items=limit)

@app.get("/news/{ticker}", response_model=List[Dict[str, Any]])
def get_ticker_news(ticker: str, limit: int = 5):
    return news_engine.fetch_news_for_ticker(ticker, max_items=limit)

@app.get("/signals/{ticker}", response_model=SignalResponse)
async def get_ticker_signal(ticker: str, db: AsyncSession = Depends(get_db),
                            user: User = Depends(get_current_user)):

    # 2. Determine asset type.
    ticker_clean = ticker.upper().strip()
    is_crypto = False
    if ticker_clean.endswith("USDT") or ticker_clean.endswith("BTC") or ticker_clean in ["BTC", "ETH", "SOL", "DOGE"]:
        is_crypto = True
        if not ticker_clean.endswith("USDT") and ticker_clean not in ["BTCUSDT", "ETHUSDT"]:
            ticker_clean += "USDT" # Default to USDT pairs

    # 3. Load historical candles
    df = pd.DataFrame()
    current_price = 0.0
    try:
        if is_crypto:
            klines = await binance_connector.get_historical_klines(ticker_clean, limit=100)
            if klines:
                df = pd.DataFrame(klines)
                current_price = klines[-1]["close"]
        else:
            # yfinance stock format
            stock_ticker = equity_symbol(ticker_clean)
            df = await yfinance_connector.get_historical_data(stock_ticker, period="3mo", interval="1d")
            # lowercase columns
            df.columns = [c.lower() for c in df.columns]
            quote = await yfinance_connector.get_quote(stock_ticker)
            current_price = quote.get("current_price", 0.0)
            if current_price == 0.0 and not df.empty:
                current_price = df['close'].iloc[-1]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch market data for {ticker}: {str(e)}")

    if df.empty:
        raise HTTPException(status_code=404, detail=f"No candle data available for ticker {ticker}")

    if not np.isfinite(current_price) or current_price <= 0:
        raise HTTPException(status_code=502, detail="No valid quote available.")

    # 4. Math indicator data mapping
    scored_df = technical_confidence_score(df)
    last_row = scored_df.iloc[-1]

    indicators = {
        "rsi": float(last_row.get("rsi", 50.0)),
        "ema_short": float(last_row.get("ema_short", current_price)),
        "ema_long": float(last_row.get("ema_long", current_price)),
        "bollinger_upper": float(last_row.get("bb_upper", current_price)) if "bb_upper" in last_row else current_price * 1.02,
        "bollinger_lower": float(last_row.get("bb_lower", current_price)) if "bb_lower" in last_row else current_price * 0.98,
        "candlestick_pattern": str(last_row.get("pattern", "None"))
    }

    # Calculate ATR for risk stops
    df['tr'] = np.maximum(df['high'] - df['low'],
                          np.maximum(abs(df['high'] - df['close'].shift(1)),
                                     abs(df['low'] - df['close'].shift(1))))
    df['atr'] = df['tr'].rolling(window=14).mean()
    atr = float(df['atr'].fillna(df['tr']).iloc[-1])
    if np.isnan(atr) or atr <= 0.0:
        atr = current_price * 0.02

    indicators["atr"] = atr

    # 5. Fetch News & Sentiment Scans
    news_items = await run_in_threadpool(news_engine.fetch_news_for_ticker, ticker_clean, max_items=5)

    # 6. Call Z-Brain AI Gemini module
    from .engine.zbrain import zbrain_engine
    zbrain_result = await zbrain_engine.get_ai_recommendation(
        ticker=ticker_clean,
        price=current_price,
        indicators=indicators,
        news_items=news_items,
        risk_profile=user.risk_profile
    )

    rec_action = zbrain_result["action"]
    tech_score = zbrain_result["confidence"]
    reasoning = zbrain_result["reasoning"]

    # Re-read risk after optional remote requests, just before returning the signal.
    risk_state = await risk_for(db, user)
    is_blocked = risk_state.circuit_breaker_active

    # Diagnostic stop and target for a hypothetical position.
    user_cash = user.cash

    # Create temp risk engine instance
    temp_risk = RiskEngine(max_drawdown_pct=user.drawdown_threshold)
    temp_risk.emergency_kill_switch_active = risk_state.emergency_kill_switch_active
    temp_risk.update_capital(user_cash)
    if risk_state and risk_state.circuit_breaker_active:
        temp_risk.peak_capital = user.peak_capital
        temp_risk.current_capital = user.cash

    stop_loss = temp_risk.calculate_stop_loss(current_price, atr, position_type='long' if rec_action == 'BUY' else 'short', multiplier=2.0)
    target = current_price + (current_price - stop_loss) * 1.5 if rec_action == 'BUY' else current_price - (stop_loss - current_price) * 1.5

    if is_blocked:
        rec_action = 'HOLD'
        reasoning = "Trading halted: Emergency Kill Switch or Drawdown Circuit Breaker is active."

    # Save the signal in db
    db_signal = Signal(
        user_id=user.id,
        price=current_price,
        ticker=ticker_clean,
        action=rec_action,
        confidence=tech_score,
        reasoning=reasoning,
        stop_loss=stop_loss if rec_action != 'HOLD' else None,
        target=target if rec_action != 'HOLD' else None
    )
    db.add(db_signal)
    await db.commit()
    await db.refresh(db_signal)
    # Keep the response private to the requesting session.
    return db_signal


@app.get("/market/candles/{ticker}")
async def get_market_candles(ticker: str, limit: int = Query(100, ge=1, le=365)):
    """Return recent candlestick data for a ticker in unified JSON format."""
    ticker_clean = ticker.upper().strip()
    is_crypto = False
    try:
        if ticker_clean.endswith("USDT") or ticker_clean.endswith("BTC") or ticker_clean in ["BTC", "ETH", "SOL"]:
            is_crypto = True
        if is_crypto:
            klines = await binance_connector.get_historical_klines(ticker_clean, interval="1d", limit=limit)
            # convert to unified format
            out = []
            for item in klines:
                out.append({
                    "time": int(item.get("open_time", 0)) // 1000,
                    "open": float(item.get("open", 0.0)),
                    "high": float(item.get("high", 0.0)),
                    "low": float(item.get("low", 0.0)),
                    "close": float(item.get("close", 0.0)),
                    "volume": float(item.get("volume", 0.0))
                })
            return out
        else:
            stock_ticker = equity_symbol(ticker_clean)
            df = await yfinance_connector.get_historical_data(stock_ticker, period="3mo", interval="1d")
            # ensure columns exist
            cols = [c.lower() for c in df.columns]
            out = []
            for idx, row in df.tail(limit).reset_index().iterrows():
                ts = int(pd.Timestamp(row['Date']).timestamp()) if 'Date' in row else int(datetime.utcnow().timestamp())
                out.append({
                    "time": ts,
                    "open": float(row.get('open', row.get('Open', 0.0))),
                    "high": float(row.get('high', row.get('High', 0.0))),
                    "low": float(row.get('low', row.get('Low', 0.0))),
                    "close": float(row.get('close', row.get('Close', 0.0))),
                    "volume": float(row.get('volume', row.get('Volume', 0)))
                })
            return out
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch candles for {ticker}: {str(e)}")


@app.get("/market/tickers")
async def get_tickers_by_sector(sector: str = "indian"):
    """Return a small curated list of tickers for the requested sector with current price and daily change."""
    # Curated lists (can be extended or made dynamic later)
    mapping = {
        "indian": ["RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK"],
        "us": ["AAPL", "MSFT", "AMZN", "NVDA", "SPY"],
        "crypto": ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "ADAUSDT"],
        "commodity": ["GC=F", "CL=F", "SI=F"]
    }
    mapping["commodities"] = mapping["commodity"]
    tickers = mapping.get(sector.lower(), mapping["indian"])
    out = []
    for t in tickers:
        try:
            if t.endswith("USDT") or t in ["BTC", "ETH"] or t.endswith("BTC"):
                price = await binance_connector.get_ticker_price(t)
                # minimal change calc via last two klines
                klines = await binance_connector.get_historical_klines(t, limit=2)
                if klines and len(klines) >= 2:
                    prev = float(klines[-2]["close"]) if isinstance(klines[-2], dict) else float(klines[-2]["close"])
                    curr = float(klines[-1]["close"]) if isinstance(klines[-1], dict) else float(klines[-1]["close"])
                    change_pct = (curr - prev) / prev * 100 if prev != 0 else 0.0
                else:
                    change_pct = 0.0
            else:
                q = await yfinance_connector.get_quote(equity_symbol(t))
                price = q.get("current_price", 0.0)
                prev_close = q.get("previous_close", price)
                change_pct = (price - prev_close) / prev_close * 100 if prev_close else 0.0
        except Exception:
            price = 0.0
            change_pct = 0.0
        out.append({"ticker": t, "price": float(price or 0.0), "change_pct": round(float(change_pct or 0.0), 3)})
    return out

# --- BACKTEST RUNNER ---

@app.post("/backtest/run")
async def run_strategy_backtest(ticker: str, strategy: Literal["RSI_MeanReversion", "EMA_Crossover", "EMA_Crossover_9_21"] = "RSI_MeanReversion"):
    """Long-only, next-open fills, gross returns and a zero risk-free rate."""
    ticker_clean = ticker.upper().strip()
    ticker_clean = equity_symbol(ticker_clean)

    try:
        if ticker_clean.endswith("USDT") or ticker_clean.endswith("BTC"):
            klines = await binance_connector.get_historical_klines(ticker_clean, limit=120)
            df = pd.DataFrame(klines)
        else:
            df = await yfinance_connector.get_historical_data(ticker_clean, period="6mo", interval="1d")
            df.columns = [c.lower() for c in df.columns]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load data for backtest: {str(e)}")

    if df.empty:
        raise HTTPException(status_code=400, detail="Not enough data to run backtest")

    # Calculate simple backtest return
    df['rsi'] = calculate_rsi(df['close'])
    df['ema_short'] = calculate_ema(df['close'], period=9)
    df['ema_long'] = calculate_ema(df['close'], period=21)

    # Signals at a close may only affect the following session.
    if strategy == "RSI_MeanReversion":
        enter = df["rsi"] < 30
        leave = df["rsi"] > 50
    else:
        spread = df["ema_short"] - df["ema_long"]
        enter = (spread > 0) & (spread.shift(1) <= 0)
        leave = (spread < 0) & (spread.shift(1) >= 0)

    entry = None
    balance = 1.0
    equity = [balance]
    realized = []
    for i in range(1, len(df)):
        opening = float(df["open"].iloc[i])
        close = float(df["close"].iloc[i])
        if not (np.isfinite(opening) and np.isfinite(close) and min(opening, close) > 0):
            raise HTTPException(422, "Invalid OHLC price.")
        if entry is None and enter.iloc[i - 1]:
            entry = opening
        elif entry is not None and leave.iloc[i - 1]:
            realized.append(opening / entry - 1)
            balance *= opening / entry
            entry = None
        equity.append(balance if entry is None else balance * close / entry)

    curve = np.asarray(equity)
    daily = np.diff(curve) / curve[:-1]
    volatility = daily.std() if daily.size else 0
    downside = np.sqrt(np.mean(np.minimum(daily, 0) ** 2)) if daily.size else 0
    annual_factor = np.sqrt(365 if ticker_clean.endswith(("USDT", "BTC")) else 252)
    return {
        "strategy": strategy,
        "ticker": ticker_clean,
        "simulated_data": not settings.ENABLE_EXTERNAL_DATA,
        "total_trades": len(realized),
        "has_open_position": entry is not None,
        "win_rate_pct": 100 * sum(r > 0 for r in realized) / len(realized) if realized else None,
        "total_return_pct": float(curve[-1] - 1) * 100,
        "sharpe_ratio": float(daily.mean() / volatility * annual_factor) if volatility else None,
        "sortino_ratio": float(daily.mean() / downside * annual_factor) if downside else None,
        "max_drawdown_pct": float(np.max(1 - curve / np.maximum.accumulate(curve))) * 100,
    }


@app.get("/risk/status", response_model=RiskStateResponse)
async def get_risk_status(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    state = await risk_for(db, user)
    await db.commit()
    return state


@app.post("/risk/kill-switch")
async def toggle_kill_switch(active: bool, db: AsyncSession = Depends(get_db),
                             user: User = Depends(get_current_user)):
    state = await risk_for(db, user)
    state.emergency_kill_switch_active = active
    state.circuit_breaker_active = active or state.current_drawdown >= user.drawdown_threshold
    await db.commit()
    return {"emergency_kill_switch_active": active,
            "circuit_breaker_active": state.circuit_breaker_active}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    # Keepalive only. Private signals are returned by authenticated HTTP.
    await websocket.accept()
    try:
        while True:
            await websocket.receive_text()
            await websocket.send_text("pong")
    except WebSocketDisconnect:
        return


# Register the Expo export last so static files cannot shadow API routes.
web = ROOT / "frontend" / "dist"
if (web / "index.html").is_file():
    app.mount("/", StaticFiles(directory=web, html=True), name="expo")
