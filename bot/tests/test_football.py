"""Authoritative Sevens mechanics shared by solo, practice and online."""
from pathlib import Path
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven, distance, DRILLS
from test_sevens_balance import squad


class Football(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(54))
        rng.start()
        self.addCleanup(rng.stop)
        self.g=Seven([squad(),squad()],False)
        self.g.kickoff(0,'Ready')
        self.g.huddle()

    def test_technique_beats_speed_on_cut(self):
        g=self.g
        g.custom={i:[[31,20],[31,38]] for i in (1,2)}
        g.set_lines()
        g.origins[1]=g.origins[2]=[25,20]
        g.grades[0][1]['Routes']=98
        g.grades[0][2]['Routes']=60
        g.cards[0][2]['speed']=92
        self.assertGreater(g.path(1,1.2)[1],g.path(2,1.2)[1])

    def test_react_to_visible_motion_only(self):
        g=self.g
        g.snap()
        self.assertEqual(g.view(1)['routes'],[])
        mark=g.cover_mark(1)
        g.o[1][1]+=8
        self.assertEqual(mark,g.cover_mark(1))
        g.observe()
        g.t=.4
        self.assertGreater(g.cover_mark(1)[1],mark[1])

    def test_pocket_and_throwaway(self):
        g=self.g
        g.snap()
        self.assertEqual(g.heat(),0)
        g.d[0]=[g.x-2,25]
        self.assertGreater(g.heat(),.7)
        g.grades[0][0]['Pocket']=65
        g.throw(1,[48,22])
        low=g.error
        g.ball=None
        g.grades[0][0]['Pocket']=96
        g.throw(1,[48,22])
        self.assertLess(g.error,low*.5)
        g.input(0,'away')
        self.assertEqual(g.stage,'live')
        g.ball=None
        g.input(0,'away')
        self.assertEqual(g.stage,'whistle')
        self.assertEqual(g.stats[0]['attempts'],3)

    def test_choice_changes_risk_and_animation(self):
        g=self.g
        g.snap()
        g.throw(1)
        def assess(op):
            g.input(0,op)
            return g.catch_matchup(1,1,1.4,1.1,True,False,0,0)
        safe,run,high=map(assess,('secure','rac','attack'))
        self.assertLess(safe[3],run[3])
        self.assertGreater(high[1],safe[1])
        self.assertLess(high[2],safe[2])
        g.t=g.ball[4]
        g.o[1]=g.ball[3][:]
        g.d=[[80,40] for _ in range(7)]
        g.live(0)
        self.assertTrue(g.view(0)['catching'])
        self.assertEqual(g.catch_kind,'Aggressive')
        g.tick(.35)
        self.assertFalse(g.view(1)['catching'])

    def test_rush_moves(self):
        for move,t in [('speed',.24),('bull',.58),('swim',.4),('spin',.9)]:
            g=self.g
            g.huddle()
            g.snap()
            g.input(1,'select',4)
            g.t=t
            with patch('sevens.R.random',return_value=.01):g.input(1,move)
            self.assertEqual(g.moves[4],(move,t,True))
            g.input(1,'swim')
            self.assertEqual(g.moves[4][0],move)

    def test_history_is_local(self):
        g=self.g
        g.solo=True
        g.tape[0].extend([30,35])
        self.assertEqual(g.tendency(0),0)
        g.tape[0].append(23)
        g.huddle()
        self.assertIn(g.call,(1,5,6))  # Shell, Cover 3 or Quarters against deep shots.
        g.tape[0].extend([-1,4,2,7,5,6])
        g.huddle()
        self.assertLess(g.bias,0)
        self.assertNotEqual(g.call,1)
        self.assertEqual(Seven([squad(),squad()],False).tendency(0),0)

    def test_scramble_support_and_urgency(self):
        g=self.g
        g.snap()
        g.q,g.time,g.score=4,9,[7,10]
        self.assertTrue(g.urgent(0))
        self.assertFalse(g.urgent(1))
        g.o[0][1]=39
        g.t=1.7
        p=g.adjust_route(1,.05)
        self.assertIn(1,g.support)
        self.assertLessEqual(distance(g.o[1],p),g.speed(1)*.05+.001)
        g.d=[[x+1,y] for x,y in g.o]
        g.blocks={}
        g.read_field()
        self.assertEqual(g.note,'Thrown away')

    def test_shifts_audibles_and_no_huddle(self):
        g=self.g
        g.input(1,'shade',-1)
        g.input(1,'depth',1)
        g.input(0,'form',2)
        g.input(0,'play',2)
        self.assertEqual(g.d[1],[g.x+8,13])
        self.assertIsNone(g.view(0)['shade'])
        g.input(0,'route',1,dict(points=[[12,9]]))
        g.input(0,'tempo',1)
        g.snap()
        g.end('Tackled',31)
        g.tick(.8)
        self.assertEqual(g.stage,'huddle')
        self.assertEqual((g.play,g.form),(2,2))
        self.assertEqual(g.paths[0],[[43,9]])
        g.input(0,'play',4)
        self.assertFalse(g.custom)

    def test_coach_and_archetype(self):
        g=self.g
        g.solo=True
        g.coach({'offense':1,'defense':4})
        g.huddle()
        self.assertEqual(g.depth,1)
        g.attack=1
        for _ in range(30):
            g.huddle()
            self.assertLess(g.play,6)
        g.cards[0][1]['styles']=('Deep threat','Shutdown corner')
        self.assertEqual(g.style(0,1),'Shutdown corner')
        g.coach({'offense':-1,'defense':{}})
        self.assertEqual(g.coaching,(0,0))

    def test_shared_weather_and_celebration(self):
        g=self.g
        g.climate=3
        g.huddle()
        g.snap()
        self.assertTrue(g.conditions['rain'])
        self.assertEqual(g.view(0)['weather'],g.view(1)['weather'])
        g.throw(1,[38,15])
        self.assertGreater(g.ball[3][1],15)
        self.assertLess(abs(g.ball[3][1]-15),.8)
        g.runner=1
        g.end('Touchdown',100)
        self.assertEqual(g.view(1)['celebrate'],[0,1,'TD'])
        g.q=4
        g.huddle()
        self.assertFalse(g.conditions['rain'])
        self.assertIsNone(g.celebrate)

    def test_scrimmage_measurements(self):
        g=self.g
        g.snap()
        g.d[0]=[g.x-2,25]
        g.dash(0,0)
        g.o[0][0]+=1
        g.throw(1,[40,4])
        row,other=g.analytics
        self.assertEqual((row['under'],row['targets'],other['pressures']),(1,1,1))
        self.assertAlmostEqual(row['separation'],6,places=2)
        self.assertNotIn('analytics',g.view(0))
        g.t=g.ball[4]
        g.o[1]=g.ball[3][:]
        g.d[1]=g.o[1][:]
        with patch('sevens.R.random',return_value=.99):g.live(0)
        g.end('Tackled',g.catch_x+7)
        self.assertEqual((row['underCaught'],row['won'],row['contested'],row['yac']),(1,1,1,7))
        self.assertEqual(other['calls'][0],[1,1])
        self.assertEqual(row['distance'],1)
        g.huddle()
        g.snap()
        g.throw(1,[53,5])
        g.d=[[90,25] for _ in range(7)]
        g.t=g.ball[4]
        g.live(0)
        self.assertEqual(row['drops'],0)
        self.assertEqual(row['targets'],2)
        self.assertFalse(Seven([squad(),squad()],True).analytics[0]['targets'])

    def test_practice_clock_stays_off_after_inbounds_gain(self):
        g=Seven([squad(),squad()],True)
        g.practice('duel')
        g.snap()
        self.assertFalse(g.view(0)['clockRunning'])
        g.runner=1
        g.end('Tackled',g.x+45)
        g.tick(.5)
        self.assertFalse(g.view(0)['clockRunning'])
        self.assertFalse(g.can_timeout())
        self.assertEqual(g.time,g.period)
        g.tick(1)
        g.snap()
        g.runner=1
        g.end('Touchdown',100)
        self.assertEqual(g.scoring[-1]['rep'],2)
        regular=self.g
        regular.snap()
        regular.end('Tackled',regular.x+4)
        regular.tick(.5)
        self.assertTrue(regular.view(0)['clockRunning'])
        self.assertTrue(regular.can_timeout())
        self.assertEqual(regular.time,regular.period-.5)

    def test_all_drills_loop_and_end(self):
        for key in DRILLS:
            g=Seven([squad(),squad()],True)
            g.practice(key)
            self.assertFalse(g.can_timeout())
            if key=='duel':
                self.assertEqual(g.receivers(),[1])
                self.assertEqual(len(g.view(0)['routes']),1)
            g.input(0,'ready' if g.attack else 'snap')
            for _ in range(370):
                g.tick(.05)
                if g.rep==2:break
                if not g.attack and g.stage=='live' and g.t>.6 and not g.runner and not g.ball and not g.scramble:
                    g.input(0,'throw',1)
            self.assertEqual((g.rep,g.stage,g.time),(2,'huddle',45),key)
            g.input(0,'pause',1)
            g.input(0,'finish')
            self.assertTrue(g.final)
        self.g.input(0,'finish')
        self.assertFalse(self.g.final)
