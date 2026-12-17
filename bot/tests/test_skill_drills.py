"""Practice should expose the same controls and post-snap reads as a real game."""
import unittest
from unittest.mock import patch
import random

from test_sevens_balance import Seven, squad
from qb_moves import DELIVERIES


class SkillDrills(unittest.TestCase):
    def setUp(self):
        rng = patch('sevens.R', random.Random(908))
        rng.start()
        self.addCleanup(rng.stop)
        self.game = Seven([squad(), squad()], True)

    def test_reads_follow_the_corner(self):
        g = self.game
        for expected in ('Comeback', 'Slant', 'Go'):
            g.practice('reads')
            self.assertEqual(g.releases.get(1), (0, True))
            self.assertEqual(g.option_reads, {})
            g.snap()
            for _ in range(9):
                g.tick(.05)
            self.assertEqual(g.option_reads.get(1), expected)

    def test_motions_rotate_and_can_be_overridden(self):
        g = self.game
        for i in range(1, 6):
            g.practice('delivery')
            self.assertEqual(g.view(0)['qbMove']['style'], i % len(DELIVERIES))
            g.input(0, 'delivery', 2)
            self.assertEqual(g.delivery, 2)
            g.snap()
            g.input(0, 'pump')
            self.assertIsNotNone(g.pump_start)

    def test_tackle_drill_leaves_the_safety_under_manual_control(self):
        g = self.game
        for play in (6, 7):
            g.practice('tackle')
            self.assertEqual((g.selected, g.play, g.attack), (0, play, 1))
            start = g.d[0][:]
            g.input(0, 'ready')
            for _ in range(40):
                g.tick(.05)
                if g.stage == 'live' and g.t >= .38 and g.tackle_play():
                    break
            self.assertEqual(g.d[0], start)
            g.input(0, 'wrap')
            self.assertEqual(g.tackle_frame(0), 'wrap')
