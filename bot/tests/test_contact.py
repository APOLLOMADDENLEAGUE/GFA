"""Sevens 2.0 contact, pass mechanics, recoveries, stat isolation."""
import copy
import json
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven
from test_sevens_balance import squad


class BallSkills(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(7629))
        rng.start()
        self.addCleanup(rng.stop)
        self.sides=[squad(),squad()]
        self.cards=copy.deepcopy(self.sides)
        self.g=Seven(self.sides,False)
        self.g.kickoff(0,'Opening kickoff')
        self.g.huddle()
        self.g.snap()
        self.g.conditions.update(wind=0,amount=0)

    def tearDown(self):
        self.assertEqual(self.sides,self.cards)
        json.dumps(self.g.view(0),allow_nan=False)
        json.dumps(self.g.view(1),allow_nan=False)

    def run_play(self):
        g=self.g
        g.start_run()
        g.t=2
        g.blocks={}
        g.o[0]=[48,25]
        g.d=[[90,25] for _ in g.d]
        return g

    def test_action_authority_timing_and_cooldown(self):
        g=self.g
        g.input(0,'stiff')
        self.assertIsNone(g.trick)
        g=self.run_play()
        g.input(1,'stiff')
        self.assertIsNone(g.trick)
        g.input(0,'hurdle')
        g.input(0,'stiff')
        g.input(0,'dash')
        self.assertEqual(g.view(1)['contact']['action'],['hurdle',0])
        self.assertEqual(g.view(0)['dashes'],2)
        g.t+=.8
        g.input(0,'cutspin')
        self.assertIsNone(g.view(0)['contact']['action'])
        g.t+=.6
        g.input(0,'cutspin')
        self.assertEqual(g.trick,('cutspin',g.t))

    def test_spin_beats_square_hit_but_not_multiple_defenders(self):
        for n in [1,2]:
            with self.subTest(tacklers=n):
                g=self.g
                g.huddle()
                g.snap()
                self.run_play()
                for i in range(n):g.d[i]=[50,25]
                # Close the gap with the selected defender. Releasing the stick
                # would leave the safety just outside the tackle radius.
                g.input(1,'move',data=dict(x=-1,y=0))
                g.input(0,'cutspin')
                g.t+=.2
                g.tick(.05)
                self.assertEqual(g.stage,'live' if n==1 else 'whistle')
                self.assertEqual(g.stats[0]['broken'],1)
                self.assertEqual(g.stats[1]['gang'],n-1)
                if n==1:
                    self.assertEqual(g.view(0)['contact']['hit'][0],'broken')
                    g.tick(.05)
                    self.assertEqual(g.stage,'live')

    def test_low_dive_cleared_by_hurdle(self):
        g=self.run_play()
        g.input(0,'hurdle')
        g.d[0]=[51,25]
        g.t+=.19
        g.input(1,'dive')
        with patch('sevens.R.random',return_value=.99):g.tick(.05)
        self.assertEqual(g.stage,'live')
        self.assertEqual(g.stats[0]['broken'],1)
        self.assertEqual(g.analytics[1]['attemptsDive'],1)
        self.assertEqual(g.analytics[1]['tacklesDive'],0)

    def test_stiff_arm_beats_side_tackle(self):
        g=self.run_play()
        g.input(0,'stiff')
        g.t+=.19
        g.d[0]=[48,26.2]
        g.tick(.05)
        self.assertEqual(g.stats[0]['broken'],1)
        self.assertEqual(g.view(0)['contact']['hit'][0],'broken')

    def test_press_jam_happens_once(self):
        g=self.g
        g.call=3
        g.grades[1][1]["Strength"]=97
        g.d[1]=[25,6]
        g.tick(.05)
        slow=g.route_bonus[1]
        self.assertLess(slow,0)
        self.assertEqual(g.view(1)['contact']['hit'][0],'jam')
        for _ in range(5):
            x=g.o[1][0]
            g.tick(.05)
            self.assertGreaterEqual(g.o[1][0],x)
        self.assertEqual(g.jam_delay[1],0)
        spent=g.route_bonus[1]
        g.tick(.05)
        self.assertEqual(g.route_bonus[1],spent)

    def test_arc_choice_and_jump(self):
        g=self.g
        flights=[]
        for i in range(3):
            if i:g.input(0,'arc')
            self.assertEqual(g.view(0)['contact']['arc'],i)
            self.assertIsNone(g.view(1)['contact']['arc'])
            g.throw(1,[43,6])
            self.assertEqual(g.view(1)['contact']['arc'],i)
            flights.append(g.ball[4])
            if i<2:g.ball=None
        self.assertTrue(flights[1]<flights[0]<flights[2])
        ordinary=g.catch_matchup(1,1,1,1,True,False,0,0)
        g.input(0,'jump')
        g.t=.22
        boosted=g.catch_matchup(1,1,1,1,True,False,0,0)
        self.assertGreater(boosted[1],ordinary[1])
        self.assertLess(boosted[2],ordinary[2])
        g.input(0,'jump')
        self.assertEqual(g.view(1)['contact']['jumps'],[[0,1,.22]])
        g.t=.76
        self.assertLess(g.jump_value(0,1),0)

    def test_jump_interception_only_for_flat_throw(self):
        g=self.g
        g.input(0,'arc')
        g.throw(1,[48,25])
        g.d[0]=[34.5,25]
        g.t=g.ball[4]*.5-.22
        g.input(1,'jump')
        g.t+=.22
        g.arc=2
        self.assertFalse(g.cut_off_bullet())
        g.arc=1
        g.live(0)
        self.assertEqual(g.stats[1]['picks'],1)
        self.assertEqual(g.next[0],'change')

    def test_lateral_cannot_go_forward_or_be_called_twice(self):
        g=self.run_play()
        g.o[1:]=[[55,22] for _ in g.o[1:]]
        g.input(0,'pitch')
        self.assertIsNone(g.loose)
        g.o[1]=[45,29]
        self.assertEqual(g.view(0)['contact']['pitch'],1)
        g.input(0,'pitch')
        g.input(0,'pitch')
        self.assertEqual(g.view(0)['contact']['free'],'pitch')
        self.assertEqual(g.stats[0]['pitches'],1)
        for _ in range(7):g.tick(.05)
        self.assertEqual(g.runner,1)
        self.assertIsNone(g.loose)
        self.assertTrue(g.scramble)
        self.assertEqual(g.stats[0]['attempts'],0)
        self.assertEqual(g.stats[0]['completions'],0)
        g.end('Tackled',55)
        self.assertEqual(g.stats[0]['rushYds'],30)

    def test_lateral_taken_by_defense(self):
        g=self.run_play()
        g.o[1]=[43,25]
        g.d[0]=[46,25]
        g.input(0,'pitch')
        for _ in range(9):g.tick(.05)
        self.assertEqual(g.stats[1]['recoveries'],1)
        self.assertEqual(g.stats[1]['picks'],0)
        self.assertEqual(g.stats[0]['firsts'],0)
        self.assertEqual(g.next[0],'change')

    def test_hard_contact_and_defensive_or_offensive_recovery(self):
        for s in (0,1):
            g=self.g
            g.huddle()
            g.snap()
            self.run_play()
            g.d[0]=[50,25]
            g.d[1]=[50,25]
            g.input(0,'dash')
            with patch('sevens.R.random',return_value=0):g.tick(.05)
            self.assertEqual(g.view(0)['contact']['free'],'fumble')
            self.assertEqual(g.stats[0]['fumbles'],s+1)
            g.d=[[80,10] for _ in g.d]
            g.o=[[5,15] for _ in g.o]
            (g.o if not s else g.d)[2]=g.loose['q'][:]
            for _ in range(10):g.tick(.05)
            self.assertEqual(g.stats[0]['lost'],s)
            self.assertEqual(g.stats[1]['recoveries'],s)
            self.assertIsNone(g.loose)
            if s:self.assertEqual(g.next[0],'change')
            else:self.assertEqual((g.stage,g.runner),('live',2))
