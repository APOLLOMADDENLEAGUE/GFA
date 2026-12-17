"""Controlled contact matchups. Only one player grade changes per comparison."""
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven
from test_sevens_balance import squad


class ContactRatings(unittest.TestCase):
    def play(self,side,grade,value):
        with patch('sevens.R',random.Random(374)):
            g=Seven([squad(80),squad(80)],False)
            g.kickoff(0,'Opening kickoff')
            g.huddle()
            g.snap()
        g.conditions.update(wind=0,amount=0)
        # Hold supporting traits constant, independent of card tuning.
        for team in g.grades:
            for row in team:
                row.update(dict.fromkeys(('Routes','Agility','Strength','Awareness',
                                          'Release','Press','Tackling','Break tackle','Carrying'),80))
        g.grades[side][1][grade]=value
        return g

    def jam(self,side,grade,value):
        g=self.play(side,grade,value)
        g.call=3
        g.d[1]=g.o[1][:]
        g.release_contact(1)
        return g.jam_delay[1],g.stunned[1],g.impact[0]

    def test_release_reduces_delay_and_beats_press(self):
        low=self.jam(0,'Release',60)
        high=self.jam(0,'Release',99)
        self.assertLess(high[0],low[0])
        self.assertGreater(high[1],low[1])
        self.assertEqual((low[2],high[2]),('jam','release'))

    def test_press_holds_receiver_longer_and_recovers_earlier(self):
        low=self.jam(1,'Press',60)
        high=self.jam(1,'Press',99)
        self.assertGreater(high[0],low[0])
        self.assertLess(high[1],low[1])
        self.assertEqual((low[2],high[2]),('release','jam'))

    def side_hit(self,side,grade,value,elapsed=.45):
        g=self.play(side,grade,value)
        g.runner=1
        g.t=2
        g.o[1]=[50,25]
        g.d[1]=[50,26]
        g.trick=('stiff',g.t-elapsed)
        g.contact([1],[49.45,25],g.d,.05,lambda:1)
        return g.stats[0]['broken']

    def test_tackling_stops_late_stiff_arm_but_timing_still_matters(self):
        self.assertEqual(self.side_hit(1,'Tackling',60),1)
        self.assertEqual(self.side_hit(1,'Tackling',99),0)
        self.assertEqual(self.side_hit(1,'Tackling',99,elapsed=.245),1)

    def test_break_tackle_saves_late_stiff_arm_but_not_a_missed_move(self):
        self.assertEqual(self.side_hit(0,'Break tackle',60),0)
        self.assertEqual(self.side_hit(0,'Break tackle',99),1)
        self.assertEqual(self.side_hit(0,'Break tackle',99,elapsed=.58),0)

    def test_carrying_protects_ball_on_identical_double_hit(self):
        for value,fumbles in ((60,1),(99,0)):
            with self.subTest(carrying=value):
                g=self.play(0,'Carrying',value)
                g.runner=1
                g.o[1]=[50,25]
                g.d[1]=[51,25]
                g.d[2]=[50,26]
                before=[p[:] for p in g.d]
                before[1][0]+=.5
                roll=Mock(return_value=.02)
                g.contact([1,2],[49.45,25],before,.05,roll)
                roll.assert_called_once_with()
                self.assertEqual(g.stats[0]['fumbles'],fumbles)
                self.assertEqual(g.loose is not None,bool(fumbles))
                self.assertEqual(g.stats[1]['gang'],1)
