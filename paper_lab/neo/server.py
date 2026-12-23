"""Local-only API for the isolated fictional markets. No broker connections."""
import csv
from contextlib import closing
from decimal import Decimal, ROUND_HALF_UP
from io import StringIO
from ipaddress import ip_address
import json
import os
from pathlib import Path
import sqlite3
from typing import Literal
from urllib.parse import urlsplit
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from . import risk, selector
from .bulletins import Bulletin, handle

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "static"
Symbol = Literal["NOVA.IN", "ORBIT.US", "COIN.SIM", "GOLD.SIM"]
Kind = Literal["OPEN", "UP", "DOWN", "STOP", "TARGET", "RUMOR",
               "THREAT", "CLEAR", "CLOSE", "RESET", "REPLAY"]


class Scenario(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    symbol: Symbol = "NOVA.IN"
    equity: float = Field(default=100000, ge=1000, le=10000000)
    risk_pct: float = Field(default=0.5, ge=0.1, le=2)


class Command(Scenario):
    model_config = ConfigDict(strict=True)
    symbol: Symbol
    kind: Kind
    request_id: str | None = Field(default=None, min_length=1, max_length=128,
                                    pattern=r"^[A-Za-z0-9_.:-]+$")


def _local(host):
    if host == "localhost":
        return True
    try:
        return ip_address(host).is_loopback
    except ValueError:
        return False


def _allowed(request):
    peer = request.client.host if request.client else None
    host = request.url.hostname
    if peer == "testclient":
        if host not in ("testserver", "testclient") and not _local(host):
            return False
    elif not _local(peer) or not _local(host):
        return False
    origin = request.headers.get("origin")
    if not origin:
        return True
    parsed = urlsplit(origin)
    return parsed.scheme == request.url.scheme and parsed.netloc == request.url.netloc


def _current(db, symbol):
    row = db.execute("SELECT state FROM positions WHERE symbol=?", (symbol,)).fetchone()
    return json.loads(row[0]) if row else None


def _result(model, proposed, position):
    return {"model": model, "plan": position["plan"] if position else proposed,
            "position": position}


def _step(state, kind, symbol, proposed, model):
    if kind == "RESET":
        if not state or state["status"] != "CLOSED":
            raise HTTPException(409, "Close the paper position before resetting.")
        return None
    ev = {"id": uuid4().hex, "symbol": symbol, "ts": state["ts"] + 1 if state else 0}
    if kind == "OPEN":
        if state:
            raise HTTPException(409, "A position already exists. Close and reset it first.")
        opened = risk.transition(None, dict(ev, kind="OPEN", plan=proposed))
        override = model["action"] == "WAIT"
        if override:
            opened["reason"] = "Manual override of WAIT. Paper scenario only."
        opened["events"][0].update(reason=opened["reason"], override=override,
                                    action=model["action"], strategy=model["strategy"],
                                    confidence=model["confidence"])
        return opened
    if not state or state["status"] == "CLOSED":
        raise HTTPException(409, "This command needs an active paper position.")
    if kind == "REPLAY":
        for action in ("RUMOR", "DOWN", "THREAT"):
            state = _step(state, action, symbol, proposed, model)
            # A stop hit on the adverse tick takes priority over later news.
            if state["status"] == "CLOSED":
                break
        return state
    limits = state["plan"]
    if kind in ("UP", "DOWN"):
        half_atr = (Decimal(str(limits["atr"])) / 2).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP)
        delta = max(Decimal("0.01"), half_atr) * (1 if kind == "UP" else -1)
        price = max(Decimal("0.01"), Decimal(str(state["price"])) + delta)
        ev.update(kind="TICK", price=float(price))
    elif kind in ("STOP", "TARGET"):
        ev.update(kind="TICK", price=limits[kind.lower()])
    elif kind == "RUMOR":
        ev.update(kind="NEWS", severity="HIGH", verified=False,
                  headline=f"{symbol} • Unconfirmed fraud investigation reported")
    elif kind == "THREAT":
        ev.update(kind="NEWS", severity="CRITICAL", verified=True,
                  headline=f"{symbol} • Fraud confirmed by simulated regulator")
    elif kind == "CLEAR":
        ev.update(kind="CLEAR", verified=True)
    else:
        ev.update(kind="CLOSE")
    return risk.transition(state, ev)


def _apply(db, cmd, proposed, model):
    # Serialise the read, all replay steps, and the durable receipt together.
    db.execute("BEGIN IMMEDIATE")
    state = _current(db, cmd.symbol)
    if cmd.request_id:
        payload = json.dumps([cmd.kind, float(cmd.equity), float(cmd.risk_pct)])
        old = db.execute("SELECT payload FROM receipts WHERE symbol=? AND request_id=?",
                         (cmd.symbol, cmd.request_id)).fetchone()
        if old:
            if old[0] != payload:
                raise HTTPException(409, "That request ID was already used for another command.")
            # A delayed retry after a reset must never resurrect the old position.
            return state
        db.execute("INSERT INTO receipts VALUES (?,?,?)", (cmd.symbol, cmd.request_id, payload))
    try:
        state = _step(state, cmd.kind, cmd.symbol, proposed, model)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if state is None:
        db.execute("DELETE FROM positions WHERE symbol=?", (cmd.symbol,))
    else:
        db.execute("INSERT OR REPLACE INTO positions VALUES (?,?)",
                   (cmd.symbol, json.dumps(state, allow_nan=False)))
    return state


def create_app(path=None):
    filename = Path(path or os.getenv("NEO_PAPER_DB") or ROOT / ".local" / "paper.sqlite")
    filename.parent.mkdir(parents=True, exist_ok=True)

    def connect():
        return sqlite3.connect(filename, timeout=10)

    with closing(connect()) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS positions (symbol TEXT PRIMARY KEY, state TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS receipts (
                symbol TEXT, request_id TEXT, payload TEXT NOT NULL,
                PRIMARY KEY (symbol, request_id));
        """)
    app = FastAPI(title="ZTradeNeo · fictional paper scenarios",
                  docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        if not _allowed(request):
            return JSONResponse({"detail": "Loopback and same-origin access only."}, status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.get("/")
    def home():
        return FileResponse(STATIC / "index.html")

    @app.get("/api/health")
    def health():
        return {"status": "ok", "mode": "paper"}

    @app.get("/api/snapshot")
    def snapshot(symbol: Symbol="NOVA.IN", equity: float=Query(100000,ge=1000,le=10000000),
                 risk_pct: float=Query(.5,ge=.1,le=2), request: Request=None):
        if set(request.query_params) - {"symbol","equity","risk_pct"}:
            raise HTTPException(422,"Unknown scenario parameter.")
        q=Scenario(symbol=symbol,equity=equity,risk_pct=risk_pct)
        model = selector.snapshot(q.symbol)
        proposed = risk.plan(model["price"], model["atr"], q.equity, q.risk_pct)
        with closing(connect()) as db:
            return _result(model, proposed, _current(db, q.symbol))

    @app.post("/api/event")
    def event(cmd: Command):
        model = selector.snapshot(cmd.symbol)
        proposed = risk.plan(model["price"], model["atr"], cmd.equity, cmd.risk_pct)
        with closing(connect()) as db, db:
            state = _apply(db, cmd, proposed, model)
        return _result(model, proposed, state)

    @app.post("/api/bulletin")
    def ingest(item: Bulletin):
        with closing(connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            try:
                state=handle(_current(db,item.symbol), item)
            except ValueError as exc:
                raise HTTPException(409,str(exc)) from exc
            db.execute("UPDATE positions SET state=? WHERE symbol=?",
                       (json.dumps(state,allow_nan=False),item.symbol))
        return _result(selector.snapshot(item.symbol),state["plan"],state)

    @app.get("/api/log.csv")
    def log(symbol: Symbol = "NOVA.IN"):
        with closing(connect()) as db:
            state = _current(db, symbol)
        stream = StringIO(newline="")
        fields = ["symbol", "ts", "kind", "status", "price", "pnl", "entry", "qty",
                  "stop", "target", "reason", "headline", "verified", "severity",
                  "strategy", "confidence", "action", "override", "id","incident","source"]
        writer = csv.DictWriter(stream, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        if state:
            for item in state["events"]:
                row={**state["plan"], **item}
                for key,value in row.items():
                    if isinstance(value,str) and value.lstrip().startswith(("=","+","-","@")):
                        row[key]="'"+value
                writer.writerow(row)
        return Response(stream.getvalue(), media_type="text/csv", headers={
            "Content-Disposition": f'attachment; filename="{symbol}-paper-log.csv"'
        })

    app.mount("/static", StaticFiles(directory=STATIC), name="static")
    return app
