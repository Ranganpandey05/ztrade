"""Fictional local news feed. No real-world identity or headline verification."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field
from . import risk

class Bulletin(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    symbol: Literal["NOVA.IN","ORBIT.US","COIN.SIM","GOLD.SIM"]
    position_id: str = Field(pattern="^[0-9a-f]{32}$")
    bulletin_id: str = Field(pattern="^[a-zA-Z0-9_-]{1,48}$")
    incident: str = Field(pattern="^[a-zA-Z0-9_-]{1,36}$")
    source: Literal["Demo wire","Demo exchange","Demo issuer"]
    severity: Literal["LOW","HIGH","CRITICAL"]
    headline: str = Field(min_length=3,max_length=240)
    observed_at: int = Field(ge=0,le=10000000)


def handle(state, b):
    """Two simulated sources must agree on the incident, term and severity class."""
    if not state or b.position_id != state["events"][0]["id"] or state["symbol"]!=b.symbol:
        raise ValueError("Select an existing scenario for this bulletin.")
    eid="feed-"+b.bulletin_id
    if any(e["id"]==eid for e in state["events"]):
        return state
    if state["status"]=="CLOSED" or b.observed_at != state["ts"]:
        raise ValueError("Position closed or stale event. Refresh the active snapshot.")
    text=" ".join(b.headline.split())
    if len(text)<3:
        raise ValueError("Enter a simulated headline.")
    term=risk._ADVERSE.search(text)
    tag=term.group().lower() if term else ""
    qualifies=bool(tag and b.severity!="LOW" and not risk._UNCERTAIN.search(text)
                   and not risk._NEGATED.search(text))
    verified=False
    for e in reversed(state["events"]):
        if e["kind"]=="CLEAR" or state["ts"]-e["ts"]>=5:
            break
        if e.get("incident")!=b.incident:
            continue
        if e.get("denial"):
            break
        if e.get("source")!=b.source and e.get("term")==tag and e.get("qualifies"):
            verified=qualifies
            break
    item=dict(id=eid,kind="NEWS",symbol=b.symbol,ts=state["ts"]+1,headline=text,
              severity=b.severity,verified=verified)
    result=risk.transition(state,item)
    result["events"][-1].update(incident=b.incident,source=b.source,term=tag,
                                qualifies=qualifies,denial=bool(risk._NEGATED.search(text)))
    return result
