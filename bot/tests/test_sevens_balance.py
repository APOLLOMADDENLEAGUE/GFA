"""Checks for time management, burst ownership, recovery odds and base ratings."""
import math
from pathlib import Path
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from club_league import traits,rate_cards
from sevens import Seven, pick_chance, recovery_chance, sticks


def squad(level=83):
    return {'players':[dict(name=str(i),ovr=level,skill=level,speed=level,role=pos,
                            **{'def':level}) for i,pos in enumerate(['QB']+['WR']*3+['OL']*3)]}


class Game(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(422))
        rng.start()
        self.addCleanup(rng.stop)
        self.g=Seven([squad(),squad()],False)
        self.g.kickoff(0,'Opening kickoff')

    def test_personal_stock_cooldown_and_refill(self):
        g=self.g
        g.huddle()
        g.input(0,'dash')
        g.snap()
        g.d=[[95,25] for _ in range(7)]
        g.blocks.clear()
        g.input(0,'run')
        g.input(0,'dash')
        g.input(0,'dash')
        self.assertEqual(g.view(0)['dashes'],1)
        self.assertEqual(g.view(1)['burst'],[[0,0]])
        self.assertEqual(g.evade,0)
        x=g.o[0][0]
        g.tick(.2)
        self.assertGreater(g.o[0][0]-x,.2*g.speed(0)*1.3)
        g.tick(1)
        g.input(0,'dash')
        g.tick(1.2)
        g.input(0,'dash')
        self.assertEqual(g.view(0)['dashes'],0)
        self.assertFalse(g.bursting(0,0))
        g.huddle()
        self.assertEqual(g.charges,[[2]*7,[2]*7])

    def test_rusher_cannot_bypass_block_or_switch_for_refills(self):
        g=self.g
        g.huddle()
        g.snap()
        g.input(1,'select',5)
        g.input(1,'dash')
        self.assertEqual(g.view(1)['dashes'],2)
        g.t=g.blocks[5]['release']+.01
        g.input(1,'dash')
        self.assertAlmostEqual(g.boost(1,5),1.22)
        g.input(1,'dive')
        self.assertEqual(g.tackle,-1)
        g.input(1,'select',1)
        self.assertEqual(g.view(1)['dashes'],2)
        g.input(1,'select',5)
        self.assertEqual(g.view(1)['dashes'],1)

    def test_ai_reads_by_rating_and_avoids_repeated_rolls(self):
        g=self.g
        g.huddle()
        g.snap()
        g.cards[0][1]['ovr']=56
        g.cards[0][2]['ovr']=98
        with patch('sevens.R.random',return_value=.5) as roll:
            for i in (1,2,1,2,0):g.ai_dash(0,i,'track')
            self.assertEqual(roll.call_count,2)
        self.assertEqual(g.charges[0][:3],[2,2,1])
        self.assertTrue(g.bursting(0,2))

    def test_real_route_separation_and_late_pass(self):
        g=self.g
        g.huddle()
        g.play=1
        g.set_lines()
        g.snap()
        g.t=.5
        g.o[1]=g.path(1,g.t)
        g.d[1]=g.o[1][:]
        with patch('sevens.R.random',return_value=0):
            g.tick(.05)
            self.assertEqual(g.charges[0][1],1)
            for _ in range(10):g.tick(.05)
            self.assertGreater(g.o[1][0],g.origins[1][0]+g.speed(1)*g.t+1)
            g.t=1.8
            g.throw(1,[g.o[1][0]+20,g.o[1][1]])
            g.tick(.05)
            self.assertEqual(g.charges[0][1],0)
            self.assertEqual(g.view(0)['dashes'],0)
            self.assertEqual(g.charges[0][0],2)

    def test_pass_rush_ai_only_bursts_after_shed(self):
        g=self.g
        g.huddle()
        g.snap()
        with patch('sevens.R.random',return_value=0):
            g.t=1.46
            g.blocks[4]['release']=2
            g.tick(.05)
            self.assertEqual(g.charges[1][4],2)
            g.t=2.01
            g.tick(.05)
            self.assertEqual(g.charges[1][4],1)

    def test_running_clock_timeout_and_period_boundary(self):
        g=self.g
        self.assertEqual(g.time,60)
        g.huddle()
        g.snap()
        g.tick(.5)
        g.end('Tackled',40)
        g.tick(1.7)
        self.assertEqual((g.down,g.x,g.line),(2,40,45))
        self.assertTrue(g.view(1)['clockRunning'])
        g.tick(2)
        self.assertAlmostEqual(g.time,55.8)
        self.assertEqual(g.view(0)['remaining'],10)
        g.input(1,'timeout')
        self.assertEqual(g.view(0)['remaining'],12)
        g.tick(3)
        self.assertAlmostEqual(g.time,55.8)
        self.assertFalse(g.view(0)['clockRunning'])
        g.snap()
        g.end('Tackled',45)
        g.tick(2)
        self.assertEqual((g.down,g.line),(1,65))
        g.time=1
        g.tick(1.1)
        self.assertEqual((g.q,g.time,g.stage,g.down,g.line),(2,60,'huddle',1,65))
        self.assertFalse(g.winding)
        self.assertEqual(sticks(89),100)

    def test_hurry_up_and_delay_are_authoritative(self):
        g=self.g
        g.huddle()
        g.tick(12)
        self.assertEqual(g.stage,'whistle')
        g.tick(2)
        self.assertEqual((g.x,g.line,g.down),(20,45,1))
        g.tick(12)
        self.assertEqual(g.stage,'live')
        g.end('Tackled',23)
        g.tick(2)
        g.time=.8
        g.input(0,'snap')
        g.tick(.05)
        self.assertEqual((g.stage,g.time),('huddle',.8))
        g.input(1,'ready')
        g.tick(.05)
        self.assertEqual(g.stage,'live')
        g.tick(1)
        self.assertEqual((g.q,g.time),(1,0))
        g.end('Incomplete')
        g.tick(2)
        self.assertEqual((g.q,g.time),(2,60))

    def test_onside_is_rare_meter_based_and_never_in_ot(self):
        self.assertAlmostEqual(recovery_chance(0),.12)
        self.assertGreater(recovery_chance(0),recovery_chance(6))
        self.assertEqual(recovery_chance(-19),0)
        g=self.g
        for roll,expected in ((.119,1),(.12,0)):
            g.kickoff(0,'Kickoff')
            g.input(0,'onside',1)
            self.assertFalse(g.onside)
            g.input(1,'onside',1)
            self.assertFalse(g.view(0)['onside'])
            g.input(1,'meter')
            g.input(1,'onside',0)
            g.tick(.85)
            g.input(1,'power')
            g.tick(math.pi/5.3)
            g.input(1,'kick')
            self.assertEqual(g.boot,'onside')
            with patch('sevens.R.random',return_value=roll):g.tick(1.1)
            g.tick(2)
            self.assertEqual((g.attack,g.stage,g.line-g.x),(expected,'huddle',20))
        g.q=5
        g.kickoff(0,'Overtime')
        g.input(1,'onside',1)
        self.assertFalse(g.onside)

    def test_field_goal_clock_expires_in_flight(self):
        g=self.g
        g.huddle()
        g.q,g.time,g.x=4,.55,70
        g.kick('kick',0)
        g.tick(.2)
        self.assertAlmostEqual(g.time,.35)
        g.tick(.5)
        self.assertEqual((g.time,g.stage),(0,'flight'))
        g.tick(1)
        g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[3,0])

    def test_coverage_increases_picks_slightly(self):
        self.assertAlmostEqual(pick_chance(80,80,0),.18)
        self.assertGreater(pick_chance(95,80,1),pick_chance(60,80,1))
        self.assertLess(pick_chance(95,80,1,.13),pick_chance(95,80,1))
        self.assertLessEqual(pick_chance(100,55,0),.37)


class Ratings(unittest.TestCase):
    def test_short_samples_and_equal_averages(self):
        cards={}
        for gp in (1,2,5,6,9,12):
            stats={'Games Played':gp,'Receptions':8*gp,'Rec Yards':180*gp,
                   'Rec TDs':2*gp,'INTs':gp,'Tackles':7*gp}
            cards[gp]=dict(gp=gp,stats=stats,season='2',source='Regular season',
                           role='WR',raw=traits(stats,'WR'))
        rate_cards(cards,{'games':[]},{'standings':{'2':[{'w':9,'l':3}]}})
        for key in ('ovr','speed','def','skill'):
            self.assertLessEqual(cards[1][key],62)
            self.assertLess(cards[6][key],cards[12][key])
        self.assertEqual([c['ovr'] for c in cards.values()],sorted(c['ovr'] for c in cards.values()))
