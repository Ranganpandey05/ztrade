from fastapi import FastAPI
from fastapi.testclient import TestClient
from legacy_bridge import mount

def test_embedded_console(tmp_path,monkeypatch):
    monkeypatch.setenv("NEO_PAPER_DB",str(tmp_path / "embedded.sqlite"))
    host=FastAPI()
    @host.get("/original")
    def alive():
        return {"existing":True}
    with TestClient(mount(host)) as client:
        assert client.get("/original").json()["existing"]
        assert client.get("/neo/").status_code==200
        assert client.get("/neo/api/snapshot").json()["model"]["symbol"]=="NOVA.IN"
        assert client.get("/neo/static/app.js").status_code==200
