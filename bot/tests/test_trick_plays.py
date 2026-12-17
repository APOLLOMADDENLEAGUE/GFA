"""Trick calls, exchanges and passer attribution on real simulation ticks."""
import copy
import json
from pathlib import Path
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sevens import Seven, BOOK
from extra_modes import Schoolyard
from party import Party, PartySeven
from test_sevens_balance import squad


class Tricks(unittest.TestCase):
    def setUp(self):
        rng = patch('sevens.R', random.Random(101))
        rng.start()
        self.addCleanup(rng.stop)
        self.sides = [squad(), squad()]
        self.original = copy.deepcopy(self.sides)

    def tearDown(self):
        self.assertEqual(self.sides, self.original)

    def huddle(self, n, x=65, game=None):
        g = game or Seven(self.sides, False)
        g.kickoff(0, 'Test')
        g.x, g.line = x, x+20
        g.huddle()
        g.input(0, 'trick', n)
        return g

    def snap(self, n, **options):
        g = self.huddle(n, **options)
        g.input(0, 'snap')
        g.input(1, 'ready')
        g.tick(.05)
        self.assertEqual(g.stage, 'live')
        g.blocks.clear()
        g.d = [[100, 49] for _ in g.d]
        return g

    def advance(self, g, until, frames=75):
        for _ in range(frames):
            if until():
                return
            g.tick(.05)
        self.fail((g.stage, g.t, g.note))

    def test_huddle_controls_and_privacy(self):
        g = self.huddle(1)
        self.assertEqual(g.view(0)['tricks'], [1, 2, 3, 4, 5])
        self.assertEqual(g.view(0)['trick']['name'], BOOK['tricks'][1])
        self.assertIsNone(g.view(1)['trick'])
        self.assertFalse(g.view(1)['tricks'])
        self.assertFalse(g.view(1)['routes'])
        for n in (True, None, '2', 1.0, 9, -1, [0]):
            g.input(0, 'trick', n)
        g.input(1, 'trick', 3)
        self.assertEqual(g.trick_id, 1)
        g.input(0, 'play', 2)
        self.assertIsNone(g.view(0)['trick'])
        g.input(0, 'trick', 3)
        g.input(0, 'snap')
        g.input(0, 'trick', 1)
        self.assertEqual(g.trick_id, 3)
        self.assertTrue(g.wait_defense())
        self.assertFalse(g.view(0)['tricks'])
        g.huddle()
        self.assertIsNone(g.view(0)['trick'])
        g.huddle(trying=True)
        g.input(0, 'trick', 1)
        self.assertEqual(g.trick_id, 0)
        g.practice('duel')
        self.assertEqual(g.trick_choices(), [])
        g.practice('lab')
        self.assertIn(1, g.trick_choices())

    def test_flea_can_clear_the_mesh_against_base_coverages(self):
        for call in range(8):
            with self.subTest(call=call):
                g = self.huddle(1)
                g.call = call
                g.set_lines()
                g.snap()
                self.advance(g, lambda: not g.exchanging() or g.stage == 'whistle')
                self.assertEqual(g.stage, 'live')
                self.assertEqual(g.runner, 0)

    def test_flea_flicker_returns_a_live_backward_pitch(self):
        g = self.snap(1)
        self.assertEqual(g.runner, 2)
        g.input(0, 'throw', 1)
        self.assertIsNone(g.ball)
        self.advance(g, lambda: g.trick_lob)
        for side in (0, 1):
            view = g.view(side)
            self.assertEqual(view['target'], 0)
            self.assertLess(view['land'][0], view['origin'][0])
            self.assertEqual(view['contact']['free'], 'pitch')
            json.dumps(view, allow_nan=False)
        self.advance(g, lambda: not g.exchanging())
        self.assertEqual(g.runner, 0)
        self.assertTrue(g.view(0)['trick']['ready'])
        self.assertEqual((g.stats[0]['pitches'], g.stats[0]['attempts']), (1, 0))
        g.input(0, 'throw', 1)
        self.assertEqual(g.ball[0], 1)

    def test_double_pass_and_reverse_throw_to_qb_only_one_forward_pass(self):
        for trick, passer in ((2, 2), (3, 3)):
            with self.subTest(trick=trick):
                g = self.snap(trick)
                g.input(0, 'run')
                g.input(0, 'aim', data={'x': 83, 'y': 25})
                self.assertFalse(g.scramble)
                self.assertIsNone(g.ball)
                self.advance(g, lambda: not g.exchanging())
                self.assertLess(g.o[passer][1], 25)
                self.assertEqual(g.runner, passer)
                self.assertNotIn(passer, g.receivers())
                self.assertIn(0, g.receivers())
                self.assertFalse(g.view(1)['trick']['ready'])
                g.input(0, 'throw', passer)
                self.assertIsNone(g.ball)
                g.input(0, 'throw', 0)
                self.assertEqual(g.ball[2], g.o[passer])
                self.assertEqual(g.ball[0], 0)
                self.advance(g, lambda: g.ball is None)
                self.assertEqual(g.runner, 0)
                self.assertTrue(g.scramble)
                g.input(0, 'throw', 1)
                self.assertIsNone(g.ball)
                self.assertEqual(g.box[0, passer]['cmp'], 1)
                self.assertEqual(g.box[0, passer]['attempts'], 1)
                self.assertEqual(g.box[0, 0]['rec'], 1)
                g.end('Touchdown', 100)
                self.assertEqual(g.box[0, passer]['passTD'], 1)
                self.assertEqual(g.box[0, 0]['recTD'], 1)
                self.assertEqual(g.box[0, passer]['passYds'], 35)

    def test_cannot_retreat_to_restore_pass_or_charge_qb_with_wr_pick(self):
        g = self.snap(3)
        self.advance(g, lambda: not g.exchanging())
        g.input(0, 'move', data={'x': 1, 'y': 0})
        self.advance(g, lambda: g.scramble)
        g.input(0, 'move', data={'x': -1, 'y': 0})
        self.advance(g, lambda: g.o[3][0] < g.x)
        g.input(0, 'throw', 1)
        self.assertIsNone(g.ball)
        g = self.snap(2)
        self.advance(g, lambda: not g.exchanging())
        g.input(0, 'throw', 1)
        g.interception(2, g.ball[3])
        self.assertEqual(g.box[0, 2]['passINT'], 1)
        self.assertNotIn('passINT', g.box.get((0, 0), {}))

    def test_lateral_can_be_cut_out_in_flight(self):
        g = self.snap(2)
        b = g.trick_lob
        g.d[0] = [(x+y)*.5 for x, y in zip(b['p'], b['q'])]
        self.advance(g, lambda: g.stage == 'whistle')
        self.assertEqual(g.next[0], 'change')
        self.assertEqual(g.stats[1]['recoveries'], 1)
        self.assertEqual(g.stats[1]['picks'], 0)
        self.assertEqual(g.stats[0]['attempts'], 0)
        self.assertIsNone(g.view(0)['ball'])

    def test_fake_field_goal_range_rules_and_kicker_release(self):
        self.assertEqual(self.huddle(4, x=56).trick_id, 0)
        g = self.snap(4, x=57)
        self.assertEqual(g.o[0], [50, 25])
        self.assertFalse(g.view(0)['trick']['ready'])
        self.advance(g, lambda: not g.exchanging())
        self.assertTrue(g.view(0)['trick']['ready'])
        self.assertEqual(g.stats[0]['fg'], 0)
        self.assertIsNone(g.boot)
        g.input(0, 'throw', 2)
        self.assertEqual(g.ball[0], 2)
        h = self.huddle(4, game=Schoolyard(self.sides, False))
        self.assertNotIn(4, h.trick_choices())
        h.input(0, 'trick', 2)
        h.snap()
        self.advance(h, lambda: not h.exchanging())
        self.assertEqual(h.view(0)['eligible'], [0, 1, 3])
        self.assertEqual(len(h.d), 4)

    def test_hook_and_ladder_requires_legal_trailing_receiver(self):
        for legal in (True, False):
            with self.subTest(legal=legal):
                g = self.snap(5)
                self.advance(g, lambda: g.t >= 1.4)
                g.input(0, 'throw', 1)
                self.advance(g, lambda: g.ball is None)
                self.assertEqual(g.catch_slot, 1)
                if not legal:
                    g.o[2][0] = g.o[1][0]+6
                self.advance(g, lambda: g.ladder_at is None)
                self.assertEqual(g.stats[0]['pitches'], int(legal))
                if legal:
                    self.assertEqual(g.loose['target'], 2)
                    self.advance(g, lambda: g.loose is None)
                self.assertEqual(g.runner, 2 if legal else 1)
                self.assertEqual(g.stats[0]['completions'], 1)

    def test_multiple_laterals_stay_backward_and_bounded(self):
        g = self.snap(0)
        g.input(0, 'run')
        for n in range(5):
            g.tick(.25)
            g.t += .75
            candidate = 1 if g.runner != 1 else 2
            g.o = [[70, 10] for _ in g.o]
            g.o[g.runner] = [58, 25]
            g.o[candidate] = [55, 25]
            g.input(0, 'pitch')
            self.assertEqual(g.loose['target'], candidate)
            self.advance(g, lambda: g.loose is None)
            self.assertEqual(g.runner, candidate)
        g.tick(.25)
        g.t += .75
        g.o[0] = [52, 25]
        self.assertIsNone(g.pitch_target())
        self.assertEqual(g.stats[0]['pitches'], 5)
        self.assertEqual(g.stats[0]['attempts'], 0)

    def test_fake_slide_costs_speed_and_never_overrides_manual_pursuit(self):
        g = self.snap(0)
        g.input(0, 'slide')
        self.assertIsNone(g.trick)
        g.input(0, 'run')
        g.o[0] = [73, 25]
        g.d[0] = [78, 25]
        self.assertTrue(g.view(0)['canSlide'])
        self.assertFalse(g.view(1)['canSlide'])
        g.input(0, 'slide')
        self.assertEqual(g.view(0)['contact']['action'][0], 'slide')
        self.assertLess(g.move_speed(), 1)
        g.input(1, 'move', data={'x': -1, 'y': 0})
        g.tick(.05)
        self.assertLess(g.d[0][0], 77.6)
        g.t += 2
        self.assertFalse(g.can_slide())
        g.input(0, 'slide')
        self.assertFalse(g.move_frame())

    def test_party_assigns_throw_to_occupied_receiver_only(self):
        room = Party({'uid': 10}, 3, set())
        room.seats[0, 2] = 12
        room.members.update({12: {}, 19: {}})
        room.playing = True
        g = room.seven = self.huddle(2, game=PartySeven(self.sides, room.seats))
        self.assertIsNone(room.view(19)['trick'])
        g.snap()
        self.advance(g, lambda: not g.exchanging())
        shared = {}
        self.assertFalse(room.view(10, frames=shared)['trick']['ready'])
        self.assertFalse(room.view(19, frames=shared)['trick']['ready'])
        self.assertTrue(room.view(12, frames=shared)['trick']['ready'])
        g.command(0, 0, {'op': 'throw', 'n': 1})
        self.assertIsNone(g.ball)
        g.command(0, 2, {'op': 'throw', 'n': 1})
        self.assertEqual(g.ball[0], 1)
