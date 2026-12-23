from fastapi.testclient import TestClient
from neo.server import create_app
import pytest
import csv,io

@pytest.fixture
def desk(tmp_path):
    with TestClient(create_app(tmp_path/"news.sqlite")) as client:
        yield client

def send(c,kind):
    return c.post("/api/event",json={"kind":kind,"symbol":"NOVA.IN"}).json()["position"]

def wire(state,source="Demo wire",headline="Issuer reports a trading halt",**extra):
    return dict(symbol="NOVA.IN",position_id=state["events"][0]["id"],
                observed_at=state["ts"],incident="item-21",source=source,
                bulletin_id="id"+str(state["ts"]),severity="HIGH",headline=headline)|extra

def post(c,msg,code=200):
    r=c.post("/api/bulletin",json=msg)
    assert r.status_code==code,r.text
    if code==200:return r.json()["position"]

def test_pause_until_second_source(desk):
    first=wire(send(desk,"OPEN"))
    p=post(desk,first)
    assert p["status"]=="PAUSED"
    assert post(desk,first)==p
    p=post(desk,wire(p))
    assert p["status"]=="PAUSED"
    p=post(desk,wire(p,"Demo exchange"))
    assert p["status"]=="CLOSED"
    assert p["events"][-1]["verified"]
    rows=list(csv.DictReader(io.StringIO(desk.get("/api/log.csv").text)))
    assert rows[-1]["source"]=="Demo exchange"

def test_different_incident_and_denial(desk):
    p=post(desk,wire(send(desk,"OPEN")))
    p=post(desk,wire(p,"Demo issuer",incident="different"))
    p=post(desk,wire(p,"Demo issuer",headline="No trading halt"))
    p=post(desk,wire(p,"Demo issuer"))
    assert p["status"]=="PAUSED"
    p=send(desk,"CLEAR")
    p=post(desk,wire(p))
    assert p["status"]=="PAUSED"

def test_stale_and_malformed(desk):
    p=send(desk,"OPEN")
    post(desk,wire(p,position_id="5"*32),409)
    post(desk,wire(p,verified=True),422)
    post(desk,wire(p,observed_at=7),409)
    post(desk,wire(p,symbol="GOLD.SIM"),409)
    post(desk,wire(p,headline="   "),409)
    send(desk,"CLOSE")
    send(desk,"RESET")
    send(desk,"OPEN")
    post(desk,wire(p),409)

def test_untrusted_strings_are_escaped_in_csv(desk):
    p=post(desk,wire(send(desk,"OPEN"),headline="=1+2"))
    assert p["status"]=="OPEN"
    assert "'=1+2" in desk.get("/api/log.csv").text

def test_uncertain_and_old_sources(desk):
    p=post(desk,wire(send(desk,"OPEN"),headline="Possible halt"))
    p=post(desk,wire(p,"Demo issuer"))
    for _ in range(3):
        p=send(desk,"UP")
        p=send(desk,"DOWN")
    p=post(desk,wire(p,"Demo exchange"))
    assert p["status"]=="PAUSED"
