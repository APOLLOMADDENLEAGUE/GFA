"""Man and zone ratings follow each post-snap assignment."""
from pathlib import Path
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven, MAN, FLAT, HOOK, DEEP, RUSH_JOB, SPY
from test_sevens_balance import squad


class CoverageRatings(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(187))
        rng.start()
        self.addCleanup(rng.stop)

    def game(self):
        g=Seven([squad(),squad()],False)
        g.kickoff(0,'Ready')
        g.huddle()
        g.clear_sky=1
        return g

    def test_press_and_shell_read_cuts_using_only_the_assigned_grade(self):
        for call,attribute,other in [(3,'Man coverage','Zone coverage'),
                                     (1,'Zone coverage','Man coverage')]:
            with self.subTest(call=call):
                g=self.game()
                g.input(1,'defend',call)
                g.input(1,'disguise',1 if call==3 else 3)
                g.snap()
                # A cut visible 200 ms ago is fresh enough for only the
                # better defender to have seen it at this instant.
                g.o[1][1]+=6
                g.observe()
                g.t=.2
                ratings=g.grades[1][1]
                ratings[attribute]=ratings[other]=50
                before=g.cover_mark(1)
                ratings[other]=99
                self.assertEqual(g.cover_mark(1),before)
                ratings[attribute]=99
                self.assertGreater(g.cover_mark(1)[1],before[1])

    def test_ai_breaks_on_the_throw_sooner_in_man(self):
        for grade in (50,99):
            g=self.game()
            g.input(1,'defend',0)
            g.input(1,'select',3)
            g.grades[1][1]['Man coverage']=grade
            g.snap()
            g.throw(1,[g.x+25,36])
            # Far from his man, the corner is still moving toward the
            # sideline until he reads the ball going the other way.
            g.d[1]=[g.x+8,12]
            g.t=.22
            g.tick(.01)
            if grade==99:self.assertGreater(g.d[1][1],12)
            else:self.assertLess(g.d[1][1],12)

    def step(self,job,target,man=50,zone=50,run=False,stick=1):
        g=self.game()
        # A lineman can drop into coverage, regardless of the base play.
        g.input(1,'assign',4,dict(job=job,target=target))
        g.input(1,'select',4)
        g.grades[1][4].update({'Man coverage':man,'Zone coverage':zone})
        g.snap()
        if run:g.start_run()
        x,y=g.d[4]
        g.input(1,'move',data={'y':stick})
        g.tick(.05)
        self.assertEqual(g.d[4][0],x)
        return g.d[4][1]-y

    def test_custom_footwork_respects_slot_assignment_and_stick(self):
        for job in (FLAT,HOOK,DEEP):
            with self.subTest(job=job):
                base=self.step(job,1)
                self.assertGreater(self.step(job,1,zone=99),base)
                self.assertEqual(self.step(job,1,man=99),base)
        self.assertGreater(self.step(MAN,1,man=99),self.step(MAN,1))
        self.assertEqual(self.step(MAN,1,zone=99),self.step(MAN,1))
        self.assertEqual(self.step(MAN,1,man=99,stick=0),0)

    def test_no_coverage_speed_bonus_for_spy_rush_or_pursuit(self):
        for job in (RUSH_JOB,SPY,MAN):  # Man on QB acts as a spy.
            self.assertEqual(self.step(job,0),self.step(job,0,99,99))
        self.assertEqual(self.step(DEEP,2,run=True),self.step(DEEP,2,zone=99,run=True))
