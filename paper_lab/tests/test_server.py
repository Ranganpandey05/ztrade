"""API checks with a separate SQLite file for every test."""
from concurrent.futures import ThreadPoolExecutor
import csv
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from neo.server import create_app


class ConsoleTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "paper.sqlite"
        self.client = self.enterContext(TestClient(create_app(self.path)))

    def send(self, kind, symbol="NOVA.IN", status=200, **fields):
        r = self.client.post("/api/event", json={"kind": kind, "symbol": symbol, **fields})
        self.assertEqual(r.status_code, status, r.text[:200])
        return r.json()

    def test_nested_mount_and_static_assets(self):
        host = FastAPI()
        host.mount("/neo", create_app(self.path))
        with TestClient(host) as client:
            self.assertIn("./static/app.js", client.get("/neo/").text)
            for item in ("style.css", "app.js"):
                self.assertEqual(client.get("/neo/static/" + item).status_code, 200)
            self.assertEqual(client.get("/neo/api/health").json()["mode"], "paper")
            self.assertIsNone(client.get("/neo/api/snapshot").json()["position"])
            r = client.post("/neo/api/event", json={"kind": "OPEN", "symbol": "NOVA.IN"})
            self.assertEqual(r.json()["position"]["status"], "OPEN")
            self.assertEqual(client.get("/neo/api/log.csv").status_code, 200)

    def test_loopback_and_origin(self):
        for header in ({"Origin": "https://outside.invalid"}, {"Host": "outside.invalid"}):
            self.assertEqual(self.client.get("/api/health", headers=header).status_code, 403)
        self.assertEqual(self.client.get("/api/health", headers={"Origin":"http://testserver"}).status_code, 200)
        with TestClient(create_app(self.path), base_url="http://127.0.0.1:8624",
                        client=("192.0.2.55", 1024)) as external:
            self.assertEqual(external.get("/api/health").status_code, 403)

    def test_validation_and_untrusted_event_data(self):
        for query in ("symbol=LIVE", "risk_pct=0", "risk_pct=5", "equity=nan",
                      "equity=0", "price=20"):
            self.assertEqual(self.client.get("/api/snapshot?" + query).status_code, 422)
        for malformed in ({"verified": True}, {"price": 10}, {"severity": "CRITICAL"},
                          {"risk_pct": True}, {"equity": "1500"}, {"request_id": ""}):
            self.send("OPEN", status=422, **malformed)
        self.send("NEWS", status=422)
        self.send("OPEN", equity=1000, risk_pct=0.1, status=422)
        self.send("TARGET", status=409)
        self.send("RESET", status=409)

    def test_frozen_plan_and_symbol_isolation(self):
        first = self.send("OPEN", equity=50000, risk_pct=1)
        self.send("RESET", status=409)
        self.send("OPEN", status=409)
        separate = self.send("OPEN", symbol="ORBIT.US")
        self.assertEqual(separate["model"]["action"], "WAIT")
        self.assertTrue(separate["position"]["events"][0]["override"])
        self.assertIn("WAIT", separate["position"]["reason"])
        self.assertEqual(self.send("UP")["plan"], first["plan"])
        self.assertEqual(self.client.get("/api/snapshot?equity=5000").json()["plan"], first["plan"])
        self.assertEqual(self.client.get("/api/snapshot?symbol=ORBIT.US").json(), separate)
        self.assertIsNone(self.client.get("/api/snapshot?symbol=GOLD.SIM").json()["position"])

    def test_automatic_and_manual_exits(self):
        for command, limit in (("STOP", "stop"), ("TARGET", "target")):
            self.send("OPEN")
            self.assertEqual(self.send("RUMOR")["position"]["status"], "PAUSED")
            result = self.send(command)["position"]
            self.assertEqual(result["status"], "CLOSED")
            self.assertEqual(result["price"], result["plan"][limit])
            self.send("RESET")
        self.send("OPEN")
        self.send("RUMOR")
        self.assertEqual(self.send("CLEAR")["position"]["status"], "OPEN")
        self.assertEqual(self.send("CLOSE")["position"]["status"], "CLOSED")

    def test_replay_atomic_receipt_csv_and_reopening_file(self):
        self.send("OPEN", request_id="start1")
        result = self.send("REPLAY", request_id="replay1")
        position = result["position"]
        self.assertEqual(position["status"], "CLOSED")
        self.assertLess(position["pnl"], 0)
        self.assertEqual(self.send("REPLAY", request_id="replay1"), result)
        with TestClient(create_app(self.path)) as restarted:
            self.assertEqual(restarted.get("/api/snapshot").json(), result)
            log = restarted.get("/api/log.csv")
            self.assertIn("attachment", log.headers["content-disposition"])
            lines = list(csv.DictReader(io.StringIO(log.text)))
            self.assertEqual([x["kind"] for x in lines], ["OPEN","NEWS","TICK","NEWS"])
            self.assertEqual(lines[-1]["status"], "CLOSED")
            self.assertTrue(lines[-1]["headline"])
            self.assertEqual(float(lines[-1]["pnl"]), position["pnl"])
        self.send("RESET", request_id="reset1")
        self.assertIsNone(self.send("OPEN", request_id="start1")["position"])
        next_position = self.send("OPEN", request_id="start2")
        self.assertEqual(self.send("REPLAY", request_id="replay1"), next_position)
        self.assertEqual(self.send("RESET", request_id="reset1"), next_position)
        self.send("DOWN", request_id="replay1", status=409)

    def test_rollback_and_retry(self):
        self.send("OPEN")
        self.send("CLEAR", request_id="clear1", status=422)
        self.send("RUMOR")
        self.assertEqual(self.send("CLEAR", request_id="clear1")["position"]["status"], "OPEN")

    def test_concurrent_retry_applies_once(self):
        self.send("OPEN")
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.send("UP", request_id="tick"), range(6)))
        self.assertTrue(all(x == results[0] for x in results))
        self.assertEqual(len(results[0]["position"]["events"]), 2)

    def test_env_path(self):
        override = self.path.parent / "other" / "store.sqlite"
        with patch.dict("os.environ", {"NEO_PAPER_DB": str(override)}):
            create_app()
        self.assertTrue(override.is_file())
