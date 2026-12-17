"""Integration of exhibitions, match control, broadcast and replay snapshots."""
from pathlib import Path
import sys
import unittest
import random
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import load_local
from sevens import Seven,BOOK
from party import PartySeven
import showcase
from test_sevens_balance import squad


class MatchHighlights(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(422))
        rng.start()
        self.addCleanup(rng.stop)

    def game(self,seats=None):
        sides=[squad(),squad()]
        g=Seven(sides,False) if seats is None else PartySeven(sides,seats)
        g.kickoff(0,'Opening')
        g.huddle()
        return g

    def test_four_free_duos_are_slot_correct_and_private(self):
        league=load_local(ROOT)
        rows={entry['id'][5:]:entry for entry in showcase.catalog(league)
              if entry['id'].startswith('pair-')}
        self.assertEqual(set(rows),{'thunder','hexxed','chip','dna'})
        self.assertEqual(set(rows),set(BOOK['pairs']))
        for key,entry in rows.items():
            with self.subTest(pair=key):
                squad0={'players':[league.cards[k] for k in entry['lineup']],'lockedSlots':True}
                g=Seven([squad0,squad()],False)
                g.kickoff(0,'Opening')
                g.huddle()
                a,b=g.combos.members[0][key]
                self.assertEqual([entry['lineup'][i] for i in (a,b)],entry['stars'])
                self.assertEqual(g.view(0)['pairs'],[dict(a=a,b=b,id=key,state='charging')])
                self.assertEqual(g.view(1)['pairs'],[])
                self.assertEqual(g.view(1)['pairFx'],[])

    def test_drop_belongs_to_target_and_ages_independently(self):
        g=self.game()
        g.snap()
        g.input(0,'throw',2)
        g.record_duel(None,g.ball[3],'Dropped')
        g.end('Incomplete')
        v=g.view(0)
        self.assertEqual((v['beat']['type'],v['beat']['side'],v['beat']['slot']),('drop',0,2))
        g.tick(.05)
        self.assertEqual(v['beat']['age'],0)
        self.assertGreater(g.view(1)['beat']['age'],0)
        g.huddle()
        self.assertIsNone(g.view(0)['beat'])

    def test_actor_and_clutch_flag_survive_the_whistle(self):
        for event,side,q,clock,score,clutch in (
            ('PICK',1,4,9,[12,14],True),('PICK',1,4,9,[17,12],False),
            ('PICK',1,3,5,[3,3],False),('PICK',1,4,55,[6,6],False),
            ('PICK',1,5,60,[3,3],True),('SACK',1,4,14,[3,3],False),
            ('TD',0,4,22,[3,3],False),('RECOVERY',1,4,4,[6,0],False)):
            with self.subTest(event=event,q=q,score=score):
                g=self.game()
                g.snap()
                g.q,g.time,g.score=q,clock,score
                g.celebrate=[side,3,event]
                g.whistle('Play ended','change')
                beat=g.view(0)['beat']
                self.assertEqual(beat,g.view(1)['beat'])
                self.assertEqual(beat['clutch'],clutch)
                self.assertEqual(beat['type'],'touchdown' if event=='TD' else event.lower())
                self.assertEqual((beat['side'],beat['slot']),(side,3))

    def test_chipped_defender_cannot_cut_off_throw_or_pressure_passer(self):
        g=self.game()
        g.snap()
        g.blocks.clear()
        g.d=[[90,1] for _ in g.d]
        g.d[4]=g.o[0][:]
        g.stunned[4]=.5
        self.assertEqual(g.heat(),0)
        g.arc=1
        p=g.o[0][:]
        g.ball=[1,0,p,p,.5]
        g.jump(1,4)
        self.assertNotIn((1,4),g.leaps)
        g.leaps[1,4]=0
        g.t=.22
        self.assertFalse(g.cut_off_bullet())
        self.assertFalse(g.contest_defender(p)[2])
        g.t=.52
        self.assertTrue(g.contest_defender(p)[2])

    def double_pass(self,occupied):
        seats={(0,0):10}
        if occupied:seats[0,2]=11
        g=self.game(seats)
        g.input(0,'trick',2)
        g.snap()
        g.d=[[96,49] for _ in g.d]
        for _ in range(20):
            g.tick(.05)
            if not g.exchanging():break
        self.assertEqual(g.passer,2)
        return g

    def test_one_stick_per_person_on_double_pass(self):
        for occupied in (False,True):
            g=self.double_pass(occupied)
            g.command(0,0,{'op':'move','x':0,'y':1})
            self.assertEqual(g.controller(0,0),0 if occupied else 2)
            old=g.o[0][:]
            self.assertEqual(g.steer_offense(0,.05),occupied)
            self.assertEqual(g.o[0]!=old,occupied)

    def test_pass_interference_cancels_wr_attempt(self):
        g=self.double_pass(True)
        g.penalties=True
        g.command(0,2,{'op':'throw','n':1})
        self.assertEqual(g.box[0,2]['attempts'],1)
        g.ball=[1,g.t,g.o[2],[g.x+6,20],.5]
        g.tackle,g.dive=1,.3
        g.o[1]=[g.x+5,20]
        g.d[1]=g.o[1][:]
        self.assertTrue(g.interference())
        self.assertEqual(g.box[0,2]['attempts'],0)
        self.assertEqual(g.box.get((0,0),{}).get('attempts',0),0)


if __name__=='__main__':unittest.main()
