"""Full snaps using the shared Sevens inputs, rule sets and per-seat snapshots."""
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven, BASE_PLANS
from test_sevens import lineup


class MatchOptions(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(127))
        rng.start()
        self.addCleanup(rng.stop)
        self.g=Seven([lineup(),lineup()],True)
        self.g.huddle()
        self.g.solo=False

    def test_motion_is_offense_only_and_routes_move(self):
        g=self.g
        old=g.o[1][1]
        route=g.paths[0][0][1]
        g.input(1,'motion',1,{'lane':4})
        g.input(0,'motion',1,{'lane':True})
        g.input(0,'motion',5,{'lane':3})
        g.tick(.1)
        self.assertEqual(g.o[1][1],old)
        g.input(0,'motion',1,{'lane':4})
        g.tick(.1)
        self.assertTrue(old<g.o[1][1]<45)
        self.assertAlmostEqual(g.o[1][1]-old,g.paths[0][0][1]-route)
        self.assertFalse(g.view(1)['routes'])
        pos=g.o[1][:]
        g.snap()
        g.input(0,'motion',2,{'lane':0})
        self.assertEqual(g.origins[1],pos)
        self.assertEqual(g.motion[0],1)

    def test_disguise_masks_assignments_without_teleport(self):
        g=self.g
        g.input(1,'defend',4)
        visible=[p[:] for p in g.d]
        g.input(1,'defend',0)
        g.input(1,'disguise',4)
        g.input(0,'disguise',6)
        self.assertEqual(g.d,visible)
        self.assertEqual(g.view(1)['disguise'],4)
        for key in ('disguise','jobs','plan','call'):
            self.assertIsNone(g.view(0)[key])
        self.assertEqual(g.job(1),BASE_PLANS[0][1])
        g.input(1,'scheme',2,dict(jobs=[[0,0]]*7,depth=0,shade=0,disguise=20))
        self.assertEqual((g.call,g.disguise),(0,4))
        g.snap()
        self.assertEqual(g.d,visible)
        self.assertEqual(g.job(1),BASE_PLANS[0][1])

    def test_optional_offside(self):
        g=self.g
        g.input(1,'select',4)
        g.input(1,'move',data=dict(x=-1,y=0))
        g.tick(.5)
        self.assertGreater(g.d[4][0],g.x)
        g.configure_rules(penalties=True)
        g.input(1,'select',4)
        g.tick(.5)
        self.assertLess(g.d[4][0],g.x)
        g.snap()
        self.assertIn('Offside',g.note)
        g.advance()
        self.assertEqual((g.x,g.down,g.line),(30,1,45))
        self.assertEqual(g.stats[0]['plays'],0)

    def test_pass_interference_nullifies_play_and_grants_first(self):
        g=self.g
        g.configure_rules(penalties=True)
        g.down=4
        g.snap()
        g.o[1]=[34,6]
        g.d[1]=[34.2,6]
        g.input(1,'select',1)
        g.throw(1,[38,6])
        g.input(1,'dive')
        g.tick(.01)
        self.assertIn('Pass interference',g.note)
        self.assertEqual(g.stats[0]['attempts'],0)
        self.assertEqual(g.box[0,0]['attempts'],0)
        self.assertEqual(g.analytics[0]['targets'],0)
        g.advance()
        self.assertEqual((g.attack,g.x,g.down),(0,34,1))

    def test_receiving_lock_controls_routes_not_qb(self):
        g=self.g
        g.configure_rules(locks=[1,0])
        g.input(1,'select',3)
        g.snap()
        g.input(1,'switch')
        self.assertEqual(g.selected,0)
        g.input(0,'move',data=dict(x=0,y=1))
        g.tick(.15)
        self.assertGreater(g.o[1][1],g.origins[1][1])
        self.assertEqual(g.o[0][1],25)
        for key in ('away','run','throw','aim'):g.input(0,key,2)
        self.assertIsNone(g.ball)
        self.assertFalse(g.scramble)
        g.input(0,'callBall')
        self.assertEqual(g.ball[0],1)
        g.end('Turnover',turn=60)
        g.advance()
        self.assertEqual(g.selected,1)
        self.assertEqual(g.view(1)['lockSlot'],0)

    def test_solo_lock_persists_and_automates_other_carriers(self):
        g=self.g
        g.input(0,'lock',4)
        self.assertIsNone(g.locks[0])
        g.solo=True
        g.input(0,'lock',4)
        g.input(0,'lock',2)
        g.snap()
        g.ai_throw=.01
        g.tick(.06)
        self.assertIsNotNone(g.ball)
        self.assertEqual(g.control(0),4)
        g.end('Incomplete')
        g.advance()
        self.assertEqual(g.view(0)['lockSlot'],4)

    def test_catch_outcomes_and_player_stats(self):
        g=self.g
        for choice,kind,miss,y in [('secure','Possession',0,20),('attack','Toe tap',0,1),
                                  ('attack','One-handed',1.6,20),('auto','Diving',2.5,20),
                                  ('attack','Moss',0,20),('rac','Catch & run',0,20)]:
            with self.subTest(kind=kind):
                g.huddle()
                g.input(0,choice)
                g.snap()
                g.throw(1,[35,y])
                g.t=g.ball[4]
                point=g.ball[3]
                g.o[1]=[point[0]-miss,point[1]]
                g.d=[[88,18] for _ in range(7)]
                if kind=='Moss':
                    g.d[2]=point[:]
                    g.leaps[0,1]=g.t-.22
                with patch('sevens.R.random',return_value=.99):g.live(0)
                self.assertEqual(g.view(1)['catchFx'],dict(kind=kind,side=0,slot=1,age=0))
                self.assertEqual(g.stage,'whistle' if choice=='secure' else 'live')
                if g.stage=='live':g.end('Touchdown',100)
                self.assertEqual(g.view(0)['catchFx']['kind'],kind)
                g.tick(.65)
                self.assertIsNone(g.view(1)['catchFx'])
        self.assertEqual(g.box[0,1]['rec'],6)
        self.assertEqual(g.box[0,0]['cmp'],6)
        self.assertEqual(g.box[0,0]['passTD'],5)
        self.assertEqual(g.box[0,1]['recTD'],5)
        self.assertEqual(g.box[0,0]['passYds'],g.box[0,1]['recYds'])

    def test_credit_personal_pass_rush_and_pick(self):
        g=self.g
        g.snap()
        with patch('sevens.R.random',return_value=.99):
            g.rush_move(4,'speed')
        self.assertEqual(g.box[0,4]['blk'],1)
        g.throw(1,[40,6])
        g.interception(3,[40,6])
        self.assertEqual(g.box[0,0]['passINT'],1)
        self.assertEqual(g.box[1,3]['int'],1)
        g.advance()
        g.input(1,'play',6)
        g.snap()
        g.end('Touchdown',100)
        self.assertEqual(g.box[1,2]['rushTD'],1)
        self.assertNotIn('recTD',g.box[1,2])

    def test_sudden_death_no_kicking_or_try(self):
        g=self.g
        g.solo=True
        g.configure_rules('sudden')
        self.assertEqual((g.time,g.x,g.stage),(0,25,'huddle'))
        g.end('Tackled',0)
        g.advance()
        self.assertEqual((g.score,g.x,g.attack),([0,0],25,1))
        g.end('Interception',turn=48)
        g.advance()
        g.end('Interception',turn=68)
        g.advance()
        g.down=4
        for key in ('punt','meter','kick'):g.input(1,key)
        self.assertFalse(g.queued)
        self.assertIsNone(g.meter)
        g.end('Touchdown',100)
        g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[0,6])

    def test_red_zone_equal_possessions_tiebreak_and_attempts(self):
        g=self.g
        g.solo=True
        g.configure_rules('redzone')
        for i in range(2):
            self.assertEqual((g.x,g.attack,g.line,g.down),(80,i,100,1))
            g.end('Touchdown',100)
            g.tick(2)
            self.assertTrue(g.trying)
            g.end('Converted',100)
            g.tick(2)
            self.assertFalse(g.final)
        self.assertEqual(g.score,[8,8])
        self.assertEqual(g.view(1)['roundNo'],2)
        g.end('Touchdown',100)
        g.tick(2)
        g.end('No good')
        g.tick(2)
        self.assertFalse(g.final)
        g.down=4
        g.end('Incomplete')
        g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[14,8])


if __name__=='__main__':unittest.main()
