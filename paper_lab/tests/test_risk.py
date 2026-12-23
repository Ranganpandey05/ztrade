"""Independent tests for the synthetic position engine."""
import json
import random
from decimal import Decimal
import unittest

from neo.risk import plan, transition


def event(kind, ts, **extra):
    return {"id": f"{kind}-{ts}", "kind": kind, "ts": ts, "symbol": "NOVA.IN", **extra}


class SizingTests(unittest.TestCase):
    def test_example_and_cash_limit(self):
        p = plan(100, 1.25, 10000, 0.5)
        self.assertEqual((p["entry"], p["stop"], p["target"]), (100, 97.5, 105))
        self.assertEqual((p["qty"], p["risk_amount"], p["notional"]), (20, 50, 2000))
        self.assertEqual(plan(200, 0.01, 1000, 2)["qty"], 5)

    def test_cent_rounding(self):
        p = plan(100.005, 0.501, 1000.999, 0.1)
        self.assertEqual((p["entry"], p["stop"], p["target"]), (100.01, 99, 102.03))
        self.assertEqual(p["equity"], 1000.99)
        self.assertEqual(p["qty"], 0)
        with self.assertRaises(ValueError):
            transition(None, event("OPEN", 0, plan=p))

    def test_budget_and_no_borrowing(self):
        rng = random.Random(912)
        for _ in range(500):
            p = plan(rng.uniform(100, 5000), rng.uniform(0.005, 45),
                     rng.uniform(1000, 1e7), rng.uniform(0.1, 2))
            self.assertLessEqual(p["risk_amount"], p["risk_budget"])
            self.assertLessEqual(p["notional"], p["equity"])
            dec = {k: Decimal(str(v)) for k, v in p.items()}
            distance = dec["entry"] - dec["stop"]
            self.assertGreaterEqual(distance, 2 * dec["atr"])
            self.assertEqual(dec["target"] - dec["entry"], 2 * distance)
            self.assertEqual(distance * dec["qty"], dec["risk_amount"])
            self.assertTrue((dec["qty"] + 1) * distance > dec["risk_budget"] or
                            (dec["qty"] + 1) * dec["entry"] > dec["equity"])

    def test_bad_numbers(self):
        for i, invalid in enumerate((
            [float("nan"), -5, 0, "1", True, 0.001],
            [float("inf"), -1, 0, 50, 51],
            [999, 1e8, None, False],
            [0.01, 3, -0.1, 0, True, "1", float("-inf")],
        )):
            for number in invalid:
                args = [100, 1, 1000, 0.1]
                args[i] = number
                with self.assertRaises(ValueError):
                    plan(*args)


class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.p = plan(100, 1.25, 10000, 0.5)
        self.open = transition(None, event("OPEN", 10, plan=self.p))
        self.warning = event("NEWS", 11, headline="Unconfirmed fraud investigation",
                             severity="HIGH", verified=False)
        self.paused = transition(self.open, self.warning)
        self.alarm = event("NEWS", 12, headline="Fraud confirmed by regulator",
                           severity="CRITICAL", verified=True)

    def test_guarded_news_and_clear(self):
        self.assertEqual(self.paused["status"], "PAUSED")
        self.assertEqual(self.paused["events"][-1]["headline"], self.warning["headline"])
        with self.assertRaises(ValueError):
            transition(self.paused, event("CLEAR", 12, verified=False))
        cleared = transition(self.paused, event("CLEAR", 12, verified=True))
        self.assertEqual(cleared["status"], "OPEN")
        self.assertEqual(len(cleared["events"]), 3)
        self.assertEqual(len(self.open["events"]), 1)
        self.assertEqual(self.paused["status"], "PAUSED")
        self.assertEqual(json.loads(json.dumps(cleared, allow_nan=False)), cleared)

    def test_verified_close_uses_last_price(self):
        marked = transition(self.paused, event("TICK", 12, price=99.2))
        self.assertEqual(marked["status"], "PAUSED")
        closed = transition(marked, self.alarm)
        self.assertEqual((closed["status"], closed["price"], closed["pnl"]),
                         ("CLOSED", 99.2, -16))
        self.assertEqual(closed["events"][-1]["kind"], "NEWS")
        self.assertIn("Auto-cut", closed["reason"])

    def test_no_blind_auto_exit(self):
        for text in ("No evidence of fraud", "Fraud allegation denied", "Quarterly update"):
            self.assertEqual(transition(self.open, {**self.alarm, "headline": text})["status"],
                             "OPEN")
        for update in ({"headline": "Possible bankruptcy"}, {"severity": "LOW"},
                       {"verified": False}):
            self.assertEqual(transition(self.open, {**self.alarm, **update})["status"],
                             "PAUSED")
        self.assertEqual(transition(self.paused, {**self.alarm, "headline": "No fraud"})["status"],
                         "PAUSED")

    def test_tick_exit_during_review_and_gap(self):
        for price, pnl in [(97.5, -50), (105, 100), (95, -100)]:
            result = transition(self.paused, event("TICK", 15, price=price))
            self.assertEqual((result["status"], result["pnl"]), ("CLOSED", pnl))
            self.assertEqual(transition(result, event("TICK", 16, price=101)), result)

    def test_manual_flatten(self):
        marked = transition(self.open, event("TICK", 12, price=101.25))
        result = transition(marked, event("CLOSE", 13))
        self.assertEqual((result["price"], result["pnl"], result["status"]),
                         (101.25, 25, "CLOSED"))
        self.assertEqual(transition(self.paused, event("CLOSE", 12))["status"], "CLOSED")

    def test_ignored_events(self):
        for update in (self.warning, {**self.alarm, "id": self.warning["id"]},
                       {**self.alarm, "ts": 9}, {**self.alarm, "symbol": "ORBIT.US"}):
            self.assertEqual(transition(self.paused, update), self.paused)

    def test_invalid_input_or_tampered_quantity(self):
        for bad in ({"qty": 200}, {"stop": 0}, {"target": 400}):
            with self.assertRaises(ValueError):
                transition(None, event("OPEN", 10, plan={**self.p, **bad}))
        for bad in ({"verified": "yes"}, {"headline": ""}, {"severity": "bogus"},
                    {"ts": 12.5}, {"id": ""}, {"kind": "OPEN"}):
            with self.assertRaises(ValueError):
                transition(self.open, {**self.alarm, **bad})
        with self.assertRaises(ValueError):
            transition(None, self.warning)
        with self.assertRaises(ValueError):
            transition(self.open, event("TICK", 12))
