"""Server-authoritative Sevens delivery, pressure and pump fake checks."""
import json
import unittest
from unittest.mock import patch

from test_sevens_balance import squad
from sevens import Seven
from party import PartySeven
from qb_moves import OVERHAND, SIDEARM, JUMP_PASS, OFF_PLATFORM


def scrimmage(style=0, party=False):
    sides = [squad(), squad()]
    g = PartySeven(sides, {(0, 0): 1, (0, 1): 2, (1, 0): 3}) if party else Seven(sides, False)
    g.kickoff(0, 'Test')
    g.huddle()
    g.input(0, 'delivery', style)
    g.snap()
    g.conditions.update(wind=0, amount=0)
    g.d = [[98, 48] for _ in g.d]
    g.blocks = {}
    # This rusher has already shed the blocker. Do not reassign the center.
    g.assign(0, 5)
    g.blocks[0]['release'] = 0
    return g


def release(g):
    for _ in range(20):
        if g.ball or g.stage != 'live':
            break
        g.t += .02
        g.live(.02)
    return g


class Passing(unittest.TestCase):
    def test_motion_is_private_until_committed_and_resets(self):
        g = scrimmage()
        g.huddle()
        normal = g.view(1)['reach']
        g.input(0, 'delivery')
        self.assertEqual(g.view(0)['qbMove']['style'], SIDEARM)
        self.assertLess(g.view(0)['reach'], normal)
        self.assertIsNone(g.view(1)['qbMove'])
        self.assertEqual(g.view(1)['reach'], normal)
        g.snap()
        g.input(1, 'delivery', 2)
        for bad in (True, -3, 9, None, '2', 1.5):
            g.input(0, 'delivery', bad)
        self.assertEqual(g.delivery, SIDEARM)
        self.assertIsNone(g.view(1)['qbMove'])
        g.input(0, 'throw', 1)
        self.assertEqual(g.view(1)['qbMove']['phase'], 'windup')
        self.assertEqual(g.view(1)['qbMove']['style'], SIDEARM)
        self.assertNotIn('target', g.view(1)['qbMove'])
        g.huddle()
        self.assertEqual(g.delivery, OVERHAND)
        self.assertFalse(g.delivery_busy())

    def test_windup_commits_one_aim_and_requires_protection(self):
        g = scrimmage(JUMP_PASS)
        g.input(0, 'aim', data={'x': 38, 'y': 23})
        self.assertIsNone(g.ball)
        self.assertEqual(g.stats[0]['attempts'], 0)
        self.assertTrue(g.view(0)['qbMove']['busy'])
        for op in ('throw', 'pump', 'away', 'run', 'delivery', 'dash'):
            g.input(0, op, 1)
        self.assertFalse(g.scramble)
        self.assertEqual(g.delivery, JUMP_PASS)
        self.assertEqual(g.charges[0][0], 2)
        release(g)
        self.assertEqual(g.ball[3], [38, 23])
        self.assertEqual(g.stats[0]['attempts'], 1)
        self.assertEqual(g.view(1)['qbMove']['phase'], 'release')
        g = scrimmage(JUMP_PASS)
        g.d[0] = g.o[0][:]
        g.input(0, 'throw', 1)
        release(g)
        self.assertTrue(g.note.startswith('Sack'))
        self.assertEqual(g.stats[1]['sacks'], 1)
        self.assertEqual(g.stats[0]['attempts'], 0)
        self.assertIsNone(g.view(0)['qbMove'])

    def test_speed_placement_and_range_tradeoffs(self):
        def throw(style, depth=8, pressure=False, moving=False):
            g = scrimmage(style)
            if pressure:
                g.d[0] = [g.o[0][0]+3, 25]
            if moving:
                g.input(0, 'move', data={'x': 0, 'y': 1})
            g.input(0, 'aim', data={'x': g.x+depth, 'y': 25})
            release(g)
            self.assertIsNotNone(g.ball)
            return g.ball[1]+g.ball[4], g.error
        standard = throw(OVERHAND)[0]
        self.assertLess(throw(SIDEARM)[0], standard)
        self.assertGreater(throw(JUMP_PASS)[0], standard)
        self.assertGreater(throw(SIDEARM, 27)[1], throw(OVERHAND, 27)[1])
        pressure = throw(OVERHAND, pressure=True)[1]
        self.assertLess(throw(JUMP_PASS, pressure=True)[1], pressure)
        self.assertLess(throw(OFF_PLATFORM, pressure=True, moving=True)[1], pressure)
        self.assertGreater(throw(OFF_PLATFORM)[1], throw(OFF_PLATFORM, moving=True)[1])

    def test_pump_is_once_per_snap_and_does_not_take_over_user_defenders(self):
        g = scrimmage(JUMP_PASS)
        g.d[1] = g.o[1][:]
        g.aiming = True
        with patch('sevens.R.random', return_value=0):
            g.input(0, 'pump')
        self.assertTrue(g.selling_fake(1))
        self.assertFalse(g.aiming)
        self.assertFalse(g.view(0)['qbMove']['canPump'])
        self.assertIsNone(g.view(1)['qbMove']['style'])
        g.input(1, 'select', 1)
        self.assertFalse(g.selling_fake(1))
        position = g.d[1][:]
        g.input(0, 'throw', 2)
        g.tick(.10)
        self.assertEqual(g.d[1], position)
        self.assertEqual(g.stats[0]['attempts'], 0)
        self.assertIsNone(g.windup)
        g.tick(.2)
        g.input(0, 'pump')
        self.assertFalse(g.delivery_busy())
        self.assertEqual(g.pump_start, 0)
        g.input(0, 'throw', 2)
        self.assertTrue(g.windup)

    def test_party_and_trick_play_authority(self):
        g = scrimmage(party=True)
        g.command(0, 1, {'op': 'delivery', 'n': 2})
        g.command(0, 1, {'op': 'pump'})
        self.assertEqual(g.delivery, OVERHAND)
        self.assertIsNone(g.pump_start)
        g.command(0, 0, {'op': 'delivery', 'n': 1})
        g.command(0, 0, {'op': 'throw', 'n': 1})
        release(g)
        self.assertEqual(g.ball[0], 1)
        json.dumps(g.view(0), allow_nan=False)
        g = scrimmage()
        g.huddle()
        g.input(0, 'trick', 2)
        g.snap()
        g.d = [[98, 48] for _ in g.d]
        for _ in range(36):
            if not g.exchanging():
                break
            g.tick(.05)
        self.assertEqual(g.passer, 2)
        g.input(0, 'delivery', SIDEARM)
        g.input(0, 'throw', 0)
        release(g)
        self.assertEqual(g.ball[0], 0)
        self.assertEqual(g.ball[2], g.o[2])
        self.assertEqual(g.stats[0]['attempts'], 1)
