"""Coverage, pass rush and pursuit checks for solo, head-to-head and parties."""
import random
import unittest
from math import dist
from unittest.mock import patch

from test_sevens_balance import Seven, squad
from sevens import DEEP, HOOK, MAN, RUSH_JOB
from extra_modes import Schoolyard
from party import PartySeven
from zone_match import allocate


class ZoneMatch(unittest.TestCase):
    def setUp(self):
        rng = patch('sevens.R',random.Random(759))
        rng.start()
        self.addCleanup(rng.stop)
        self.sides = [squad(90), squad(90)]

    def play(self, call=1, solo=False, attack=0, engine=Seven, selected=0):
        g = engine(self.sides,solo)
        g.kickoff(attack,'Start')
        g.huddle()
        g.call,g.form,g.play,g.selected = call,0,1,selected
        g.set_lines()
        g.snap()
        g.conditions.update(wind=0,amount=0)
        return g

    def see(self,g,points):
        g.o[1:4] = points
        g.observe()
        g.t += .51
        g.zone_matches = g.match_zones()
        return g.zone_matches

    def test_only_wide_corner_can_get_the_outside_receiver(self):
        self.assertEqual(allocate({1:{1:43,2:48},2:{2:37}}), {1:1,2:2})
        for engine in (Seven,Schoolyard):
            for attack in (0,1):
                for solo in (True,False):
                    g = self.play(engine=engine,attack=attack,solo=solo)
                    g.tick(.05)
                    self.assertEqual(set(g.zone_matches.values()),{1,2,3})
                    self.assertEqual(len(g.zone_matches),3)
                    self.assertNotIn('zonePairs',g.view(0))
                    self.assertNotIn('zonePairs',g.view(1))

    def test_entrance_carry_handoff_and_vacated_zone(self):
        g = self.play()
        g.jobs[3] = RUSH_JOB,0
        g.d[1:3] = [[35,5],[35,25]]
        def enter(x,y):
            return self.see(g, [[x,y],[33,47],[32,48]])
        self.assertEqual(enter(28,45),{})
        self.assertEqual(enter(31,7),{1:1})
        # The receiver has left the initial hook. The next defender is still
        # out of position, so the corner has to carry him across the seam.
        g.d[1],g.d[2] = [35,16],[28,35]
        self.assertEqual(enter(35,19),{1:1})
        g.d[2] = [37,24]
        self.assertEqual(enter(35,24),{2:1})
        self.assertEqual(g.cover_mark(1),[35,5])
        self.assertEqual(self.see(g,[[36,25],[32,7],[33,45]]),{1:2,2:1})
        g.huddle()
        self.assertIsNone(g.zone_matches)

    def test_hook_carries_vertical_without_help_and_does_not_read_the_playbook(self):
        g = self.play()
        self.see(g,[[34,5],[34,25],[34,45]])
        self.see(g,[[50,5],[51,25],[50,45]])
        self.assertEqual(g.zone_matches,{1:1,2:2,3:3})
        mark = g.cover_mark(1)
        self.assertGreater(mark[0],50)
        g.paths[0] = [[98,43]]
        g.o[1] = [90,45]
        self.assertEqual(g.match_zones(),g.zone_matches)
        self.assertEqual(g.cover_mark(1),mark)

    def test_unavailable_players_do_not_claim_a_route(self):
        g = self.play()
        g.bound[1] = 2
        g.stunned[3] = 1
        g.bench = 1
        other = self.see(g,[[32,5],[32,12],[37,44]])
        self.assertEqual(other,{1:2})
        g.jobs[1] = MAN,2
        self.assertEqual(g.match_zones(),{})
        g.jobs[1] = HOOK,0
        g.jobs[4] = DEEP,4
        self.assertEqual(g.match_zones(),{1:2,4:3})

    def test_party_seats_never_move_or_spend_a_burst_automatically(self):
        g = PartySeven(self.sides,{(0,0):1,(1,0):2,(1,1):3})
        g.kickoff(0,'Start')
        g.huddle()
        g.input(1,'defend',1)
        g.snap()
        spots = [p[:] for p in g.d[:2]]
        for _ in range(22):
            g.tick(.05)
        self.assertEqual(g.d[:2],spots)
        self.assertEqual(g.charges[1][:2],[2,2])
        self.assertEqual(set(g.zone_matches),{2,3})

    def test_off_man_keeps_cushion_and_press_can_still_jam(self):
        g = self.play(call=0)
        for _ in range(7):
            g.tick(.05)
        self.assertGreaterEqual(g.d[1][0],g.x+3)
        g = self.play(call=3)
        for _ in range(7):
            g.tick(.05)
        self.assertIn(1,g.bumped)

    def test_an_occupied_blocker_can_only_chip_an_extra_rusher(self):
        g = self.play(call=2,selected=2)
        for _ in range(6):
            g.tick(.05)
        self.assertTrue(g.blocks[0]['chip'])
        self.assertEqual(g.blocks[0]['ol'],5)
        self.assertLess(g.blocks[0]['release'],g.blocks[5]['release'])
        self.assertGreater(g.blocks[0]['release'],1.25)
        # A free center can take a full assignment.
        g = self.play(call=2,selected=2)
        g.jobs[5] = HOOK,2
        g.blocks.pop(5)
        for _ in range(6):
            g.tick(.05)
        self.assertFalse(g.blocks[0].get('chip'))

    def test_pursuit_finishes_inside_two_yards_but_speed_still_matters(self):
        for fast in (False,True):
            g = self.play()
            g.start_run()
            g.runner = 1
            g.t = 2
            g.o[1] = [41,8]
            g.d = [[2,47] for _ in range(g.slots)]
            g.d[1] = [39.1,8]
            g.charges[1] = [0]*g.slots
            if fast:
                g.cards[0][1] = {**g.cards[0][1],'speed':100}
            for _ in range(35):
                g.tick(.05)
                if g.stage != 'live':
                    break
            if fast:
                self.assertEqual(g.stage,'live')
                self.assertGreater(dist(g.d[1],g.o[1]),1.9)
            else:
                self.assertEqual(g.stage,'whistle')
                self.assertEqual(g.box[1,1]['tkl'],1)

    def test_zone_practice_lines_are_current_private_and_end_at_release(self):
        g = Seven(self.sides,True)
        for play,call in ((1,1),(2,5),(3,4)):
            g.practice('zone')
            self.assertEqual((g.play,g.call,g.selected),(play,call,0))
            self.assertNotIn('zonePairs',g.view(0))
            g.snap()
            g.tick(.05)
            self.assertTrue(g.view(0)['zonePairs'])
            self.assertNotIn('zonePairs',g.view(1))
            g.input(0,'select',1)
            self.assertNotIn(1,dict(g.view(0).get('zonePairs',[])))
            g.throw(1)
            self.assertNotIn('zonePairs',g.view(0))
