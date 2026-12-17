"""Tackle input ownership, timing, counters, scoring and party cooperation."""
from copy import deepcopy
from pathlib import Path
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sevens import Seven
from party import PartySeven
from tackling import TACKLES
from test_sevens_balance import squad


class Tackles(unittest.TestCase):
    def setUp(self):
        rng = patch('sevens.R', random.Random(16))
        rng.start()
        self.addCleanup(rng.stop)
        self.sides = [squad(80), squad(80)]
        self.original = deepcopy(self.sides)

    def tearDown(self):
        self.assertEqual(self.sides, self.original)

    def play(self, party=False, run=True):
        g = (PartySeven(self.sides, {(0, 0): 1, (1, 0): 2, (1, 1): 3, (0, 4): 4})
             if party else Seven(self.sides, False))
        g.kickoff(0, 'Start')
        g.huddle()
        g.snap()
        g.clear_sky = 5
        g.t = 2
        g.o[0] = [38, 25]
        g.d = [[80, 25] for _ in g.d]
        g.blocks.clear()
        if run:
            g.start_run()
        return g

    def test_defense_only_no_pocket_ball_or_bound_actions(self):
        g = self.play(run=False)
        for kind in TACKLES:
            g.input(1, kind)
        self.assertFalse(g.tackling)
        self.assertFalse(g.view(1)['contact']['canTackle'])
        g.throw(1, [44, 21])
        for kind in TACKLES:
            g.input(1, kind)
        self.assertFalse(g.tackling)
        g = self.play()
        g.bound[1] = 0
        for side in (0, 1):
            for kind in TACKLES:
                g.input(side, kind)
        self.assertFalse(g.tackling)
        g.bound[1] = None
        g.input(1, 'dash')
        g.input(1, 'wrap')
        self.assertFalse(g.tackling)

    def test_missed_technique_cannot_stack_or_steer_after_commit(self):
        g = self.play()
        g.d[0] = [60, 25]
        g.input(1, 'move', data={'x': -1})
        g.input(1, 'hitstick')
        g.input(1, 'move', data={'y': 1})
        g.input(1, 'dive')
        g.input(1, 'dash')
        g.input(1, 'strip')
        g.tick(.05)
        self.assertEqual(g.view(0)['contact']['tackles'], [[0, 'hitstick', .05]])
        self.assertFalse(g.dive)
        self.assertEqual(g.charges[1][0], 2)
        self.assertLess(g.d[0][0], 60)
        self.assertEqual(g.d[0][1], 25)
        g.t += .3
        before = g.d[0][:]
        g.input(1, 'wrap')
        g.tick(.05)
        self.assertEqual(g.d[0], before)
        self.assertEqual(g.tackle_frame(0), 'recovery')
        g.t += .65
        g.input(1, 'wrap')
        self.assertEqual(g.tackle_frame(0), 'wrap')
        g.huddle()
        self.assertFalse(g.tackling)

    def test_square_hit_disrupts_ball_but_glancing_hit_can_miss(self):
        g = self.play()
        g.d[0] = [40, 25]
        g.input(1, 'hitstick')
        with patch('sevens.R.random', return_value=.04):
            g.tick(.05)
        self.assertEqual(g.view(1)['contact']['free'], 'fumble')
        self.assertEqual(g.box[1, 0]['ff'], 1)
        self.assertNotIn('tkl', g.box[1, 0])
        g = self.play()
        g.d[0] = [38, 25.5]
        g.input(1, 'move', data={'y': 1})
        g.input(1, 'hitstick')
        g.tick(.05)
        self.assertEqual(g.stats[0]['broken'], 1)
        self.assertEqual(g.stage, 'live')

    def test_ankle_reach_and_hurdle_counter(self):
        for hurdle in (True, False):
            with self.subTest(hurdle=hurdle):
                g = self.play()
                g.d[0] = [35.5, 25]
                if hurdle:
                    g.input(0, 'hurdle')
                    g.t += .19
                g.input(1, 'ankle')
                g.tick(.05)
                self.assertEqual(g.stats[0]['broken'], int(hurdle))
                self.assertEqual(g.stage, 'live' if hurdle else 'whistle')
                if not hurdle:
                    self.assertIn('Ankle tackle', g.note)

    def test_strip_uses_ball_security_and_one_roll_only(self):
        for security, fumbled in ((60, True), (99, False)):
            with self.subTest(security=security):
                g = self.play()
                g.grades[0][0]['Carrying'] = security
                g.d[0] = [39.8, 25]
                g.input(1, 'strip')
                # Independent AI dash decisions also roll every first opportunity.
                with patch.object(g, 'ai_dash'), patch('sevens.R.random', return_value=.13) as roll:
                    g.tick(.05)
                roll.assert_called_once_with()
                self.assertEqual(bool(g.loose), fumbled)
                self.assertEqual(g.stats[0]['fumbles'], int(fumbled))
                self.assertEqual(g.box[1, 0].get('ff', 0), int(fumbled))
                self.assertEqual(g.box[1, 0].get('tkl', 0), int(not fumbled))

    def test_wrap_forward_progress_and_pile_controls(self):
        spots = []
        for pushing in (False, True):
            g = self.play()
            g.d[0] = [40, 25]
            g.input(1, 'wrap')
            g.tick(.05)
            self.assertEqual(g.view(0)['contact']['pile'], [0, 0, 0.])
            g.input(0, 'move', data={'x': 1 if pushing else 0})
            for op in ('dash', 'cutspin', 'pitch', 'slide'):
                g.input(0, op)
            self.assertIsNone(g.loose)
            self.assertIsNone(g.trick)
            self.assertEqual(g.charges[0][0], 2)
            for _ in range(12):
                spot = g.o[0][0]
                g.tick(.05)
                self.assertGreaterEqual(g.o[0][0], spot)
            self.assertEqual(g.stage, 'whistle')
            self.assertEqual(g.box[1, 0]['tkl'], 1)
            spots.append(g.o[0][0])
        self.assertGreater(spots[1] - spots[0], .85)

    def test_party_teammates_join_pile_by_moving_into_contact(self):
        spots = []
        for help_side in (0, None, 1):
            g = self.play(party=True)
            g.d[0], g.d[1], g.o[4] = [40, 25], [38, 28], [35, 25]
            g.command(0, 0, dict(op='move', x=1))
            g.command(1, 0, dict(op='wrap'))
            g.tick(.05)
            if help_side == 1:
                g.command(1, 1, dict(op='move', y=-1))
            elif help_side == 0:
                g.command(0, 4, dict(op='move', x=1))
            for _ in range(12):
                g.tick(.05)
            self.assertEqual(g.stage, 'whistle')
            self.assertEqual(g.box[1, 0]['tkl'], 1)
            self.assertEqual(g.stats[1]['gang'], int(help_side == 1))
            if help_side == 1:
                self.assertEqual(g.box[1, 1], dict(ast=1))
            spots.append(g.o[0][0])
        self.assertGreater(spots[0], spots[1])
        self.assertGreater(spots[1], spots[2])

    def test_running_clock_and_pushing_over_goal_line(self):
        g = self.play()
        g.o[0], g.d[0] = [98.93, 25], [100, 25]
        g.time = .1
        g.input(1, 'wrap')
        g.tick(.05)
        self.assertTrue(g.pile)
        g.input(0, 'move', data={'x': 1})
        for _ in range(12):
            g.tick(.05)
            if g.stage != 'live':
                break
        self.assertEqual(g.time, 0)
        self.assertEqual(g.score, [6, 0])
        self.assertNotIn((1, 0), g.box)
