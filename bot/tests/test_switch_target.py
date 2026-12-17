"""The switch button selects a free defender without steering the player."""
import random
import unittest
from unittest.mock import patch

from test_sevens_balance import Seven, squad
from extra_modes import Schoolyard
from party import PartySeven


class DefenderSwitch(unittest.TestCase):
    def setUp(self):
        rng = patch('sevens.R', random.Random(415))
        rng.start()
        self.addCleanup(rng.stop)
        self.sides = [squad(), squad()]

    def play(self, engine=Seven, attack=0, **kwargs):
        g = engine(self.sides, **kwargs)
        g.kickoff(attack, 'Start')
        g.huddle()
        g.snap()
        return g

    def test_lead_the_runner_but_take_immediate_contact(self):
        for engine in (Seven, Schoolyard):
            for attack in (0, 1):
                with self.subTest(engine=engine, attack=attack):
                    g = self.play(engine, attack, solo=False)
                    g.start_run()
                    g.o[0] = [50, 25]
                    g.d[1:4] = [[47, 25], [54, 26], [51, 35]]
                    g.input(1-attack, 'switch')
                    self.assertEqual(g.selected, 2)
                    before = g.d[2][:]
                    g.tick(.05)
                    self.assertEqual(g.d[2], before)
                    g.d[1] = [g.o[0][0]-1, 25]
                    g.d[3] = [g.o[0][0]+2.5, 25]
                    g.input(1-attack, 'switch')
                    self.assertEqual(g.selected, 1)

    def test_pass_switch_targets_landing_point_and_skips_unavailable_players(self):
        g = self.play(solo=False)
        g.throw(1, [42, 16])
        x, y = g.ball[3]
        g.d = [[x+n, y] for n in range(7)]
        g.bound[1] = 1
        g.stunned[2] = g.t+.6
        g.input(1, 'switch')
        self.assertEqual(g.selected, 3)
        self.assertEqual(g.d[3], [x+3, y])
        g.input(1, 'swat')
        self.assertEqual(g.ball_plays, {3: 'swat'})

    def test_no_free_alternative_keeps_control_and_cooldowns(self):
        g = self.play(solo=False)
        self.assertTrue(all(g.engaged(i) for i in (4, 5, 6)))
        g.stunned[1] = g.t+.5
        g.bound[1] = 2
        g.stunned[3] = g.t+.5
        g.input(1, 'switch')
        self.assertEqual(g.selected, 0)
        g.stunned.clear()
        g.input(1, 'dive')
        g.input(1, 'switch')
        self.assertGreater(g.recover, 0)
        self.assertEqual(g.selected, 0)

    def test_switching_preserves_commitment_and_recovery(self):
        g = self.play(solo=False)
        g.start_run()
        g.d[:4] = [g.o[0][:] for _ in range(4)]
        g.input(1, 'hitstick')
        g.input(1, 'switch')
        self.assertEqual(g.selected, 1)
        g.input(1, 'switch')
        self.assertEqual(g.selected, 2)
        self.assertEqual(g.tackle_frame(0), 'hitstick')
        g.t += .4
        self.assertEqual(g.tackle_frame(0), 'recovery')
        g.input(1, 'switch')
        self.assertEqual(g.selected, 1)

    def test_switching_skips_defenders_already_in_the_pile(self):
        g = self.play(solo=False)
        g.start_run()
        g.d[:4] = [g.o[0][:] for _ in range(4)]
        g.input(1, 'wrap')
        g.begin_pile(0)
        g.pile['helpers'].add(1)
        g.input(1, 'switch')
        self.assertEqual(g.selected, 2)
        g.input(1, 'switch')
        self.assertEqual(g.selected, 3)
        self.assertEqual(g.tackle_frame(0), 'wrap')

    def test_locks_and_party_seats_are_preserved(self):
        g = self.play(solo=False)
        g.locks[1] = 0
        g.input(1, 'switch')
        self.assertEqual(g.selected, 0)
        g = self.play(PartySeven, seats={(0, 0): 10, (1, 0): 11, (1, 1): 12})
        for i in (0, 1):
            g.command(1, i, dict(op='switch'))
            self.assertEqual(g.controller(1, i), i)
        self.assertEqual(g.selected, 0)
