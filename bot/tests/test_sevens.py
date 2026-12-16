"""Deterministic game and boundary tests, using the same engine as both WebSockets."""
import math
from pathlib import Path
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven, QUARTER, pace


def lineup(level=80,ovr=None):
    return dict(players=[{'name':str(i),'role':role,'ovr':level if ovr is None else ovr,
                          'speed':level,'def':level,'skill':level,'power':level}
                         for i,role in enumerate(['QB','WR','WR','WR','OL','OL','OL'])])


class GameRules(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(724))
        rng.start()
        self.addCleanup(rng.stop)
        self.g=Seven([lineup(),lineup()],True)
        self.g.solo=False

    def kickoff(self):
        g=self.g
        self.assertEqual(g.stage,'kickoff')
        g.input(1-g.attack,'meter')
        g.tick(.85)
        g.input(g.attack if g.stage=='huddle' else 1-g.attack,'power')
        g.tick(math.pi/5.3)
        g.input(1-g.attack,'kick',100)
        self.assertEqual(g.stage,'flight')
        g.tick(2)
        g.tick(2)
        self.assertEqual((g.stage,g.x,g.down),('huddle',25,1))

    def test_kickoff_meter_return_and_stats(self):
        g=self.g
        g.input(0,'meter')
        g.input(0,'kick')
        self.assertEqual(g.stage,'kickoff')
        g.input(1,'lane',2)
        g.input(1,'meter')
        g.tick(.85)
        g.input(1,'power')
        g.input(1,'kick',0)
        self.assertEqual(g.boot,'kickoff')
        self.assertGreater(g.view(1)['land'][1],38)
        g.tick(2)
        self.assertEqual((g.stage,g.time),('live',QUARTER))
        self.assertTrue(g.returning)
        g.input(0,'dash')
        g.tick(.1)
        self.assertTrue(g.bursting(0,g.runner))
        self.assertEqual(g.evade,0)
        g.end('Tackled',35)
        g.tick(2)
        self.assertEqual((g.x,g.down,g.line),(35,1,55))
        self.assertEqual(g.yards,[0,0])
        self.assertEqual((g.stats[0]['returnYds'],g.stats[0]['rushYds']),(17,0))

    def test_two_at_zero_counts_once_no_yards_or_attempts(self):
        g=self.g
        self.kickoff()
        g.time=0
        g.q=4
        g.score=[0,7]
        g.end('Score',100)
        g.tick(2)
        self.assertEqual((g.score,g.stage,g.q),([6,7],'try',4))
        g.input(1,'two')
        self.assertEqual(g.stage,'try')
        g.input(0,'two')
        g.input(0,'meter')
        g.input(0,'punt')
        self.assertEqual((g.x,g.meter,g.queued),(98,None,False))
        g.snap()
        g.input(0,'throw',1)
        g.end('Score',100)
        g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[8,7])
        self.assertEqual((g.yards[0],g.stats[0]['attempts'],g.stats[0]['two']),(75,0,1))
        self.assertEqual([p['score'] for p in g.scoring],[[6,7],[8,7]])

    def test_stopped_try_or_missed_pat(self):
        g=self.g
        for two in (True,False):
            g.kickoff(0,'Kickoff')
            self.kickoff()
            g.end('Score',100)
            g.tick(2)
            if two:
                g.input(0,'two')
                g.snap()
                g.end('Incomplete')
            else:
                g.input(0,'meter')
                g.input(0,'power')
                g.input(0,'kick',0)  # client claiming a perfect kick cannot make it
                g.tick(2)
            g.tick(2)
            self.assertEqual((g.attack,g.stage),(1,'kickoff'))
        self.assertEqual((g.score[0],g.stats[0]['td']),(12,2))

    def test_field_goal_range_cancel_make_and_miss(self):
        g=self.g
        self.kickoff()
        g.input(0,'meter')
        self.assertIsNone(g.meter)
        g.x=57
        g.input(0,'meter')
        g.input(0,'cancel')
        self.assertIsNone(g.meter)
        g.input(0,'meter')
        g.tick(.85)
        g.input(g.attack if g.stage=='huddle' else 1-g.attack,'power')
        g.tick(math.pi/5.3)
        g.input(0,'kick')
        g.input(1,'ready')
        g.tick(.1)
        self.assertEqual(g.stage,'flight')
        g.tick(2)
        self.assertEqual((g.score,g.stats[0]['fg']),([3,0],1))
        g.tick(2)
        self.kickoff()
        g.x=60
        g.kick('kick',90)
        g.tick(2)
        g.tick(2)
        self.assertEqual((g.score,g.x,g.attack),([3,0],47,0))

    def test_overtime_both_kickoffs_then_sudden_death(self):
        g=self.g
        self.kickoff()
        g.q=4
        g.time=0
        g.yards=[345,10]
        g.end('Incomplete')
        g.tick(2)
        self.assertEqual((g.q,g.timeouts,g.ot_drives),(5,[2,2],0))
        first=g.attack
        for drive in range(2):
            self.kickoff()
            self.assertEqual(g.attack,(first+drive)%2)
            g.end('Score',100)
            g.tick(2)
            self.assertEqual(g.stage,'try')
            g.kick('pat',0)
            g.tick(2)
            g.tick(2)
            self.assertFalse(g.final)
        self.assertEqual(g.score,[7,7])
        self.assertEqual(g.ot_drives,2)
        self.kickoff()
        g.end('Score',100)
        g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score[first],13)

    def test_first_drive_turnover_still_gives_second_team_a_kickoff(self):
        g=self.g
        g.q=5
        self.kickoff()
        g.down=4
        g.end('Incomplete')
        g.tick(2)
        self.assertEqual((g.stage,g.attack,g.ot_drives),('kickoff',1,1))
        self.kickoff()
        g.x=62
        g.kick('kick',0)
        g.tick(2)
        g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[0,3])

    def test_ot_stop_and_sudden_death_turnover(self):
        g=self.g
        g.q=5
        self.kickoff()
        g.end('Pick',turn=55)
        g.tick(2)
        self.kickoff()
        g.end('Pick',turn=46)
        g.tick(2)
        self.assertEqual((g.stage,g.x,g.attack,g.ot_drives),('huddle',46,0,2))
        self.assertFalse(g.final)
        g.end('Sack',0)
        g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[0,2])

    def test_timeout_stops_clock_and_cancels_readiness(self):
        g=self.g
        self.kickoff()
        g.input(0,'snap')
        g.input(1,'timeout')
        g.input(1,'timeout')
        self.assertEqual(g.timeouts,[3,2])
        self.assertFalse(g.queued)
        g.snap()
        g.input(0,'timeout')
        self.assertEqual(g.timeouts,[3,2])
        g.time=1
        g.q=2
        g.end('Tackled',31)
        g.input(0,'timeout')
        g.tick(3)
        self.assertEqual((g.q,g.time,g.down,g.timeouts),(2,1,2,[2,2]))
        g.end('Tackled',32)
        g.tick(3)
        self.assertEqual(g.stage,'halftime')
        g.tick(14)
        self.assertEqual((g.q,g.stage,g.timeouts),(3,'kickoff',[3,3]))
        self.assertEqual(g.attack,1)

    def test_no_timeout_when_out_or_incomplete(self):
        g=self.g
        self.kickoff()
        g.end('Out of bounds',26)
        self.assertFalse(g.can_timeout())
        g.tick(3)
        g.end('Incomplete')
        g.tick(3)
        self.assertEqual(g.time,QUARTER)
        g.timeouts=[0,1]
        g.input(0,'timeout')
        self.assertEqual(g.timeout_by,-1)

    def test_no_instant_sack_by_steering_diving_or_switching(self):
        for sel in (0,4,5,6,None):
            g=Seven([lineup(55),lineup(99)],True)
            g.solo=sel is None
            g.huddle()
            g.call=2
            g.snap()
            if sel is not None:
                g.input(1,'select',sel)
                g.input(1,'move',0,{'x':-1,'y':0})
            for n in range(25):
                if sel is not None:
                    g.input(1,'dive')
                    g.input(1,'swim')
                    g.input(1,'select',sel)
                g.tick(.05)
            self.assertEqual(g.stage,'live')
            for n in range(60):
                g.tick(.05)
                if g.stage=='whistle':break
            self.assertEqual(g.stats[1]['sacks'],1)

    def test_rush_moves_one_per_block_and_ratings(self):
        for move,elapsed in [('swim',.35),('spin',.8)]:
            g=Seven([lineup(68),lineup(92)],True)
            g.solo=False
            g.huddle()
            g.snap()
            g.input(1,'select',5)
            g.tick(elapsed)
            before=g.blocks[5]['release']
            with patch('sevens.R.random',return_value=0):
                g.input(1,move)
            self.assertLess(g.blocks[5]['release'],before)
            g.input(1,'spin' if move=='swim' else 'swim')
            self.assertEqual(g.moves[5],(move,elapsed,True))
            g.input(1,'dive')
            self.assertEqual(g.dive,0)

    def test_arm_changes_range_and_travel_time(self):
        throws=[]
        for level in (55,99):
            g=Seven([lineup(level),lineup()],True)
            g.huddle()
            g.snap()
            g.throw(1,[48,25])
            throws.append((g.reach(),g.ball[4],pace(g.cards[0][0])))
        weak,strong=throws
        self.assertGreater(strong[0]-weak[0],25)
        self.assertLess(strong[1],weak[1])
        self.assertGreater(strong[2],weak[2]*1.45)

    def test_ability_threshold_and_assignment(self):
        g=Seven([lineup(99,95),lineup(80,96)],True)
        g.huddle()
        self.assertEqual(g.view(0)['abilities'],[])
        self.assertEqual(g.view(0)['markers'],[[0]*7,[1]*7])
        self.assertEqual(len(g.view(1)['abilities']),8)
        for slot,name in ((0,'Cannon'),(0,'Phantom'),(1,'High Point'),(4,'Surge')):
            g.earn(0,slot,name,20)
            self.assertEqual(g.progress_for(0,slot,name),0)
            self.assertFalse(g.activate(0,slot,name))
        g.earn(1,3,'Surge')
        self.assertFalse(g.activate(1,3,'Surge'))
        self.assertFalse(g.used)

    def test_markers_follow_both_teams_and_only_the_actual_target(self):
        g=Seven([lineup(96),lineup(99)],True)
        g.attack=1
        g.huddle()
        g.earn(0,5,'Surge')
        g.earn(1,0,'Cannon',3)
        g.earn(1,1,'High Point',2)
        g.earn(1,2,'High Point',2)
        ready=[[1,1,1,1,1,2,1],[2,2,2,1,1,1,1]]
        self.assertEqual(g.view(0)['markers'],ready)
        self.assertEqual(g.view(1)['markers'],ready)
        g.snap()
        self.assertEqual(g.view(0)['markers'][0],[1,1,1,1,1,3,1])
        g.throw(2)
        for side in (0,1):
            self.assertEqual(g.view(side)['markers'],[[1]*7,[3,2,3,1,1,1,1]])
        g.whistle('Incomplete','huddle')
        self.assertEqual(g.view(1)['markers'],[[1]*7,[1]*7])
        g.huddle()
        self.assertEqual(g.view(1)['markers'][1],[1,2,1,1,1,1,1])
        g.attack=0
        g.huddle()
        self.assertEqual(g.view(0)['markers'],[[1]*7,[1]*7])

    def test_phantom_glow_expires_and_conversions_do_not_use_it(self):
        g=Seven([lineup(96),lineup(94)],True)
        g.huddle()
        g.earn(0,0,'Phantom',20)
        g.two()
        g.snap()
        g.start_run()
        self.assertEqual(g.view(0)['markers'][0][0],1)
        self.assertFalse(g.used)
        g.huddle()
        g.snap()
        g.start_run()
        self.assertEqual(g.view(0)['markers'][0][0],3)
        g.t=.56
        self.assertEqual(g.view(0)['markers'][0][0],1)
        self.assertEqual(g.view(0)['effects'],[])

    def test_boosts_are_earned_and_consumed_once(self):
        self.g=Seven([lineup(ovr=96),lineup(ovr=96)],True)
        self.g.solo=False
        g=self.g
        self.kickoff()
        normal=g.reach()
        for _ in range(3):
            g.snap()
            g.d=[[99,25] for _ in range(7)]
            g.throw(1)
            while g.ball:g.tick(.05)
            self.assertEqual(g.runner,1)
            g.end('Tackled',g.x+2)
            g.tick(3)
        self.assertIn((0,1,'High Point'),g.used)
        self.assertEqual(g.reach(),normal+12)
        g.snap()
        g.throw(2)
        self.assertEqual(g.effects,['Cannon'])
        g.earn(0,0,'Cannon',3)
        self.assertEqual(g.reach(),normal)
        g.huddle()
        g.snap()
        g.start_run()
        g.end('Tackled',g.x+20)
        g.tick(3)
        g.snap()
        g.start_run()
        self.assertIn('Phantom',g.effects)
        self.assertGreater(g.evade,0)
        g.huddle()
        g.snap()
        for _ in range(100):
            g.tick(.05)
            if g.stage=='whistle':break
        g.huddle()
        g.snap()
        self.assertIn('Surge',g.effects)
        g.huddle()
        g.snap()
        self.assertNotIn('Surge',g.effects)
