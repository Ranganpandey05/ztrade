"""Chronology, score interpretation and abstention checks for the paper selector."""
import json
import unittest

import numpy as np

from neo import selector as m


class TestSelector(unittest.TestCase):
    def test_synthetic_ohlc_is_valid_and_reproducible(self):
        for s in m.SYMBOLS:
            bars = m._market(s)
            self.assertTrue((bars > 0).all())
            np.testing.assert_array_equal(bars, m._market(s))
            self.assertTrue((bars[:, 1] >= bars[:, (0, 3)].max(axis=1)).all())
            self.assertTrue((bars[:, 2] <= bars[:, (0, 3)].min(axis=1)).all())

    def test_features_use_no_future_bars(self):
        bars = m._market(m.SYMBOLS[0])
        altered = bars.copy()
        altered[481:] *= 2
        for base, changed in zip(m._features(bars), m._features(altered)):
            np.testing.assert_array_equal(base[:481], changed[:481])

    def test_label_horizons_and_boundaries(self):
        bars = m._market(m.SYMBOLS[0])
        t, _, _, labels, _ = m._rows(bars)
        train, cal, test = m._splits(t)
        self.assertLess(max(t[train])+m.MAX_H, min(t[cal]))
        self.assertLess(max(t[cal])+m.MAX_H, min(t[test]))
        self.assertLess(max(t[test])+m.MAX_H, m.TEST_END)
        for j, (_, h) in enumerate(m.RULES):
            target = bars[t+h, 3] > bars[t+1, 0] * (1 + m.FEE)
            np.testing.assert_array_equal(labels[:, j], target)

    def test_holdout_cannot_affect_fitting_samples(self):
        bars = m._market(m.SYMBOLS[1])
        t, x, a, y, _ = m._rows(bars)
        train, cal, _ = m._splits(t)
        bars[m.CAL_END:] *= 3.0
        _, x2, a2, y2, _ = m._rows(bars)
        for first, second in ((x, x2), (a, a2), (y, y2)):
            np.testing.assert_array_equal(first[train | cal], second[train | cal])

    def test_active_and_threshold_rules(self):
        p = np.array([[.99, .56, .76], [.99, .20, .45], [.69, .54, .4],
                      [.56, .9, .81]])
        flags = np.array([[0, 1, 1], [0, 0, 0], [0, 1, 0], [1, 1, 1]], dtype=bool)
        which, accepted = m._rank(p, flags)
        np.testing.assert_array_equal(which, [2, 0, 1, 1])
        np.testing.assert_array_equal(accepted, [True, False, False, True])

    def test_brier_and_coverage_denominators(self):
        p = np.array([[.75, .80], [.4, .8], [.5, .8]])
        flags = np.array([[1, 0], [1, 0], [0, 0]], dtype=bool)
        y = np.array([[1, 0], [0, 1], [1, 1]])
        v = m._evaluate(p, flags, y, np.array([.5, .6]))
        self.assertEqual((v['samples'], v['accepted'], v['decisions']), (2, 1, 3))
        self.assertAlmostEqual(v['brier'], (.25**2 + .4**2)/2)
        self.assertEqual(v['baseline_brier'], .25)
        self.assertEqual(v['coverage'], .333333)
        self.assertEqual(v['hit_rate'], 1)

    def test_snapshots(self):
        for symbol in m.SYMBOLS:
            s = m.snapshot(symbol)
            json.dumps(s, allow_nan=False)
            self.assertEqual(len(s['series']), 90)
            self.assertEqual(s['series'][-1], s['price'])
            self.assertGreater(s['atr'], 0)
            self.assertEqual(len(s['candidates']), 3)
            active = [c['probability'] for c in s['candidates'] if c['active']]
            if active:
                self.assertEqual(s['confidence'], max(active))
            self.assertEqual(s['action'] == 'BUY', bool(active and max(active) >= m.MIN_PROB))
            self.assertEqual(s['evaluation']['decisions'], 1568)
        self.assertEqual(m.snapshot('NOVA.IN')['action'], 'BUY')
        with self.assertRaises(ValueError):
            m.snapshot('UNSUPPORTED')
