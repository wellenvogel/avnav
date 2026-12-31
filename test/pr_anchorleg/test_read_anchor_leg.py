"""
An active anchor watch must survive a server restart.

The viewer stores an anchor watch as a leg with "from" (the anchor) and
anchorDistance, but a "to" without lat/lon, e.g.
  {"from": {"lat": 34.05, "lon": -77.88, ...}, "to": {"server": false, "name": null},
   "anchorDistance": 40, ...}
AVNRouter.readCurrentLeg computed the leg length for a log line from "to",
float(None) raised, and the leg was treated as missing, so the anchor watch was
gone after a restart (and currentLeg.json was overwritten with an empty leg).

Run: python3 test/pr_anchorleg/test_read_anchor_leg.py
"""
import json
import os
import sys
import tempfile
import types
import unittest

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'server')
for sub in ('', 'handler'):
    sys.path.insert(0, os.path.join(BASE, sub))

from avnrouter import AVNRouter  # noqa: E402

ANCHOR_LEG = {
    "from": {"lon": -77.8893756, "lat": 34.0497916, "server": False, "name": None},
    "to": {"server": False, "name": None},
    "active": False, "currentTarget": -1, "approach": False, "approachDistance": 200,
    "anchorDistance": 40, "useRhumbLine": False, "nextWpMode": "late", "nextWpTime": 10,
}
ROUTE_LEG = {
    "from": {"lon": 13.1, "lat": 54.1, "name": "a"},
    "to": {"lon": 13.2, "lat": 54.2, "name": "b"},
    "active": True, "currentTarget": 1, "approach": False, "approachDistance": 200,
}


class ReadCurrentLegTest(unittest.TestCase):
    def read(self, leg):
        with tempfile.TemporaryDirectory() as d:
            fn = os.path.join(d, 'currentLeg.json')
            with open(fn, 'w') as f:
                json.dump(leg, f)
            router = types.SimpleNamespace(currentLegFileName=fn,
                                           MAXROUTESIZE=AVNRouter.MAXROUTESIZE,
                                           wpToLatLon=AVNRouter.wpToLatLon,
                                           currentLegTimestamp=None)
            return AVNRouter.readCurrentLeg(router)

    def test_anchor_watch_survives_restart(self):
        leg = self.read(ANCHOR_LEG)
        self.assertIsNotNone(leg, "anchor watch leg was dropped on read")
        self.assertTrue(leg.isAnchorWatch())
        self.assertEqual(leg.getAnchorDistance(), 40)

    def test_route_leg(self):
        leg = self.read(ROUTE_LEG)
        self.assertIsNotNone(leg)
        self.assertEqual(leg.getTo().get('name'), 'b')


if __name__ == '__main__':
    unittest.main()
