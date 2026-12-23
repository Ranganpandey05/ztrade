"""Pure state transitions for one fictional, long-only paper position.

All prices and balances are in the same simulated currency. There is no order
router, network access, live news verification or account connection. A scenario
driver supplies the verification flag. The text screen is a small English
keyword heuristic, not a fact checker. Never use this module for live execution.
"""
from decimal import Decimal, ROUND_CEILING, ROUND_DOWN, ROUND_HALF_UP
import re

_CENT = Decimal("0.01")
_ADVERSE = re.compile(
    r"\b(?:fraud(?:ulent)?|default(?:s|ed)?|breach(?:es|ed)?|cyberattack|"
    r"attack(?:s|ed)?|hack(?:s|ed)?|exploit(?:s|ed)?|bankrupt(?:cy)?|"
    r"insolven(?:cy|t)|halts?|halted|suspend(?:ed|s)?|suspension|"
    r"recall(?:s|ed)?|investigation|probe|lawsuit|sanctions?|shutdown|"
    r"outage|downgrade(?:s|d)?|liquidation|crash(?:es|ed)?|scandal|"
    r"misconduct|theft|plunge(?:s|d)?|collapse(?:s|d)?|delist(?:ing|ed)?|"
    r"freeze|frozen|ban(?:ned)?|profit warning|earnings miss|data leak)\b", re.I
)
_NEGATED = re.compile(
    r"\b(?:no|not|denies|denied|denial|refutes?|false|retracted|dismissed|"
    r"resolved|cleared|unfounded|averted|debunked|lifted|ruled out)\b", re.I
)
_UNCERTAIN = re.compile(
    r"\b(?:rumou?rs?|unconfirmed|unverified|alleged(?:ly)?|possible|"
    r"possibly|may|might|could|suspected|speculation)\b|\?", re.I
)


def _number(value, name):
    if type(value) not in (int, float):
        raise ValueError(f"{name} must be a number")
    x = Decimal(str(value))
    if not x.is_finite() or not 0 < x <= 10**10:
        raise ValueError(f"{name} must be positive, finite and at most 10 billion")
    return x


def _price(value):
    price = _number(value, "price").quantize(_CENT, rounding=ROUND_HALF_UP)
    if price < _CENT:
        raise ValueError("The minimum simulated price is one cent")
    return price


def plan(price: float, atr: float, equity: float, risk_pct: float) -> dict:
    """Size whole units using a two-ATR stop and a target twice as far away.

    risk_pct=0.5 means 0.5 percent of the scenario balance. The risk budget
    applies only if the exit fills at the exact stop. A gap can cost more.
    """
    entry = _price(price)
    volatility = _number(atr, "atr")
    cash = _number(equity, "equity")
    pct = _number(risk_pct, "risk_pct")
    if not 1000 <= cash <= 10_000_000:
        raise ValueError("Scenario equity must be between 1,000 and 10,000,000")
    if not Decimal("0.1") <= pct <= 2:
        raise ValueError("risk_pct must be between 0.1 and 2.0")
    cash = cash.quantize(_CENT, rounding=ROUND_DOWN)
    distance = (2 * volatility).quantize(_CENT, rounding=ROUND_CEILING)
    if distance >= entry:
        raise ValueError("The simulated stop must be above zero")
    budget = (cash * pct / 100).quantize(_CENT, rounding=ROUND_DOWN)
    qty = int(min(cash // entry, budget // distance))
    return {
        "entry": float(entry), "stop": float(entry - distance),
        "target": float(entry + 2 * distance), "qty": qty,
        "risk_budget": float(budget), "risk_amount": float(qty * distance),
        "notional": float(qty * entry), "equity": float(cash),
        "risk_pct": float(pct), "atr": float(volatility),
    }


def _open(event):
    proposal = event.get("plan")
    if not isinstance(proposal, dict):
        raise ValueError("OPEN needs a simulation plan")
    expected = plan(proposal.get("entry"), proposal.get("atr"),
                    proposal.get("equity"), proposal.get("risk_pct"))
    if any(type(proposal.get(k)) not in (int, float) or proposal[k] != v
           for k, v in expected.items()):
        raise ValueError("Plan no longer matches the scenario inputs")
    if not expected["qty"]:
        raise ValueError("The paper budget cannot cover one whole unit")
    return {
        "symbol": event["symbol"], "plan": expected, "status": "OPEN",
        "price": expected["entry"], "pnl": 0.0, "events": [],
        "reason": "Paper position opened with simulated stop and target.",
    }


def _news(position, event, audit):
    headline = event.get("headline")
    if not isinstance(headline, str) or not 1 <= len(headline.strip()) <= 500:
        raise ValueError("Provide a headline of 1 to 500 characters")
    level = event.get("severity", "LOW")
    verified = event.get("verified", False)
    if level not in ("LOW", "HIGH", "CRITICAL") or type(verified) is not bool:
        raise ValueError("Invalid news severity or verification flag")
    headline = " ".join(headline.split())
    audit.update(headline=headline, severity=level, verified=verified)
    if not _ADVERSE.search(headline):
        return "No matching adverse term. No status change."
    if _NEGATED.search(headline):
        return "Possible denial or resolution. No status change."
    if verified and level in ("HIGH", "CRITICAL") and not _UNCERTAIN.search(headline):
        position["status"] = "CLOSED"
        return "Auto-cut on verified adverse scenario news at the last simulated price."
    position["status"] = "PAUSED"
    return "Adverse headline under review. Stop and target remain active."


def transition(state: dict | None, event: dict) -> dict:
    """Consume one event without changing earlier states.

    Use unique event IDs within a position. Events at the same simulated second
    are processed in arrival order. Duplicates, older messages, foreign symbols
    and events after exit are no-ops. Start a separate position with state=None.
    PAUSED means review required; it does not freeze the simulated price or P&L.
    """
    if not isinstance(event, dict):
        raise ValueError("Expected an event object")
    eid, kind, symbol, ts = (event.get(k) for k in ("id", "kind", "symbol", "ts"))
    if not isinstance(eid, str) or not 1 <= len(eid.strip()) <= 128:
        raise ValueError("A nonempty event id of up to 128 characters is required")
    if not isinstance(symbol, str) or not re.fullmatch(r"[A-Za-z0-9._-]{1,40}", symbol):
        raise ValueError("Invalid simulated symbol")
    if type(ts) is not int or not 0 <= ts <= 2**53 - 1:
        raise ValueError("Expected nonnegative integer simulated seconds")
    if state is not None and (
        state["status"] == "CLOSED" or state["symbol"] != symbol
        or ts < state["ts"] or any(e["id"] == eid for e in state["events"])
    ):
        return state
    audit = {"id": eid, "kind": kind, "symbol": symbol, "ts": ts}
    if state is None:
        if kind != "OPEN":
            raise ValueError("Start a paper position with OPEN")
        position = _open(event)
        reason = position["reason"]
    else:
        position = state.copy()
        limits = position["plan"]
        if kind in ("TICK", "CLOSE"):
            value = event.get("price", position["price"] if kind == "CLOSE" else None)
            price = _price(value)
            position["price"] = float(price)
            position["pnl"] = float((price - Decimal(str(limits["entry"]))) * limits["qty"])
            if kind == "CLOSE":
                position["status"] = "CLOSED"
                reason = "Manual paper exit."
            elif position["price"] <= limits["stop"]:
                position["status"] = "CLOSED"
                reason = "Stop reached. Filled at the observed simulated price."
            elif position["price"] >= limits["target"]:
                position["status"] = "CLOSED"
                reason = "Take-profit target reached at the simulated price."
            else:
                reason = ("Price updated during review. Protective exits remain active."
                          if position["status"] == "PAUSED" else "Paper price updated.")
        elif kind == "NEWS":
            reason = _news(position, event, audit)
        elif kind == "CLEAR":
            if event.get("verified") is not True or position["status"] != "PAUSED":
                raise ValueError("A verified review is required to clear a pause")
            position["status"] = "OPEN"
            audit["verified"] = True
            reason = "Review cleared. Normal paper monitoring resumed."
        else:
            raise ValueError("Expected TICK, NEWS, CLOSE or CLEAR for an active position")
    position.update(reason=reason, ts=ts)
    audit.update(reason=reason, status=position["status"], price=position["price"],
                 pnl=position["pnl"])
    position["events"] = [*position["events"], audit]
    return position
