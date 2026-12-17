"""Private pre-snap choices and post-snap receiver decisions."""
from copy import deepcopy
import json
from math import dist
import random
import unittest
from unittest.mock import patch

from test_pairs import game, side
from extra_modes import Schoolyard
from party import Party, PartySeven
from route_reads import SPEED, HESITATION, DIAMOND, SPLIT, DOUBLE


class Releases(unittest.TestCase):
    def setUp(self):
        rng = patch('sevens.R', random.Random(82))
        rng.start()
        self.addCleanup(rng.stop)

    def test_only_matching_coaches_can_set_a_legal_read_until_lock(self):
        g = game([])
        plan = dict(style=SPLIT, option=True)
        g.input(1, 'release', 1, plan)
        g.input(0, 'jamRead', 3)
        g.input(1, 'jamRead', 3)
        self.assertEqual(g.jam_read, 0)
        g.input(1, 'defend', 3)
        for n in (-1, True, 1.2, 6, '1'):
            g.input(1, 'jamRead', n)
            g.input(0, 'release', 1, dict(style=n, option=True))
        for n in (0, False, True, 4, 7, None):
            g.input(0, 'release', n, plan)
        g.input(0, 'release', 1, dict(style=1, option=1))
        self.assertFalse(g.releases)
        self.assertEqual(g.jam_read, 0)
        g.input(1, 'jamRead', DIAMOND)
        g.input(0, 'release', 2, plan)
        offense = json.loads(json.dumps(g.view(0)))
        self.assertEqual(offense['releases'], {'2': [SPLIT, True]})
        self.assertIsNone(offense['jamRead'])
        self.assertFalse(g.view(1)['baseRoutes'])
        self.assertFalse(g.view(1)['releases'])
        self.assertEqual(g.view(1)['jamRead'], DIAMOND)
        g.input(0, 'snap')
        g.input(0, 'release', 1, plan)
        g.input(1, 'ready')
        g.input(1, 'jamRead', SPLIT)
        g.tick(.05)
        self.assertEqual(g.jam_read, DIAMOND)
        self.assertEqual(g.releases, {2: (SPLIT, True)})
        g.input(0, 'release', 3, plan)
        self.assertNotIn(3, g.releases)

    def test_visible_paths_match_snap_with_motion_and_base_path_survives(self):
        for cls in (None, Schoolyard):
            for style in (DIAMOND, SPLIT, DOUBLE):
                g = game([], **({'cls': cls} if cls else {}))
                g.input(0, 'motion', 1, dict(lane=2))
                g.tick(.1)
                g.input(0, 'route', 1, dict(points=[[18, 11], [24, 23]]))
                before = g.view(0)['routes']
                g.input(0, 'release', 1, dict(style=style, option=False))
                plan = g.view(0)
                self.assertEqual(plan['baseRoutes'], before)
                self.assertGreater(len(plan['routes'][0]), len(before[0]))
                self.assertEqual(plan['routes'][0][-2:], before[0])
                self.assertEqual(plan['routes'][1:], before[1:])
                g.input(0, 'release', 1, dict(style=0, option=False))
                self.assertEqual(g.view(0)['routes'], before)
                g.input(0, 'release', 1, dict(style=style, option=False))
                g.snap()
                self.assertEqual(g.paths, plan['routes'])

    def test_speed_hesitation_and_split_change_actual_first_steps(self):
        def stride(style):
            g = game([])
            g.input(0, 'play', 1)
            g.input(0, 'release', 1, dict(style=style, option=False))
            g.snap()
            g.tick(.15)
            first = g.o[1][0]
            for _ in range(6):
                g.tick(.05)
            return first, g.o[1][0]-first
        standard = stride(0)
        self.assertGreater(stride(SPEED)[0], standard[0])
        self.assertLess(stride(HESITATION)[0], standard[0])
        self.assertGreater(stride(HESITATION)[1], standard[1])
        self.assertLess(stride(SPLIT)[0], standard[0])

    def test_press_prediction_requires_contact_and_rewards_correct_guess(self):
        def jam(guess):
            g = game([])
            g.input(1, 'defend', 3)
            g.input(1, 'jamRead', guess)
            g.input(0, 'release', 1, dict(style=SPLIT, option=False))
            g.snap()
            g.release_contact(1)
            self.assertNotIn(1, g.bumped)
            g.d[1] = g.o[1][:]
            g.release_contact(1)
            return g.jam_delay[1], g.stunned[1]
        right, neutral, wrong = jam(SPLIT), jam(0), jam(DOUBLE)
        self.assertGreater(right[0], neutral[0])
        self.assertGreater(neutral[0], wrong[0])
        self.assertLess(right[1], neutral[1])
        self.assertLess(neutral[1], wrong[1])

    def test_options_read_visible_leverage_once_and_only_after_snap(self):
        for depth, shade, name in ((12, 0, 'Comeback'), (3, -2, 'Slant'), (3, 1, 'Go')):
            for slot in (1, 3):
                g = game([])
                g.input(1, 'defend', 6)
                g.input(1, 'disguise', 3)
                g.input(1, 'select', slot)
                g.input(0, 'release', slot, dict(style=SPEED, option=True))
                huddle = g.view(0)
                self.assertFalse(huddle['readsLive'])
                g.snap()
                self.assertEqual(g.paths, huddle['routes'])
                y = g.origins[slot][1]
                inward = 1 if y < 25 else -1
                # Manually position the CB after the snap while the disguised
                # assignment stays the same. No choice may read a hidden call.
                g.d[slot] = [g.x+depth, y+shade*inward]
                for _ in range(6):
                    prev = g.o[slot][:]
                    g.tick(.05)
                    self.assertLess(dist(prev, g.o[slot]), 1)
                self.assertEqual(g.view(0)['readsLive'], {slot: name})
                self.assertFalse(g.view(1)['readsLive'])
                path = deepcopy(g.paths[slot-1])
                if name == 'Comeback':
                    self.assertLess(path[-1][0], path[-2][0])
                elif name == 'Slant':
                    self.assertGreater((path[-1][1]-y)*inward, 10)
                else:
                    self.assertEqual(path[-1][1], y)
                g.d[slot] = [g.x+20, y]
                g.tick(.1)
                self.assertEqual(g.paths[slot-1], path)

    def test_draw_cancels_option_and_trick_run_clear_footwork(self):
        g = game([])
        plan = dict(style=DOUBLE, option=True)
        g.input(0, 'release', 2, plan)
        g.input(0, 'route', 2, dict(points=[[10, 27]]))
        self.assertEqual(g.releases[2], (DOUBLE, False))
        g.input(0, 'release', 2, plan)
        g.input(0, 'release', 2, dict(style=0, option=False))
        self.assertEqual(g.view(0)['routes'][1], [[g.x+10, 27]])
        for op, n in (('trick', 2), ('play', 6)):
            g.huddle()
            g.input(0, 'release', 2, plan)
            g.input(0, op, n)
            g.input(0, 'release', 2, plan)
            self.assertFalse(g.releases)

    def test_combo_stays_primed_and_hurry_up_keeps_the_choice_not_the_read(self):
        g = game(['MvP', 'Dong'])
        g.combos.ready.add((0, 'hexxed'))
        g.input(0, 'play', 1)
        g.input(0, 'release', 1, dict(style=DIAMOND, option=True))
        g.input(0, 'tempo', 1)
        g.snap()
        self.assertIn((0, 'hexxed'), g.combos.ready)
        g.tick(.35)
        self.assertIn(1, g.option_reads)
        g.huddle()
        self.assertEqual(g.releases, {1: (DIAMOND, True)})
        self.assertFalse(g.option_reads)
        g.input(0, 'release', 1, dict(style=0, option=False))
        g.snap()
        self.assertIn('hexxed', g.combos.active)

    def test_locked_and_party_receivers_keep_the_stick_and_spectators_see_no_plan(self):
        plan = dict(style=DIAMOND, option=True)
        g = game([])
        g.solo = True
        g.input(0, 'lock', 1)
        g.input(0, 'release', 1, plan)
        g.snap()
        g.tick(.35)
        self.assertEqual(g.o[1], g.origins[1])
        self.assertFalse(g.option_reads)
        party = Party({'uid': 1}, 2, set())
        party.seats[(0, 1)] = 2
        party.playing = True
        p = party.seven = PartySeven([side([]), side([])], party.seats)
        p.kickoff(0, 'Test')
        p.huddle()
        cmd = dict(op='release', n=1, **plan)
        p.command(0, 1, cmd)
        self.assertFalse(p.releases)
        p.command(0, 0, cmd)
        cache = {}
        watched = party.view(3, frames=cache)
        self.assertFalse(watched['baseRoutes'] or watched['releases'])
        self.assertTrue(party.view(2, frames=cache)['releases'])
        p.snap()
        p.command(0, 1, dict(op='move', x=0, y=1))
        for _ in range(8):
            p.tick(.05)
        self.assertFalse(p.option_reads)
        self.assertGreater(p.o[1][1], p.origins[1][1])
        self.assertEqual(p.o[1][0], p.origins[1][0])
