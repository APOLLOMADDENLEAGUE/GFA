"""Server-authoritative defense, from breaking the huddle to recovery."""
import copy
import json
from pathlib import Path
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sevens import Seven, BOOK, COVER, MAN, SPY, FLAT, HOOK, DEEP, RUSH_JOB
from party import Party, PartySeven
from extra_modes import Schoolyard
from test_sevens_balance import squad


class Defense(unittest.TestCase):
    def setUp(self):
        rng=patch('sevens.R',random.Random(357))
        rng.start()
        self.addCleanup(rng.stop)
        self.sides=[squad(),squad()]
        self.original=copy.deepcopy(self.sides)
        self.g=Seven(self.sides,False)
        self.g.kickoff(0,'Ready')
        self.g.huddle(winding=True)

    def tearDown(self):
        self.assertEqual(self.sides,self.original)

    def test_both_clocks_and_locks(self):
        g=self.g
        g.tick(1)
        self.assertEqual(g.time,59)
        g.input(0,'play',3)
        g.input(0,'snap')
        g.input(0,'play',6)
        self.assertEqual(g.play,3)
        g.tick(4)
        for side in [0,1]:
            frame=g.view(side)
            self.assertTrue(frame['waitDefense'])
            self.assertFalse(frame['clockRunning'])
            self.assertEqual((frame['stage'],frame['time'],frame['remaining']),('huddle',59,7))
        g.input(1,'defend',5)
        g.input(1,'assign',1,dict(job=HOOK,target=2))
        g.input(1,'ready')
        g.input(1,'defend',2)
        g.input(1,'assign',1,dict(job=MAN,target=2))
        self.assertEqual((g.call,g.job(1)),(5,(HOOK,2)))
        g.tick(.05)
        self.assertEqual((g.stage,g.time),('live',59))
        self.assertTrue(g.view(1)['clockRunning'])
        g.tick(.1)
        self.assertAlmostEqual(g.time,58.9)

    def test_field_goal_does_not_expose_meter_or_force_snap(self):
        g=self.g
        g.x=76
        g.input(0,'meter')
        g.tick(.75)
        g.input(0,'power')
        self.assertIsNotNone(g.view(0)['foot'])
        self.assertIsNone(g.view(1)['meter'])
        self.assertIsNone(g.view(1)['foot'])
        g.input(0,'kick')
        g.tick(1)
        self.assertTrue(g.wait_defense())
        self.assertIs(g.view(0)['ready'],True)
        g.input(1,'ready')
        g.tick(.05)
        self.assertEqual((g.stage,g.boot),('flight','kick'))

    def test_holds_stop_at_deadline_even_after_repeated_input(self):
        g=self.g
        g.tick(11.9)
        g.input(0,'snap')
        g.tick(.5)
        self.assertEqual(g.stage,'huddle')
        self.assertEqual(g.view(1)['remaining'],3)
        g.input(0,'snap')
        g.tick(2.52)
        self.assertEqual(g.stage,'live')
        g.huddle()
        g.input(0,'snap')
        g.tick(8)
        self.assertEqual(g.stage,'huddle')
        g.tick(4)
        self.assertEqual(g.stage,'live')

    def test_timeout_unlocks_and_ready_first_does_not_freeze(self):
        g=self.g
        g.input(1,'ready')
        g.tick(1)
        self.assertEqual(g.time,59)
        g.input(0,'snap')
        g.input(1,'timeout')
        self.assertFalse(g.ready or g.queued or g.wait_defense())
        self.assertEqual(g.view(0)['remaining'],12)
        g.input(1,'defend',6)
        self.assertEqual(g.call,6)

    def test_cpu_waits_for_user_even_in_hurry_up(self):
        g=Seven(self.sides,True)
        g.attack,g.q,g.time=1,4,4
        g.huddle(winding=True)
        g.tick(.9)
        g.tick(3)
        self.assertTrue(g.wait_defense())
        self.assertAlmostEqual(g.time,3.1)
        g.input(0,'ready')
        g.tick(.05)
        self.assertEqual(g.stage,'live')
        g.attack=0
        g.huddle()
        g.input(0,'snap')
        g.tick(.05)
        self.assertEqual(g.stage,'live')

    def test_alignment_is_manual_and_preserved_across_audibles(self):
        g=self.g
        g.input(1,'select',2)
        old=g.d[2][:]
        g.input(1,'move',data=dict(x=-1,y=1))
        revision=g.revision
        g.tick(.15)
        g.tick(.15)
        self.assertEqual(g.revision,revision+2)
        g.input(1,'move',data=dict(x=0,y=0))
        aligned=g.d[2][:]
        self.assertLess(aligned[0],old[0])
        self.assertGreater(aligned[1],old[1])
        g.input(0,'form',1)
        g.input(0,'route',1,dict(points=[[10,4]]))
        g.tick(.4)
        self.assertEqual(g.d[2],aligned)
        g.input(1,'ready')
        g.input(1,'move',data=dict(x=-1))
        g.tick(1)
        self.assertEqual(g.d[2][0],g.x+1)
        g.input(1,'move',data={})
        g.input(0,'snap')
        g.tick(.01)
        g.tick(.1)
        self.assertEqual(g.d[2][0],g.x+1)

    def test_idle_stays_idle_while_rushing_covering_and_chasing(self):
        g=self.g
        for i in range(g.slots):
            g.huddle()
            g.input(1,'select',i)
            g.snap()
            before=g.d[i][:]
            for _ in range(8):g.tick(.05)
            self.assertEqual(g.d[i],before)
            self.assertEqual(g.charges[1][i],2)
            g.input(1,'move',data={'x':1,'y':0})
            g.tick(.12)
            self.assertGreater(g.d[i][0],before[0])
            self.assertEqual(g.d[i][1],before[1])
            g.input(1,'move',data={})
            at=g.d[i][:]
            g.throw(2)
            g.tick(.1)
            self.assertEqual(g.d[i],at)
            g.ball=None
            g.start_run()
            g.tick(.1)
            self.assertEqual(g.d[i],at)
        g.input(1,'select',0)
        g.start_loose('fumble',[43,31],1,.6)
        at=g.d[0][:]
        g.tick(.1)
        self.assertEqual(g.d[0],at)
        g.input(1,'move',data=dict(y=1))
        g.tick(.1)
        self.assertGreater(g.d[0][1],at[1])

    def test_only_assigned_press_man_can_jam(self):
        g=self.g
        g.input(1,'defend',3)
        g.input(1,'assign',1,dict(job=DEEP,target=4))
        g.input(1,'assign',4,dict(job=MAN,target=1))
        g.snap()
        g.d[1]=g.o[1][:]
        g.d[4]=[g.x+10,25]
        g.release_contact(1)
        self.assertNotIn(1,g.bumped)
        g.d[4]=g.o[1][:]
        g.release_contact(1)
        self.assertIn(1,g.bumped)
        self.assertIn(4,g.stunned)
        self.assertNotIn(1,g.stunned)

    def test_assignments_private_atomic_and_validated(self):
        g=self.g
        jobs=[[SPY,0],[MAN,3],[HOOK,2],[DEEP,3],[FLAT,1],[RUSH_JOB,0],[0,0]]
        scheme=dict(jobs=jobs,depth=1,shade=-1)
        g.input(0,'scheme',6,scheme)
        self.assertEqual(g.call,0)
        g.input(1,'scheme',5,scheme)
        self.assertEqual(g.call,5)
        self.assertEqual(g.view(1)['jobs'],jobs)
        self.assertEqual(g.view(1)['plan'][6],[RUSH_JOB,0])
        for key in ('jobs','plan','call','depth','shade'):self.assertIsNone(g.view(0)[key])
        for bad in [None,[],jobs[:-1],jobs+[[0,0]]]+[[p]+jobs[1:] for p in
                    ([MAN,8],[MAN,-1],[FLAT,5],[7,0],[-1,2],[False,0],[0,3],[1,2,3],None,{},[{},1])]:
            g.input(1,'scheme',0,dict(jobs=bad,depth=0,shade=0))
            self.assertEqual(g.view(1)['jobs'],jobs)
        g.input(1,'scheme',0,dict(jobs=jobs,depth=-2,shade=0))
        self.assertEqual((g.call,g.depth,g.shade),(5,1,-1))
        g.input(1,'assign',5,dict(job=FLAT,target=True))
        self.assertEqual(g.view(1)['jobs'],jobs)
        g.input(1,'defend',6)
        self.assertEqual(g.view(1)['jobs'],[[0,0]]*7)
        self.assertEqual(g.view(1)['plan'],json.loads(json.dumps(BOOK['basePlans'][6])))

    def test_man_tracks_its_target_and_line_can_drop(self):
        g=self.g
        g.input(1,'assign',1,dict(job=MAN,target=3))
        g.input(1,'assign',4,dict(job=FLAT,target=0))
        g.input(1,'assign',6,dict(job=SPY))
        g.snap()
        self.assertEqual(set(g.blocks),{5})
        self.assertAlmostEqual(g.cover_mark(1)[1],g.o[3][1])
        self.assertLess(g.cover_mark(4)[1],12)
        self.assertAlmostEqual(g.cover_mark(6)[1],25)
        before=g.cover_mark(4)
        g.paths[0]=[[105,40]]
        self.assertEqual(g.cover_mark(4),before)
        self.assertEqual(g.job(4),(FLAT,0))
        g.huddle()
        self.assertEqual(g.job(4),(RUSH_JOB,0))

    def test_four_and_seven_on_seven_all_presets(self):
        for engine in [Schoolyard,Seven]:
            g=engine(self.sides,False)
            for call,name in enumerate(COVER):
                with self.subTest(slots=g.slots,coverage=name):
                    g.attack=1
                    g.huddle()
                    g.input(0,'defend',call)
                    self.assertEqual(g.call,call)
                    self.assertEqual(len(g.view(0)['plan']),g.slots)
                    g.input(0,'assign',1,dict(job=MAN,target=g.slots))
                    self.assertEqual(g.job(1),BOOK['basePlans'][call][1])
                    g.snap()
                    for _ in range(10):g.tick(.05)
                    g.throw(1)
                    for _ in range(15):g.tick(.05)
                    self.assertEqual(g.analytics[0]['calls'][call][1],1)
                    json.dumps(g.view(0),allow_nan=False)

    def test_party_steering_roles_and_spectator_privacy(self):
        room=Party(dict(uid=1),2,[])
        room.members={uid:{} for uid in range(1,6)}
        room.seats={(0,0):1,(0,1):2,(1,0):3,(1,1):4}
        room.playing=True
        room.seven=g=PartySeven(self.sides,room.seats)
        g.attack=1
        g.huddle(winding=True)
        g.command(0,0,dict(op='defend',n=4))
        g.command(0,1,dict(op='defend',n=6))
        self.assertEqual(g.call,4)
        frames={}
        self.assertIsNone(room.view(5,frames=frames)['plan'])
        self.assertIsNone(room.view(3,frames=frames)['jobs'])
        self.assertTrue(room.view(2,frames=frames)['plan'])
        old=g.d[1][:]
        g.command(0,1,dict(op='move',x=1,y=0))
        g.tick(.12)
        self.assertGreater(g.d[1][0],old[0])
        g.command(0,1,dict(op='move',x=0,y=0))
        g.command(1,0,dict(op='snap'))
        g.command(0,1,dict(op='ready'))
        g.tick(3)
        self.assertTrue(g.wait_defense())
        g.command(0,0,dict(op='ready'))
        g.tick(.1)
        old=copy.deepcopy(g.d)
        g.tick(.1)
        self.assertEqual(old[:2],g.d[:2])
        self.assertNotEqual(old[2:],g.d[2:])
        g.command(0,1,dict(op='move',x=0,y=-1))
        g.tick(.1)
        self.assertLess(g.d[1][1],old[1][1])


if __name__=='__main__':
    unittest.main()
