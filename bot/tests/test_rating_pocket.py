"""Depth accuracy, pass protection and rush technique on real snaps."""
import random
import unittest
from unittest.mock import patch

from test_sevens_balance import squad
from sevens import Seven


ACCURACY=('Short accuracy','Mid accuracy','Deep accuracy')


class PocketRatings(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(303))
        rng.start()
        self.addCleanup(rng.stop)
        g=self.g=Seven([squad(),squad()],False)
        g.kickoff(0,'Test')
        g.huddle()
        g.grades[0][0].update(dict.fromkeys(ACCURACY,83))
        g.grades[0][4]['Pass block']=83
        g.grades[1][4].update({'Power moves':83,'Finesse moves':83})
        g.snap()
        g.conditions['wind']=0
        g.d[0]=g.o[0][:]

    def throw(self,depth):
        g=self.g
        g.ball=None
        g.throw(None,[g.x+depth,7])
        return g.error,g.ball[3],g.ball[4]

    def test_only_relevant_accuracy_changes_placement_under_pressure(self):
        g=self.g
        for depth,grade in zip((4,16,32),ACCURACY):
            with self.subTest(depth=depth):
                g.grades[0][0].update(dict.fromkeys(ACCURACY,55))
                weak,miss,_=self.throw(depth)
                g.grades[0][0][grade]=99
                strong,point,_=self.throw(depth)
                self.assertLess(strong,weak)
                self.assertGreater(point[0],miss[0])
                g.grades[0][0].update(dict.fromkeys(ACCURACY,99))
                self.assertEqual(self.throw(depth)[0],strong)

    def test_depth_transitions_mix_neighboring_grades(self):
        grades=self.g.grades[0][0]
        for depth,lower,upper in [(11,*ACCURACY[:2]),(24,*ACCURACY[1:])]:
            grades[lower],grades[upper]=55,99
            first=self.throw(depth)[0]
            grades[lower],grades[upper]=99,55
            self.assertAlmostEqual(first,self.throw(depth)[0])
            grades[upper]=99
            self.assertLess(self.throw(depth)[0],first)

    def test_clean_aim_and_arm_are_preserved_but_wind_is_compensated(self):
        g=self.g
        g.d[0]=[85,25]
        g.grades[0][0]['Deep accuracy']=55
        clean=self.throw(32)
        self.assertEqual(clean[1],[g.x+32,7])
        g.conditions['wind']=.5
        drift=self.throw(32)[1][1]
        g.grades[0][0]['Deep accuracy']=99
        self.assertLess(self.throw(32)[1][1],drift)
        g.conditions['wind']=0
        self.assertEqual(clean,self.throw(32))

    def test_double_pass_uses_the_receivers_throwing_grades(self):
        g=self.g
        g.huddle()
        g.input(0,'trick',2)
        g.snap()
        g.d=[[95,45] for _ in g.d]
        for _ in range(30):
            if not g.exchanging():break
            g.tick(.05)
        self.assertEqual(g.passer,2)
        g.d[0]=g.o[2][:]
        g.grades[0][2]['Mid accuracy']=55
        miss=self.throw(16)[0]
        g.grades[0][0]['Mid accuracy']=99
        self.assertEqual(self.throw(16)[0],miss)
        g.grades[0][2]['Mid accuracy']=99
        self.assertLess(self.throw(16)[0],miss)

    def test_pass_block_extends_hold_and_opposes_the_rush(self):
        g=self.g
        def hold(value):
            g.grades[0][4]['Pass block']=value
            with patch('sevens.R.uniform',return_value=2.35):g.assign(4,4)
            return g.blocks[4]['release'],g.rush_options(4)
        weak,free=hold(55)
        strong,blocked=hold(99)
        self.assertGreater(strong,weak)
        for move in g.RUSH:self.assertLess(blocked[move],free[move])
        g.start_run()
        self.assertEqual(hold(55),hold(99))

    def test_technique_changes_only_the_corresponding_moves(self):
        g=self.g
        for move,(early,late,_) in g.RUSH.items():
            key='Power moves' if move=='bull' else 'Finesse moves'
            other='Finesse moves' if move=='bull' else 'Power moves'
            g.t=(early+late)/2
            grades=g.grades[1][4]
            grades[key]=83
            grades[other]=55
            before=g.rush_options(4)[move]
            grades[other]=99
            self.assertEqual(g.rush_options(4)[move],before)
            for rating,expected in [(55,False),(99,True)]:
                with self.subTest(move=move,rating=rating):
                    g.moves.clear()
                    g.assign(4,4)
                    grades[key]=rating
                    with patch('sevens.R.random',return_value=.70):g.rush_move(4,move)
                    self.assertEqual(g.moves[4][2],expected)
