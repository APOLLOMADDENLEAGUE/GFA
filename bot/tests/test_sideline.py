"""Two-sided power, kick timing and weather regression tests."""
import math
import unittest
from copy import deepcopy
from test_signatures import match,league

class Sideline(unittest.TestCase):
    def setUp(self):
        roster=league.showcases['sideline']['fang']
        self.g=g=match(roster)
        self.before=deepcopy(g.original)
        g.solo=False
        g.huddle()
        self.slots={c.get('foil'):j for j,c in enumerate(g.cards[0])}

    def tearDown(self):
        self.assertEqual(self.before,self.g.original)

    def test_chains_on_both_sides(self):
        g=self.g
        i=self.slots['doom']
        for side in range(2):
            g.input(side,'rune',4)
            self.assertIsNone(g.view(side)['hexPick'])
            g.earn(side,i,'Rune Prison',2)
            g.input(side,'rune',4 if not side else 0)
            self.assertNotEqual(g.view(side)['hexPick'],g.view(1-side)['hexPick'])
        g.snap()
        self.assertEqual(g.view(0)['bound'],[0,4])
        self.assertEqual(g.view(1)['bound'],[0,4])
        self.assertNotIn(4,g.blocks)
        g.input(0,'throw',1)
        g.input(1,'select',4)
        g.input(1,'dive')
        self.assertIsNone(g.ball)
        self.assertFalse(g.dive)
        coords=deepcopy([g.o[0],g.d[4]])
        g.t=3
        g.tick(.05)
        self.assertEqual(coords,[g.o[0],g.d[4]])
        g.huddle()
        self.assertEqual(g.bound,[None,None])
        self.assertIsNone(g.caster(1))

    def test_six_for_exactly_one_offensive_drive(self):
        g=self.g
        i=self.slots['bench']
        g.earn(0,i,'Six Strong')
        g.huddle()
        self.assertIsNone(g.bench)
        g.drive+=1
        g.attack=1
        g.huddle()
        self.assertIsNone(g.bench)
        g.drive+=1
        g.attack=0
        for play in (6,0,3):
            g.huddle()
            g.input(0,'play',play)
            self.assertNotIn(i,g.receivers())
            self.assertEqual(g.view(1)['bench'],i)
            g.snap()
            self.assertNotEqual(g.runner,i)
            self.assertEqual(g.grade(0,0,'Pocket'),g.grades[0][0]['Pocket']+18)
            g.input(0,'throw',i)
            self.assertIsNone(g.ball)
            g.tick(.04)
        g.drive+=2
        g.huddle()
        self.assertIsNone(g.bench)
        self.assertEqual(self.before,g.cards)

    def test_pressure_focus_and_three_seconds(self):
        g=self.g
        i=self.slots['yac']
        g.earn(0,0,'Cat Eyes',3)
        g.earn(0,i,'Ankle Eclipse',2)
        g.snap()
        g.d[0]=g.o[0][:]
        g.conditions['wind']=.5
        g.throw(i,[36,17])
        self.assertEqual(g.ball[3],[36,17])
        g.o[i][:]=[36,17]
        g.t=g.ball[4]
        g.live(0)
        self.assertEqual(g.runner,i)
        g.d[1]=g.o[i][:]
        g.tick(.01)
        self.assertGreater(g.evade,2.9)
        self.assertTrue(g.active(0,i))
        g.tick(3.01)
        self.assertFalse(g.active(0,i))

    def test_shared_front_and_clear_skies(self):
        g=self.g
        g.climate=0
        labels=set()
        for tick in range(192):
            g.weather_age=tick
            g.conditions=g.forecast()
            self.assertEqual(g.view(1)['weather'],g.view(0)['weather'])
            labels.add(g.conditions['label'])
        self.assertTrue({'Sunny','Blizzard','Downpour','Light rain','Rain','Heavy rain',
                         'Light snow','Snow','Heavy snow','Mist','Breezy'}<=labels)

    def test_short_field_goal_and_no_power_spoof(self):
        g=self.g
        g.x=60
        g.input(0,'meter')
        g.input(0,'kick',100)
        self.assertIsNone(g.foot)
        g.input(0,'power',100)
        self.assertEqual(g.foot,0)
        g.tick(math.pi/5.3)
        g.input(0,'kick')
        g.input(1,'ready')
        g.tick(.12)
        self.assertLess(g.ball[3][0],110)
        g.tick(2)
        self.assertEqual(g.score,[0,0])
        self.assertIn('short',g.note)
